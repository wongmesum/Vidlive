/**
 * F6: BitrateMonitor — Parse FFmpeg stderr untuk metrics realtime
 * F37: Bitrate Alert — emit 'alert' event when bitrate drops below threshold
 *
 * FFmpeg stderr format: "frame= 123 fps= 30 q=28.0 size= 1234kB time=00:00:04.10 bitrate=2456.4kbits/s speed=1.01x"
 */
'use strict';

const { EventEmitter } = require('events');

class BitrateMonitor extends EventEmitter {
  constructor() {
    super();
    // Map<streamId, Sample[]>
    this._buffers    = new Map();
    this._maxSamples = 120; // 4 minutes at 2s

    // F37: Alert thresholds — Map<streamId, AlertConfig>
    // AlertConfig: { minBitrateKbps, minFPS, windowSamples, notifiedAt }
    this._alertConfigs = new Map();
    this._alertState   = new Map(); // Map<streamId, { alerted: bool, cooldownUntil: number }>
  }

  startTracking(streamId) {
    if (!this._buffers.has(streamId)) {
      this._buffers.set(streamId, []);
    }
  }

  stopTracking(streamId) {
    this._buffers.delete(streamId);
    this._alertConfigs.delete(streamId);
    this._alertState.delete(streamId);
  }

  // ── F37: Alert configuration ──

  /**
   * Set alert thresholds for a stream.
   * @param {string} streamId
   * @param {Object} opts
   * @param {number} [opts.minBitrateKbps] - fire alert if avg bitrate drops below this (e.g. 1000)
   * @param {number} [opts.minFPS]         - fire alert if avg fps drops below this (e.g. 20)
   * @param {number} [opts.windowSamples]  - number of recent samples to average (default 5)
   * @param {number} [opts.cooldownSecs]   - min seconds between repeat alerts (default 60)
   */
  setAlertConfig(streamId, opts = {}) {
    this._alertConfigs.set(streamId, {
      minBitrateKbps: opts.minBitrateKbps || null,
      minFPS:         opts.minFPS         || null,
      windowSamples:  opts.windowSamples  || 5,
      cooldownSecs:   opts.cooldownSecs   || 60,
    });
    this._alertState.set(streamId, { cooldownUntil: 0 });
  }

  clearAlertConfig(streamId) {
    this._alertConfigs.delete(streamId);
    this._alertState.delete(streamId);
  }

  /** Check alert conditions after new sample. Internal use. */
  _checkAlerts(streamId, sample) {
    const cfg = this._alertConfigs.get(streamId);
    if (!cfg) return;

    const state = this._alertState.get(streamId) || { cooldownUntil: 0 };
    const now = Date.now();
    if (now < state.cooldownUntil) return; // still in cooldown

    const windowSamples = cfg.windowSamples || 5;
    const recentSamples = this.getSamples(streamId, windowSamples);
    if (recentSamples.length < windowSamples) return; // not enough data yet

    const avgBitrate = recentSamples
      .filter(s => s.bitrate_kbps != null)
      .reduce((sum, s, _, arr) => sum + s.bitrate_kbps / arr.length, 0);

    const avgFPS = recentSamples
      .filter(s => s.fps != null)
      .reduce((sum, s, _, arr) => sum + s.fps / arr.length, 0);

    const alerts = [];

    if (cfg.minBitrateKbps && avgBitrate > 0 && avgBitrate < cfg.minBitrateKbps) {
      alerts.push({
        type:      'low-bitrate',
        message:   `Bitrate rendah: ${Math.round(avgBitrate)} kbps (threshold: ${cfg.minBitrateKbps} kbps)`,
        value:     Math.round(avgBitrate),
        threshold: cfg.minBitrateKbps,
      });
    }

    if (cfg.minFPS && avgFPS > 0 && avgFPS < cfg.minFPS) {
      alerts.push({
        type:      'low-fps',
        message:   `FPS rendah: ${Math.round(avgFPS)} fps (threshold: ${cfg.minFPS} fps)`,
        value:     Math.round(avgFPS),
        threshold: cfg.minFPS,
      });
    }

    if (alerts.length > 0) {
      state.cooldownUntil = now + (cfg.cooldownSecs * 1000);
      this._alertState.set(streamId, state);
      // F37: emit 'alert' event for main.js to handle (notify Telegram/Discord)
      this.emit('alert', { streamId, alerts, avgBitrate: Math.round(avgBitrate), avgFPS: Math.round(avgFPS) });
    }
  }

  /**
   * Parse a single FFmpeg stderr line and extract metrics.
   * Call this from your proc.stderr handler.
   * @param {string} streamId
   * @param {string} line
   * @returns {Object|null} parsed sample or null if not a stats line
   */
  parseLine(streamId, line) {
    const sample = this._parse(line);
    if (!sample) return null;

    sample.streamId  = streamId;
    sample.timestamp = Date.now();

    if (this._buffers.has(streamId)) {
      const buf = this._buffers.get(streamId);
      buf.push(sample);
      if (buf.length > this._maxSamples) buf.shift();
    }

    this.emit('sample', sample);
    // F37: check alert thresholds on each new sample
    this._checkAlerts(streamId, sample);
    return sample;
  }

  _parse(line) {
    // Match lines like: frame=  123 fps= 30.0 q=28.0 size=    1234kB time=00:00:04.10 bitrate=2456.4kbits/s speed=1.01x
    const frameMatch   = line.match(/frame=\s*(\d+)/);
    const fpsMatch     = line.match(/fps=\s*([\d.]+)/);
    const sizeMatch    = line.match(/size=\s*(\d+)kB/);
    const timeMatch    = line.match(/time=([\d:]+\.[\d]+)/);
    const bitrateMatch = line.match(/bitrate=\s*([\d.]+)kbits\/s/);
    const speedMatch   = line.match(/speed=\s*([\d.]+)x/);
    const qMatch       = line.match(/q=\s*([\d.-]+)/);

    if (!bitrateMatch && !frameMatch) return null;

    return {
      frame:       frameMatch   ? parseInt(frameMatch[1])          : null,
      fps:         fpsMatch     ? parseFloat(fpsMatch[1])          : null,
      size_kb:     sizeMatch    ? parseInt(sizeMatch[1])           : null,
      time:        timeMatch    ? timeMatch[1]                     : null,
      bitrate_kbps:bitrateMatch ? parseFloat(bitrateMatch[1])      : null,
      speed:       speedMatch   ? parseFloat(speedMatch[1])        : null,
      q:           qMatch       ? parseFloat(qMatch[1])            : null,
    };
  }

  /**
   * Get last N samples for a stream.
   */
  getSamples(streamId, n = 60) {
    const buf = this._buffers.get(streamId);
    if (!buf) return [];
    return n ? buf.slice(-n) : [...buf];
  }

  getLatest(streamId) {
    const buf = this._buffers.get(streamId);
    if (!buf || buf.length === 0) return null;
    return buf[buf.length - 1];
  }

  getAvgBitrate(streamId, lastN = 10) {
    const samples = this.getSamples(streamId, lastN).filter(s => s.bitrate_kbps != null);
    if (!samples.length) return 0;
    return samples.reduce((s, x) => s + x.bitrate_kbps, 0) / samples.length;
  }

  clearAll() {
    this._buffers.clear();
  }
}

module.exports = new BitrateMonitor();
