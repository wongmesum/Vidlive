'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

/**
 * Cloud Backup — backup/restore settings and templates to Google Drive.
 * Uses Google Drive API v3 with OAuth2 access token.
 * Stores a single JSON file (tubelive-backup.json) in appDataFolder.
 */
class CloudBackup extends EventEmitter {
  constructor() {
    super();
    this._userDataPath = null;
  }

  init(userDataPath) {
    this._userDataPath = userDataPath;
  }

  /**
   * Backup current settings + templates to Google Drive.
   * @param {string} accessToken - Google OAuth2 token with drive.appdata scope
   */
  async backup(accessToken) {
    const data = this._gatherData();
    const content = JSON.stringify(data, null, 2);

    // Check if backup file already exists
    const fileId = await this._findFile(accessToken);

    if (fileId) {
      await this._updateFile(accessToken, fileId, content);
    } else {
      await this._createFile(accessToken, content);
    }

    this.emit('backup-done', { size: content.length, timestamp: Date.now() });
    return { success: true, size: content.length };
  }

  /**
   * Restore settings from Google Drive.
   * @param {string} accessToken
   */
  async restore(accessToken) {
    const fileId = await this._findFile(accessToken);
    if (!fileId) return { success: false, error: 'No backup found' };

    const content = await this._downloadFile(accessToken, fileId);
    const data = JSON.parse(content);

    // Write back to local files
    if (data.settings) {
      fs.writeFileSync(path.join(this._userDataPath, 'tubelive-data.json'), JSON.stringify(data.settings, null, 2));
    }
    if (data.templates) {
      fs.writeFileSync(path.join(this._userDataPath, 'templates.json'), JSON.stringify(data.templates, null, 2));
    }
    if (data.schedules) {
      fs.writeFileSync(path.join(this._userDataPath, 'schedules.json'), JSON.stringify(data.schedules, null, 2));
    }

    this.emit('restore-done', { timestamp: Date.now() });
    return { success: true };
  }

  _gatherData() {
    const read = (file) => {
      const fp = path.join(this._userDataPath, file);
      if (!fs.existsSync(fp)) return null;
      try { return JSON.parse(fs.readFileSync(fp, 'utf8')); } catch { return null; }
    };
    return {
      version: '4.1',
      timestamp: Date.now(),
      settings: read('tubelive-data.json'),
      templates: read('templates.json'),
      schedules: read('schedules.json'),
    };
  }

  _findFile(token) {
    return new Promise((resolve, reject) => {
      const req = https.request({
        hostname: 'www.googleapis.com',
        path: '/drive/v3/files?spaces=appDataFolder&q=name%3D%27tubelive-backup.json%27&fields=files(id)',
        headers: { Authorization: `Bearer ${token}` },
      }, (res) => {
        let d = ''; res.on('data', c => d += c);
        res.on('end', () => {
          try { const r = JSON.parse(d); resolve(r.files?.[0]?.id || null); }
          catch { resolve(null); }
        });
      });
      req.on('error', reject); req.end();
    });
  }

  _createFile(token, content) {
    return this._multipartUpload(token, 'POST', '/upload/drive/v3/files?uploadType=multipart', null, content);
  }

  _updateFile(token, fileId, content) {
    return this._multipartUpload(token, 'PATCH', `/upload/drive/v3/files/${fileId}?uploadType=multipart`, fileId, content);
  }

  _multipartUpload(token, method, urlPath, fileId, content) {
    const boundary = 'tubelive_boundary';
    const metadata = fileId ? {} : { name: 'tubelive-backup.json', parents: ['appDataFolder'] };
    const body = `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;

    return new Promise((resolve, reject) => {
      const req = https.request({
        hostname: 'www.googleapis.com', path: urlPath, method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}`, 'Content-Length': Buffer.byteLength(body) },
      }, (res) => {
        let d = ''; res.on('data', c => d += c); res.on('end', () => resolve(d));
      });
      req.on('error', reject); req.write(body); req.end();
    });
  }

  _downloadFile(token, fileId) {
    return new Promise((resolve, reject) => {
      const req = https.request({
        hostname: 'www.googleapis.com',
        path: `/drive/v3/files/${fileId}?alt=media`,
        headers: { Authorization: `Bearer ${token}` },
      }, (res) => {
        let d = ''; res.on('data', c => d += c); res.on('end', () => resolve(d));
      });
      req.on('error', reject); req.end();
    });
  }
}

module.exports = new CloudBackup();
