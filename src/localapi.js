/**
 * F34: Local REST API — HTTP server at localhost so external tools can control Tubelive.
 *
 * Default port: 7432 (configurable via Settings → API Port)
 * All endpoints return JSON. No auth by default (localhost only).
 *
 * Endpoints:
 *   GET  /api/status          → { version, activeStreams, uptime }
 *   GET  /api/streams         → list of active stream IDs
 *   POST /api/streams/start   → { cfg } → start stream, returns { streamId }
 *   POST /api/streams/stop    → { streamId } → stop stream
 *   POST /api/streams/stop-all → stop all streams
 *   GET  /api/history         → last 50 history entries
 *   GET  /api/analytics       → quick analytics stats
 *   GET  /api/channels        → saved channels from app data
 *   POST /api/simulcast/start → { channels, cfg } → start simulcast
 *   POST /api/simulcast/stop  → { simulcastId }
 *   GET  /api/sysmon          → system CPU/RAM stats
 *   POST /api/notify/telegram → { token, chatId, message }
 *   GET  /api/scheduler       → list schedules
 *   POST /api/scheduler/save  → save/update schedule
 *   DELETE /api/scheduler/:id → delete schedule
 */
'use strict';

const http   = require('http');
const { EventEmitter } = require('events');

const DEFAULT_PORT = 7432;

class LocalAPIServer extends EventEmitter {
  constructor() {
    super();
    this._server   = null;
    this._active   = false;
    this._port     = DEFAULT_PORT;
    this._handlers = {}; // method:path → handler fn
    this._ctx      = {}; // injected context: { startStream, stopStream, stopAllStreams, ... }
  }

  /**
   * Inject main-process context (stream functions, modules) from main.js.
   * @param {Object} ctx
   */
  setContext(ctx) {
    this._ctx = ctx;
  }

  /**
   * Start the HTTP server.
   * @param {number} [port]
   * @returns {{ success: boolean, port: number, url: string, error?: string }}
   */
  start(port = DEFAULT_PORT) {
    if (this._active) return { success: false, error: 'API server already running' };

    this._port = port;
    this._server = http.createServer((req, res) => this._handle(req, res));

    return new Promise((resolve) => {
      this._server.listen(this._port, '127.0.0.1', () => {
        this._active = true;
        const url = `http://127.0.0.1:${this._port}`;
        this.emit('started', { port: this._port, url });
        resolve({ success: true, port: this._port, url });
      });

      this._server.on('error', (err) => {
        this._active = false;
        this._server = null;
        resolve({ success: false, error: err.message });
      });
    });
  }

  stop() {
    if (!this._server) return;
    this._server.close();
    this._server = null;
    this._active = false;
    this.emit('stopped');
  }

  getStatus() {
    return { active: this._active, port: this._port, url: this._active ? `http://127.0.0.1:${this._port}` : null };
  }

  // ── HTTP handler ──

  async _handle(req, res) {
    // CORS headers (localhost only but useful for local web tools)
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');
    res.setHeader('Content-Type', 'application/json');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url     = new URL(req.url, `http://localhost`);
    const pathname = url.pathname.replace(/\/$/, '') || '/';

    try {
      let body = {};
      if (req.method === 'POST' || req.method === 'PUT') {
        body = await _readBody(req);
      }

      const result = await this._route(req.method, pathname, url, body);
      if (result === null) {
        _json(res, 404, { error: `Not found: ${req.method} ${pathname}` });
      } else {
        _json(res, 200, result);
      }
    } catch (err) {
      _json(res, 500, { error: err.message });
    }
  }

  async _route(method, pathname, url, body) {
    const ctx = this._ctx;

    // ── GET /api/status ──
    if (method === 'GET' && pathname === '/api/status') {
      return {
        version:       '4.0.0',
        uptime:        process.uptime(),
        activeStreams:  ctx.getActiveStreams ? ctx.getActiveStreams() : [],
        apiPort:       this._port,
      };
    }

    // ── GET /api/streams ──
    if (method === 'GET' && pathname === '/api/streams') {
      return { streams: ctx.getActiveStreams ? ctx.getActiveStreams() : [] };
    }

    // ── POST /api/streams/start ──
    if (method === 'POST' && pathname === '/api/streams/start') {
      if (!body.cfg) return { error: 'cfg is required' };
      const result = await ctx.startStream(body.cfg);
      return result;
    }

    // ── POST /api/streams/stop ──
    if (method === 'POST' && pathname === '/api/streams/stop') {
      if (!body.streamId) return { error: 'streamId is required' };
      ctx.stopStream && ctx.stopStream(body.streamId);
      return { success: true };
    }

    // ── POST /api/streams/stop-all ──
    if (method === 'POST' && pathname === '/api/streams/stop-all') {
      ctx.stopAllStreams && ctx.stopAllStreams();
      return { success: true };
    }

    // ── GET /api/history ──
    if (method === 'GET' && pathname === '/api/history') {
      const limit  = parseInt(url.searchParams.get('limit')  || '50', 10);
      const offset = parseInt(url.searchParams.get('offset') || '0',  10);
      const rows   = ctx.history ? await ctx.history.getAll(limit, offset) : [];
      return { rows };
    }

    // ── GET /api/analytics ──
    if (method === 'GET' && pathname === '/api/analytics') {
      const days   = parseInt(url.searchParams.get('days') || '30', 10);
      const report = ctx.analytics ? await ctx.analytics.getReport({ days }) : {};
      return report;
    }

    // ── GET /api/channels ──
    if (method === 'GET' && pathname === '/api/channels') {
      const data = ctx.getAppData ? ctx.getAppData() : {};
      return { channels: data.channels || [] };
    }

    // ── POST /api/simulcast/start ──
    if (method === 'POST' && pathname === '/api/simulcast/start') {
      if (!body.channels || !body.cfg) return { error: 'channels and cfg required' };
      const result = await ctx.simulcast.startSimulcast(body.channels, { ...body.cfg, ffmpegPath: ctx.ffmpegPath() });
      return result;
    }

    // ── POST /api/simulcast/stop ──
    if (method === 'POST' && pathname === '/api/simulcast/stop') {
      if (!body.simulcastId) return { error: 'simulcastId required' };
      ctx.simulcast.stopSimulcast(body.simulcastId);
      return { success: true };
    }

    // ── GET /api/sysmon ──
    if (method === 'GET' && pathname === '/api/sysmon') {
      return ctx.sysmon ? ctx.sysmon.getStats() : {};
    }

    // ── POST /api/notify/telegram ──
    if (method === 'POST' && pathname === '/api/notify/telegram') {
      const { token, chatId, message } = body;
      if (!token || !chatId || !message) return { error: 'token, chatId, message required' };
      const result = await ctx.notifier.sendTelegram(token, chatId, message);
      return result;
    }

    // ── GET /api/scheduler ──
    if (method === 'GET' && pathname === '/api/scheduler') {
      return { schedules: ctx.scheduler ? ctx.scheduler.list() : [] };
    }

    // ── POST /api/scheduler/save ──
    if (method === 'POST' && pathname === '/api/scheduler/save') {
      if (!ctx.scheduler) return { error: 'Scheduler not initialized' };
      const saved = ctx.scheduler.save(body);
      return { success: true, schedule: saved };
    }

    // ── DELETE /api/scheduler/:id ──
    const deleteMatch = pathname.match(/^\/api\/scheduler\/(.+)$/);
    if (method === 'DELETE' && deleteMatch) {
      const id = deleteMatch[1];
      if (!ctx.scheduler) return { error: 'Scheduler not initialized' };
      const deleted = ctx.scheduler.delete(id);
      return { success: deleted };
    }

    // ── GET /api/relay/status ──
    if (method === 'GET' && pathname === '/api/relay/status') {
      return ctx.relay ? ctx.relay.getStatus() : {};
    }

    // ── POST /api/relay/start ──
    if (method === 'POST' && pathname === '/api/relay/start') {
      if (!ctx.relay) return { error: 'Relay not initialized' };
      return ctx.relay.start({ ...body, ffmpegPath: ctx.ffmpegPath() });
    }

    // ── POST /api/relay/stop ──
    if (method === 'POST' && pathname === '/api/relay/stop') {
      ctx.relay && ctx.relay.stop();
      return { success: true };
    }

    return null; // 404
  }
}

// ── Helpers ──

function _json(res, status, data) {
  res.writeHead(status);
  res.end(JSON.stringify(data, null, 2));
}

function _readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { resolve({}); }
    });
    req.on('error', reject);
  });
}

module.exports = new LocalAPIServer();
