/**
 * F36: Platform Auto-Detect
 * Detect streaming platform from RTMP URL and return
 * optimized FFmpeg/stream settings for that platform.
 *
 * Supported platforms: YouTube, Twitch, Facebook Live,
 * TikTok Live, Instagram Live, X (Twitter), Kick, custom.
 */
'use strict';

/**
 * Platform profiles — recommended settings per platform.
 * Values are defaults; user can always override.
 */
const PLATFORM_PROFILES = {
  youtube: {
    name:         'YouTube Live',
    icon:         '▶️',
    color:        '#ff0000',
    maxBitrate:   '9000k',
    recBitrate:   '6000k',
    maxRes:       '1920x1080',
    recQuality:   '1080p',
    recAspect:    '16:9',
    maxFPS:       60,
    recFPS:       30,
    audioBitrate: '128k',
    audioSample:  44100,
    keyframeInterval: 2,   // seconds (GOP = fps * 2)
    encoder:      'libx264',
    preset:       'veryfast',
    notes:        'Supports up to 4K 60fps for verified channels. Min bitrate 1.5 Mbps.',
    rtmpPatterns: ['rtmp://a.rtmp.youtube.com', 'rtmp://b.rtmp.youtube.com', 'youtube.com'],
  },

  twitch: {
    name:         'Twitch',
    icon:         '🎮',
    color:        '#9146ff',
    maxBitrate:   '6000k',
    recBitrate:   '6000k',
    maxRes:       '1920x1080',
    recQuality:   '1080p',
    recAspect:    '16:9',
    maxFPS:       60,
    recFPS:       60,
    audioBitrate: '160k',
    audioSample:  44100,
    keyframeInterval: 2,
    encoder:      'libx264',
    preset:       'veryfast',
    notes:        'Max 6000 kbps for partners, 3500 kbps for affiliates. 2-second keyframe required.',
    rtmpPatterns: ['rtmp://live.twitch.tv', 'twitch.tv/live'],
  },

  facebook: {
    name:         'Facebook Live',
    icon:         '📘',
    color:        '#1877f2',
    maxBitrate:   '4000k',
    recBitrate:   '4000k',
    maxRes:       '1280x720',
    recQuality:   '720p',
    recAspect:    '16:9',
    maxFPS:       30,
    recFPS:       30,
    audioBitrate: '128k',
    audioSample:  44100,
    keyframeInterval: 2,
    encoder:      'libx264',
    preset:       'veryfast',
    notes:        'Recommended: 720p 30fps, H.264 Baseline profile. Max 4000 kbps.',
    rtmpPatterns: ['rtmps://live-api-s.facebook.com', 'rtmp://live-api.facebook.com', 'facebook.com'],
  },

  tiktok: {
    name:         'TikTok Live',
    icon:         '🎵',
    color:        '#010101',
    maxBitrate:   '2500k',
    recBitrate:   '2000k',
    maxRes:       '1080x1920',
    recQuality:   '720p',
    recAspect:    '9:16',
    maxFPS:       30,
    recFPS:       30,
    audioBitrate: '128k',
    audioSample:  44100,
    keyframeInterval: 1,
    encoder:      'libx264',
    preset:       'veryfast',
    notes:        'Vertical 9:16 recommended. Max 2500 kbps. Requires approved account.',
    rtmpPatterns: ['rtmp://push.tiktok.com', 'tiktok.com'],
  },

  instagram: {
    name:         'Instagram Live',
    icon:         '📷',
    color:        '#e1306c',
    maxBitrate:   '3500k',
    recBitrate:   '2500k',
    maxRes:       '1080x1920',
    recQuality:   '720p',
    recAspect:    '9:16',
    maxFPS:       30,
    recFPS:       30,
    audioBitrate: '128k',
    audioSample:  44100,
    keyframeInterval: 2,
    encoder:      'libx264',
    preset:       'veryfast',
    notes:        'Vertical 9:16 preferred. H.264 only.',
    rtmpPatterns: ['rtmps://live-upload.instagram.com', 'instagram.com'],
  },

  twitter: {
    name:         'X (Twitter)',
    icon:         '𝕏',
    color:        '#000000',
    maxBitrate:   '6000k',
    recBitrate:   '4000k',
    maxRes:       '1920x1080',
    recQuality:   '1080p',
    recAspect:    '16:9',
    maxFPS:       30,
    recFPS:       30,
    audioBitrate: '128k',
    audioSample:  44100,
    keyframeInterval: 2,
    encoder:      'libx264',
    preset:       'veryfast',
    notes:        'H.264, AAC. Max 6000 kbps.',
    rtmpPatterns: ['rtmp://ingest.pscp.tv', 'twitter.com', 'periscope.tv'],
  },

  kick: {
    name:         'Kick',
    icon:         '🟩',
    color:        '#53fc18',
    maxBitrate:   '8000k',
    recBitrate:   '6000k',
    maxRes:       '1920x1080',
    recQuality:   '1080p',
    recAspect:    '16:9',
    maxFPS:       60,
    recFPS:       60,
    audioBitrate: '160k',
    audioSample:  44100,
    keyframeInterval: 2,
    encoder:      'libx264',
    preset:       'veryfast',
    notes:        'Similar settings to Twitch. High quality streaming supported.',
    rtmpPatterns: ['rtmps://fa723fc1b171.global-contribute.live-video.net', 'kick.com'],
  },

  custom: {
    name:         'Custom / Other',
    icon:         '🔧',
    color:        '#6b7280',
    maxBitrate:   '6000k',
    recBitrate:   '3000k',
    maxRes:       '1920x1080',
    recQuality:   '720p',
    recAspect:    '16:9',
    maxFPS:       30,
    recFPS:       30,
    audioBitrate: '128k',
    audioSample:  44100,
    keyframeInterval: 2,
    encoder:      'libx264',
    preset:       'veryfast',
    notes:        'Generic RTMP settings. Adjust based on platform requirements.',
    rtmpPatterns: [],
  },
};

/**
 * Detect platform from RTMP URL.
 * @param {string} rtmpUrl
 * @returns {{ platform: string, profile: Object }}
 */
function detect(rtmpUrl = '') {
  const lower = rtmpUrl.toLowerCase();

  for (const [key, profile] of Object.entries(PLATFORM_PROFILES)) {
    if (key === 'custom') continue;
    for (const pattern of profile.rtmpPatterns) {
      if (lower.includes(pattern.toLowerCase())) {
        return { platform: key, profile: { ...profile } };
      }
    }
  }

  return { platform: 'custom', profile: { ...PLATFORM_PROFILES.custom } };
}

/**
 * Get all platform profiles (for settings UI dropdown).
 * @returns {Object[]}
 */
function getAllProfiles() {
  return Object.entries(PLATFORM_PROFILES).map(([key, p]) => ({
    key,
    name:  p.name,
    icon:  p.icon,
    color: p.color,
    notes: p.notes,
  }));
}

/**
 * Get a specific platform's profile.
 * @param {string} platform
 * @returns {Object}
 */
function getProfile(platform) {
  return { ...(PLATFORM_PROFILES[platform] || PLATFORM_PROFILES.custom) };
}

/**
 * Apply platform profile to a stream config object.
 * Only sets recommended values; does NOT override user-set values.
 * @param {Object} cfg  - existing stream config
 * @param {string} [platform] - force platform; if null, auto-detect from cfg.rtmpUrl
 * @returns {{ cfg: Object, platform: string, profile: Object }}
 */
function applyProfile(cfg, platform = null) {
  const { platform: detected, profile } = platform
    ? { platform, profile: getProfile(platform) }
    : detect(cfg.rtmpUrl || '');

  const applied = {
    ...cfg,
    // Only set quality/aspectRatio if not already explicitly set by user
    quality:     cfg.quality     || profile.recQuality,
    aspectRatio: cfg.aspectRatio || profile.recAspect,
    _platform:   detected,
    _platformProfile: profile,
  };

  return { cfg: applied, platform: detected, profile };
}

module.exports = { detect, getAllProfiles, getProfile, applyProfile, PLATFORM_PROFILES };
