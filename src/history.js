/**
 * F5: Stream History — SQLite via sql.js (pure JS, no native build required)
 * Falls back to JSON file if sql.js not installed.
 */
'use strict';

const fs   = require('fs');
const path = require('path');

class HistoryManager {
  constructor() {
    this._db        = null;
    this._useSqlJs  = false;
    this._jsonPath  = null;
    this._jsonData  = { records: [], nextId: 1 };
  }

  async init(userDataPath) {
    const dbPath   = path.join(userDataPath, 'stream-history.db');
    this._jsonPath = path.join(userDataPath, 'stream-history.json');

    // Try sql.js first
    try {
      const initSqlJs = require('sql.js');
      const SQL = await initSqlJs();

      if (fs.existsSync(dbPath)) {
        const buf = fs.readFileSync(dbPath);
        this._db = new SQL.Database(buf);
      } else {
        this._db = new SQL.Database();
      }

      this._db.run(`
        CREATE TABLE IF NOT EXISTS stream_history (
          id          INTEGER PRIMARY KEY AUTOINCREMENT,
          title       TEXT,
          channel_name TEXT,
          rtmp_url    TEXT,
          quality     TEXT,
          aspect_ratio TEXT,
          started_at  INTEGER,
          ended_at    INTEGER,
          duration_secs INTEGER,
          bytes_sent  INTEGER DEFAULT 0,
          status      TEXT DEFAULT 'completed'
        );
        CREATE INDEX IF NOT EXISTS idx_started_at ON stream_history(started_at DESC);
      `);

      this._useSqlJs = true;
      this._dbPath   = dbPath;
    } catch (e) {
      // Fallback to JSON
      this._useSqlJs = false;
      if (fs.existsSync(this._jsonPath)) {
        try { this._jsonData = JSON.parse(fs.readFileSync(this._jsonPath, 'utf8')); } catch {}
      }
    }
  }

  _saveDb() {
    if (this._useSqlJs && this._db) {
      const data = this._db.export();
      fs.writeFileSync(this._dbPath, Buffer.from(data));
    }
  }

  insert(record) {
    const { title = '', channel_name = '', rtmp_url = '', quality = '', aspect_ratio = '',
            started_at, ended_at, duration_secs, bytes_sent = 0, status = 'completed' } = record;

    if (this._useSqlJs) {
      this._db.run(
        `INSERT INTO stream_history (title,channel_name,rtmp_url,quality,aspect_ratio,started_at,ended_at,duration_secs,bytes_sent,status)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [title, channel_name, rtmp_url, quality, aspect_ratio, started_at, ended_at, duration_secs, bytes_sent, status]
      );
      this._saveDb();
    } else {
      const id = this._jsonData.nextId++;
      this._jsonData.records.unshift({ id, title, channel_name, rtmp_url, quality, aspect_ratio, started_at, ended_at, duration_secs, bytes_sent, status });
      this._saveJson();
    }
  }

  getAll(limit = 50, offset = 0) {
    if (this._useSqlJs) {
      const stmt = this._db.prepare(
        `SELECT * FROM stream_history ORDER BY started_at DESC LIMIT ? OFFSET ?`
      );
      stmt.bind([limit, offset]);
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      stmt.free();
      return rows;
    } else {
      return this._jsonData.records.slice(offset, offset + limit);
    }
  }

  getStats() {
    if (this._useSqlJs) {
      const row = this._db.exec(`
        SELECT COUNT(*) as totalStreams,
               COALESCE(SUM(duration_secs),0) as totalDuration,
               COALESCE(SUM(bytes_sent),0) as totalBytes
        FROM stream_history`
      );
      if (row.length && row[0].values.length) {
        const [totalStreams, totalDuration, totalBytes] = row[0].values[0];
        return { totalStreams, totalDuration, totalBytes };
      }
      return { totalStreams: 0, totalDuration: 0, totalBytes: 0 };
    } else {
      const records = this._jsonData.records;
      return {
        totalStreams:  records.length,
        totalDuration: records.reduce((s, r) => s + (r.duration_secs || 0), 0),
        totalBytes:    records.reduce((s, r) => s + (r.bytes_sent || 0), 0),
      };
    }
  }

  delete(id) {
    if (this._useSqlJs) {
      this._db.run(`DELETE FROM stream_history WHERE id = ?`, [id]);
      this._saveDb();
    } else {
      this._jsonData.records = this._jsonData.records.filter(r => r.id !== id);
      this._saveJson();
    }
  }

  clearAll() {
    if (this._useSqlJs) {
      this._db.run(`DELETE FROM stream_history`);
      this._saveDb();
    } else {
      this._jsonData.records = [];
      this._saveJson();
    }
  }

  _saveJson() {
    fs.writeFileSync(this._jsonPath, JSON.stringify(this._jsonData, null, 2));
  }

  exportCSV() {
    const rows = this.getAll(10000);
    const header = 'id,title,channel_name,quality,aspect_ratio,started_at,duration_secs,status';
    const lines = rows.map(r =>
      `${r.id},"${(r.title||'').replace(/"/g,'""')}","${r.channel_name}",${r.quality},${r.aspect_ratio},${new Date(r.started_at).toISOString()},${r.duration_secs},${r.status}`
    );
    return [header, ...lines].join('\n');
  }
}

module.exports = new HistoryManager();
