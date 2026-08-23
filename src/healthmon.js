/**
 * F4: HealthMonitor — Deteksi stream mati & auto-reconnect
 */
'use strict';

const { EventEmitter } = require('events');

const STALL_TIMEOUT_MS  = 30_000; // 30 detik tanpa output = stall
const RECONNECT_DELAY_MS = 5_000; // tunggu 5 detik sebelum reconnect
const MAX_RETRIES        = 10;

class HealthMonitor extends EventEmitter {
  constructor() {
    super();
    // Map<streamId, WatchEntry>
    this._watched = new Map();
  }

  /**
   * Start watching a stream.
   * @param {string} streamId - unique ID of the stream
   * @param {Object} streamConfig - config passed to spawnFn
   * @param {Function} spawnFn - async (config) => { success, proc, streamId }
   */
  watch(streamId, streamConfig, spawnFn) {
    if (this._watched.has(streamId)) this.stopWatch(streamId);

    const entry = {
      streamId,
      config: streamConfig,
      spawnFn,
      retries: 0,
      lastActivity: Date.now(),
      stallTimer: null,
      active: true,
    };

    this._watched.set(streamId, entry);
    this._resetStallTimer(streamId);
  }

  /**
   * Call this whenever new FFmpeg output arrives for the stream.
   */
  heartbeat(streamId) {
    const entry = this._watched.get(streamId);
    if (!entry) return;
    entry.lastActivity = Date.now();
    this._resetStallTimer(streamId);
  }

  stopWatch(streamId) {
    const entry = this._watched.get(streamId);
    if (!entry) return;
    entry.active = false;
    if (entry.stallTimer) clearTimeout(entry.stallTimer);
    this._watched.delete(streamId);
  }

  stopAll() {
    for (const [id] of this._watched) this.stopWatch(id);
  }

  getWatched() {
    return Array.from(this._watched.entries()).map(([id, e]) => ({
      streamId: id,
      retries: e.retries,
      lastActivity: e.lastActivity,
      active: e.active,
    }));
  }

  _resetStallTimer(streamId) {
    const entry = this._watched.get(streamId);
    if (!entry || !entry.active) return;
    if (entry.stallTimer) clearTimeout(entry.stallTimer);
    entry.stallTimer = setTimeout(() => this._onStall(streamId), STALL_TIMEOUT_MS);
  }

  _onStall(streamId) {
    const entry = this._watched.get(streamId);
    if (!entry || !entry.active) return;

    this.emit('stall', { streamId, retries: entry.retries });

    if (entry.retries >= MAX_RETRIES) {
      this.emit('failed', { streamId, reason: `Max retries (${MAX_RETRIES}) reached` });
      this.stopWatch(streamId);
      return;
    }

    entry.retries++;
    this.emit('reconnecting', { streamId, attempt: entry.retries });

    setTimeout(async () => {
      if (!entry.active) return;
      try {
        const result = await entry.spawnFn(entry.config);
        if (result && result.success) {
          const newId = result.streamId || streamId;
          // Transfer watch to new streamId if changed
          if (newId !== streamId) {
            this._watched.delete(streamId);
            entry.streamId = newId;
            this._watched.set(newId, entry);
          }
          entry.lastActivity = Date.now();
          this._resetStallTimer(newId);
          this.emit('reconnected', { oldStreamId: streamId, newStreamId: newId, attempt: entry.retries });
        } else {
          this._onStall(streamId); // try again
        }
      } catch (err) {
        this.emit('error', { streamId, error: err.message });
        this._onStall(streamId);
      }
    }, RECONNECT_DELAY_MS);
  }
}

module.exports = new HealthMonitor();
