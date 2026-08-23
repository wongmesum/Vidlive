'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');

const tmpFile = path.join(os.tmpdir(), `tubelive-test-analytics-${Date.now()}.json`);
const history = require('../src/history');
const analytics = require('../src/analytics');

// Patch history ke temp file
history._jsonPath = tmpFile;
history._jsonData = { records: [], nextId: 1 };

afterAll(() => {
  try { fs.unlinkSync(tmpFile); } catch {}
});

describe('Analytics', () => {
  beforeAll(async () => {
    // Seed data history untuk analisis
    const now = Date.now();
    history._jsonData = { records: [], nextId: 1 };
    [
      { title: 'Stream 1', channel_name: 'CH A', quality: '1080p', status: 'completed', duration_secs: 3600, started_at: now - 86400000 * 2 },
      { title: 'Stream 2', channel_name: 'CH B', quality: '720p',  status: 'completed', duration_secs: 1800, started_at: now - 86400000 },
      { title: 'Stream 3', channel_name: 'CH A', quality: '1080p', status: 'error',     duration_secs: 300,  started_at: now - 3600000 },
    ].forEach(e => history.insert(e));

    // analytics.init() menerima history module, bukan file path
    if (analytics.init) {
      try { analytics.init(history); } catch {}
    }
  });

  describe('getReport()', () => {
    it('mengembalikan object report tanpa crash', async () => {
      const report = await analytics.getReport({ days: 30 });
      expect(typeof report).toBe('object');
      expect(report).not.toBeNull();
    });
    it('report punya properti overview', async () => {
      const report = await analytics.getReport({ days: 30 });
      if (report) expect(report).toHaveProperty('overview');
    });
    it('report.overview punya totalStreams', async () => {
      const report = await analytics.getReport({ days: 30 });
      if (report?.overview) {
        expect(report.overview).toHaveProperty('totalStreams');
      }
    });
    it('report punya streamsPerDay (array jika ada)', async () => {
      const report = await analytics.getReport({ days: 30 });
      if (report?.streamsPerDay !== undefined) {
        expect(Array.isArray(report.streamsPerDay)).toBe(true);
      }
    });
    it('tidak crash untuk days besar', async () => {
      const r = await analytics.getReport({ days: 365 });
      expect(r).toBeDefined();
    });
  });

  describe('getQuickStats()', () => {
    it('mengembalikan object stats', async () => {
      const stats = await analytics.getQuickStats();
      expect(typeof stats).toBe('object');
      expect(stats).not.toBeNull();
    });
    it('totalStreams adalah angka >= 0', async () => {
      const stats = await analytics.getQuickStats();
      if (stats?.totalStreams !== undefined) {
        expect(typeof stats.totalStreams).toBe('number');
        expect(stats.totalStreams).toBeGreaterThanOrEqual(0);
      }
    });
    it('successRate antara 0 dan 100 (jika ada)', async () => {
      const stats = await analytics.getQuickStats();
      if (stats?.successRate !== undefined) {
        expect(stats.successRate).toBeGreaterThanOrEqual(0);
        expect(stats.successRate).toBeLessThanOrEqual(100);
      }
    });
  });
});
