'use strict';

/**
 * Multi-stream Dashboard — aggregates status of all active simulcast streams.
 * Provides a unified view: per-channel bitrate, fps, health, uptime.
 */
class MultiStreamDashboard {
  constructor() {
    this._channels = new Map(); // streamId → { channelName, rtmpUrl, status, bitrate, fps, startTime }
  }

  register(streamId, info) {
    this._channels.set(streamId, {
      streamId,
      channelName: info.channelName || streamId,
      rtmpUrl: info.rtmpUrl || '',
      status: 'live',
      bitrate: 0,
      fps: 0,
      startTime: Date.now(),
    });
  }

  unregister(streamId) {
    this._channels.delete(streamId);
  }

  updateMetrics(streamId, metrics) {
    const ch = this._channels.get(streamId);
    if (!ch) return;
    if (metrics.bitrate != null) ch.bitrate = metrics.bitrate;
    if (metrics.fps != null) ch.fps = metrics.fps;
    if (metrics.status) ch.status = metrics.status;
  }

  getAll() {
    return Array.from(this._channels.values()).map(ch => ({
      ...ch,
      uptimeMs: Date.now() - ch.startTime,
    }));
  }

  getChannel(streamId) {
    const ch = this._channels.get(streamId);
    if (!ch) return null;
    return { ...ch, uptimeMs: Date.now() - ch.startTime };
  }

  get count() {
    return this._channels.size;
  }
}

module.exports = new MultiStreamDashboard();
