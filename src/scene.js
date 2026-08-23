/**
 * F21: Scene Switcher
 * Save/load/switch between streaming "scenes" (video source + overlay + audio configs).
 * Each scene is a complete stream configuration snapshot.
 */
'use strict';

const fs   = require('fs');
const path = require('path');
const { v4: uuidv4 } = (() => {
  // Simple UUID v4 without external deps
  function v4() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }
  return { v4 };
})();

class SceneManager {
  /**
   * @param {string} userDataPath - Electron userData directory
   */
  constructor() {
    this._scenesFile = null;
    this._scenes     = [];
  }

  init(userDataPath) {
    this._scenesFile = path.join(userDataPath, 'scenes.json');
    this._load();
  }

  // ── CRUD ──

  /**
   * Save a new scene or update existing (by id).
   * @param {Object} scene - { id?, name, videoPath, quality, aspectRatio, overlayOpts, audioOpts, bgmPath, bgmVolume, sourceMode, windowTitle }
   * @returns {Object} saved scene with id
   */
  saveScene(scene) {
    if (!scene.name) throw new Error('Scene name is required');

    const now = Date.now();
    if (scene.id) {
      // Update
      const idx = this._scenes.findIndex(s => s.id === scene.id);
      if (idx >= 0) {
        this._scenes[idx] = { ...this._scenes[idx], ...scene, updatedAt: now };
        this._save();
        return this._scenes[idx];
      }
    }

    // Create new
    const newScene = {
      id:          uuidv4(),
      name:        scene.name,
      videoPath:   scene.videoPath   || '',
      quality:     scene.quality     || '720p',
      aspectRatio: scene.aspectRatio || '16:9',
      overlayOpts: scene.overlayOpts || {},
      audioOpts:   scene.audioOpts   || {},
      bgmPath:     scene.bgmPath     || '',
      bgmVolume:   scene.bgmVolume   || 30,
      sourceMode:  scene.sourceMode  || 'file',
      windowTitle: scene.windowTitle || '',
      loop:        scene.loop        !== undefined ? scene.loop : true,
      createdAt:   now,
      updatedAt:   now,
    };
    this._scenes.push(newScene);
    this._save();
    return newScene;
  }

  listScenes() {
    return this._scenes;
  }

  getScene(id) {
    return this._scenes.find(s => s.id === id) || null;
  }

  deleteScene(id) {
    const before = this._scenes.length;
    this._scenes = this._scenes.filter(s => s.id !== id);
    if (this._scenes.length < before) { this._save(); return true; }
    return false;
  }

  /**
   * Build a startStream cfg object from a scene + channel info.
   * @param {string} id - scene id
   * @param {Object} channelInfo - { rtmpUrl, streamKey, channelName }
   * @returns {Object} cfg ready for startStream IPC
   */
  buildStreamCfg(id, channelInfo = {}) {
    const scene = this.getScene(id);
    if (!scene) throw new Error(`Scene not found: ${id}`);

    return {
      title:       scene.name,
      videoPath:   scene.videoPath,
      quality:     scene.quality,
      aspectRatio: scene.aspectRatio,
      overlayOpts: scene.overlayOpts,
      audioOpts:   scene.audioOpts,
      bgmOpts:     scene.bgmPath ? { bgmPath: scene.bgmPath, bgmVolume: scene.bgmVolume / 100, loop: true } : null,
      loop:        scene.loop,
      sourceMode:  scene.sourceMode,
      windowTitle: scene.windowTitle,
      rtmpUrl:     channelInfo.rtmpUrl   || '',
      streamKey:   channelInfo.streamKey || '',
      channelName: channelInfo.channelName || '',
    };
  }

  // ── Persistence ──
  _load() {
    if (!this._scenesFile) return;
    try {
      if (fs.existsSync(this._scenesFile)) {
        const raw = fs.readFileSync(this._scenesFile, 'utf8');
        this._scenes = JSON.parse(raw) || [];
      }
    } catch {
      this._scenes = [];
    }
  }

  _save() {
    if (!this._scenesFile) return;
    try {
      fs.writeFileSync(this._scenesFile, JSON.stringify(this._scenes, null, 2));
    } catch {}
  }
}

module.exports = new SceneManager();
