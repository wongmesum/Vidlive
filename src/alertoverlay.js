'use strict';
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ALERT_FILE = path.join(os.tmpdir(), 'tubelive-alert.txt');

/**
 * Follower/Donation Alert — monitors YouTube Live Chat for superchat/membership events.
 * Writes alert text to file for FFmpeg drawtext overlay with auto-clear after duration.
 */
class AlertOverlay extends EventEmitter {
  constructor() {
    super();
    this._active = false;
    this._queue = [];
    this._showing = false;
    this._displayMs = 5000;
    this._timer = null;
  }

  /**
   * Start alert system.
   * @param {object} opts - { displayMs }
   */
  start(opts = {}) {
    this._displayMs = opts.displayMs || 5000;
    this._active = true;
    this._clearFile();
    return { success: true, alertFile: ALERT_FILE };
  }

  stop() {
    this._active = false;
    this._queue = [];
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    this._showing = false;
    this._clearFile();
  }

  getStatus() {
    return { active: this._active, queueLength: this._queue.length, showing: this._showing, alertFile: ALERT_FILE };
  }

  /**
   * Process a chat event for superchat/membership.
   * @param {object} item - YouTube Live Chat API item
   */
  processEvent(item) {
    if (!this._active) return;
    const type = item.snippet?.type;
    let alert = null;

    if (type === 'superChatEvent') {
      const details = item.snippet.superChatDetails;
      alert = {
        type: 'superchat',
        user: item.authorDetails?.displayName || 'Anonymous',
        amount: details?.amountDisplayString || '',
        message: details?.userComment || '',
        text: `💰 ${item.authorDetails?.displayName} — ${details?.amountDisplayString}${details?.userComment ? ': ' + details.userComment : ''}`,
      };
    } else if (type === 'newSponsorEvent') {
      alert = {
        type: 'membership',
        user: item.authorDetails?.displayName || 'Anonymous',
        text: `⭐ New Member: ${item.authorDetails?.displayName}!`,
      };
    } else if (type === 'superStickerEvent') {
      alert = {
        type: 'supersticker',
        user: item.authorDetails?.displayName || 'Anonymous',
        amount: item.snippet.superStickerDetails?.amountDisplayString || '',
        text: `🎉 ${item.authorDetails?.displayName} sent a Super Sticker! (${item.snippet.superStickerDetails?.amountDisplayString || ''})`,
      };
    }

    if (!alert) return;

    this._queue.push(alert);
    this.emit('alert', alert);
    if (!this._showing) this._showNext();
  }

  /**
   * Manually trigger an alert (for testing or custom events).
   */
  trigger(alert) {
    if (!this._active) return;
    this._queue.push(alert);
    this.emit('alert', alert);
    if (!this._showing) this._showNext();
  }

  _showNext() {
    if (this._queue.length === 0) { this._showing = false; this._clearFile(); return; }
    this._showing = true;
    const alert = this._queue.shift();
    try { fs.writeFileSync(ALERT_FILE, alert.text || '', 'utf8'); } catch {}
    this._timer = setTimeout(() => { this._showNext(); }, this._displayMs);
  }

  _clearFile() {
    try { fs.writeFileSync(ALERT_FILE, '', 'utf8'); } catch {}
  }

  getFFmpegFilter(style = {}) {
    const { fontSize = 24, fontColor = 'yellow', bgOpacity = 0.8 } = style;
    const escaped = ALERT_FILE.replace(/\\/g, '/').replace(/:/g, '\\:');
    return `drawtext=textfile='${escaped}':reload=1:fontcolor=${fontColor}:fontsize=${fontSize}:x=(W-tw)/2:y=50:box=1:boxcolor=black@${bgOpacity}:boxborderw=10`;
  }
}

module.exports = new AlertOverlay();
