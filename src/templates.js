/**
 * F14: Stream Templates Manager — Simpan & load konfigurasi stream
 */
'use strict';

const fs   = require('fs');
const path = require('path');

class TemplateManager {
  constructor(userDataPath) {
    this._filePath = path.join(userDataPath, 'stream-templates.json');
    this._data = { templates: [] };
    this._load();
  }

  _load() {
    if (fs.existsSync(this._filePath)) {
      try { this._data = JSON.parse(fs.readFileSync(this._filePath, 'utf8')); } catch {}
    }
    if (!Array.isArray(this._data.templates)) this._data.templates = [];
  }

  _save() {
    fs.writeFileSync(this._filePath, JSON.stringify(this._data, null, 2));
  }

  /**
   * Save a new template.
   * @param {Object} tpl - { name, channelIndex, videoPath, aspectRatio, quality, loop, duration, overlay, audio, title, description }
   * @returns {string} template id
   */
  save(tpl) {
    const id = `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const entry = {
      id,
      name:         tpl.name || 'Untitled Template',
      channelIndex: tpl.channelIndex ?? -1,
      videoPath:    tpl.videoPath    || '',
      aspectRatio:  tpl.aspectRatio  || '16:9',
      quality:      tpl.quality      || '1080p',
      loop:         !!tpl.loop,
      duration:     tpl.duration     || 0,
      overlay:      tpl.overlay      || {},
      audio:        tpl.audio        || { source: 'file' },
      title:        tpl.title        || '',
      description:  tpl.description  || '',
      createdAt:    Date.now(),
    };
    this._data.templates.push(entry);
    this._save();
    return id;
  }

  load(id) {
    return this._data.templates.find(t => t.id === id) || null;
  }

  list() {
    return [...this._data.templates].sort((a, b) => a.name.localeCompare(b.name));
  }

  delete(id) {
    const before = this._data.templates.length;
    this._data.templates = this._data.templates.filter(t => t.id !== id);
    if (this._data.templates.length < before) { this._save(); return true; }
    return false;
  }

  update(id, changes) {
    const tpl = this._data.templates.find(t => t.id === id);
    if (!tpl) return false;
    Object.assign(tpl, changes, { id }); // id immutable
    tpl.updatedAt = Date.now();
    this._save();
    return true;
  }

  export(id) {
    const tpl = this.load(id);
    if (!tpl) return null;
    return JSON.stringify(tpl, null, 2);
  }

  import(jsonString) {
    try {
      const tpl = JSON.parse(jsonString);
      delete tpl.id;
      tpl.name = `${tpl.name || 'Imported'} (copy)`;
      return this.save(tpl);
    } catch (e) {
      throw new Error(`Invalid template JSON: ${e.message}`);
    }
  }

  duplicate(id) {
    const tpl = this.load(id);
    if (!tpl) return null;
    const newTpl = { ...tpl, name: `${tpl.name} (copy)` };
    delete newTpl.id;
    return this.save(newTpl);
  }
}

module.exports = TemplateManager;
