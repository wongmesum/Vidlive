/**
 * F18: Stream Recording — Rekam lokal sekaligus live via FFmpeg tee muxer
 * Satu FFmpeg proc → output ke RTMP + simpan ke file lokal secara bersamaan.
 */
'use strict';

const path = require('path');
const fs   = require('fs');

/**
 * Build FFmpeg args yang menggabungkan RTMP stream + local recording
 * menggunakan -f tee muxer.
 *
 * @param {Object} opts
 * @param {string} opts.rtmpUrl         - full RTMP URL + stream key
 * @param {string} opts.outputPath      - path file output lokal (e.g. "C:/Recordings/stream_xxx.mp4")
 * @param {string} [opts.outputFormat]  - 'mp4' | 'mkv' | 'ts' (default 'mp4')
 * @param {string} [opts.videoCodecArgs] - encoded video args (sudah encode, bukan copy)
 * @param {string} [opts.audioCodecArgs] - encoded audio args
 * @returns {{ teeArgs: string[], needsTee: boolean }}
 */
function buildTeeArgs(opts = {}) {
  const {
    rtmpUrl,
    outputPath,
    outputFormat = 'mp4',
  } = opts;

  if (!outputPath) {
    return { teeArgs: ['-f', 'flv', rtmpUrl], needsTee: false };
  }

  // Tee branches: [f=flv]rtmp | [f=mp4:movflags=+frag_keyframe]output.mp4
  // movflags=+frag_keyframe diperlukan agar MP4 tidak corrupt jika stream dipotong
  const localOpts = outputFormat === 'mp4'
    ? '[f=mp4:movflags=+frag_keyframe+empty_moov+default_base_moof]'
    : outputFormat === 'mkv'
    ? '[f=matroska]'
    : '[f=mpegts]';

  const teeBranches = [
    `[f=flv:onfail=ignore]${rtmpUrl}`,
    `${localOpts}${outputPath}`,
  ].join('|');

  return {
    teeArgs: ['-f', 'tee', teeBranches],
    needsTee: true,
  };
}

/**
 * Generate output file path otomatis di folder recording.
 * @param {string} recordingDir  - e.g. "C:/Users/User/Videos/Tubelive"
 * @param {string} [title]       - stream title (sanitized jadi filename)
 * @param {string} [format]      - 'mp4' | 'mkv' | 'ts'
 * @returns {string}
 */
function generateOutputPath(recordingDir, title = '', format = 'mp4') {
  const ts       = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safe     = (title || 'stream').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
  const filename = `${safe}_${ts}.${format}`;
  return path.join(recordingDir, filename);
}

/**
 * Ensure recording directory exists.
 * @param {string} dir
 */
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

module.exports = { buildTeeArgs, generateOutputPath, ensureDir };
