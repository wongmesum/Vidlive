'use strict';
const { EventEmitter } = require('events');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

/**
 * AI Auto-Highlight — detects interesting moments and auto-clips them.
 * Detection methods:
 *   - Audio spike: volume exceeds threshold (via FFmpeg volumedetect)
 *   - Chat spike: message rate exceeds threshold
 *   - Bitrate spike: sudden quality change
 *
 * When triggered, saves last N seconds as a clip using FFmpeg.
 */
class AutoHighlight extends EventEmitter {
  constructor() {
    super();
    this._active = false;
    this._config = null;
    this._chatHistory = []; // timestamps of recent chat messages
    this._lastClipTime = 0;
    this._cooldownMs = 30000;
    this._ffmpegPath = 'ffmpeg';
    this._outputDir = '';
    this._clipDuration = 30; // seconds
    this._videoPath = null;
  }

  /**
   * @param {object} opts
   * @param {string} opts.ffmpegPath
   * @param {string} opts.outputDir - where to save clips
   * @param {string} opts.videoPath - source video being streamed
   * @param {number} [opts.clipDuration=30] - seconds to clip
   * @param {number} [opts.chatSpikeThreshold=10] - messages per 10s to trigger
   * @param {number} [opts.cooldownMs=30000]
   */
  start(opts) {
    this._active = true;
    this._ffmpegPath = opts.ffmpegPath || 'ffmpeg';
    this._outputDir = opts.outputDir || '';
    this._videoPath = opts.videoPath || null;
    this._clipDuration = opts.clipDuration || 30;
    this._cooldownMs = opts.cooldownMs || 30000;
    this._config = {
      chatSpikeThreshold: opts.chatSpikeThreshold || 10,
    };
    this._chatHistory = [];
    if (this._outputDir && !fs.existsSync(this._outputDir)) fs.mkdirSync(this._outputDir, { recursive: true });
    return { success: true };
  }

  stop() {
    this._active = false;
    this._chatHistory = [];
  }

  getStatus() {
    return { active: this._active, config: this._config, lastClipTime: this._lastClipTime };
  }

  /**
   * Feed a chat message timestamp for spike detection.
   */
  feedChat() {
    if (!this._active) return;
    const now = Date.now();
    this._chatHistory.push(now);
    // Keep only last 10 seconds
    this._chatHistory = this._chatHistory.filter(t => now - t < 10000);

    if (this._config && this._chatHistory.length >= this._config.chatSpikeThreshold) {
      this._trigger('chat-spike');
    }
  }

  /**
   * Feed audio volume level (from FFmpeg loudnorm/volumedetect).
   * @param {number} volumeDb - current volume in dB (e.g. -5 is loud)
   */
  feedAudio(volumeDb) {
    if (!this._active) return;
    if (volumeDb > -10) { // loud moment
      this._trigger('audio-spike');
    }
  }

  /**
   * Manually trigger a highlight clip.
   */
  manualTrigger() {
    if (!this._active) return;
    this._trigger('manual');
  }

  _trigger(reason) {
    const now = Date.now();
    if (now - this._lastClipTime < this._cooldownMs) return;
    this._lastClipTime = now;

    const clipFile = path.join(this._outputDir, `highlight_${Date.now()}.mp4`);

    this.emit('highlight', { reason, clipFile, timestamp: now });

    // If we have a video source, extract clip
    if (this._videoPath && fs.existsSync(this._videoPath)) {
      this._extractClip(clipFile);
    }
  }

  _extractClip(outputFile) {
    // Get last N seconds from the video source
    // Uses FFmpeg to copy the last clipDuration seconds
    const args = [
      '-sseof', `-${this._clipDuration}`,
      '-i', this._videoPath,
      '-c', 'copy',
      '-y', outputFile,
    ];

    const proc = spawn(this._ffmpegPath, args, { stdio: 'ignore' });
    proc.on('close', (code) => {
      if (code === 0) {
        this.emit('clip-saved', { file: outputFile });
      } else {
        this.emit('clip-error', { file: outputFile, code });
      }
    });
  }
}

module.exports = new AutoHighlight();
