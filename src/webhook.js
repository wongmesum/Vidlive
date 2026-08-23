/**
 * F13: Webhook Dispatcher — HTTP POST ke external URL saat stream events
 */
'use strict';

const https  = require('https');
const http   = require('http');
const crypto = require('crypto');

const VALID_EVENTS = ['stream.start', 'stream.end', 'stream.error', 'stream.reconnect', 'ping'];

class WebhookDispatcher {
  constructor() {
    // Map<id, Endpoint>
    this._endpoints = new Map();
  }

  /**
   * Register a webhook endpoint.
   * @param {string} id - unique ID for this endpoint
   * @param {string} url - HTTP(S) URL to POST to
   * @param {string[]} events - which events to fire for
   * @param {string} secret - HMAC secret (optional, '' to disable)
   */
  addEndpoint(id, url, events = VALID_EVENTS, secret = '') {
    this._endpoints.set(id, { id, url, events, secret, active: true, lastStatus: null });
    return id;
  }

  removeEndpoint(id) {
    this._endpoints.delete(id);
  }

  getEndpoints() {
    return Array.from(this._endpoints.values()).map(e => ({
      id: e.id, url: e.url, events: e.events, active: e.active, lastStatus: e.lastStatus,
    }));
  }

  updateEndpoint(id, changes) {
    const ep = this._endpoints.get(id);
    if (!ep) return false;
    Object.assign(ep, changes);
    return true;
  }

  /**
   * Dispatch an event to all matching endpoints.
   * @param {string} event - event name, e.g. 'stream.start'
   * @param {Object} payload - arbitrary data
   */
  async dispatch(event, payload) {
    const results = [];
    for (const [, ep] of this._endpoints) {
      if (!ep.active) continue;
      if (!ep.events.includes(event) && !ep.events.includes('*')) continue;

      const result = await this._sendWithRetry(ep, event, payload, 3);
      ep.lastStatus = result.status;
      results.push({ endpointId: ep.id, ...result });
    }
    return results;
  }

  async testEndpoint(id) {
    const ep = this._endpoints.get(id);
    if (!ep) return { success: false, error: 'Endpoint not found' };
    return this._sendWithRetry(ep, 'ping', { message: 'Test from Tubelive' }, 1);
  }

  async _sendWithRetry(ep, event, payload, maxRetries) {
    let lastError;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const result = await this._send(ep, event, payload);
        return { success: true, status: result.status, attempt };
      } catch (e) {
        lastError = e;
        if (attempt < maxRetries) {
          await _sleep(Math.pow(2, attempt) * 500); // exponential backoff: 1s, 2s, 4s
        }
      }
    }
    return { success: false, error: lastError.message, status: null };
  }

  _send(ep, event, payload) {
    return new Promise((resolve, reject) => {
      const body = JSON.stringify({ event, timestamp: Date.now(), payload });

      const headers = {
        'Content-Type':    'application/json',
        'Content-Length':  Buffer.byteLength(body),
        'X-Tubelive-Event': event,
        'User-Agent':      'Tubelive/4.0',
      };

      // HMAC signature
      if (ep.secret) {
        const sig = crypto.createHmac('sha256', ep.secret).update(body).digest('hex');
        headers['X-Tubelive-Signature'] = `sha256=${sig}`;
      }

      const url      = new URL(ep.url);
      const lib      = url.protocol === 'https:' ? https : http;
      const options  = {
        hostname: url.hostname,
        port:     url.port || (url.protocol === 'https:' ? 443 : 80),
        path:     url.pathname + url.search,
        method:   'POST',
        headers,
        timeout:  10000,
      };

      const req = lib.request(options, res => {
        let data = '';
        res.on('data', d => data += d);
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      });

      req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  loadFromArray(arr = []) {
    for (const ep of arr) {
      this.addEndpoint(ep.id, ep.url, ep.events, ep.secret || '');
    }
  }

  toArray() {
    return Array.from(this._endpoints.values()).map(({ id, url, events, secret }) => ({ id, url, events, secret }));
  }
}

function _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

module.exports = new WebhookDispatcher();
