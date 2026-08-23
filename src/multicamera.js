'use strict';
const { execFile, spawn } = require('child_process');
const { EventEmitter } = require('events');

/**
 * Multi-camera Switching — manage multiple video input sources and switch between them live.
 * Uses FFmpeg DirectShow to list cameras. Switching restarts the FFmpeg pipeline
 * with the new input device (seamless switch via fast restart).
 */
class MultiCamera extends EventEmitter {
  constructor() {
    super();
    this._cameras = [];       // [{ name, id }]
    this._activeCamera = null;
    this._ffmpegPath = 'ffmpeg';
  }

  setFFmpegPath(p) { this._ffmpegPath = p; }

  /**
   * List available video capture devices (DirectShow on Windows).
   * @returns {Promise<Array<{name: string}>>}
   */
  listCameras() {
    return new Promise((resolve) => {
      const args = ['-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'];
      const proc = spawn(this._ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      proc.stderr.on('data', (d) => output += d.toString());
      proc.on('close', () => {
        const cameras = [];
        const lines = output.split('\n');
        let isVideo = false;
        for (const line of lines) {
          if (line.includes('DirectShow video devices')) isVideo = true;
          if (line.includes('DirectShow audio devices')) isVideo = false;
          if (isVideo) {
            const match = line.match(/"([^"]+)"/);
            if (match && !line.includes('Alternative name')) {
              cameras.push({ name: match[1] });
            }
          }
        }
        this._cameras = cameras;
        resolve(cameras);
      });
    });
  }

  /**
   * Set the active camera by name.
   * @param {string} cameraName
   * @returns {{ success: boolean, inputArgs: string[] }}
   */
  switchTo(cameraName) {
    const cam = this._cameras.find(c => c.name === cameraName);
    if (!cam && cameraName) {
      // Allow switching to any name even if not in list
    }
    this._activeCamera = cameraName;
    // Return FFmpeg input args for this camera
    const inputArgs = ['-f', 'dshow', '-i', `video=${cameraName}`];
    this.emit('switched', { camera: cameraName });
    return { success: true, camera: cameraName, inputArgs };
  }

  getActive() {
    return this._activeCamera;
  }

  getStatus() {
    return {
      cameras: this._cameras,
      active: this._activeCamera,
    };
  }
}

module.exports = new MultiCamera();
