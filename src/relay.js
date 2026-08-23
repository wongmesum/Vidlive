/**
 * F27: RTMP Relay / Proxy
 * Accepts RTMP ingest from OBS/external (via ffmpeg -listen), re-broadcasts to N targets.
 * Uses pure FFmpeg — no external npm required.
 *
 * FIX BUG-10: FFmpeg -listen only accepts ONE connection per process lifetime.
 * When OBS disconnects and reconnects, the relay must restart automatically.
 * Added auto-restart logic: on proc close (code != 0 or unexpected), relay restarts
 * if _shouldRestart flag is set.
 *
 * Usage:
 *   OBS → rtmp://localhost:1935/live/STREAM_KEY → Tubelive → [YouTube, Twitch, ...]
 */
'use strict';

const { spawn } = require('child_process');
const { EventEmitter } = require('events');

const DEFAULT_PORT      = 1935;
const MAX_RESTARTS      = 20;       // max auto-restart attempts per session
const RESTART_DELAY_MS  = 2000;     // wait before restarting listener

class RTMPRelayManager extends EventEmitter {
  constructor() {
    super();
    this._proc          = null;
    this._active        = false;
    this._port          = DEFAULT_PORT;
    this._streamKey     = 'stream';
    this._targets       = [];
    this._opts          = null;
    this._shouldRestart = false;    // FIX BUG-10
    this._restartCount  = 0;        // FIX BUG-10
  }

  /**
   * Start RTMP relay server.
   * @param {Object} opts - { port, streamKey, targets: [{rtmpUrl, streamKey}], ffmpegPath, autoRestart }
   * @returns {{ success: boolean, ingestUrl: string, error?: string }}
   */
  start(opts = {}) {
    if (this._active) return { success: false, error: 'Relay already active' };

    const {
      port        = DEFAULT_PORT,
      streamKey   = 'stream',
      targets     = [],
      ffmpegPath  = 'ffmpeg',
      autoRestart = true,   // FIX BUG-10: default enabled
    } = opts;

    if (targets.length === 0) {
      return { success: false, error: 'At least one relay target required' };
    }

    this._port          = port;
    this._streamKey     = streamKey;
    this._targets       = targets;
    this._opts          = { ...opts, port, streamKey, targets, ffmpegPath, autoRestart };
    this._shouldRestart = autoRestart;
    this._restartCount  = 0;

    return this._spawnRelay();
  }

  /** Internal: spawn the FFmpeg relay process. */
  _spawnRelay() {
    const { port, streamKey, targets, ffmpegPath } = this._opts;
    const ingestUrl = `rtmp://localhost:${port}/live/${streamKey}`;

    // Build FFmpeg tee output — re-broadcast to all targets
    const teeOutputs = targets
      .map(t => `[f=flv:onfail=ignore]${t.rtmpUrl}/${t.streamKey}`)
      .join('|');

    const args = [
      '-listen', '1',
      '-i', ingestUrl,
      '-c', 'copy',
      '-f', 'tee',
      teeOutputs,
    ];

    let proc;
    try {
      proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      this._active = false;
      return { success: false, error: err.message };
    }

    proc.stderr.on('data', chunk => {
      const line = chunk.toString();
      this.emit('log', { line });
    });

    proc.on('close', (code) => {
      this._proc   = null;
      this._active = false;

      // FIX BUG-10: auto-restart relay so OBS can reconnect after disconnect
      if (this._shouldRestart && this._restartCount < MAX_RESTARTS) {
        this._restartCount++;
        this.emit('log', { line: `[relay] Connection ended (code=${code}). Auto-restarting listener (attempt ${this._restartCount}/${MAX_RESTARTS})...` });
        setTimeout(() => {
          if (this._shouldRestart) {
            this._active = true; // set before spawn to prevent race
            const result = this._spawnRelay();
            if (!result.success) {
              this._active = false;
              this.emit('error', { error: result.error });
            }
          }
        }, RESTART_DELAY_MS);
      } else {
        this.emit('stopped', { code });
      }
    });

    proc.on('error', (err) => {
      this._proc   = null;
      this._active = false;
      this.emit('error', { error: err.message });
    });

    this._proc   = proc;
    this._active = true;

    return { success: true, ingestUrl };
  }

  stop() {
    this._shouldRestart = false; // FIX BUG-10: prevent auto-restart on intentional stop
    this._restartCount  = 0;
    if (this._proc) {
      try { this._proc.kill('SIGTERM'); } catch {}
      this._proc = null;
    }
    this._active = false;
  }

  getStatus() {
    return {
      active:        this._active,
      port:          this._port,
      streamKey:     this._streamKey,
      ingestUrl:     this._active ? `rtmp://localhost:${this._port}/live/${this._streamKey}` : null,
      targets:       this._targets,
      restartCount:  this._restartCount,   // FIX BUG-10: expose for UI
    };
  }
}

module.exports = new RTMPRelayManager();
