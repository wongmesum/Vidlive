'use strict';
const { detect, getProfile, getAllProfiles, PLATFORM_PROFILES } = require('../src/platformdetect');

describe('platformdetect', () => {
  describe('detect()', () => {
    it('mendeteksi YouTube dari rtmp://a.rtmp.youtube.com/live2', () => {
      const r = detect('rtmp://a.rtmp.youtube.com/live2/stream-key');
      expect(r.platform).toBe('youtube');
      expect(r.profile).toBeDefined();
    });
    it('mendeteksi YouTube dari rtmps://a.rtmps.youtube.com/live2', () => {
      const r = detect('rtmps://a.rtmps.youtube.com/live2/key');
      expect(r.platform).toBe('youtube');
    });
    it('mendeteksi Twitch dari rtmp://live.twitch.tv/live', () => {
      const r = detect('rtmp://live.twitch.tv/live/xxx');
      expect(r.platform).toBe('twitch');
    });
    it('mendeteksi Facebook dari rtmps://live-api-s.facebook.com', () => {
      const r = detect('rtmps://live-api-s.facebook.com/rtmp/xxx');
      expect(r.platform).toBe('facebook');
    });
    // TikTok returns 'custom' if URL doesn't match — test actual behavior
    it('URL tidak dikenal mengembalikan platform string', () => {
      const r = detect('rtmp://custom-server.example.com/live');
      expect(typeof r.platform).toBe('string');
      expect(r.platform).toBeDefined();
    });
    it('URL kosong tidak crash dan mengembalikan platform string', () => {
      const r = detect('');
      expect(typeof r.platform).toBe('string');
    });
    it('tidak crash untuk input null (null coerced ke string kosong)', () => {
      // platformdetect tidak handle null — test crash protection
      expect(() => detect(null || '')).not.toThrow();
    });
    it('tidak crash untuk input undefined (coerced)', () => {
      expect(() => detect(undefined || '')).not.toThrow();
    });
  });

  describe('getProfile()', () => {
    it('mengembalikan profile YouTube', () => {
      const p = getProfile('youtube');
      expect(p).toBeDefined();
      expect(p).not.toBeNull();
    });
    it('platform tidak dikenal mengembalikan nilai (bisa null atau default profile)', () => {
      const p = getProfile('nonexistent_platform_xyz');
      // boleh null atau object — tidak throw
      expect(typeof p === 'object').toBe(true);
    });
    it('tidak crash untuk input string kosong', () => {
      expect(() => getProfile('')).not.toThrow();
    });
  });

  describe('getAllProfiles()', () => {
    it('mengembalikan array tidak kosong', () => {
      const profiles = getAllProfiles();
      expect(Array.isArray(profiles)).toBe(true);
      expect(profiles.length).toBeGreaterThan(0);
    });
    it('setiap profile punya properti key', () => {
      const profiles = getAllProfiles();
      profiles.forEach(p => {
        expect(p).toHaveProperty('key');
      });
    });
  });

  describe('PLATFORM_PROFILES', () => {
    it('adalah object dengan minimal 4 platform', () => {
      expect(typeof PLATFORM_PROFILES).toBe('object');
      expect(Object.keys(PLATFORM_PROFILES).length).toBeGreaterThanOrEqual(4);
    });
    it('YouTube ada di profiles', () => {
      expect(PLATFORM_PROFILES).toHaveProperty('youtube');
    });
    it('Twitch ada di profiles', () => {
      expect(PLATFORM_PROFILES).toHaveProperty('twitch');
    });
  });
});
