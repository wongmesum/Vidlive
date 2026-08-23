'use strict';
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

/**
 * Plugin System — loads user plugins from a plugins/ directory.
 * Each plugin is a folder with a manifest.json and index.js.
 *
 * manifest.json: { name, version, description, main: "index.js" }
 * index.js exports: { activate(ctx), deactivate() }
 *
 * ctx provides: { on, emit, getStreams, logger, registerOverlayFilter, registerCommand }
 */
class PluginSystem extends EventEmitter {
  constructor() {
    super();
    this._plugins = new Map(); // name → { manifest, instance, active }
    this._pluginsDir = null;
    this._ctx = null;
  }

  init(pluginsDir, ctx) {
    this._pluginsDir = pluginsDir;
    this._ctx = ctx;
    if (!fs.existsSync(pluginsDir)) fs.mkdirSync(pluginsDir, { recursive: true });
  }

  loadAll() {
    if (!this._pluginsDir) return [];
    const loaded = [];
    try {
      const entries = fs.readdirSync(this._pluginsDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const result = this._loadPlugin(entry.name);
        if (result) loaded.push(result);
      }
    } catch {}
    return loaded;
  }

  _loadPlugin(folderName) {
    const dir = path.join(this._pluginsDir, folderName);
    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) return null;

    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const mainFile = path.join(dir, manifest.main || 'index.js');
      if (!fs.existsSync(mainFile)) return null;

      const instance = require(mainFile);
      this._plugins.set(manifest.name, { manifest, instance, active: false, dir });
      return manifest;
    } catch {
      return null;
    }
  }

  activate(name) {
    const plugin = this._plugins.get(name);
    if (!plugin || plugin.active) return false;
    try {
      if (plugin.instance.activate) plugin.instance.activate(this._ctx);
      plugin.active = true;
      this.emit('activated', { name });
      return true;
    } catch (err) {
      this.emit('error', { name, error: err.message });
      return false;
    }
  }

  deactivate(name) {
    const plugin = this._plugins.get(name);
    if (!plugin || !plugin.active) return false;
    try {
      if (plugin.instance.deactivate) plugin.instance.deactivate();
      plugin.active = false;
      this.emit('deactivated', { name });
      return true;
    } catch { return false; }
  }

  list() {
    return Array.from(this._plugins.values()).map(p => ({
      name: p.manifest.name,
      version: p.manifest.version,
      description: p.manifest.description,
      active: p.active,
    }));
  }

  getPluginsDir() { return this._pluginsDir; }
}

module.exports = new PluginSystem();
