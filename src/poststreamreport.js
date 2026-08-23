'use strict';
const { EventEmitter } = require('events');

/**
 * Post-stream Report — generates a summary when a stream ends.
 * Collects metrics during stream: peak viewers, avg bitrate, clips saved, chat messages.
 */
class PostStreamReport extends EventEmitter {
  constructor() {
    super();
    this._streams = new Map(); // streamId → metrics
  }

  track(streamId, cfg = {}) {
    this._streams.set(streamId, {
      streamId,
      title: cfg.title || '',
      channelName: cfg.channelName || '',
      startTime: Date.now(),
      peakViewers: 0,
      viewerSamples: [],
      bitrateSamples: [],
      clipsSaved: 0,
      chatMessages: 0,
      droppedFrames: 0,
      reconnects: 0,
    });
  }

  feedBitrate(streamId, kbps) {
    const m = this._streams.get(streamId);
    if (m && kbps != null) m.bitrateSamples.push(kbps);
  }

  feedViewers(streamId, count) {
    const m = this._streams.get(streamId);
    if (!m) return;
    m.viewerSamples.push(count);
    if (count > m.peakViewers) m.peakViewers = count;
  }

  incrementChat(streamId) {
    const m = this._streams.get(streamId);
    if (m) m.chatMessages++;
  }

  incrementClips(streamId) {
    const m = this._streams.get(streamId);
    if (m) m.clipsSaved++;
  }

  recordDroppedFrames(streamId, count) {
    const m = this._streams.get(streamId);
    if (m) m.droppedFrames = count;
  }

  recordReconnects(streamId, count) {
    const m = this._streams.get(streamId);
    if (m) m.reconnects = count;
  }

  /**
   * Generate report when stream ends. Returns report and removes tracking.
   */
  generate(streamId) {
    const m = this._streams.get(streamId);
    if (!m) return null;
    this._streams.delete(streamId);

    const duration = Date.now() - m.startTime;
    const avgBitrate = m.bitrateSamples.length
      ? Math.round(m.bitrateSamples.reduce((a, b) => a + b, 0) / m.bitrateSamples.length)
      : 0;
    const avgViewers = m.viewerSamples.length
      ? Math.round(m.viewerSamples.reduce((a, b) => a + b, 0) / m.viewerSamples.length)
      : 0;

    const report = {
      streamId,
      title: m.title,
      channelName: m.channelName,
      startTime: m.startTime,
      endTime: Date.now(),
      durationMs: duration,
      durationFormatted: this._fmt(duration),
      peakViewers: m.peakViewers,
      avgViewers,
      avgBitrateKbps: avgBitrate,
      clipsSaved: m.clipsSaved,
      chatMessages: m.chatMessages,
      droppedFrames: m.droppedFrames,
      reconnects: m.reconnects,
    };

    this.emit('report', report);
    return report;
  }

  getActive() {
    return Array.from(this._streams.keys());
  }

  _fmt(ms) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }
}

module.exports = new PostStreamReport();
