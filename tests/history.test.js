'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');

// HistoryManager._jsonPath diset dari Electron userData
// Kita patch langsung setelah require
const tmpFile = path.join(os.tmpdir(), `tubelive-test-history-${Date.now()}.json`);
const HistoryManager = require('../src/history');

// Patch agar tidak nulis ke Electron userData
HistoryManager._jsonPath = tmpFile;
HistoryManager._jsonData = { records: [], nextId: 1 };

afterAll(() => {
  try { fs.unlinkSync(tmpFile); } catch {}
});

describe('HistoryManager', () => {
  const sampleEntry = {
    title: 'Test Stream',
    channel_name: 'Test Channel',
    rtmp_url: 'rtmp://a.rtmp.youtube.com/live2',
    quality: '1080p',
    aspect_ratio: '16:9',
    started_at: Date.now() - 3600000,
    ended_at: Date.now(),
    duration_secs: 3600,
    status: 'completed',
  };

  beforeEach(() => {
    // Reset data untuk tiap test
    HistoryManager._jsonData = { records: [], nextId: 1 };
  });

  describe('insert()', () => {
    it('insert entry tanpa crash', () => {
      expect(() => HistoryManager.insert(sampleEntry)).not.toThrow();
    });
    it('insert entry dengan status error tanpa crash', () => {
      expect(() => HistoryManager.insert({ ...sampleEntry, status: 'error', duration_secs: 120 })).not.toThrow();
    });
    it('insert entry minimal (hanya title) tidak crash', () => {
      expect(() => HistoryManager.insert({ title: 'Minimal' })).not.toThrow();
    });
  });

  describe('getAll()', () => {
    it('mengembalikan array', () => {
      const rows = HistoryManager.getAll(100, 0);
      expect(Array.isArray(rows)).toBe(true);
    });
    it('setelah insert, getAll tidak kosong', () => {
      HistoryManager.insert({ title: 'NonEmpty', status: 'completed', duration_secs: 60 });
      const rows = HistoryManager.getAll(100, 0);
      expect(rows.length).toBeGreaterThan(0);
    });
    it('limit bekerja', () => {
      for (let i = 0; i < 5; i++) HistoryManager.insert({ title: `Bulk ${i}`, status: 'completed' });
      const rows = HistoryManager.getAll(2, 0);
      expect(rows.length).toBeLessThanOrEqual(2);
    });
  });

  describe('getStats()', () => {
    it('mengembalikan object stats', () => {
      const stats = HistoryManager.getStats();
      expect(typeof stats).toBe('object');
      expect(stats).toHaveProperty('totalStreams');
    });
    it('totalStreams adalah angka', () => {
      expect(typeof HistoryManager.getStats().totalStreams).toBe('number');
    });
    it('totalStreams bertambah setelah insert', () => {
      const before = HistoryManager.getStats().totalStreams;
      HistoryManager.insert(sampleEntry);
      const after = HistoryManager.getStats().totalStreams;
      expect(after).toBeGreaterThan(before);
    });
  });

  describe('delete()', () => {
    it('delete entry yang ada tidak crash', () => {
      HistoryManager.insert(sampleEntry);
      const rows = HistoryManager.getAll(10, 0);
      if (rows.length > 0) {
        expect(() => HistoryManager.delete(rows[0].id)).not.toThrow();
      }
    });
    it('delete ID tidak ada tidak crash', () => {
      expect(() => HistoryManager.delete(99999)).not.toThrow();
    });
  });

  describe('clearAll()', () => {
    it('clearAll tidak crash', () => {
      expect(() => HistoryManager.clearAll()).not.toThrow();
    });
    it('setelah clearAll, getAll mengembalikan array kosong', () => {
      HistoryManager.insert(sampleEntry);
      HistoryManager.clearAll();
      expect(HistoryManager.getAll(100, 0).length).toBe(0);
    });
  });

  describe('exportCSV()', () => {
    it('exportCSV mengembalikan string', () => {
      HistoryManager.insert(sampleEntry);
      expect(typeof HistoryManager.exportCSV()).toBe('string');
    });
    it('CSV mengandung header', () => {
      const csv = HistoryManager.exportCSV();
      expect(csv.toLowerCase()).toMatch(/title|stream|channel|id/i);
    });
  });
});
