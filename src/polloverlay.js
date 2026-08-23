'use strict';
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const os = require('os');

const POLL_FILE = path.join(os.tmpdir(), 'tubelive-poll.txt');

/**
 * Poll/Vote Overlay — viewers vote via chat commands (!vote 1, !vote 2, etc.)
 * Writes results to a text file for FFmpeg drawtext overlay.
 */
class PollOverlay extends EventEmitter {
  constructor() {
    super();
    this._active = false;
    this._poll = null; // { question, options: [string], votes: Map<optionIdx, count>, voters: Set<odisplayName> }
  }

  /**
   * Create a new poll.
   * @param {object} opts - { question, options: string[] }
   */
  create(opts) {
    const { question, options } = opts;
    if (!question || !options || options.length < 2) return { success: false, error: 'Need question and >=2 options' };

    this._poll = {
      question,
      options,
      votes: new Map(options.map((_, i) => [i, 0])),
      voters: new Set(),
      createdAt: Date.now(),
    };
    this._active = true;
    this._writeFile();
    this.emit('created', this.getResults());
    return { success: true };
  }

  /**
   * Process a chat message to check for vote command.
   * Call this from chatbot or ytchat polling loop.
   * @param {string} displayName
   * @param {string} message
   */
  processMessage(displayName, message) {
    if (!this._active || !this._poll) return;
    const match = message.match(/^!vote\s+(\d+)/i);
    if (!match) return;

    const idx = parseInt(match[1], 10) - 1; // 1-based to 0-based
    if (idx < 0 || idx >= this._poll.options.length) return;
    if (this._poll.voters.has(displayName)) return; // one vote per person

    this._poll.voters.add(displayName);
    this._poll.votes.set(idx, (this._poll.votes.get(idx) || 0) + 1);
    this._writeFile();
    this.emit('vote', { displayName, option: idx + 1, optionText: this._poll.options[idx] });
  }

  getResults() {
    if (!this._poll) return null;
    const total = Array.from(this._poll.votes.values()).reduce((a, b) => a + b, 0);
    return {
      question: this._poll.question,
      options: this._poll.options.map((text, i) => ({
        text,
        votes: this._poll.votes.get(i) || 0,
        percent: total > 0 ? Math.round(((this._poll.votes.get(i) || 0) / total) * 100) : 0,
      })),
      totalVotes: total,
      active: this._active,
    };
  }

  end() {
    this._active = false;
    const results = this.getResults();
    this.emit('ended', results);
    return results;
  }

  reset() {
    this._active = false;
    this._poll = null;
    try { fs.unlinkSync(POLL_FILE); } catch {}
  }

  getStatus() {
    return { active: this._active, pollFile: POLL_FILE, results: this.getResults() };
  }

  getFFmpegFilter(style = {}) {
    const { fontSize = 18, fontColor = 'white', bgOpacity = 0.7 } = style;
    const escaped = POLL_FILE.replace(/\\/g, '/').replace(/:/g, '\\:');
    return `drawtext=textfile='${escaped}':reload=1:fontcolor=${fontColor}:fontsize=${fontSize}:x=10:y=H-th-40:box=1:boxcolor=black@${bgOpacity}:boxborderw=8:line_spacing=4`;
  }

  _writeFile() {
    if (!this._poll) return;
    const results = this.getResults();
    const lines = [`📊 ${results.question}`];
    for (const opt of results.options) {
      const bar = '█'.repeat(Math.round(opt.percent / 5)) || '';
      lines.push(`  ${results.options.indexOf(opt) + 1}. ${opt.text} — ${opt.votes} (${opt.percent}%) ${bar}`);
    }
    lines.push(`Total: ${results.totalVotes} votes`);
    try { fs.writeFileSync(POLL_FILE, lines.join('\n'), 'utf8'); } catch {}
  }
}

module.exports = new PollOverlay();
