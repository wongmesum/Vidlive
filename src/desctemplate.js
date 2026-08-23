/**
 * F38: Description Template Engine
 * Save/load reusable stream description templates with variable interpolation.
 *
 * Supported variables:
 *   {title}         → stream title
 *   {channel}       → channel name
 *   {date}          → today's date (YYYY-MM-DD)
 *   {time}          → start time (HH:MM)
 *   {datetime}      → YYYY-MM-DD HH:MM
 *   {quality}       → stream quality (720p, 1080p, etc.)
 *   {aspectRatio}   → aspect ratio (16:9, 9:16, etc.)
 *   {platform}      → detected platform name
 *   {year}          → current year
 *   {month}         → current month name
 *   {weekday}       → day of week
 *   {custom1..5}    → user-defined custom variables (set via Settings)
 */
'use strict';

const fs   = require('fs');
const path = require('path');

class DescTemplateManager {
  constructor() {
    this._templatesFile = null;
    this._templates     = [];
    this._customVars    = {}; // user-defined: { custom1: 'value', ... }
  }

  /**
   * Initialize with userData path.
   * @param {string} userDataPath
   */
  init(userDataPath) {
    this._templatesFile = path.join(userDataPath, 'desc-templates.json');
    this._load();
  }

  // ── CRUD ──

  /**
   * Save a template.
   * @param {Object} tpl - { id?, name, body }
   * @returns {Object} saved template
   */
  save(tpl) {
    if (!tpl.name || !tpl.body) throw new Error('name and body are required');
    const id  = tpl.id || `dtpl_${Date.now()}`;
    const now = Date.now();
    const idx = this._templates.findIndex(t => t.id === id);

    const saved = {
      id,
      name:      tpl.name,
      body:      tpl.body,
      createdAt: tpl.createdAt || now,
      updatedAt: now,
    };

    if (idx >= 0) {
      this._templates[idx] = saved;
    } else {
      this._templates.push(saved);
    }

    this._persist();
    return { ...saved };
  }

  list() {
    return this._templates.map(t => ({ ...t }));
  }

  get(id) {
    const t = this._templates.find(t => t.id === id);
    return t ? { ...t } : null;
  }

  delete(id) {
    const before = this._templates.length;
    this._templates = this._templates.filter(t => t.id !== id);
    if (this._templates.length < before) { this._persist(); return true; }
    return false;
  }

  // ── Variable injection ──

  /**
   * Set custom variables (user-defined, stored in settings).
   * @param {Object} vars - e.g. { custom1: 'My Brand', custom2: '#hashtag', ... }
   */
  setCustomVars(vars = {}) {
    this._customVars = { ...vars };
  }

  /**
   * Render a template body with variable substitution.
   * @param {string} templateBody - raw template string
   * @param {Object} ctx - runtime context: { title, channel, quality, aspectRatio, platform }
   * @returns {string} rendered description
   */
  render(templateBody, ctx = {}) {
    const now     = new Date();
    const months  = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

    const pad = n => String(n).padStart(2, '0');
    const dateStr    = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
    const timeStr    = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const dtStr      = `${dateStr} ${timeStr}`;

    const vars = {
      title:       ctx.title       || '',
      channel:     ctx.channel     || '',
      date:        dateStr,
      time:        timeStr,
      datetime:    dtStr,
      quality:     ctx.quality     || '',
      aspectRatio: ctx.aspectRatio || '',
      platform:    ctx.platform    || '',
      year:        String(now.getFullYear()),
      month:       months[now.getMonth()],
      weekday:     weekdays[now.getDay()],
      ...this._customVars,
    };

    // Replace all {variable} tokens
    return templateBody.replace(/\{(\w+)\}/g, (match, key) => {
      return key in vars ? vars[key] : match;
    });
  }

  /**
   * Render a template by ID.
   * @param {string} id - template ID
   * @param {Object} ctx - runtime context
   * @returns {string|null} rendered description, or null if template not found
   */
  renderById(id, ctx = {}) {
    const tpl = this.get(id);
    if (!tpl) return null;
    return this.render(tpl.body, ctx);
  }

  /**
   * List all available variable tokens (for UI help text).
   * @returns {Array<{token, description}>}
   */
  getAvailableTokens() {
    const base = [
      { token: '{title}',       description: 'Judul stream' },
      { token: '{channel}',     description: 'Nama channel' },
      { token: '{date}',        description: 'Tanggal hari ini (YYYY-MM-DD)' },
      { token: '{time}',        description: 'Waktu mulai (HH:MM)' },
      { token: '{datetime}',    description: 'Tanggal dan waktu lengkap' },
      { token: '{quality}',     description: 'Kualitas stream (720p, 1080p, ...)' },
      { token: '{aspectRatio}', description: 'Rasio aspek (16:9, 9:16, ...)' },
      { token: '{platform}',    description: 'Nama platform terdeteksi' },
      { token: '{year}',        description: 'Tahun sekarang' },
      { token: '{month}',       description: 'Nama bulan sekarang' },
      { token: '{weekday}',     description: 'Nama hari sekarang' },
    ];
    const custom = Object.keys(this._customVars).map(k => ({
      token: `{${k}}`,
      description: `Custom: ${this._customVars[k]}`,
    }));
    return [...base, ...custom];
  }

  // ── Persistence ──

  _load() {
    if (!this._templatesFile || !fs.existsSync(this._templatesFile)) {
      // Seed with a default template
      this._templates = [_defaultTemplate()];
      return;
    }
    try {
      const raw = fs.readFileSync(this._templatesFile, 'utf8');
      this._templates = JSON.parse(raw) || [_defaultTemplate()];
    } catch {
      this._templates = [_defaultTemplate()];
    }
  }

  _persist() {
    if (!this._templatesFile) return;
    try {
      fs.writeFileSync(this._templatesFile, JSON.stringify(this._templates, null, 2));
    } catch {}
  }
}

function _defaultTemplate() {
  return {
    id:        'dtpl_default',
    name:      'Default Template',
    body:      '🔴 {title}\n\n📅 {date} pukul {time}\n📺 Channel: {channel}\n🎬 Kualitas: {quality} | {aspectRatio}\n\n#livestream #{platform}',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

module.exports = new DescTemplateManager();
