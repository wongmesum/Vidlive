/**
 * F24: YouTube Live Chat Overlay
 * Poll YouTube Live Chat API, write messages to temp file,
 * overlay via FFmpeg drawtext textfile= (like F28 ticker).
 */
'use strict';

const https = require('https');
const fs    = require('fs');
const path  = require('path');
const os    = require('os');

const CHAT_FILE = path.join(os.tmpdir(), 'tubelive-chat.txt');

class YTChatOverlay {
  constructor() {
    this._timer       = null;
    this._active      = false;
    this._liveChatId  = null;
    this._accessToken = null;
    this._messages    = [];
    this._maxMessages = 5;
    this._nextPage    = null;
    this._config      = null;
  }

  /**
   * Start polling Live Chat and writing overlay file.
   * @param {Object} opts - { accessToken, liveChatId, maxMessages, pollIntervalMs }
   * @returns {{ success: boolean, chatFile: string }}
   */
  start(opts = {}) {
    if (this._active) this.stop();

    const {
      accessToken,
      liveChatId,
      maxMessages    = 5,
      pollIntervalMs = 8000,
    } = opts;

    if (!accessToken || !liveChatId) {
      return { success: false, error: 'accessToken and liveChatId required' };
    }

    this._accessToken = accessToken;
    this._liveChatId  = liveChatId;
    this._maxMessages = maxMessages;
    this._messages    = [];
    this._nextPage    = null;
    this._config      = opts;

    // Clear chat file
    this._writeFile([]);

    // Poll immediately, then on interval
    this._poll();
    this._timer = setInterval(() => this._poll(), pollIntervalMs);
    this._active = true;

    return { success: true, chatFile: CHAT_FILE };
  }

  stop() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    this._active      = false;
    this._liveChatId  = null;
    this._accessToken = null;
    this._messages    = [];
  }

  getStatus() {
    return {
      active:      this._active,
      liveChatId:  this._liveChatId,
      chatFile:    CHAT_FILE,
      messageCount: this._messages.length,
    };
  }

  /**
   * Get the FFmpeg filter string to overlay chat.
   * @param {Object} style - { position, fontColor, fontSize, bgOpacity, lineSpacing }
   */
  getFFmpegFilter(style = {}) {
    const {
      position  = 'right',
      fontColor = 'white',
      fontSize  = 16,
      bgOpacity = 0.6,
    } = style;

    const escaped = CHAT_FILE.replace(/\\/g, '/').replace(/:/g, '\\:');
    const xPos = position === 'left' ? '10' : 'W-tw-10';
    const yPos = 'H/4';

    return `drawtext=textfile='${escaped}':reload=1:fontcolor=${fontColor}:fontsize=${fontSize}:x=${xPos}:y=${yPos}:box=1:boxcolor=black@${bgOpacity}:boxborderw=5:line_spacing=6`;
  }

  async _poll() {
    if (!this._active) return;

    try {
      const pageParam = this._nextPage ? `&pageToken=${this._nextPage}` : '';
      const url = `/youtube/v3/liveChat/messages?liveChatId=${this._liveChatId}&part=snippet,authorDetails&maxResults=50${pageParam}`;
      const data = await this._ytGet(url);

      if (data.nextPageToken) this._nextPage = data.nextPageToken;

      const items = data.items || [];
      for (const item of items) {
        const author  = item.authorDetails?.displayName || 'User';
        const message = item.snippet?.displayMessage || '';
        if (message) {
          this._messages.push({ author, message });
        }
      }

      // Keep last N messages
      if (this._messages.length > this._maxMessages) {
        this._messages = this._messages.slice(-this._maxMessages);
      }

      this._writeFile(this._messages);
    } catch {
      // Silently fail — keep showing last content
    }
  }

  _writeFile(messages) {
    const lines = messages.map(m => `${m.author}: ${m.message}`).join('\n');
    try {
      fs.writeFileSync(CHAT_FILE, lines || '(no chat)', 'utf8');
    } catch {}
  }

  _ytGet(apiPath) {
    return new Promise((resolve, reject) => {
      const options = {
        hostname: 'www.googleapis.com',
        path:     apiPath,
        method:   'GET',
        headers: {
          'Authorization': `Bearer ${this._accessToken}`,
          'Content-Type':  'application/json',
        },
      };
      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', d => data += d);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            if (parsed.error) reject(new Error(parsed.error.message));
            else resolve(parsed);
          } catch (e) { reject(e); }
        });
      });
      req.on('error', reject);
      req.end();
    });
  }
}

module.exports = new YTChatOverlay();
