'use strict';
const { EventEmitter } = require('events');

/**
 * Adaptive Bitrate Controller
 * Monitors stream health and recommends bitrate changes when bandwidth drops.
 * Works by analyzing bitrate samples and speed from FFmpeg output.
 *
 * When speed < 1.0 consistently, bandwidth is insufficient → lower bitrate.
 * When speed > 1.05 consistently and bitrate is below target → raise bitrate.
 */
class AdaptiveBitrate extends EventEmitter {
  constructor() {
    super();
    this._configs = new Map(); // streamId → { targetKbps, minKbps, currentKbps, stepKbps, enabled }
    this._history = new Map(); // streamId → speed samples[]
    this._windowSize = 8;     // samples to average
    this._downThreshold = 0.92;
    this._upThreshold = 1.05;
    this._cooldowns = new Map(); // streamId → timestamp
    this._cooldownMs = 15000;
  }

  /**
   * Enable adaptive bitrate for a stream.
   * @param {string} streamId
   * @param {object} opts
   * @param {number} opts.targetKbps - desired bitrate (e.g. 6000)
   * @param {number} [opts.minKbps=1000] - minimum bitrate floor
   * @param {number} [opts.stepKbps=500] - step size for adjustments
   */
  enable(streamId, opts) {
    this._configs.set(streamId, {
      targetKbps: opts.targetKbps,
      minKbps: opts.minKbps || 1000,
      currentKbps: opts.targetKbps,
      stepKbps: opts.stepKbps || 500,
      enabled: true,
    });
    this._history.set(streamId, []);
  }

  disable(streamId) {
    this._configs.delete(streamId);
    this._history.delete(streamId);
    this._cooldowns.delete(streamId);
  }

  isEnabled(streamId) {
    return this._configs.has(streamId);
  }

  getStatus(streamId) {
    const cfg = this._configs.get(streamId);
    if (!cfg) return null;
    const hist = this._history.get(streamId) || [];
    const avgSpeed = hist.length ? hist.reduce((a, b) => a + b, 0) / hist.length : 1;
    return { ...cfg, avgSpeed: Math.round(avgSpeed * 100) / 100, samples: hist.length };
  }

  /**
   * Feed a sample from bitratemon. Call on each bitrate sample.
   * @param {object} sample - { streamId, speed, bitrate_kbps }
   * @returns {object|null} adjustment recommendation or null
   */
  feed(sample) {
    const { streamId, speed } = sample;
    const cfg = this._configs.get(streamId);
    if (!cfg || !cfg.enabled || speed == null) return null;

    const hist = this._history.get(streamId);
    hist.push(speed);
    if (hist.length > this._windowSize) hist.shift();
    if (hist.length < this._windowSize) return null;

    const now = Date.now();
    const lastAdjust = this._cooldowns.get(streamId) || 0;
    if (now - lastAdjust < this._cooldownMs) return null;

    const avgSpeed = hist.reduce((a, b) => a + b, 0) / hist.length;

    let adjustment = null;

    if (avgSpeed < this._downThreshold && cfg.currentKbps > cfg.minKbps) {
      // Bandwidth insufficient — lower bitrate
      const newKbps = Math.max(cfg.minKbps, cfg.currentKbps - cfg.stepKbps);
      adjustment = { action: 'decrease', from: cfg.currentKbps, to: newKbps, avgSpeed };
      cfg.currentKbps = newKbps;
      this._cooldowns.set(streamId, now);
      this.emit('adjust', { streamId, ...adjustment });
    } else if (avgSpeed > this._upThreshold && cfg.currentKbps < cfg.targetKbps) {
      // Bandwidth recovered — raise bitrate
      const newKbps = Math.min(cfg.targetKbps, cfg.currentKbps + cfg.stepKbps);
      adjustment = { action: 'increase', from: cfg.currentKbps, to: newKbps, avgSpeed };
      cfg.currentKbps = newKbps;
      this._cooldowns.set(streamId, now);
      this.emit('adjust', { streamId, ...adjustment });
    }

    return adjustment;
  }
}

module.exports = new AdaptiveBitrate();
