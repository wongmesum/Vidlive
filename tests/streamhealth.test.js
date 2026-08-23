'use strict';
const monitor = require('../src/streamhealth');

describe('StreamHealthMonitor', () => {
  const STREAM_ID = 'test_stream_shm_001';

  afterEach(() => {
    try { monitor.untrack(STREAM_ID); } catch {}
  });

  describe('track() / untrack()', () => {
    it('track tidak throw', () => {
      expect(() => monitor.track(STREAM_ID)).not.toThrow();
    });
    it('untrack tidak throw walau tidak di-track', () => {
      expect(() => monitor.untrack('nonexistent_shm_id_xyz')).not.toThrow();
    });
    it('double track tidak crash', () => {
      expect(() => {
        monitor.track(STREAM_ID);
        monitor.track(STREAM_ID);
      }).not.toThrow();
    });
  });

  describe('feedSample()', () => {
    beforeEach(() => monitor.track(STREAM_ID));

    it('menerima sample valid tanpa crash', () => {
      expect(() => monitor.feedSample({
        streamId: STREAM_ID,
        bitrate_kbps: 3000,
        fps: 30,
        ts: Date.now(),
      })).not.toThrow();
    });
    it('menerima sample dengan bitrate 0 tanpa crash', () => {
      expect(() => monitor.feedSample({
        streamId: STREAM_ID,
        bitrate_kbps: 0,
        fps: 0,
        ts: Date.now(),
      })).not.toThrow();
    });
    it('tidak crash untuk sample tanpa streamId', () => {
      expect(() => monitor.feedSample({ bitrate_kbps: 1000 })).not.toThrow();
    });
  });

  describe('getHealth()', () => {
    beforeEach(() => {
      monitor.track(STREAM_ID);
      monitor.feedSample({ streamId: STREAM_ID, bitrate_kbps: 3500, fps: 30, ts: Date.now() });
    });

    it('mengembalikan object health', () => {
      const h = monitor.getHealth(STREAM_ID);
      expect(h).toBeDefined();
      expect(typeof h).toBe('object');
    });
    it('health punya properti success atau metrics', () => {
      const h = monitor.getHealth(STREAM_ID);
      if (h) {
        // getHealth returns { success: bool, metrics: {...}, score: {...} }
        const hasData = h.success !== undefined || h.metrics !== undefined || h.score !== undefined;
        expect(hasData).toBe(true);
      }
    });
    it('mengembalikan nilai untuk ID tidak dikenal tanpa crash', () => {
      expect(() => monitor.getHealth('nonexistent_xyz_shm')).not.toThrow();
    });
  });

  describe('getAll()', () => {
    it('mengembalikan object atau array', () => {
      const all = monitor.getAll();
      expect(all != null).toBe(true);
    });
    it('tidak crash setelah track + untrack', () => {
      monitor.track(STREAM_ID);
      monitor.untrack(STREAM_ID);
      expect(() => monitor.getAll()).not.toThrow();
    });
  });

  describe('recordReconnect()', () => {
    beforeEach(() => monitor.track(STREAM_ID));

    it('tidak throw untuk ID valid', () => {
      expect(() => monitor.recordReconnect(STREAM_ID)).not.toThrow();
    });
    it('tidak throw untuk ID tidak dikenal', () => {
      expect(() => monitor.recordReconnect('ghost_shm_id')).not.toThrow();
    });
  });
});
