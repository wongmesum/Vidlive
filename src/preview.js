/**
 * F23: Stream Preview — spawn ffplay window to preview video/screen before going live.
 * Falls back to opening a BrowserWindow with <video> tag if ffplay not available.
 */
'use strict';

const { spawn } = require('child_process');
const { BrowserWindow } = require('electron');
const path = require('path');
const fs   = require('fs');

class PreviewManager {
  constructor() {
    this._proc      = null;
    this._win       = null;
    this._active    = false;
    this._videoPath = null;
  }

  /**
   * Start preview. Tries ffplay first, falls back to Electron BrowserWindow.
   * @param {Object} opts - { videoPath, ffmpegPath, width, height, mute }
   * @returns {{ success: boolean, method: 'ffplay'|'window', error?: string }}
   */
  async start(opts = {}) {
    if (this._active) this.stop();

    const {
      videoPath,
      ffmpegPath = 'ffmpeg',
      width = 640,
      height = 360,
      mute = false,
    } = opts;

    if (!videoPath || !fs.existsSync(videoPath)) {
      return { success: false, error: 'Video file not found' };
    }

    this._videoPath = videoPath;

    // Derive ffplay path from ffmpegPath
    const ffplayBin = ffmpegPath.replace(/ffmpeg(\.exe)?$/i, 'ffplay$1') || 'ffplay';

    // Try ffplay first
    try {
      const result = await this._startFFplay(ffplayBin, videoPath, width, height, mute);
      if (result.success) {
        this._active = true;
        return result;
      }
    } catch {}

    // Fallback: Electron BrowserWindow with <video>
    try {
      const result = await this._startElectronWindow(videoPath, width, height, mute);
      this._active = true;
      return result;
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  _startFFplay(ffplayBin, videoPath, width, height, mute) {
    return new Promise((resolve) => {
      const args = [
        '-autoexit',
        '-vf', `scale=${width}:${height}`,
        '-window_title', 'Tubelive Preview',
        '-x', String(width),
        '-y', String(height),
        ...(mute ? ['-an'] : ['-af', 'volume=0.5']),
        videoPath,
      ];

      let proc;
      try {
        proc = spawn(ffplayBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      } catch {
        return resolve({ success: false, error: 'ffplay not found' });
      }

      // If process starts without immediate error, consider it success
      const timeout = setTimeout(() => {
        if (proc && proc.exitCode === null) {
          this._proc = proc;
          resolve({ success: true, method: 'ffplay' });
        } else {
          resolve({ success: false, error: 'ffplay exited immediately' });
        }
      }, 800);

      proc.on('error', () => {
        clearTimeout(timeout);
        resolve({ success: false, error: 'ffplay spawn failed' });
      });

      proc.on('close', (code) => {
        clearTimeout(timeout);
        this._proc   = null;
        this._active = false;
        if (code !== null && code !== 0 && code !== undefined) {
          // process ended with error before timeout
          resolve({ success: false, error: `ffplay exited with code ${code}` });
        }
      });
    });
  }

  _startElectronWindow(videoPath, width, height, mute) {
    return new Promise((resolve, reject) => {
      const win = new BrowserWindow({
        width: width + 20,
        height: height + 60,
        title: 'Tubelive Preview',
        resizable: true,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
        },
        autoHideMenuBar: true,
      });

      const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Tubelive Preview</title>
<style>
  body { margin:0; background:#000; display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; font-family:sans-serif; }
  video { width:${width}px; height:${height}px; object-fit:contain; }
  .label { color:#aaa; font-size:12px; margin-top:6px; }
</style>
</head>
<body>
<video src="${videoPath.replace(/\\/g, '/')}" ${mute ? 'muted' : ''} autoplay controls loop></video>
<div class="label">👁 Preview — ${path.basename(videoPath)}</div>
</body>
</html>`;

      // Write temp HTML
      const tmpHtml = path.join(require('os').tmpdir(), 'tubelive-preview.html');
      fs.writeFileSync(tmpHtml, html);

      win.loadFile(tmpHtml);
      win.on('closed', () => {
        this._win    = null;
        this._active = false;
      });

      this._win = win;
      resolve({ success: true, method: 'window' });
    });
  }

  /**
   * Stop preview.
   */
  stop() {
    if (this._proc) {
      try { this._proc.kill('SIGTERM'); } catch {}
      this._proc = null;
    }
    if (this._win && !this._win.isDestroyed()) {
      try { this._win.close(); } catch {}
      this._win = null;
    }
    this._active    = false;
    this._videoPath = null;
  }

  /**
   * Get current status.
   */
  getStatus() {
    return {
      active:    this._active,
      videoPath: this._videoPath || null,
    };
  }
}

module.exports = new PreviewManager();
