/**
 * F8: Audio Source Mixer — enumerate devices, build FFmpeg audio args
 */
'use strict';

const { execFile } = require('child_process');

/**
 * List available audio devices (Windows only via DirectShow).
 * @param {string} ffmpegPath
 * @returns {Promise<string[]>} array of device names
 */
function listAudioDevices(ffmpegPath = 'ffmpeg') {
  return new Promise((resolve) => {
    // On Windows, ffmpeg -list_devices outputs to stderr
    execFile(ffmpegPath, ['-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], (err, stdout, stderr) => {
      const output = (stderr || stdout || '').toString();
      const devices = [];
      // Parse: (audio) "Device Name"
      const audioSection = output.includes('DirectShow audio devices') ?
        output.slice(output.indexOf('DirectShow audio devices')) : output;
      const regex = /"([^"]+)"\s*\(audio\)|"([^"]+)"\r?\n.*?(?:\(audio\))/g;
      // Simpler: match lines with (audio) tag
      const lines = audioSection.split('\n');
      for (const line of lines) {
        const m = line.match(/"([^"]+)"/);
        if (m && (line.includes('(audio)') || lines[lines.indexOf(line)+1]?.includes('(audio)'))) {
          devices.push(m[1]);
        }
      }
      // Dedup
      resolve([...new Set(devices)]);
    });
  });
}

/**
 * Build FFmpeg audio input args and filter_complex if needed.
 *
 * @param {Object} opts
 * @param {string} opts.source - 'file' | 'mic' | 'mix'
 * @param {string} opts.micDevice - microphone device name (for 'mic' or 'mix')
 * @param {number} opts.micVolume - mic volume 0.0–2.0 (default 1.0)
 * @param {number} opts.fileVolume - file audio volume 0.0–2.0 (default 1.0)
 * @param {string} opts.ffmpegPath - path to ffmpeg
 * @returns {{ extraInputs: string[], filterComplex: string|null, audioMap: string }}
 */
function buildAudioArgs(opts = {}) {
  const { source = 'file', micDevice = '', micVolume = 1.0, fileVolume = 1.0 } = opts;

  if (source === 'file') {
    // Just use video's audio, apply volume if needed
    if (fileVolume !== 1.0) {
      return {
        extraInputs:   [],
        filterComplex: `[0:a]volume=${fileVolume}[aout]`,
        audioMap:      '[aout]',
      };
    }
    return { extraInputs: [], filterComplex: null, audioMap: '0:a' };
  }

  if (source === 'mic') {
    if (!micDevice) return { extraInputs: [], filterComplex: null, audioMap: '0:a' };
    // Only apply volume filter when value differs from 1.0 (avoid no-op filter)
    const fc = micVolume !== 1.0 ? `[1:a]volume=${micVolume}[aout]` : null;
    return {
      extraInputs:   ['-f', 'dshow', '-i', `audio=${micDevice}`],
      filterComplex: fc,
      audioMap:      fc ? '[aout]' : '1:a',
    };
  }

  if (source === 'mix') {
    if (!micDevice) {
      // No mic device — just use file audio
      return { extraInputs: [], filterComplex: null, audioMap: '0:a' };
    }
    return {
      extraInputs:   ['-f', 'dshow', '-i', `audio=${micDevice}`],
      filterComplex: `[0:a]volume=${fileVolume}[fvol];[1:a]volume=${micVolume}[mvol];[fvol][mvol]amix=inputs=2:duration=first:dropout_transition=0[aout]`,
      audioMap:      '[aout]',
    };
  }

  return { extraInputs: [], filterComplex: null, audioMap: '0:a' };
}

/**
 * Test if a device name produces valid audio (quick 1-second capture).
 */
function testAudioDevice(deviceName, ffmpegPath = 'ffmpeg') {
  return new Promise((resolve) => {
    const args = ['-f', 'dshow', '-i', `audio=${deviceName}`, '-t', '1', '-f', 'null', '-'];
    execFile(ffmpegPath, args, { timeout: 5000 }, (err) => {
      resolve(!err);
    });
  });
}

/**
 * F20: Build BGM (Background Music) audio args.
 *
 * Mixes video audio + loop BGM file.
 * Input order: [0:v][0:a] = main video, [BGM_IDX:a] = BGM file
 *
 * @param {Object} opts
 * @param {string}  opts.bgmPath      - path ke file BGM (mp3/aac/ogg/wav)
 * @param {number}  [opts.bgmVolume]  - volume BGM 0.0–2.0 (default 0.3)
 * @param {number}  [opts.fileVolume] - volume audio video 0.0–2.0 (default 1.0)
 * @param {boolean} [opts.loop]       - loop BGM (default true)
 * @param {number}  [opts.baseInputCount] - jumlah input sebelum BGM (default 1 = hanya video)
 *                                          Jika ada watermark input, pass 2. Jika ada mic, pass 2.
 * @returns {{ extraInputs: string[], filterComplex: string, audioMap: string }}
 */
function buildBGMArgs(opts = {}) {
  const {
    bgmPath,
    bgmVolume   = 0.3,
    fileVolume  = 1.0,
    loop        = true,
    baseInputCount = 1,   // video = input 0
  } = opts;

  if (!bgmPath) {
    return { extraInputs: [], filterComplex: null, audioMap: '0:a' };
  }

  const bgmIdx = baseInputCount; // index input BGM
  const loopArgs = loop ? ['-stream_loop', '-1'] : [];

  // Mix: video audio + BGM
  // duration=first → BGM dipotong mengikuti durasi video
  const fc = [
    `[0:a]volume=${fileVolume}[va]`,
    `[${bgmIdx}:a]volume=${bgmVolume}[bgm]`,
    `[va][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
  ].join(';');

  return {
    extraInputs:   [...loopArgs, '-i', bgmPath],
    filterComplex: fc,
    audioMap:      '[aout]',
  };
}

module.exports = { listAudioDevices, buildAudioArgs, buildBGMArgs, testAudioDevice };
