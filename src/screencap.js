/**
 * F19: Screen / Window Capture — Capture desktop atau window tertentu via FFmpeg gdigrab
 * Windows only (GDI grab + optional DirectShow audio).
 */
'use strict';

const { execFile, exec } = require('child_process');

/**
 * List open windows via PowerShell.
 * @returns {Promise<Array<{title: string, pid: number}>>}
 */
function listWindows() {
  return new Promise((resolve) => {
    // Get visible windows with titles via PowerShell
    const ps = `
      Add-Type @"
      using System;
      using System.Runtime.InteropServices;
      public class Win32 {
        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("user32.dll")]
        public static extern int GetWindowTextLength(IntPtr hWnd);
      }
"@
      Get-Process | Where-Object { $_.MainWindowTitle -ne "" } |
        Select-Object Id, MainWindowTitle |
        ConvertTo-Json
    `;

    exec(`powershell -NoProfile -NonInteractive -Command "${ps.replace(/"/g, '\\"')}"`,
      { timeout: 5000 },
      (err, stdout) => {
        if (err || !stdout.trim()) {
          // Fallback: tasklist
          exec('tasklist /FO CSV /NH', { timeout: 3000 }, (err2, out2) => {
            if (err2) return resolve([]);
            const wins = [];
            for (const line of out2.split('\n')) {
              const m = line.match(/"([^"]+)","(\d+)"/);
              if (m && m[1] !== 'System Idle Process' && m[1] !== 'System') {
                wins.push({ title: m[1].replace('.exe', ''), pid: parseInt(m[2]) });
              }
            }
            resolve(wins.slice(0, 30));
          });
          return;
        }

        try {
          let parsed = JSON.parse(stdout.trim());
          if (!Array.isArray(parsed)) parsed = [parsed];
          const wins = parsed.map(p => ({
            title: p.MainWindowTitle || p.mainWindowTitle || '',
            pid:   p.Id || p.id || 0,
          })).filter(w => w.title);
          resolve(wins);
        } catch {
          resolve([]);
        }
      }
    );
  });
}

/**
 * List screen sources via FFmpeg dshow (virtual screen device if available).
 * @param {string} ffmpegPath
 * @returns {Promise<string[]>} device names for screen capture
 */
function listScreenDevices(ffmpegPath = 'ffmpeg') {
  return new Promise((resolve) => {
    execFile(ffmpegPath, ['-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'],
      { timeout: 5000 },
      (err, stdout, stderr) => {
        const output = (stderr || stdout || '').toString();
        const devices = [];
        let inVideo = false;
        for (const line of output.split('\n')) {
          if (line.includes('DirectShow video devices')) { inVideo = true; continue; }
          if (line.includes('DirectShow audio devices')) { inVideo = false; break; }
          if (inVideo) {
            const m = line.match(/"([^"]+)"/);
            if (m) devices.push(m[1]);
          }
        }
        resolve([...new Set(devices)]);
      }
    );
  });
}

/**
 * Build FFmpeg args for screen/window capture.
 *
 * @param {Object} opts
 * @param {string}  opts.mode         - 'desktop' | 'window' | 'region'
 * @param {string}  [opts.windowTitle] - window title (for mode='window')
 * @param {number}  [opts.offsetX]    - region offset X (for mode='region')
 * @param {number}  [opts.offsetY]    - region offset Y (for mode='region')
 * @param {string}  [opts.regionSize] - e.g. '1280x720' (for mode='region')
 * @param {number}  [opts.framerate]  - FPS (default 30)
 * @param {string}  [opts.audioDevice] - DirectShow audio device for desktop audio
 * @param {boolean} [opts.captureAudio] - capture desktop audio (default true)
 * @param {string}  opts.rtmpUrl      - full RTMP URL
 * @param {string}  opts.resolution   - output resolution e.g. '1280x720'
 * @param {string}  opts.videoBitrate - e.g. '3000k'
 * @returns {string[]} full FFmpeg args array (no -i prefix, ready to spawn)
 */
function buildScreenCaptureArgs(opts = {}) {
  const {
    mode         = 'desktop',
    windowTitle  = '',
    offsetX      = 0,
    offsetY      = 0,
    regionSize   = '1920x1080',
    framerate    = 30,
    audioDevice  = '',
    captureAudio = true,
    rtmpUrl      = '',
    resolution   = '1280x720',
    videoBitrate = '3000k',
  } = opts;

  const videoInputArgs = [];

  if (mode === 'desktop') {
    videoInputArgs.push('-f', 'gdigrab', '-framerate', String(framerate), '-i', 'desktop');
  } else if (mode === 'window' && windowTitle) {
    videoInputArgs.push('-f', 'gdigrab', '-framerate', String(framerate), '-i', `title=${windowTitle}`);
  } else if (mode === 'region') {
    videoInputArgs.push(
      '-f', 'gdigrab',
      '-framerate', String(framerate),
      '-offset_x', String(offsetX),
      '-offset_y', String(offsetY),
      '-video_size', regionSize,
      '-i', 'desktop'
    );
  } else {
    // Fallback to desktop
    videoInputArgs.push('-f', 'gdigrab', '-framerate', String(framerate), '-i', 'desktop');
  }

  // Audio
  const audioInputArgs = [];
  let audioMap = '1:a';
  if (captureAudio && audioDevice) {
    audioInputArgs.push('-f', 'dshow', '-i', `audio=${audioDevice}`);
  } else if (captureAudio) {
    // Try stereo mix (Windows built-in desktop audio loopback)
    audioInputArgs.push('-f', 'dshow', '-i', 'audio=Stereo Mix');
  } else {
    // No audio — generate silent audio
    audioInputArgs.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo');
    audioMap = '1:a';
  }

  const vb = videoBitrate;
  return [
    ...videoInputArgs,
    ...audioInputArgs,
    '-vf', `scale=${resolution},setsar=1`,
    '-c:v', 'libx264', '-preset', 'veryfast',
    '-b:v', vb, '-maxrate', vb, '-bufsize', `${parseInt(vb) * 2}k`,
    '-pix_fmt', 'yuv420p', '-g', String(framerate * 2),
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100',
    '-map', '0:v', '-map', audioMap,
    '-f', 'flv', rtmpUrl,
  ];
}

module.exports = { listWindows, listScreenDevices, buildScreenCaptureArgs };
