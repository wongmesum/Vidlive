/**
 * F10: Pre-Stream Countdown — Generate countdown overlay via FFmpeg lavfi
 */
'use strict';

/**
 * Build FFmpeg args to stream a countdown screen to RTMP.
 * Uses lavfi (color + drawtext) — no input file needed.
 *
 * @param {number} durationSecs - countdown duration in seconds
 * @param {string} rtmpUrl - RTMP base URL
 * @param {string} streamKey - stream key
 * @param {string} resolution - e.g. "1280x720"
 * @param {Object} opts
 * @param {string} opts.bgColor - background color (default 'black')
 * @param {string} opts.textColor - text color (default 'white')
 * @param {number} opts.fontSize - font size (default 120)
 * @param {string} opts.message - top message (default 'Stream mulai dalam')
 * @param {string} opts.endMessage - shown when countdown hits 0
 * @returns {string[]} args for spawn()
 */
function buildCountdownArgs(durationSecs, rtmpUrl, streamKey, resolution = '1280x720', opts = {}) {
  const rtmp       = `${rtmpUrl}/${streamKey}`;
  const bg         = opts.bgColor     || 'black';
  const fgColor    = opts.textColor   || 'white';
  const fontSize   = opts.fontSize    || 120;
  const [w, h]     = resolution.split('x').map(Number);
  const message    = opts.message     || 'Stream mulai dalam';
  const msgSize    = opts.messageFontSize || 36;

  // FFmpeg drawtext with countdown: eif = integer format, max(0, dur-t)
  const drawCountdown = [
    `drawtext=`,
    `fontsize=${fontSize}:`,
    `fontcolor=${fgColor}:`,
    `x=(w-tw)/2:y=(h-th)/2+40:`,
    `box=0:`,
    `text='%{eif\\:max(0\\,${durationSecs}-t)\\:d}'`,
  ].join('');

  const drawMessage = [
    `drawtext=`,
    `fontsize=${msgSize}:`,
    `fontcolor=${fgColor}@0.85:`,
    `x=(w-tw)/2:y=(h-th)/2-80:`,
    `text='${message.replace(/'/g, "\\'")}'`,
  ].join('');

  // Pulsing circle effect using geq (brightness oscillation)
  const vf = [
    `color=c=${bg}:size=${w}x${h}:rate=30`,
    `drawtext=${drawMessage.slice('drawtext='.length)}`,
    `drawtext=${drawCountdown.slice('drawtext='.length)}`,
  ].join(',');

  return [
    '-f', 'lavfi',
    '-i', `color=c=${bg}:size=${w}x${h}:rate=30`,
    '-f', 'lavfi',
    '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-vf', [drawMessage, drawCountdown].join(','),
    '-t', String(durationSecs),
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-b:v', '1500k',
    '-pix_fmt', 'yuv420p',
    '-g', '60',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ar', '44100',
    '-shortest',
    '-f', 'flv',
    rtmp,
  ];
}

/**
 * Build a simple static "Starting Soon" screen args.
 */
function buildStartingSoonArgs(rtmpUrl, streamKey, resolution = '1280x720', message = 'Starting Soon...', durationSecs = 60) {
  const [w, h] = resolution.split('x').map(Number);
  const rtmp = `${rtmpUrl}/${streamKey}`;

  return [
    '-f', 'lavfi', '-i', `color=c=black:size=${w}x${h}:rate=30`,
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-vf', `drawtext=text='${message.replace(/'/g, "\\'")}':fontcolor=white:fontsize=48:x=(w-tw)/2:y=(h-th)/2:box=1:boxcolor=black@0.3`,
    '-t', String(durationSecs),
    '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '1000k',
    '-pix_fmt', 'yuv420p', '-g', '60',
    '-c:a', 'aac', '-b:a', '64k', '-ar', '44100',
    '-shortest', '-f', 'flv', rtmp,
  ];
}

module.exports = { buildCountdownArgs, buildStartingSoonArgs };
