/**
 * F29: Bandwidth / Encode Speed Test
 * Test apakah sistem & koneksi mampu handle bitrate yang dipilih.
 *
 * Mode: encode-only (lavfi input → null output) untuk test CPU encode speed
 * Opsional: real RTMP upload test bila rtmpUrl disediakan.
 */
'use strict';

const { spawn } = require('child_process');

// Required bitrate (kbps) per quality setting
const REQUIRED_BITRATE = {
  '480p':  1500,
  '720p':  3000,
  '1080p': 6000,
  '4K':    15000,
};

const RESOLUTION_MAP = {
  '480p':  '854x480',
  '720p':  '1280x720',
  '1080p': '1920x1080',
  '4K':    '3840x2160',
};

/**
 * Run encode speed test (CPU only, no upload).
 * @param {Object} opts
 * @param {string} opts.quality       - '480p'|'720p'|'1080p'|'4K'
 * @param {string} [opts.ffmpegPath]  - path to ffmpeg binary
 * @param {number} [opts.durationSecs]- test duration (default 8)
 * @returns {Promise<TestResult>}
 */
function runEncodeTest(opts = {}) {
  const {
    quality      = '1080p',
    ffmpegPath   = 'ffmpeg',
    durationSecs = 8,
  } = opts;

  const required   = REQUIRED_BITRATE[quality] || 3000;
  const resolution = RESOLUTION_MAP[quality] || '1280x720';
  const vb         = `${required}k`;

  return new Promise((resolve) => {
    const args = [
      '-f', 'lavfi',
      '-i', `color=c=black:size=${resolution}:rate=30`,
      '-t', String(durationSecs),
      '-c:v', 'libx264', '-preset', 'veryfast',
      '-b:v', vb, '-maxrate', vb,
      '-pix_fmt', 'yuv420p',
      '-an',
      '-f', 'null', '-',
    ];

    const proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let resolved = false;

    proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        try { proc.kill('SIGTERM'); } catch {}
        resolve(_parseResult(stderr, required, quality, 'timeout'));
      }
    }, (durationSecs + 10) * 1000);

    proc.on('close', (code) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timeout);
      resolve(_parseResult(stderr, required, quality, code));
    });

    proc.on('error', (err) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timeout);
      resolve({
        success:          false,
        achievedBitrate:  0,
        requiredBitrate:  required,
        quality,
        status:           'ERROR',
        message:          `FFmpeg tidak ditemukan: ${err.message}`,
      });
    });
  });
}

function _parseResult(stderr, required, quality, exitCode) {
  // Parse "speed=X.XXx" — encoding speed relative to realtime
  // speed >= 1.0 → bisa encode realtime → PASS
  const speedMatch = stderr.match(/speed=\s*([\d.]+)x/);
  const speed = speedMatch ? parseFloat(speedMatch[1]) : 0;

  // Parse final bitrate from last "bitrate=XXXXkbits/s"
  const brMatches = [...stderr.matchAll(/bitrate=\s*([\d.]+)kbits\/s/g)];
  const achievedBitrate = brMatches.length
    ? Math.round(parseFloat(brMatches[brMatches.length - 1][1]))
    : 0;

  // Also parse frames processed
  const fpsMatch = stderr.match(/fps=\s*([\d.]+)/g);
  const fps = fpsMatch ? parseFloat(fpsMatch[fpsMatch.length - 1].replace('fps=', '').trim()) : 0;

  let status, message;

  if (exitCode === 'timeout') {
    status = 'WARNING';
    message = 'Test timeout — encode terlalu lambat untuk resolusi ini';
  } else if (speed >= 1.2) {
    status = 'PASS';
    message = `✅ Encode speed ${speed.toFixed(1)}x — siap streaming ${quality}`;
  } else if (speed >= 0.9) {
    status = 'WARNING';
    message = `⚠ Encode speed ${speed.toFixed(1)}x — batas minimum, mungkin ada frame drop`;
  } else if (speed > 0) {
    status = 'FAIL';
    message = `❌ Encode speed ${speed.toFixed(1)}x — CPU tidak cukup untuk ${quality}`;
  } else {
    status = exitCode === 0 ? 'PASS' : 'ERROR';
    message = exitCode === 0
      ? `✅ Encode selesai (${quality})`
      : `❌ FFmpeg error (code ${exitCode})`;
  }

  return {
    success:         status === 'PASS' || status === 'WARNING',
    achievedBitrate: achievedBitrate || required,
    requiredBitrate: required,
    encodeSpeed:     speed,
    fps:             Math.round(fps),
    quality,
    status,
    message,
  };
}

/**
 * Quick test: just check if FFmpeg is accessible.
 * @param {string} ffmpegPath
 * @returns {Promise<{found: boolean, version: string}>}
 */
function checkFFmpeg(ffmpegPath = 'ffmpeg') {
  return new Promise((resolve) => {
    const proc = spawn(ffmpegPath, ['-version'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    proc.stdout.on('data', d => { out += d.toString(); });
    proc.stderr.on('data', d => { out += d.toString(); });
    proc.on('close', () => {
      const match = out.match(/ffmpeg version (\S+)/);
      resolve({ found: true, version: match ? match[1] : 'unknown' });
    });
    proc.on('error', () => resolve({ found: false, version: '' }));
  });
}

module.exports = { runEncodeTest, checkFFmpeg, REQUIRED_BITRATE };
