'use strict';
const QualityPresets = require('../src/qualitypresets');

describe('QualityPresets', () => {
  let qp;

  beforeEach(() => {
    qp = new QualityPresets();
  });

  describe('getAllPresets()', () => {
    it('mengembalikan object presets', () => {
      const presets = qp.getAllPresets();
      expect(typeof presets).toBe('object');
      expect(Object.keys(presets).length).toBeGreaterThan(0);
    });
    it('berisi preset low (480p)', () => {
      const presets = qp.getAllPresets();
      expect(presets).toHaveProperty('low');
    });
    it('setiap preset punya resolution', () => {
      const presets = qp.getAllPresets();
      Object.values(presets).forEach(p => {
        expect(p).toHaveProperty('resolution');
      });
    });
  });

  describe('getPreset()', () => {
    it('mengembalikan preset low', () => {
      const presets = qp.getAllPresets();
      const firstKey = Object.keys(presets)[0];
      const p = qp.getPreset(firstKey);
      expect(p).toBeDefined();
    });
    it('mengembalikan null untuk key tidak ada', () => {
      const p = qp.getPreset('999k_invalid_xyz');
      expect(p == null).toBe(true);
    });
    it('tidak crash untuk input null', () => {
      expect(() => qp.getPreset(null)).not.toThrow();
    });
  });

  describe('calculateBandwidth()', () => {
    it('menghitung bandwidth untuk preset yang ada', () => {
      const presets = qp.getAllPresets();
      const firstPreset = Object.values(presets)[0];
      if (firstPreset) {
        const bw = qp.calculateBandwidth(firstPreset);
        expect(typeof bw).toBe('object');
        expect(bw).not.toBeNull();
        expect(bw.totalBitrate).toBeGreaterThanOrEqual(0);
      }
    });
  });

  describe('applyPreset()', () => {
    it('tidak crash untuk preset yang ada', () => {
      const presets = qp.getAllPresets();
      const firstKey = Object.keys(presets)[0];
      expect(() => qp.applyPreset(firstKey, {})).not.toThrow();
    });
    it('throw atau return null untuk preset invalid', () => {
      // applyPreset intentionally throws for unknown keys — that is correct behavior
      let threw = false;
      let result = null;
      try { result = qp.applyPreset('invalid_xyz', {}); } catch { threw = true; }
      expect(threw || result == null).toBe(true);
    });
  });

  describe('recommendPreset()', () => {
    it('merekomendasikan preset berdasarkan speed (10000 kbps)', () => {
      const rec = qp.recommendPreset(10000);
      expect(rec).toBeDefined();
    });
    it('merekomendasikan preset untuk koneksi lambat (1000 kbps)', () => {
      const rec = qp.recommendPreset(1000);
      expect(rec).toBeDefined();
    });
  });

  describe('getPresetComparison()', () => {
    it('mengembalikan array', () => {
      const comp = qp.getPresetComparison();
      expect(Array.isArray(comp)).toBe(true);
    });
  });
});
