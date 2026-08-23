/**
 * F28: Dynamic Data Ticker
 * Poll a URL endpoint, write text to a temp file.
 * FFmpeg drawtext with textfile= + reload=1 auto-reloads.
 */
'use strict';

const https = require('https');
const http  = require('http');
const fs    = require('fs');
const path  = require('path');
const os    = require('os');

const TICKER_FILE = path.join(os.tmpdir(), 'tubelive-ticker.txt');

class DataTickerManager {
  constructor() {
    this._timer       = null;
    this._active      = false;
    this._config      = null;
    this._lastText    = '';
  }

  /**
   * Start polling a URL and writing results to ticker file.
   * @param {Object} cfg - { url, jsonKey, prefix, suffix, intervalSecs, fallback }
   * @returns {{ success: boolean, tickerFile: string }}
   */
  start(cfg = {}) {
    if (this._active) this.stop();

    if (!cfg.url) return { success: false, error: 'URL is required' };

    this._config = {
      url:          cfg.url,
      jsonKey:      cfg.jsonKey   || null,     // dot-path: e.g. "data.price"
      prefix:       cfg.prefix    || '',
      suffix:       cfg.suffix    || '',
      intervalSecs: Math.max(5, cfg.intervalSecs || 10),
      fallback:     cfg.fallback  || '--',
    };

    // Write initial placeholder
    this._writeFile(this._config.fallback);

    // Poll immediately then on interval
    this._poll();
    this._timer = setInterval(() => this._poll(), this._config.intervalSecs * 1000);
    this._active = true;

    return { success: true, tickerFile: TICKER_FILE };
  }

  stop() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    this._active = false;
    this._config = null;
  }

  getStatus() {
    return {
      active:     this._active,
      lastText:   this._lastText,
      tickerFile: TICKER_FILE,
      config:     this._config,
    };
  }

  /**
   * Get the FFmpeg filter string to embed ticker in video.
   * @param {Object} style - { position, fontColor, fontSize, bgOpacity }
   */
  getFFmpegFilter(style = {}) {
    const { position = 'bottom', fontColor = 'yellow', fontSize = 20, bgOpacity = 0.5 } = style;
    const escaped = TICKER_FILE.replace(/\\/g, '/').replace(/:/g, '\\:');
    const yPos = position === 'top' ? '10' : 'H-th-10';
    return `drawtext=textfile='${escaped}':reload=1:fontcolor=${fontColor}:fontsize=${fontSize}:x=10:y=${yPos}:box=1:boxcolor=black@${bgOpacity}:boxborderw=4`;
  }

  _poll() {
    if (!this._config) return;
    const cfg = this._config;

    _fetchURL(cfg.url)
      .then(body => {
        let text = body.trim();

        // Try JSON parsing if jsonKey specified
        if (cfg.jsonKey) {
          try {
            const parsed = JSON.parse(body);
            const keys = cfg.jsonKey.split('.');
            let val = parsed;
            for (const k of keys) {
              val = val?.[k];
              if (val === undefined) break;
            }
            text = val != null ? String(val) : cfg.fallback;
          } catch {
            text = cfg.fallback;
          }
        }

        const finalText = `${cfg.prefix}${text}${cfg.suffix}`;
        this._writeFile(finalText);
        this._lastText = finalText;
      })
      .catch(() => {
        this._writeFile(`${cfg.prefix}${cfg.fallback}${cfg.suffix}`);
      });
  }

  _writeFile(text) {
    try {
      fs.writeFileSync(TICKER_FILE, text, 'utf8');
    } catch {}
  }
}

function _fetchURL(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const timeout = 8000;

    const req = lib.get(url, { timeout }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

module.exports = new DataTickerManager();
