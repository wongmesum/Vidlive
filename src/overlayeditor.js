/**
 * F40: Dynamic Overlay Editor
 * Generate a real-time preview of the overlay configuration as a static JPEG frame
 * using FFmpeg — no external canvas/browser required.
 *
 * How it works:
 *  1. Take first frame of source video (or use a blank canvas if no video)
 *  2. Apply overlay chain (watermark, crawl text, chroma key, etc.)
 *  3. Output as JPEG to a temp file
 *  4. Return file path to renderer for display in <img> tag
 *
 * This allows the user to see a preview of all overlay settings
 * before going live, without needing ffplay or an external window.
 */
'use strict';

const { spawn, execFile } = require('child_process');
const { EventEmitter }    = require('events');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

const PREVIEW_DIR = path.join(os.tmpdir(), 'tubelive-overlay-preview');

class OverlayEditorManager extends EventEmitter {
  constructor() {
    super();
    this._proc      = null;
    this._busy      = false;
    this._lastFrame = null;
    // Ensure preview dir
    if (!fs.existsSync(PREVIEW_DIR)) {
      try { fs.mkdirSync(PREVIEW_DIR, { recursive: true }); } catch {}
    }
  }

  /**
   * Generate a preview frame with the given overlay configuration.
   *
   * @param {Object} opts
   * @param {string}  opts.videoPath       - source video path (optional; uses blank if absent)
   * @param {string}  opts.ffmpegPath      - ffmpeg binary
   * @param {string}  opts.resolution      - output resolution e.g. "1280x720"
   * @param {number}  [opts.seekSecs]      - seek to this second for thumbnail (default 0)
   * @param {Object}  [opts.overlayOpts]   - overlay options (same as buildFilterChain)
   * @param {Object}  [opts.chromaKey]     - chroma key options
   * @param {string}  [opts.crawlText]
   * @param {number}  [opts.crawlSpeed]
   * @param {string}  [opts.watermarkPath]
   * @param {string}  [opts.watermarkPos]
   * @param {number}  [opts.watermarkOpacity]
   * @param {boolean} [opts.showTimestamp]
   * @returns {Promise<{ success: boolean, framePath: string, error?: string }>}
   */
  async generatePreviewFrame(opts = {}) {
    if (this._busy) {
      return { success: false, error: 'Preview generation already in progress' };
    }
    this._busy = true;

    try {
      const result = await this._generate(opts);
      this._lastFrame = result.success ? result.framePath : this._lastFrame;
      return result;
    } finally {
      this._busy = false;
    }
  }

  getLastFrame() {
    return this._lastFrame;
  }

  async _generate(opts) {
    const {
      videoPath,
      ffmpegPath   = 'ffmpeg',
      resolution   = '1280x720',
      seekSecs     = 0,
      overlayOpts  = {},
    } = opts;

    const outFile = path.join(PREVIEW_DIR, `frame_${Date.now()}.jpg`);

    // Build vf filter chain
    const overlay = require('./overlay');
    let vf;
    if (overlayOpts.watermarkPath && fs.existsSync(overlayOpts.watermarkPath)) {
      // For watermark preview, use simple overlay without filter_complex complexity
      // (preview only, not the actual stream filter)
      const wm = overlayOpts;
      const posList = {
        'top-left':     '10:10',
        'top-right':    'main_w-overlay_w-10:10',
        'bottom-left':  '10:main_h-overlay_h-10',
        'bottom-right': 'main_w-overlay_w-10:main_h-overlay_h-10',
        'center':       '(main_w-overlay_w)/2:(main_h-overlay_h)/2',
      };
      const pos = posList[wm.watermarkPos] || posList['bottom-right'];
      const opacity = wm.watermarkOpacity != null ? wm.watermarkOpacity : 1;
      vf = `[0:v]scale=${resolution},setsar=1[base];[1:v]format=rgba,colorchannelmixer=aa=${opacity}[logo];[base][logo]overlay=${pos}[vout]`;
    } else {
      vf = overlay.buildSimpleVF({ ...overlayOpts, resolution }) || `scale=${resolution},setsar=1`;
    }

    let args;
    const hasWatermark = overlayOpts.watermarkPath && fs.existsSync(overlayOpts.watermarkPath);

    if (videoPath && fs.existsSync(videoPath)) {
      if (hasWatermark) {
        args = [
          '-ss', String(seekSecs),
          '-i', videoPath,
          '-i', overlayOpts.watermarkPath,
          '-filter_complex', vf,
          '-map', '[vout]',
          '-frames:v', '1',
          '-q:v', '2',
          '-y', outFile,
        ];
      } else {
        args = [
          '-ss', String(seekSecs),
          '-i', videoPath,
          '-vf', vf,
          '-frames:v', '1',
          '-q:v', '2',
          '-y', outFile,
        ];
      }
    } else {
      // No video: generate blank canvas with overlay
      const [w, h] = resolution.split('x').map(Number);
      if (hasWatermark) {
        args = [
          '-f', 'lavfi', '-i', `color=c=black:size=${resolution}:rate=1`,
          '-i', overlayOpts.watermarkPath,
          '-filter_complex', vf,
          '-map', '[vout]',
          '-frames:v', '1',
          '-q:v', '2',
          '-y', outFile,
        ];
      } else {
        args = [
          '-f', 'lavfi', '-i', `color=c=black:size=${resolution}:rate=1`,
          '-vf', vf,
          '-frames:v', '1',
          '-q:v', '2',
          '-y', outFile,
        ];
      }
    }

    return new Promise((resolve) => {
      let proc;
      try {
        proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (err) {
        return resolve({ success: false, error: err.message });
      }

      let stderr = '';
      proc.stderr.on('data', d => { stderr += d.toString(); });

      proc.on('close', (code) => {
        if (code === 0 && fs.existsSync(outFile)) {
          // Clean up old preview frames (keep last 5)
          this._cleanOldFrames(outFile);
          resolve({ success: true, framePath: outFile });
        } else {
          resolve({ success: false, error: `FFmpeg exited ${code}: ${stderr.slice(-300)}` });
        }
      });

      proc.on('error', (err) => {
        resolve({ success: false, error: err.message });
      });

      this._proc = proc;
    });
  }

  _cleanOldFrames(keepFile) {
    try {
      const files = fs.readdirSync(PREVIEW_DIR)
        .filter(f => f.startsWith('frame_') && f.endsWith('.jpg'))
        .map(f => ({ f, mtime: fs.statSync(path.join(PREVIEW_DIR, f)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);

      // Keep newest 5, delete the rest
      for (const { f } of files.slice(5)) {
        const fp = path.join(PREVIEW_DIR, f);
        if (fp !== keepFile) {
          try { fs.unlinkSync(fp); } catch {}
        }
      }
    } catch {}
  }
}

module.exports = new OverlayEditorManager();
