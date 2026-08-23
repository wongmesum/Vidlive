'use strict';
const http = require('http');
const { EventEmitter } = require('events');

// Optional dependency: ws
let WebSocketServer;
try {
  WebSocketServer = require('ws').WebSocketServer;
} catch (err) {
  console.warn('[remotecontrol] ws package not installed, remote control feature disabled');
  WebSocketServer = null;
}

/**
 * Remote Control via Web — WebSocket server for controlling stream from phone/browser.
 * Serves a minimal HTML control page and accepts WS commands.
 */
class RemoteControl extends EventEmitter {
  constructor() {
    super();
    this._server = null;
    this._wss = null;
    this._active = false;
    this._port = 7433;
    this._ctx = null;
  }

  setContext(ctx) { this._ctx = ctx; }

  start(port = 7433) {
    if (!WebSocketServer) {
      console.warn('[remotecontrol] Cannot start: ws package not installed');
      return { success: false, error: 'ws package not installed' };
    }
    if (this._active) return { success: false, error: 'already running' };
    this._port = port;

    this._server = http.createServer((req, res) => {
      if (req.url === '/' || req.url === '/remote') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(this._html());
      } else {
        res.writeHead(404); res.end('Not found');
      }
    });

    this._wss = new WebSocketServer({ server: this._server });
    this._wss.on('connection', (ws) => {
      ws.on('message', (raw) => this._handleMsg(ws, raw.toString()));
      ws.send(JSON.stringify({ type: 'connected', port: this._port }));
    });

    return new Promise((resolve) => {
      this._server.listen(this._port, '0.0.0.0', () => {
        this._active = true;
        resolve({ success: true, port: this._port, url: `http://localhost:${this._port}` });
      });
      this._server.on('error', (err) => resolve({ success: false, error: err.message }));
    });
  }

  stop() {
    if (this._wss) this._wss.close();
    if (this._server) this._server.close();
    this._active = false;
    this._server = null;
    this._wss = null;
  }

  getStatus() {
    return { active: this._active, port: this._port, clients: this._wss ? this._wss.clients.size : 0 };
  }

  broadcast(type, data) {
    if (!this._wss) return;
    const msg = JSON.stringify({ type, data });
    for (const client of this._wss.clients) {
      if (client.readyState === 1) client.send(msg);
    }
  }

  async _handleMsg(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const { action, payload } = msg;
    const ctx = this._ctx;
    if (!ctx) return;

    let result;
    switch (action) {
      case 'start-stream':
        result = await ctx.startStream(payload); break;
      case 'stop-stream':
        result = ctx.stopStream(payload?.streamId); break;
      case 'stop-all':
        result = ctx.stopAllStreams(); break;
      case 'get-streams':
        result = ctx.getActiveStreams(); break;
      case 'get-status':
        result = { streams: ctx.getActiveStreams(), sysmon: ctx.sysmon?.getLatest?.() }; break;
      default:
        result = { error: 'unknown action' };
    }
    ws.send(JSON.stringify({ type: 'response', action, result }));
  }

  _html() {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tubelive Remote</title>
<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui;background:#0d1117;color:#e6edf3;padding:16px}
h1{font-size:1.4em;margin-bottom:12px}button{background:#238636;color:#fff;border:none;padding:12px 20px;border-radius:6px;font-size:1em;margin:6px;cursor:pointer}
button.danger{background:#da3633}#status{padding:8px;background:#161b22;border-radius:4px;margin:12px 0;font-family:monospace;font-size:0.85em;min-height:60px}</style></head>
<body><h1>🎬 Tubelive Remote</h1>
<div><button onclick="send('get-status')">Status</button><button onclick="send('get-streams')">Streams</button>
<button class="danger" onclick="send('stop-all')">Stop All</button></div>
<pre id="status">Connecting...</pre>
<script>
const ws=new WebSocket('ws://'+location.host);
ws.onopen=()=>document.getElementById('status').textContent='Connected';
ws.onmessage=(e)=>{document.getElementById('status').textContent=JSON.stringify(JSON.parse(e.data),null,2)};
ws.onclose=()=>document.getElementById('status').textContent='Disconnected';
function send(action,payload){ws.send(JSON.stringify({action,payload}))}
</script></body></html>`;
  }
}

module.exports = new RemoteControl();
