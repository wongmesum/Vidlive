'use strict';
const https = require('https');
const { EventEmitter } = require('events');

/**
 * Chat Bot — auto-reply to keywords in YouTube Live Chat.
 * Rules: [{ keyword, response, cooldownSecs, caseSensitive }]
 */
class ChatBot extends EventEmitter {
  constructor() {
    super();
    this._active = false;
    this._timer = null;
    this._accessToken = null;
    this._liveChatId = null;
    this._rules = [];
    this._lastReply = new Map(); // keyword → timestamp
    this._nextPage = null;
    this._seenIds = new Set();
  }

  /**
   * @param {object} opts
   * @param {string} opts.accessToken
   * @param {string} opts.liveChatId
   * @param {Array} opts.rules - [{ keyword, response, cooldownSecs?, caseSensitive? }]
   * @param {number} [opts.pollIntervalMs=5000]
   */
  start(opts) {
    if (this._active) this.stop();
    const { accessToken, liveChatId, rules = [], pollIntervalMs = 5000 } = opts;
    if (!accessToken || !liveChatId) return { success: false, error: 'accessToken and liveChatId required' };

    this._accessToken = accessToken;
    this._liveChatId = liveChatId;
    this._rules = rules;
    this._active = true;
    this._seenIds.clear();
    this._lastReply.clear();

    this._poll();
    this._timer = setInterval(() => this._poll(), pollIntervalMs);
    return { success: true };
  }

  stop() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    this._active = false;
  }

  getStatus() {
    return { active: this._active, rulesCount: this._rules.length };
  }

  setRules(rules) {
    this._rules = rules || [];
  }

  getRules() {
    return [...this._rules];
  }

  async _poll() {
    if (!this._active) return;
    try {
      const pageParam = this._nextPage ? `&pageToken=${this._nextPage}` : '';
      const url = `/youtube/v3/liveChat/messages?liveChatId=${this._liveChatId}&part=snippet,authorDetails&maxResults=50${pageParam}`;
      const data = await this._ytGet(url);
      if (data.nextPageToken) this._nextPage = data.nextPageToken;

      for (const item of (data.items || [])) {
        const id = item.id;
        if (this._seenIds.has(id)) continue;
        this._seenIds.add(id);
        // Keep set bounded
        if (this._seenIds.size > 500) {
          const first = this._seenIds.values().next().value;
          this._seenIds.delete(first);
        }

        const msg = (item.snippet?.displayMessage || '').trim();
        if (!msg) continue;

        for (const rule of this._rules) {
          const kw = rule.caseSensitive ? rule.keyword : rule.keyword.toLowerCase();
          const text = rule.caseSensitive ? msg : msg.toLowerCase();
          if (!text.includes(kw)) continue;

          const cooldown = (rule.cooldownSecs || 10) * 1000;
          const last = this._lastReply.get(kw) || 0;
          if (Date.now() - last < cooldown) continue;

          this._lastReply.set(kw, Date.now());
          await this._sendMessage(rule.response);
          this.emit('reply', { keyword: rule.keyword, response: rule.response, triggeredBy: item.authorDetails?.displayName });
          break; // one reply per message
        }
      }
    } catch (err) {
      this.emit('error', err.message);
    }
  }

  _sendMessage(text) {
    return new Promise((resolve, reject) => {
      const body = JSON.stringify({
        snippet: { liveChatId: this._liveChatId, type: 'textMessageEvent', textMessageDetails: { messageText: text } }
      });
      const req = https.request({
        hostname: 'www.googleapis.com',
        path: '/youtube/v3/liveChat/messages?part=snippet',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${this._accessToken}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      }, (res) => { let d = ''; res.on('data', c => d += c); res.on('end', () => resolve(d)); });
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  _ytGet(apiPath) {
    return new Promise((resolve, reject) => {
      const req = https.request({
        hostname: 'www.googleapis.com', path: apiPath, method: 'GET',
        headers: { 'Authorization': `Bearer ${this._accessToken}`, 'Content-Type': 'application/json' },
      }, (res) => {
        let d = ''; res.on('data', c => d += c);
        res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
      });
      req.on('error', reject);
      req.end();
    });
  }
}

module.exports = new ChatBot();
