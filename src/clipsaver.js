/**
 * F26: Clip Saver — Rolling buffer via FFmpeg segment muxer.
 * FIX BUG-07: Clip buffer now reads from RTMP tee output of the main stream
 * instead of spawning a second FFmpeg process that re-reads the same source file.
 * If an rtmpIngestUrl is provided, buffer from that; otherwise fall back to file re-read
 * (with a note that this increases I/O load).
 */
'use strict';

const { spawn } = require('child_process');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

const BUF_DIR     = path.join(os.tmpdir(), 'tubelive-clipbuf');
const SEG_PATTERN = path.join(BUF_DIR, 'seg%03d.ts');
const SEG_WRAP    = 20;   // keep max 20 segments
const SEG_TIME    = 15;   // 15 seconds per segment → 5 min buffer max

class ClipSaverManager {
  constructor() {
    this._proc      = null;
    this._active    = false;
    this._segCount  = 0;
    this._currentSeg = 0;
  }

  /**
   * Start rolling buffer.
   * FIX BUG-07: Prefers rtmpIngestUrl (reads from main stream tee output)
   * to avoid spawning a second FFmpeg process that re-reads the same source file.
   * Falls back to videoPath only if no rtmpIngestUrl is provided.
   *
   * @param {Object} opts - { videoPath, rtmpIngestUrl, ffmpegPath, clipDurationSecs }
   * @returns {{ success: boolean }}
   */
  startBuffer(opts = {}) {
    if (this._active) return { success: true, already: true };

    const { videoPath, rtmpIngestUrl, ffmpegPath = 'ffmpeg' } = opts;

    // FIX BUG-07: use rtmpIngestUrl if available to avoid double-reading the source file
    const inputSource = rtmpIngestUrl || videoPath;
    if (!inputSource) {
      return { success: false, error: 'videoPath or rtmpIngestUrl required' };
    }
    if (!rtmpIngestUrl && (!videoPath || !fs.existsSync(videoPath))) {
      return { success: false, error: 'Video file not found' };
    }

    // Ensure buffer dir exists
    if (!fs.existsSync(BUF_DIR)) fs.mkdirSync(BUF_DIR, { recursive: true });

    // Clean old segments
    this._cleanBufferDir();

    // Build args — no -re flag when reading from RTMP (already real-time)
    const isRtmp = inputSource.startsWith('rtmp://') || inputSource.startsWith('rtmps://');
    const args = [
      ...(isRtmp ? [] : ['-re', '-stream_loop', '-1']),
      '-i', inputSource,
      '-c', 'copy',
      '-f', 'segment',
      '-segment_time', String(SEG_TIME),
      '-segment_wrap', String(SEG_WRAP),
      '-segment_format', 'mpegts',
      '-reset_timestamps', '1',
      SEG_PATTERN,
    ];

    let proc;
    try {
      proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      return { success: false, error: err.message };
    }

    proc.stderr.on('data', (chunk) => {
      const line = chunk.toString();
      // Track current segment index from ffmpeg output
      const m = line.match(/seg(\d+)\.ts/);
      if (m) this._currentSeg = parseInt(m[1], 10);
    });

    proc.on('close', () => { this._proc = null; this._active = false; });
    proc.on('error', () => { this._proc = null; this._active = false; });

    this._proc   = proc;
    this._active = true;
    return { success: true };
  }

  stopBuffer() {
    if (this._proc) {
      try { this._proc.kill('SIGTERM'); } catch {}
      this._proc = null;
    }
    this._active = false;
  }

  /**
   * Save last N seconds as a clip.
   * @param {Object} opts - { outputPath, durationSecs, ffmpegPath }
   * @returns {Promise<{ success: boolean, outputPath?: string, error?: string }>}
   */
  async saveClip(opts = {}) {
    const { outputPath, durationSecs = 60, ffmpegPath = 'ffmpeg' } = opts;
    if (!outputPath) return { success: false, error: 'outputPath required' };

    // Get available segment files, sorted by mtime
    let segFiles = [];
    try {
      segFiles = fs.readdirSync(BUF_DIR)
        .filter(f => f.endsWith('.ts'))
        .sort((a, b) => {
          const at = fs.statSync(path.join(BUF_DIR, a)).mtimeMs;
          const bt = fs.statSync(path.join(BUF_DIR, b)).mtimeMs;
          return at - bt;
        })
        .map(f => path.join(BUF_DIR, f));
    } catch {
      return { success: false, error: 'Buffer directory not accessible' };
    }

    if (segFiles.length === 0) {
      return { success: false, error: 'No buffer segments found. Start buffer first.' };
    }

    // Determine how many segments needed
    const segsNeeded = Math.ceil(durationSecs / SEG_TIME);
    const selected = segFiles.slice(-Math.min(segsNeeded, segFiles.length));

    // Build concat list file
    const concatFile = path.join(os.tmpdir(), 'tubelive-concat.txt');
    const concatContent = selected.map(f => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n');
    fs.writeFileSync(concatFile, concatContent);

    return new Promise((resolve) => {
      const args = [
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', concatFile,
        '-c', 'copy',
        '-t', String(durationSecs),
        outputPath,
      ];

      const proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      proc.on('close', (code) => {
        if (code === 0 && fs.existsSync(outputPath)) {
          resolve({ success: true, outputPath });
        } else {
          resolve({ success: false, error: `FFmpeg exited with code ${code}` });
        }
      });
      proc.on('error', err => resolve({ success: false, error: err.message }));
    });
  }

  getStatus() {
    return {
      active:     this._active,
      bufferDir:  BUF_DIR,
      segTime:    SEG_TIME,
      segWrap:    SEG_WRAP,
      currentSeg: this._currentSeg,
    };
  }

  _cleanBufferDir() {
    try {
      if (!fs.existsSync(BUF_DIR)) return;
      fs.readdirSync(BUF_DIR)
        .filter(f => f.endsWith('.ts'))
        .forEach(f => { try { fs.unlinkSync(path.join(BUF_DIR, f)); } catch {} });
    } catch {}
  }
}

module.exports = new ClipSaverManager();
