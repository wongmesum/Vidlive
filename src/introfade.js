/**
 * F35: Intro/Outro Video Player
 * Play an intro video before the main stream starts, or an outro after it ends,
 * without breaking the RTMP connection (seamless transition via FFmpeg concat/tee).
 *
 * Strategy:
 *   - INTRO: play intro video → immediately start main stream (concat via FFmpeg)
 *   - OUTRO: on main stream end event, play outro video to same RTMP target
 *   - Both use ffmpeg -re concat with an intermediate concat list file
 *
 * The intro/outro resolution must match the main stream output resolution.
 */
'use strict';

const { spawn }  = require('child_process');
const { EventEmitter } = require('events');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

const CONCAT_FILE = path.join(os.tmpdir(), 'tubelive-intro-concat.txt');

class IntroOutroManager extends EventEmitter {
  constructor() {
    super();
    this._proc    = null;
    this._active  = false;
    this._phase   = null; // 'intro' | 'main' | 'outro'
  }

  /**
   * Build a concat list and start FFmpeg with intro → main video → (optional loop).
   * Use this instead of startStream when an intro is configured.
   *
   * @param {Object} opts
   * @param {string}  opts.introPath     - path to intro video file
   * @param {string}  opts.mainVideoPath - path to main stream video
   * @param {string}  opts.rtmpUrl       - full RTMP URL (with stream key)
   * @param {string}  opts.ffmpegArgs    - extra ffmpeg args array (from buildFFmpegArgs, minus -i and output)
   * @param {string}  [opts.outroPath]   - path to outro video (played after main, no-loop only)
   * @param {boolean} [opts.loopMain]    - loop main video (default true)
   * @param {string}  [opts.ffmpegPath]  - ffmpeg binary path
   * @param {string}  [opts.resolution]  - e.g. "1280x720"
   * @returns {{ success: boolean, streamId: string, error?: string }}
   */
  startWithIntro(opts = {}) {
    if (this._active) return { success: false, error: 'Intro/outro already active' };

    const {
      introPath,
      mainVideoPath,
      outroPath,
      rtmpUrl,
      loopMain    = true,
      ffmpegPath  = 'ffmpeg',
      resolution  = '1280x720',
      videoBitrate = '3000k',
      audioBitrate = '128k',
    } = opts;

    if (!introPath || !fs.existsSync(introPath)) {
      return { success: false, error: 'Intro video file not found' };
    }
    if (!mainVideoPath || !fs.existsSync(mainVideoPath)) {
      return { success: false, error: 'Main video file not found' };
    }

    // Build concat list: intro → main (→ outro if present)
    // For loopMain, we can't use concat muxer — handle separately
    if (loopMain) {
      return this._startLoopWithIntro(opts);
    }

    const concatLines = [`file '${_escapePath(introPath)}'`];
    // Repeat main video once without loop
    concatLines.push(`file '${_escapePath(mainVideoPath)}'`);
    if (outroPath && fs.existsSync(outroPath)) {
      concatLines.push(`file '${_escapePath(outroPath)}'`);
    }

    fs.writeFileSync(CONCAT_FILE, concatLines.join('\n'));
    this._phase = 'intro';

    const args = [
      '-f', 'concat', '-safe', '0', '-i', CONCAT_FILE,
      '-vf', `scale=${resolution},setsar=1`,
      '-c:v', 'libx264', '-preset', 'veryfast',
      '-b:v', videoBitrate, '-maxrate', videoBitrate, '-bufsize', `${parseInt(videoBitrate) * 2}k`,
      '-pix_fmt', 'yuv420p', '-g', '60',
      '-c:a', 'aac', '-b:a', audioBitrate, '-ar', '44100',
      '-f', 'flv', rtmpUrl,
    ];

    return this._spawn(ffmpegPath, args, 'intro-concat');
  }

  /**
   * For loopMain=true: play intro first (fixed duration), then hand off to a looping main stream.
   * Strategy: spawn intro first → on close, emit 'intro-done' (main.js starts main looping stream).
   */
  _startLoopWithIntro(opts) {
    const {
      introPath,
      rtmpUrl,
      ffmpegPath  = 'ffmpeg',
      resolution  = '1280x720',
      videoBitrate = '3000k',
      audioBitrate = '128k',
    } = opts;

    const args = [
      '-re', '-i', introPath,
      '-vf', `scale=${resolution},setsar=1`,
      '-c:v', 'libx264', '-preset', 'veryfast',
      '-b:v', videoBitrate, '-maxrate', videoBitrate, '-bufsize', `${parseInt(videoBitrate) * 2}k`,
      '-pix_fmt', 'yuv420p', '-g', '60',
      '-c:a', 'aac', '-b:a', audioBitrate, '-ar', '44100',
      '-f', 'flv', rtmpUrl,
    ];

    this._phase = 'intro';
    const result = this._spawn(ffmpegPath, args, 'intro-loop');

    // When intro finishes, emit event so main.js starts the main loop stream
    if (result.success && this._proc) {
      this._proc.once('close', (code) => {
        this._active = false;
        this._phase  = null;
        this.emit('intro-done', { rtmpUrl, opts, code });
      });
    }

    return result;
  }

  /**
   * Play outro video to an existing RTMP target.
   * Call this after the main stream proc closes.
   */
  playOutro(opts = {}) {
    const {
      outroPath,
      rtmpUrl,
      ffmpegPath  = 'ffmpeg',
      resolution  = '1280x720',
      videoBitrate = '3000k',
      audioBitrate = '128k',
    } = opts;

    if (!outroPath || !fs.existsSync(outroPath)) {
      return { success: false, error: 'Outro video file not found' };
    }

    const args = [
      '-re', '-i', outroPath,
      '-vf', `scale=${resolution},setsar=1`,
      '-c:v', 'libx264', '-preset', 'veryfast',
      '-b:v', videoBitrate, '-maxrate', videoBitrate, '-bufsize', `${parseInt(videoBitrate) * 2}k`,
      '-pix_fmt', 'yuv420p', '-g', '60',
      '-c:a', 'aac', '-b:a', audioBitrate, '-ar', '44100',
      '-f', 'flv', rtmpUrl,
    ];

    this._phase = 'outro';
    return this._spawn(ffmpegPath, args, 'outro');
  }

  stop() {
    if (this._proc) {
      try { this._proc.kill('SIGTERM'); } catch {}
      this._proc = null;
    }
    this._active = false;
    this._phase  = null;
  }

  getStatus() {
    return { active: this._active, phase: this._phase };
  }

  _spawn(ffmpegPath, args, id) {
    const streamId = `${id}_${Date.now()}`;
    let proc;
    try {
      proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      return { success: false, error: err.message };
    }

    proc.stderr.on('data', chunk => {
      this.emit('log', { streamId, line: chunk.toString() });
    });

    proc.on('close', (code) => {
      this._proc   = null;
      this._active = false;
      this.emit('ended', { streamId, code, phase: this._phase });
      this._phase = null;
    });

    proc.on('error', (err) => {
      this._proc   = null;
      this._active = false;
      this.emit('error', { streamId, error: err.message });
    });

    this._proc   = proc;
    this._active = true;
    return { success: true, streamId };
  }
}

function _escapePath(p) {
  return p.replace(/\\/g, '/').replace(/'/g, "\\'");
}

module.exports = new IntroOutroManager();
