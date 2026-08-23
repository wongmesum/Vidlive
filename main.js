/**
 * Tubelive v4.0 — Main Process
 * Integrates: Simulcast, Playlist, HealthMon, Overlay, Thumbgen, Countdown,
 *             History, BitrateMon, SysMonitor, Audio, YT API, Notifier,
 *             Webhooks, Templates, Updater, Hotkeys,
 *             + v4.0: Recorder, ScreenCap, BWTest
 *             + v4.1: i18n Multi-language Support
 */
'use strict';

// ── Global unhandled rejection / exception guards ──
process.on('unhandledRejection', (reason) => {
  console.error('[main] Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[main] Uncaught exception:', err);
});

const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path');
const fs   = require('fs');
const os   = require('os');
const { spawn, execFile } = require('child_process');

// ── Logger ──
const logger = require('./src/logger');
const log = logger.child({ module: 'main' });
// ── MessagePort IPC ──
const portChannel = require('./src/portchannel');
// ── i18n ──
const i18n = require('./src/i18n');

// ── src modules ──
const simulcast  = require('./src/simulcast');
const playlist   = require('./src/playlist');
const healthmon  = require('./src/healthmon');
const overlay    = require('./src/overlay');
const thumbgen   = require('./src/thumbgen');
const countdown  = require('./src/countdown');
const history    = require('./src/history');
const bitratemon = require('./src/bitratemon');
const sysmon     = require('./src/sysmon');
const audio      = require('./src/audio');
const ytapi      = require('./src/ytapi');
const notifier   = require('./src/notifier');
const webhook    = require('./src/webhook');
const TemplateManager = require('./src/templates');
const updater    = require('./src/updater');
const hotkeys    = require('./src/hotkeys');
// ── v4.0 modules ──
const recorder   = require('./src/recorder');
const screencap  = require('./src/screencap');
const bwtest     = require('./src/bwtest');
// ── v4.0 Tier 2 modules ──
const preview    = require('./src/preview');
const dataticker = require('./src/dataticker');
const clipsaver  = require('./src/clipsaver');
const scene      = require('./src/scene');
const relay      = require('./src/relay');
const ytchat     = require('./src/ytchat');
// ── v4.0 Tier 3 modules (new features) ──
const scheduler      = require('./src/scheduler');
const analytics      = require('./src/analytics');
const localapi       = require('./src/localapi');
const introfade      = require('./src/introfade');
const platformdetect = require('./src/platformdetect');
const desctemplate   = require('./src/desctemplate');
const overlayeditor  = require('./src/overlayeditor');
// ── v4.1 modules ──
const adaptivebitrate  = require('./src/adaptivebitrate');
const chatbot          = require('./src/chatbot');
const polloverlay      = require('./src/polloverlay');
const alertoverlay     = require('./src/alertoverlay');
const streamhealth     = require('./src/streamhealth');
const poststreamreport = require('./src/poststreamreport');
const multidash        = require('./src/multidash');
const remotecontrol    = require('./src/remotecontrol');
const plugins          = require('./src/plugins');
const cloudbackup      = require('./src/cloudbackup');
const autohighlight    = require('./src/autohighlight');
const multicamera      = require('./src/multicamera');
// ── Quality Presets ──
const QualityPresets   = require('./src/qualitypresets');
// ── Onboarding ──
const onboarding       = require('./src/onboarding');
// ── Recovery System ──
const recovery         = require('./src/recovery');
// ── Notifications System ──
const notifications    = require('./src/notifications');

let mainWindow;
let qualityPresets;
let templates;
const activeStreams = new Map();   // streamId -> { proc, cfg, startTime }
const countdownProcs = new Map(); // FIX BUG-09: track countdown procs separately for stopAllStreams
let userData;
let appData = { channels: [], schedules: [], settings: {}, webhooks: [], notifications: {} };
let dataFile;

// ─────────────────────────────────────────────
// App data
// ─────────────────────────────────────────────
function loadData() {
  try {
    if (fs.existsSync(dataFile)) return JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  } catch {}
  return { channels: [], schedules: [], settings: { ffmpegPath: 'ffmpeg' }, webhooks: [], notifications: {} };
}
function saveData(data) { fs.writeFileSync(dataFile, JSON.stringify(data, null, 2)); }

// ─────────────────────────────────────────────
// Window
// ─────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200, height: 740, minWidth: 960, minHeight: 620,
    frame: false, transparent: false, backgroundColor: '#0d1117',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
    show: false,
  });

  mainWindow.loadFile('index.html');
  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.on('close', (e) => {
    if (activeStreams.size > 0) {
      e.preventDefault();
      mainWindow.webContents.send('confirm-close', activeStreams.size);
    }
  });

  if (process.argv.includes('--dev')) mainWindow.webContents.openDevTools({ mode: 'detach' });
}

app.whenReady().then(async () => {
  // Initialize paths
  userData = app.getPath('userData');
  dataFile = path.join(userData, 'tubelive-data.json');
  
  // Initialize file logging now that app is ready
  logger.initFileLogger();
  
  log.info({ version: app.getVersion() }, 'Tubelive starting');
  appData = loadData();

  // Init modules
  templates = new TemplateManager(userData);
  qualityPresets = new QualityPresets();
  await history.init(userData);
  scene.init(userData);

  // ── i18n init ──
  const localesDir = path.join(__dirname, 'locales');
  await i18n.init(localesDir);
  // Load saved language preference
  if (appData?.settings?.language) {
    i18n.setLanguage(appData.settings.language);
  }

  // ── Onboarding init ──
  onboarding.initStorePath(userData);

  // ── Recovery init ──
  recovery.initPaths(userData);

  // ── v4.0 Tier 3 init ──
  analytics.init(history);
  desctemplate.init(userData);
  scheduler.init(
    userData,
    (cfg) => startStream(cfg),
    (streamId) => streamId ? stopStream(streamId) : stopAllStreams()
  );

  // F32: Scheduler events → renderer
  scheduler.on('triggered',    (d) => mainWindow?.webContents.send('scheduler-triggered',    d));
  scheduler.on('started',      (d) => mainWindow?.webContents.send('scheduler-started',      d));
  scheduler.on('auto-stopped', (d) => mainWindow?.webContents.send('scheduler-auto-stopped', d));
  scheduler.on('error',        (d) => mainWindow?.webContents.send('scheduler-error',        d));

  // F35: IntroFade events → renderer
  introfade.on('log',       (d) => mainWindow?.webContents.send('introfade-log',   d));
  introfade.on('ended',     (d) => mainWindow?.webContents.send('introfade-ended', d));
  introfade.on('error',     (d) => mainWindow?.webContents.send('introfade-error', d));
  introfade.on('intro-done',(d) => mainWindow?.webContents.send('intro-done',      d));

  // F34: Auto-start Local REST API if enabled in settings
  if (appData?.settings?.localApiEnabled) {
    localapi.setContext({
      getActiveStreams: () => Array.from(activeStreams.keys()),
      startStream,
      stopStream,
      stopAllStreams,
      history,
      analytics,
      sysmon,
      notifier,
      simulcast,
      scheduler,
      relay,
      ffmpegPath: () => getFFmpegBin(),
      getAppData: () => appData,
    });
    localapi.start(appData?.settings?.localApiPort || 7432);
  }

  // Load webhooks from saved data
  if (appData.webhooks) webhook.loadFromArray(appData.webhooks);

  createWindow();
  portChannel.init(mainWindow);

  // Init plugin system
  plugins.init(path.join(userData, 'plugins'), {
    on: (ev, cb) => plugins.on(ev, cb),
    emit: (ev, data) => plugins.emit(ev, data),
    getActiveStreams: () => Array.from(activeStreams.keys()),
    logger: logger.child({ module: 'plugin' }),
  });
  plugins.loadAll();

  sysmon.start(2000);
  updater.init(mainWindow, userData);
  notifications.init(mainWindow, userData);
  hotkeys.register(mainWindow, appData.settings?.hotkeys || {});

  // Forward sysmon samples to renderer
  sysmon.on('sample', (sample) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('system-stats', {
        cpu:           sample.cpu,
        memory:        `${sample.memUsedGB} GB`,
        memPercent:    sample.memPercent,
        activeStreams: activeStreams.size,
      });
    }
  });

  // Simulcast events → renderer
  simulcast.on('log', ({ streamId, channelName, line }) => {
    if (mainWindow) mainWindow.webContents.send('stream-log', { streamId, line });
    bitratemon.parseLine(streamId, line);
    healthmon.heartbeat(streamId);
  });
  simulcast.on('ended', ({ streamId, channelName, code }) => {
    log.info({ streamId, channelName, code }, 'stream ended');
    activeStreams.delete(streamId);
    if (mainWindow) mainWindow.webContents.send('stream-ended', { streamId, code });
  });
  simulcast.on('error', ({ streamId, error }) => {
    log.error({ streamId, error }, 'stream error');
    activeStreams.delete(streamId);
    if (mainWindow) mainWindow.webContents.send('stream-error', { streamId, error });
  });

  // Healthmon events
  healthmon.on('reconnecting', ({ streamId, attempt }) => {
    if (mainWindow) mainWindow.webContents.send('stream-reconnecting', { streamId, attempt });
    streamhealth.recordReconnect(streamId);
  });
  healthmon.on('reconnected', (data) => {
    if (mainWindow) mainWindow.webContents.send('stream-reconnected', data);
  });
  healthmon.on('failed', ({ streamId, reason }) => {
    if (mainWindow) mainWindow.webContents.send('stream-failed', { streamId, reason });
    activeStreams.delete(streamId);
  });

  // Hotkey events → renderer
  mainWindow.webContents.on('did-finish-load', () => {
    // nothing extra needed, hotkeys.js sends IPC directly
  });
});

app.on('window-all-closed', () => {
  stopAllStreams();
  sysmon.stop();
  hotkeys.unregisterAll();
  if (process.platform !== 'darwin') app.quit();
});

// ─────────────────────────────────────────────
// Window controls
// ─────────────────────────────────────────────
ipcMain.on('window-minimize', () => mainWindow.minimize());
ipcMain.on('window-maximize', () => mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize());
ipcMain.on('window-close',    () => mainWindow.close());
ipcMain.on('force-close',     () => { stopAllStreams(); app.exit(0); });

// ─────────────────────────────────────────────
// Data IPC
// ─────────────────────────────────────────────
ipcMain.handle('load-data',  ()     => { try { return loadData(); } catch(e) { log.error({ e }, 'load-data'); return {}; } });
ipcMain.handle('save-data',  (e, d) => { try { saveData(d); appData = d; return true; } catch(e) { log.error({ e }, 'save-data'); return false; } });
ipcMain.handle('get-user-data-path', () => userData);

// ─────────────────────────────────────────────
// i18n IPC
// ─────────────────────────────────────────────
ipcMain.handle('i18n-get-language', () => { try { return i18n.getLanguage(); } catch(e) { log.warn({ e }, 'i18n-get-language'); return 'id'; } });
ipcMain.handle('i18n-set-language', (e, lang) => {
  try {
    const success = i18n.setLanguage(lang);
    if (success) {
      if (!appData.settings) appData.settings = {};
      appData.settings.language = lang;
      saveData(appData);
    }
    return success;
  } catch(e) { log.warn({ e, lang }, 'i18n-set-language'); return false; }
});
ipcMain.handle('i18n-get-translations',         (e, lang) => { try { return lang ? i18n.getTranslationsForLanguage(lang) : i18n.getTranslations(); } catch(e) { log.warn({ e }, 'i18n-get-translations'); return {}; } });
ipcMain.handle('i18n-get-supported-languages',  ()        => { try { return i18n.getSupportedLanguages(); } catch(e) { log.warn({ e }, 'i18n-supported'); return []; } });
ipcMain.handle('i18n-translate',                (e, k, p) => { try { return i18n.t(k, p); } catch(e) { return k; } });

// ─────────────────────────────────────────────
// Onboarding IPC
// ─────────────────────────────────────────────
ipcMain.handle('onboarding:getStatus', () => {
  try {
    return onboarding.getStatus();
  } catch (error) {
    log.error({ error }, 'Failed to get onboarding status');
    return { completed: false, error: error.message };
  }
});

ipcMain.handle('onboarding:setStatus', (e, completed) => {
  try {
    onboarding.setCompleted(completed);
    return { success: true };
  } catch (error) {
    log.error({ error }, 'Failed to set onboarding status');
    return { success: false, error: error.message };
  }
});

ipcMain.handle('onboarding:resetStatus', () => {
  try {
    onboarding.reset();
    return { success: true };
  } catch (error) {
    log.error({ error }, 'Failed to reset onboarding status');
    return { success: false, error: error.message };
  }
});

ipcMain.handle('onboarding:getCurrentStep', () => {
  try {
    return onboarding.getCurrentStep();
  } catch (error) {
    log.error({ error }, 'Failed to get current step');
    return 0;
  }
});

ipcMain.handle('onboarding:setCurrentStep', (e, step) => {
  try {
    onboarding.setCurrentStep(step);
    return { success: true };
  } catch (error) {
    log.error({ error }, 'Failed to set current step');
    return { success: false, error: error.message };
  }
});

ipcMain.handle('onboarding:skip', () => {
  try {
    onboarding.setSkipped();
    return { success: true };
  } catch (error) {
    log.error({ error }, 'Failed to skip onboarding');
    return { success: false, error: error.message };
  }
});

ipcMain.handle('onboarding:getSteps', () => {
  try {
    return onboarding.getSteps();
  } catch (error) {
    log.error({ error }, 'Failed to get onboarding steps');
    return [];
  }
});

ipcMain.handle('onboarding:getQuickStartGuide', () => {
  try {
    return onboarding.getQuickStartGuide();
  } catch (error) {
    log.error({ error }, 'Failed to get quick start guide');
    return { sections: [] };
  }
});

ipcMain.handle('onboarding:markStepCompleted', (e, stepId) => {
  try {
    onboarding.markStepCompleted(stepId);
    return { success: true };
  } catch (error) {
    log.error({ error }, 'Failed to mark step completed');
    return { success: false, error: error.message };
  }
});

// ─────────────────────────────────────────────
// Logger IPC
// ─────────────────────────────────────────────
ipcMain.handle('logger-get-path', () => { try { return require('./src/logger').logDir; } catch(e) { return ''; } });
ipcMain.handle('logger-read', async (e, lines = 100) => {
  try {
    const logFile = path.join(require('./src/logger').logDir, 'tubelive.log');
    if (!fs.existsSync(logFile)) return [];
    const content = fs.readFileSync(logFile, 'utf8');
    return content.trim().split('\n').slice(-lines);
  } catch(e) { log.warn({ e }, 'logger-read'); return []; }
});

// ─────────────────────────────────────────────
// File dialogs
// ─────────────────────────────────────────────
ipcMain.handle('pick-file', async (e, filters) => {
  const r = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: filters || [{ name: 'Video', extensions: ['mp4','mkv','avi','mov','flv','ts','webm'] }],
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('pick-files', async (e, filters) => {
  const r = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: filters || [{ name: 'Video', extensions: ['mp4','mkv','avi','mov','flv','ts','webm'] }],
  });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('pick-image', async () => {
  const r = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Image', extensions: ['png','jpg','jpeg','webp'] }],
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('pick-ffmpeg', async () => {
  const r = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Executable', extensions: ['exe','*'] }],
    title: 'Select ffmpeg.exe',
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('save-file', async (e, defaultName, filters) => {
  const r = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName,
    filters: filters || [{ name: 'All Files', extensions: ['*'] }],
  });
  return r.canceled ? null : r.filePath;
});
ipcMain.handle('write-text-file', (e, filePath, content) => {
  try { fs.writeFileSync(filePath, content, 'utf8'); return true; }
  catch(err) { log.error({ err, filePath }, 'write-text-file failed'); throw err; }
});
ipcMain.handle('open-path',           (e, p)   => { try { shell.openPath(p); }           catch(e) { log.warn({ e }, 'open-path'); } });
ipcMain.handle('show-item-in-folder', (e, p)   => { try { shell.showItemInFolder(p); }   catch(e) { log.warn({ e }, 'show-in-folder'); } });
ipcMain.handle('open-external',       (e, url) => { try { shell.openExternal(url); }     catch(e) { log.warn({ e }, 'open-external'); } });

// ─────────────────────────────────────────────
// Stream management
// ─────────────────────────────────────────────
ipcMain.handle('start-stream',     (e, cfg) => startStream(cfg));
ipcMain.handle('stop-stream',      (e, id)  => { try { stopStream(id); } catch(e) { log.warn({ e, id }, 'stop-stream'); } return true; });
ipcMain.handle('stop-all-streams', ()       => { try { stopAllStreams(); } catch(e) { log.warn({ e }, 'stop-all-streams'); } return true; });
ipcMain.handle('get-active-streams', () => { try { return Array.from(activeStreams.keys()); } catch(e) { log.warn({ e }, 'get-active-streams'); return []; } });

function getFFmpegBin() {
  // User override from settings
  if (appData?.settings?.ffmpegPath && appData.settings.ffmpegPath !== 'ffmpeg') {
    return appData.settings.ffmpegPath;
  }
  // Bundled FFmpeg in extraResources
  const bundled = path.join(process.resourcesPath, 'ffmpeg', 'ffmpeg.exe');
  if (fs.existsSync(bundled)) return bundled;
  // Fallback to PATH
  return 'ffmpeg';
}

function buildFFmpegArgs(cfg) {
  const resMap = {
    '16:9': { '480p':'854x480','720p':'1280x720','1080p':'1920x1080','4K':'3840x2160' },
    '9:16': { '480p':'480x854','720p':'720x1280','1080p':'1080x1920','4K':'2160x3840' },
    '1:1':  { '480p':'480x480','720p':'720x720', '1080p':'1080x1080','4K':'2160x2160' },
    '4:3':  { '480p':'640x480','720p':'960x720', '1080p':'1440x1080','4K':'2880x2160' },
  };
  const bitrateMap = { '480p':'1500k','720p':'3000k','1080p':'6000k','4K':'15000k' };
  const res = (resMap[cfg.aspectRatio] || resMap['16:9'])[cfg.quality] || '1280x720';
  const vb  = bitrateMap[cfg.quality] || '3000k';
  const rtmp = `${cfg.rtmpUrl}/${cfg.streamKey}`;

  // ── Step 1: Video filter ──
  // Default simple vf (no watermark)
  let simpleVF = `scale=${res},setsar=1`;
  let wmExtraInputs  = [];   // e.g. ['-i', '/path/to/logo.png']
  let wmFilterComplex = null; // filter_complex string that ends with [vout]

  if (cfg.overlayOpts && Object.keys(cfg.overlayOpts).length > 0) {
    if (cfg.overlayOpts.watermarkPath) {
      // Watermark requires filter_complex with a second video input
      const built = overlay.buildFilterChain({ ...cfg.overlayOpts, resolution: res });
      if (built && typeof built === 'object' && built.isComplex) {
        wmExtraInputs   = built.extraInputs || [];
        wmFilterComplex = built.filterComplex; // e.g. "[0:v]scale=..[base];[1:v]...[logo];[base][logo]overlay=..[vout]"
      } else {
        simpleVF = (typeof built === 'string' && built) ? built : simpleVF;
      }
    } else {
      // No watermark — safe to use simple -vf
      simpleVF = overlay.buildSimpleVF({ ...cfg.overlayOpts, resolution: res }) || simpleVF;
    }
  }

  // ── Step 2: Audio args ──
  let audioExtraInputs = [];
  let audioFilter      = null;
  let audioMap         = '0:a';

  if (cfg.audioOpts) {
    const builtAudio = audio.buildAudioArgs(cfg.audioOpts);
    audioExtraInputs = builtAudio.extraInputs  || [];
    audioFilter      = builtAudio.filterComplex || null;
    audioMap         = builtAudio.audioMap      || '0:a';
  }

  // ── Step 3: Remap audio input indices if watermark is also present ──
  // Input order: 0=video, 1..N=watermark inputs, (N+1)..M=audio extra inputs
  // audio.js hardcodes [1:a] for the mic input — remap if watermark shifts it
  const wmInputCount = wmExtraInputs.filter(x => x === '-i').length;
  if (audioFilter && wmInputCount > 0) {
    const audioInputIdx = 1 + wmInputCount;
    audioFilter = audioFilter.replace(/\[1:a\]/g, `[${audioInputIdx}:a]`);
  }

  // ── Step 3.5: FIX BUG-01 — Rename audioFilter output pin to avoid collision with bgmFilter ──
  // audioFilter may output [aout]. bgmFilter also outputs [aout] and reads [0:a].
  // If both are active, we'd have duplicate [aout] and duplicate [0:a] in filter_complex → FFmpeg error.
  // Solution: rename audioFilter's output to [afpre] so bgmFilter can safely use [0:a] and produce [aout].
  if (audioFilter) {
    audioFilter = audioFilter.replace(/\[aout\]$/g, '[afpre]');
    audioMap    = audioMap === '[aout]' ? '[afpre]' : audioMap;
  }

  // ── Step 4: Decide between simple -vf or -filter_complex ──
  const needsFC = !!(wmFilterComplex || audioFilter);
  let filterArgs;
  let mapArgs;

  if (needsFC) {
    const fcParts = [];
    let videoOutPin = '0:v';

    if (wmFilterComplex) {
      fcParts.push(wmFilterComplex); // already ends with [vout]
      videoOutPin = '[vout]';
    } else {
      // Audio needs filter_complex but no watermark — wrap video vf inside FC
      fcParts.push(`[0:v]${simpleVF}[vout]`);
      videoOutPin = '[vout]';
    }

    if (audioFilter) {
      fcParts.push(audioFilter); // e.g. "[2:a]volume=1[afpre]" or "[0:a]vol..[fvol];..[afpre]"
    }

    filterArgs = ['-filter_complex', fcParts.join(';')];
    mapArgs    = ['-map', videoOutPin, '-map', audioMap];
  } else {
    filterArgs = ['-vf', simpleVF];
    mapArgs    = ['-map', '0:v', '-map', audioMap];
  }

  // ── Step 5: BGM (F20) ──
  // BGM adds another audio input AFTER all other extra inputs
  // baseInputCount = 1 (video) + wmInputCount + audioExtraInputCount
  let bgmExtraInputs = [];
  let bgmFilter      = null;
  let bgmAudioMap    = audioMap;

  if (cfg.bgmOpts && cfg.bgmOpts.bgmPath) {
    const totalExtraInputs = wmExtraInputs.filter(x => x === '-i').length
                           + audioExtraInputs.filter(x => x === '-i').length;
    const baseInputCount   = 1 + totalExtraInputs; // 0=video, then extras
    const builtBGM = audio.buildBGMArgs({ ...cfg.bgmOpts, baseInputCount });
    bgmExtraInputs = builtBGM.extraInputs || [];
    bgmFilter      = builtBGM.filterComplex || null;
    bgmAudioMap    = builtBGM.audioMap;

    // FIX BUG-01 cont.: If audioFilter already processed audio into [afpre],
    // bgmFilter must read [afpre] instead of [0:a] for the video-file audio track.
    if (bgmFilter && audioFilter) {
      bgmFilter = bgmFilter.replace(/\[0:a\]volume=[^[;]*/g, (match) => {
        // Replace the [0:a] volume segment with [afpre] passthrough (already volume-adjusted)
        return `[afpre]`;
      });
      // Rebuild bgmFilter: [afpre] is already vol-adjusted; just mix [afpre] + [bgmIdx:a] → [aout]
      const bgmIdx = baseInputCount;
      const bgmVol = cfg.bgmOpts.bgmVolume != null ? cfg.bgmOpts.bgmVolume : 0.3;
      bgmFilter = `[${bgmIdx}:a]volume=${bgmVol}[bgm];[afpre][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]`;
      bgmAudioMap = '[aout]';
    }
  }

  // Re-merge audio filter if BGM overrides it
  const finalAudioMap = bgmFilter ? bgmAudioMap : audioMap;

  // Rebuild filterArgs & mapArgs with BGM if present
  let finalFilterArgs = filterArgs;
  let finalMapArgs    = mapArgs;
  if (bgmFilter) {
    const needsFCWithBGM = !!(wmFilterComplex || audioFilter || bgmFilter);
    if (needsFCWithBGM) {
      const fcParts = [];
      let videoOutPin = '0:v';
      if (wmFilterComplex) {
        fcParts.push(wmFilterComplex);
        videoOutPin = '[vout]';
      } else {
        fcParts.push(`[0:v]${simpleVF}[vout]`);
        videoOutPin = '[vout]';
      }
      if (audioFilter) fcParts.push(audioFilter);
      if (bgmFilter)   fcParts.push(bgmFilter);
      finalFilterArgs = ['-filter_complex', fcParts.join(';')];
      finalMapArgs    = ['-map', videoOutPin, '-map', finalAudioMap];
    }
  }

  // ── Step 5.5: Ticker/Chat overlay (F28/F24) — append drawtext to video filter chain ──
  // FIX BUG-06: Use robust string manipulation instead of fragile end-of-string regex.
  // Ensure we always find the last [vout] label even if filter_complex has trailing content.
  const extraDrawtextFilters = [];

  if (cfg.tickerOpts && cfg.tickerOpts.enabled) {
    const tf = dataticker.getFFmpegFilter({
      position:   cfg.tickerOpts.position   || 'bottom',
      fontColor:  cfg.tickerOpts.fontColor  || 'yellow',
      fontSize:   cfg.tickerOpts.fontSize   || 20,
      bgOpacity:  cfg.tickerOpts.bgOpacity  || 0.5,
    });
    if (tf) extraDrawtextFilters.push(tf);
  }

  if (cfg.chatOpts && cfg.chatOpts.enabled) {
    const cf = ytchat.getFFmpegFilter({
      position:  cfg.chatOpts.position  || 'right',
      fontColor: cfg.chatOpts.fontColor || 'white',
      fontSize:  cfg.chatOpts.fontSize  || 16,
      bgOpacity: cfg.chatOpts.bgOpacity || 0.6,
    });
    if (cf) extraDrawtextFilters.push(cf);
  }

  // FIX BUG-06: Append drawtext filters robustly
  if (extraDrawtextFilters.length > 0) {
    const dtChain = extraDrawtextFilters.join(',');
    if (finalFilterArgs[0] === '-filter_complex') {
      let fc = finalFilterArgs[1];
      // Find last occurrence of [vout] in the filter_complex string (not just at end)
      const lastVoutIdx = fc.lastIndexOf('[vout]');
      if (lastVoutIdx !== -1) {
        // Replace last [vout] with [vpreticker], then chain drawtext → [vout]
        fc = fc.slice(0, lastVoutIdx) + `[vpreticker];[vpreticker]${dtChain}[vout]` + fc.slice(lastVoutIdx + '[vout]'.length);
      } else {
        // No [vout] found — this shouldn't happen, but safe fallback: append as separate chain
        fc = `${fc};[0:v]${dtChain}[vout]`;
      }
      finalFilterArgs = ['-filter_complex', fc];
    } else {
      // Simple -vf: just append
      finalFilterArgs = ['-vf', `${finalFilterArgs[1]},${dtChain}`];
    }
  }

  // ── Step 6: Output — tee (recording) or plain flv ──
  let outputArgs;
  if (cfg.recordOpts && cfg.recordOpts.recordPath) {
    const fmt = cfg.recordOpts.outputFormat || 'mp4';
    recorder.ensureDir(path.dirname(cfg.recordOpts.recordPath));
    const { teeArgs } = recorder.buildTeeArgs({
      rtmpUrl:      rtmp,
      outputPath:   cfg.recordOpts.recordPath,
      outputFormat: fmt,
    });
    outputArgs = teeArgs;
  } else {
    outputArgs = ['-f', 'flv', rtmp];
  }

  return [
    '-re',
    ...(cfg.loop ? ['-stream_loop', '-1'] : []),
    '-i', cfg.videoPath,
    ...wmExtraInputs,
    ...audioExtraInputs,
    ...bgmExtraInputs,
    ...finalFilterArgs,
    ...finalMapArgs,
    '-c:v', 'libx264', '-preset', 'veryfast',
    '-b:v', vb, '-maxrate', vb, '-bufsize', `${parseInt(vb)*2}k`,
    '-pix_fmt', 'yuv420p', '-g', '60',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100',
    ...outputArgs,
  ];
}

function startStream(cfg) {
  return new Promise((resolve) => {
    const streamId  = `stream_${Date.now()}`;
    const ffmpegBin = getFFmpegBin();
    const args      = buildFFmpegArgs(cfg);
    let proc;
    try { proc = spawn(ffmpegBin, args, { stdio: ['ignore','pipe','pipe'] }); }
    catch (err) { resolve({ success: false, error: err.message }); return; }

    activeStreams.set(streamId, { proc, cfg, startTime: Date.now() });
    bitratemon.startTracking(streamId);
    healthmon.watch(streamId, cfg, (c) => startStream(c));
    streamhealth.track(streamId);
    poststreamreport.track(streamId, cfg);
    multidash.register(streamId, cfg);

    // F26: Auto-start clip buffer when first stream goes live
    if (activeStreams.size === 1 && cfg.videoPath && fs.existsSync(cfg.videoPath)) {
      clipsaver.startBuffer({ videoPath: cfg.videoPath, ffmpegPath: getFFmpegBin() });
    }

    proc.stderr.on('data', (chunk) => {
      const line = chunk.toString();
      if (mainWindow) mainWindow.webContents.send('stream-log', { streamId, line });
      bitratemon.parseLine(streamId, line);
      healthmon.heartbeat(streamId);
    });

    proc.on('close', (code) => {
      // Capture startTime BEFORE deleting from activeStreams
      const endedAt   = Date.now();
      const entry     = activeStreams.get(streamId);
      const startTime = entry?.startTime || endedAt;

      activeStreams.delete(streamId);
      bitratemon.stopTracking(streamId);
      healthmon.stopWatch(streamId);
      streamhealth.untrack(streamId);
      poststreamreport.generate(streamId);
      multidash.unregister(streamId);
      // F26: Stop clip buffer when no more streams are active
      if (activeStreams.size === 0) clipsaver.stopBuffer();
      if (mainWindow) mainWindow.webContents.send('stream-ended', { streamId, code });
      _dispatchStreamEvent('stream.end', { streamId, cfg, code });
      history.insert({
        title:         cfg.title || '',
        channel_name:  cfg.channelName || '',
        rtmp_url:      cfg.rtmpUrl || '',
        quality:       cfg.quality || '',
        aspect_ratio:  cfg.aspectRatio || '',
        started_at:    startTime,
        ended_at:      endedAt,
        duration_secs: Math.floor((endedAt - startTime) / 1000),
        status:        code === 0 ? 'completed' : 'error',
      });
    });

    proc.on('error', (err) => {
      activeStreams.delete(streamId);
      if (mainWindow) mainWindow.webContents.send('stream-error', { streamId, error: err.message });
      _dispatchStreamEvent('stream.error', { streamId, error: err.message });
    });

    _dispatchStreamEvent('stream.start', { streamId, cfg });
    resolve({ success: true, streamId });
  });
}

function stopStream(id) {
  const entry = activeStreams.get(id);
  if (entry) { try { entry.proc.kill('SIGTERM'); } catch {} activeStreams.delete(id); }
  bitratemon.stopTracking(id);
  healthmon.stopWatch(id);
}

function stopAllStreams() {
  for (const [id] of activeStreams) stopStream(id);
  simulcast.stopAll();
  playlist.stopAll();
  // FIX BUG-09: also kill all countdown procs
  for (const [id, proc] of countdownProcs) {
    try { proc.kill('SIGTERM'); } catch {}
    countdownProcs.delete(id);
  }
}

// ─────────────────────────────────────────────
// Simulcast IPC (F1)
// ─────────────────────────────────────────────
ipcMain.handle('start-simulcast', async (e, channels, cfg) => {
  try { return await simulcast.startSimulcast(channels, { ...cfg, ffmpegPath: getFFmpegBin() }); }
  catch(err) { log.error({ err }, 'start-simulcast failed'); throw err; }
});
ipcMain.handle('stop-simulcast',  (e, id) => { try { return simulcast.stopSimulcast(id); } catch(e) { log.warn({ e, id }, 'stop-simulcast'); } });
ipcMain.handle('get-simulcasts',  ()     => { try { return simulcast.getActiveSimulcasts(); } catch(e) { log.warn({ e }, 'get-simulcasts'); return []; } });

// ─────────────────────────────────────────────
// Playlist IPC (F2)
// ─────────────────────────────────────────────
ipcMain.handle('playlist-create', (e, id, opts) => {
  try { playlist.create(id, { ...opts, ffmpegPath: getFFmpegBin() }); return id; }
  catch(err) { log.error({ err, id }, 'playlist-create failed'); throw err; }
});
ipcMain.handle('playlist-start',  (e, id) => { try { playlist.start(id); return true; } catch(err) { log.error({ err, id }, 'playlist-start failed'); throw err; } });
ipcMain.handle('playlist-stop',   (e, id) => { try { return playlist.stop(id); }        catch(err) { log.warn({ err, id }, 'playlist-stop'); } });
ipcMain.handle('playlist-status', (e, id) => { try { return playlist.getStatus(id); } catch(e) { log.warn({ e, id }, 'playlist-status'); return null; } });
ipcMain.handle('playlist-all',    ()      => { try { return playlist.getAll(); } catch(e) { log.warn({ e }, 'playlist-all'); return []; } });

// ─────────────────────────────────────────────
// Countdown IPC (F10)
// ─────────────────────────────────────────────
ipcMain.handle('start-countdown', (e, cfg) => {
  return new Promise((resolve) => {
    const { durationSecs, rtmpUrl, streamKey, resolution, opts } = cfg;
    const args = countdown.buildCountdownArgs(durationSecs, rtmpUrl, streamKey, resolution, opts);
    const streamId = `countdown_${Date.now()}`;
    let proc;
    try {
      proc = spawn(getFFmpegBin(), args, { stdio: ['ignore','pipe','pipe'] });
    } catch (err) {
      return resolve({ success: false, error: err.message });
    }
    // FIX BUG-09: track countdown proc so stopAllStreams() can kill it
    countdownProcs.set(streamId, proc);
    proc.stderr.on('data', chunk => mainWindow?.webContents.send('stream-log', { streamId, line: chunk.toString() }));
    proc.on('close', (code) => {
      countdownProcs.delete(streamId);
      mainWindow?.webContents.send('stream-ended', { streamId, code });
    });
    proc.on('error', (err) => {
      countdownProcs.delete(streamId);
      resolve({ success: false, error: err.message });
    });
    resolve({ success: true, streamId });
  });
});

// ─────────────────────────────────────────────
// Thumbnail Generator IPC (F9)
// ─────────────────────────────────────────────
ipcMain.handle('generate-thumbnail', async (e, videoPath, outputPath, seek, w, h) => {
  try { return await thumbgen.generateThumbnail(videoPath, outputPath, seek, w, h, getFFmpegBin()); }
  catch(err) { log.error({ err, videoPath }, 'generate-thumbnail failed'); throw err; }
});
ipcMain.handle('generate-thumbnails', async (e, videoPath, count, outputDir) => {
  try {
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    return await thumbgen.generateMultiple(videoPath, count, outputDir, 320, 180, getFFmpegBin());
  } catch(err) { log.error({ err, videoPath }, 'generate-thumbnails failed'); throw err; }
});

// ─────────────────────────────────────────────
// History IPC (F5)
// ─────────────────────────────────────────────
ipcMain.handle('history-get-all',   (e, limit, offset) => { try { return history.getAll(limit, offset); } catch(e) { log.warn({ e }, 'history-get-all'); return []; } });
ipcMain.handle('history-get-stats', ()                 => { try { return history.getStats(); }            catch(e) { log.warn({ e }, 'history-get-stats'); return {}; } });
ipcMain.handle('history-delete',    (e, id)            => { try { history.delete(id); return true; }      catch(e) { log.warn({ e, id }, 'history-delete'); return false; } });
ipcMain.handle('history-clear',     ()                 => { try { history.clearAll(); return true; }      catch(e) { log.warn({ e }, 'history-clear'); return false; } });
ipcMain.handle('history-export-csv', async (e, filePath) => {
  try {
    const csv = history.exportCSV();
    fs.writeFileSync(filePath, csv);
    return true;
  } catch(err) { log.error({ err, filePath }, 'history-export-csv failed'); throw err; }
});

// ─────────────────────────────────────────────
// Bitrate / Sysmon IPC (F6, F7)
// ─────────────────────────────────────────────
ipcMain.handle('bitrate-samples', (e, id, n) => { try { return bitratemon.getSamples(id, n); } catch(e) { log.warn({ e, id }, 'bitrate-samples'); return []; } });
ipcMain.handle('sysmon-samples',  (e, n)     => { try { return sysmon.getSamples(n); }        catch(e) { log.warn({ e }, 'sysmon-samples'); return []; } });
ipcMain.handle('sysmon-stats',    ()          => { try { return sysmon.getStats(); }           catch(e) { log.warn({ e }, 'sysmon-stats'); return {}; } });

// Forward bitrate samples to renderer (via MessagePort if available, fallback IPC)
bitratemon.on('sample', (sample) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    portChannel.send('bitrate', sample) ||
      mainWindow.webContents.send('bitrate-sample', sample);
  }
  // Feed adaptive bitrate controller
  adaptivebitrate.feed(sample);
  // Feed stream health dashboard
  streamhealth.feedSample(sample);
  // Feed post-stream report
  poststreamreport.feedBitrate(sample.streamId, sample.bitrate_kbps);
  // Feed multi-stream dashboard
  multidash.updateMetrics(sample.streamId, { bitrate: sample.bitrate_kbps, fps: sample.fps });
});

// F37: Forward bitrate alerts to renderer + trigger notifications
bitratemon.on('alert', ({ streamId, alerts, avgBitrate, avgFPS }) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('bitrate-alert', { streamId, alerts, avgBitrate, avgFPS });
  }
  const notifCfg = appData?.notifications || {};
  const msg = `⚠️ Bitrate Alert — Stream: ${streamId}\n${alerts.map(a => a.message).join('\n')}`;
  if (notifCfg.telegram?.token && notifCfg.telegram?.chatId) {
    notifier.sendTelegram(notifCfg.telegram.token, notifCfg.telegram.chatId, msg).catch(() => {});
  }
  if (notifCfg.discord?.webhookUrl) {
    notifier.sendDiscord(notifCfg.discord.webhookUrl, null, {
      title:       '⚠️ Tubelive — Bitrate Alert',
      description: msg,
      color:       0xf59e0b,
      timestamp:   new Date().toISOString(),
      footer:      { text: 'Tubelive v4.0 by PBMjayabaru' },
    }).catch(() => {});
  }
});

// ─────────────────────────────────────────────
// Audio IPC (F8)
// ─────────────────────────────────────────────
ipcMain.handle('list-audio-devices', async () => { try { return await audio.listAudioDevices(getFFmpegBin()); } catch(e) { log.warn({ e }, 'list-audio-devices'); return []; } });

// ─────────────────────────────────────────────
// YouTube API IPC (F11)
// ─────────────────────────────────────────────
ipcMain.handle('yt-oauth-start',      async (e, cId, cSec)              => { try { return await ytapi.startOAuthFlow(cId, cSec); }                                   catch(err) { log.error({ err }, 'yt-oauth-start'); throw err; } });
ipcMain.handle('yt-refresh-token',    async (e, rt, cId, cSec)          => { try { return await ytapi.refreshAccessToken(rt, cId, cSec); }                          catch(err) { log.error({ err }, 'yt-refresh-token'); throw err; } });
ipcMain.handle('yt-create-broadcast', async (e, token, cfg)             => { try { return await ytapi.createBroadcast(token, cfg); }                                 catch(err) { log.error({ err }, 'yt-create-broadcast'); throw err; } });
ipcMain.handle('yt-create-stream',    async (e, token, cfg)             => { try { return await ytapi.createStream(token, cfg); }                                    catch(err) { log.error({ err }, 'yt-create-stream'); throw err; } });
ipcMain.handle('yt-bind',             async (e, token, bId, sId)        => { try { return await ytapi.bindBroadcastToStream(token, bId, sId); }                     catch(err) { log.error({ err }, 'yt-bind'); throw err; } });
ipcMain.handle('yt-get-broadcasts',   async (e, token, status)          => { try { return await ytapi.getBroadcasts(token, status); }                                catch(err) { log.error({ err }, 'yt-get-broadcasts'); throw err; } });
ipcMain.handle('yt-transition',       async (e, token, id, status)      => { try { return await ytapi.transitionBroadcast(token, id, status); }                     catch(err) { log.error({ err }, 'yt-transition'); throw err; } });
ipcMain.handle('yt-set-thumbnail',    async (e, token, videoId, imgPath)=> { try { return await ytapi.setThumbnail(token, videoId, imgPath); }                      catch(err) { log.error({ err }, 'yt-set-thumbnail'); throw err; } });
ipcMain.handle('yt-load-tokens',      async (e, fp)                     => { try { return await ytapi.loadTokens(fp || path.join(userData, 'yt-tokens.json')); }    catch(err) { log.warn({ err }, 'yt-load-tokens'); return null; } });
ipcMain.handle('yt-save-tokens',      async (e, tokens)                 => { try { ytapi.saveTokens(tokens, path.join(userData, 'yt-tokens.json')); return true; }  catch(err) { log.error({ err }, 'yt-save-tokens'); return false; } });
ipcMain.handle('yt-clear-tokens', () => {
  const fp = path.join(userData, 'yt-tokens.json');
  try { fs.unlinkSync(fp); } catch {}
  return true;
});

// ── F31: Viewer Count ──
ipcMain.handle('yt-get-viewers',          async (e, token, videoId) => { try { return await ytapi.getViewerCount(token, videoId); }          catch(err) { log.warn({ err }, 'yt-get-viewers'); return { viewers: 0 }; } });
ipcMain.handle('yt-get-active-broadcast', async (e, token)          => { try { return await ytapi.getActiveBroadcastVideoId(token); }        catch(err) { log.warn({ err }, 'yt-get-active-broadcast'); return null; } });

// ─────────────────────────────────────────────
// Preview IPC (F23)
// ─────────────────────────────────────────────
ipcMain.handle('start-preview', async (e, opts) => { try { return await preview.start({ ...opts, ffmpegPath: getFFmpegBin() }); } catch(err) { log.error({ err }, 'start-preview'); throw err; } });
ipcMain.handle('stop-preview',  ()          => { try { preview.stop(); return true; }    catch(e) { log.warn({ e }, 'stop-preview'); return false; } });
ipcMain.handle('preview-status',()          => { try { return preview.getStatus(); }     catch(e) { log.warn({ e }, 'preview-status'); return {}; } });

// ─────────────────────────────────────────────
// Data Ticker IPC (F28)
// ─────────────────────────────────────────────
ipcMain.handle('ticker-start',      async (e, cfg)   => { try { return await dataticker.start(cfg); }              catch(err) { log.error({ err }, 'ticker-start'); throw err; } });
ipcMain.handle('ticker-stop',       ()                => { try { dataticker.stop(); return true; }                  catch(e)   { log.warn({ e }, 'ticker-stop'); return false; } });
ipcMain.handle('ticker-status',     ()                => { try { return dataticker.getStatus(); }                   catch(e)   { log.warn({ e }, 'ticker-status'); return {}; } });
ipcMain.handle('ticker-get-filter', (e, style)        => { try { return dataticker.getFFmpegFilter(style); }        catch(e)   { log.warn({ e }, 'ticker-get-filter'); return ''; } });

// ─────────────────────────────────────────────
// Clip Saver IPC (F26)
// ─────────────────────────────────────────────
ipcMain.handle('clip-start-buffer', async (e, opts) => { try { return await clipsaver.startBuffer({ ...opts, ffmpegPath: getFFmpegBin() }); } catch(err) { log.warn({ err }, 'clip-start-buffer'); return false; } });
ipcMain.handle('clip-stop-buffer',  ()          => { try { clipsaver.stopBuffer(); return true; } catch(e) { log.warn({ e }, 'clip-stop-buffer'); return false; } });
ipcMain.handle('clip-save',         async (e, opts) => {
  try {
    let outputPath = opts.outputPath;
    if (!outputPath) {
      const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const clipsDir = path.join(app.getPath('videos'), 'Tubelive', 'Clips');
      if (!fs.existsSync(clipsDir)) fs.mkdirSync(clipsDir, { recursive: true });
      outputPath = path.join(clipsDir, `clip-${ts}.mp4`);
    }
    return await clipsaver.saveClip({ ...opts, outputPath, ffmpegPath: getFFmpegBin() });
  } catch(err) { log.error({ err }, 'clip-save'); throw err; }
});
ipcMain.handle('clip-status',       ()          => { try { return clipsaver.getStatus(); } catch(e) { log.warn({ e }, 'clip-status'); return {}; } });
ipcMain.handle('clip-pick-dir',     async ()    => {
  const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'], title: 'Select Clips Folder' });
  return r.canceled ? null : r.filePaths[0];
});

// ─────────────────────────────────────────────
// Scene Switcher IPC (F21)
// ─────────────────────────────────────────────
ipcMain.handle('scene-list',   ()        => { try { return scene.listScenes(); }     catch(e) { log.warn({ e }, 'scene-list'); return []; } });
ipcMain.handle('scene-save',   (e, s)    => { try { return scene.saveScene(s); }     catch(err) { log.error({ err }, 'scene-save'); throw err; } });
ipcMain.handle('scene-delete', (e, id)   => { try { return scene.deleteScene(id); }  catch(err) { log.error({ err }, 'scene-delete'); throw err; } });
ipcMain.handle('scene-load',   (e, id)   => { try { return scene.getScene(id); }     catch(e) { log.warn({ e, id }, 'scene-load'); return null; } });
ipcMain.handle('scene-switch', async (e, id, channelInfo) => {
  try {
    stopAllStreams();
    await new Promise(r => setTimeout(r, 400));
    const cfg = scene.buildStreamCfg(id, channelInfo);
    return startStream(cfg);
  } catch(err) { log.error({ err, id }, 'scene-switch'); throw err; }
});

// ─────────────────────────────────────────────
// RTMP Relay IPC (F27)
// ─────────────────────────────────────────────
relay.on('log',     ({ line })   => mainWindow?.webContents.send('relay-log', { line }));
relay.on('stopped', ({ code })   => mainWindow?.webContents.send('relay-stopped', { code }));
relay.on('error',   ({ error })  => mainWindow?.webContents.send('relay-error', { error }));

ipcMain.handle('relay-start',  async (e, opts) => { try { return await relay.start({ ...opts, ffmpegPath: getFFmpegBin() }); } catch(err) { log.error({ err }, 'relay-start'); throw err; } });
ipcMain.handle('relay-stop',   ()               => { try { relay.stop(); return true; }   catch(e) { log.warn({ e }, 'relay-stop'); return false; } });
ipcMain.handle('relay-status', ()               => { try { return relay.getStatus(); }    catch(e) { log.warn({ e }, 'relay-status'); return {}; } });

// ─────────────────────────────────────────────
// YouTube Chat Overlay IPC (F24)
// ─────────────────────────────────────────────
ipcMain.handle('chat-overlay-start',  async (e, opts) => { try { return await ytchat.start(opts); }       catch(err) { log.error({ err }, 'chat-overlay-start'); throw err; } });
ipcMain.handle('chat-overlay-stop',   ()               => { try { ytchat.stop(); return true; }            catch(e) { log.warn({ e }, 'chat-overlay-stop'); return false; } });
ipcMain.handle('chat-overlay-status', ()               => { try { return ytchat.getStatus(); }             catch(e) { log.warn({ e }, 'chat-overlay-status'); return {}; } });
ipcMain.handle('chat-get-filter',     (e, style)       => { try { return ytchat.getFFmpegFilter(style); }  catch(e) { log.warn({ e }, 'chat-get-filter'); return ''; } });

// ─────────────────────────────────────────────
// Subtitle pick (F25)
// ─────────────────────────────────────────────
ipcMain.handle('pick-subtitle', async () => {
  const r = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Subtitle', extensions: ['srt', 'ass', 'vtt'] }],
    title: 'Select Subtitle File',
  });
  return r.canceled ? null : r.filePaths[0];
});

// ─────────────────────────────────────────────
// Notifications IPC (F12)
// ─────────────────────────────────────────────
ipcMain.handle('notify-telegram', async (e, token, chatId, msg) => { try { return await notifier.sendTelegram(token, chatId, msg); } catch(err) { log.warn({ err }, 'notify-telegram'); throw err; } });
ipcMain.handle('notify-discord',  async (e, url, msg, embed)    => { try { return await notifier.sendDiscord(url, msg, embed); }    catch(err) { log.warn({ err }, 'notify-discord'); throw err; } });
ipcMain.handle('test-telegram',   async (e, token, chatId)      => { try { return await notifier.testTelegram(token, chatId); }     catch(err) { log.warn({ err }, 'test-telegram'); throw err; } });
ipcMain.handle('test-discord',    async (e, url)                => { try { return await notifier.testDiscord(url); }               catch(err) { log.warn({ err }, 'test-discord'); throw err; } });

// ─────────────────────────────────────────────
// Webhook IPC (F13)
// ─────────────────────────────────────────────
ipcMain.handle('webhook-add',      (e, id, url, events, secret) => { try { return webhook.addEndpoint(id, url, events, secret); }  catch(err) { log.error({ err }, 'webhook-add'); throw err; } });
ipcMain.handle('webhook-remove',   (e, id)                      => { try { webhook.removeEndpoint(id); return true; }              catch(e)   { log.warn({ e, id }, 'webhook-remove'); return false; } });
ipcMain.handle('webhook-list',     ()                           => { try { return webhook.getEndpoints(); }                        catch(e)   { log.warn({ e }, 'webhook-list'); return []; } });
ipcMain.handle('webhook-test',     async (e, id)                => { try { return await webhook.testEndpoint(id); }               catch(err) { log.warn({ err, id }, 'webhook-test'); return { success: false, error: err.message }; } });
ipcMain.handle('webhook-update',   (e, id, changes)             => { try { return webhook.updateEndpoint(id, changes); }          catch(err) { log.error({ err }, 'webhook-update'); throw err; } });
ipcMain.handle('webhook-save-all', (e, arr) => {
  try {
    for (const ep of arr) webhook.addEndpoint(ep.id, ep.url, ep.events, ep.secret || '');
    appData.webhooks = webhook.toArray();
    saveData(appData);
    return true;
  } catch(err) { log.error({ err }, 'webhook-save-all'); return false; }
});

// ─────────────────────────────────────────────
// Templates IPC (F14)
// ─────────────────────────────────────────────
ipcMain.handle('template-save',   (e, tpl)         => { try { return templates.save(tpl); }              catch(err) { log.error({ err }, 'template-save'); throw err; } });
ipcMain.handle('template-load',   (e, id)          => { try { return templates.load(id); }               catch(e)   { log.warn({ e, id }, 'template-load'); return null; } });
ipcMain.handle('template-list',   ()               => { try { return templates.list(); }                 catch(e)   { log.warn({ e }, 'template-list'); return []; } });
ipcMain.handle('template-delete', (e, id)          => { try { return templates.delete(id); }             catch(err) { log.error({ err }, 'template-delete'); throw err; } });
ipcMain.handle('template-update', (e, id, changes) => { try { return templates.update(id, changes); }   catch(err) { log.error({ err }, 'template-update'); throw err; } });
ipcMain.handle('template-export', (e, id)          => { try { return templates.export(id); }             catch(e)   { log.warn({ e, id }, 'template-export'); return null; } });
ipcMain.handle('template-import', async (e, json) => {
  try {
    return templates.import(json);
  } catch (error) {
    log.error({ error }, 'Handler failed: template-import');
    throw error;
  }
});
ipcMain.handle('template-dup', async (e, id) => {
  try {
    return templates.duplicate(id);
  } catch (error) {
    log.error({ error, id }, 'Handler failed: template-dup');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Updater IPC (F15 - Enhanced)
// ─────────────────────────────────────────────
ipcMain.handle('updater:checkForUpdates', async () => {
  try {
    return await updater.checkForUpdates(false);
  } catch (error) {
    log.error({ error }, 'Handler failed: updater:checkForUpdates');
    throw error;
  }
});

ipcMain.handle('updater:getUpdateInfo', async () => {
  try {
    return updater.getUpdateInfo();
  } catch (error) {
    log.error({ error }, 'Handler failed: updater:getUpdateInfo');
    throw error;
  }
});

ipcMain.handle('updater:downloadUpdate', async () => {
  try {
    return await updater.downloadUpdate();
  } catch (error) {
    log.error({ error }, 'Handler failed: updater:downloadUpdate');
    throw error;
  }
});

ipcMain.handle('updater:installUpdate', async () => {
  try {
    updater.installUpdate();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: updater:installUpdate');
    throw error;
  }
});

ipcMain.handle('updater:dismissUpdate', async () => {
  try {
    updater.dismissUpdate();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: updater:dismissUpdate');
    throw error;
  }
});

ipcMain.handle('updater:getChangelog', async (e, version) => {
  try {
    return await updater.getChangelog(version);
  } catch (error) {
    log.error({ error, version }, 'Handler failed: updater:getChangelog');
    throw error;
  }
});

ipcMain.handle('updater:getAllReleases', async () => {
  try {
    return await updater.getAllReleases();
  } catch (error) {
    log.error({ error }, 'Handler failed: updater:getAllReleases');
    throw error;
  }
});

ipcMain.handle('updater:getAutoUpdateSetting', async () => {
  try {
    return updater.getAutoUpdateSetting();
  } catch (error) {
    log.error({ error }, 'Handler failed: updater:getAutoUpdateSetting');
    throw error;
  }
});

ipcMain.handle('updater:setAutoUpdateSetting', async (e, enabled) => {
  try {
    return updater.setAutoUpdateSetting(enabled);
  } catch (error) {
    log.error({ error, enabled }, 'Handler failed: updater:setAutoUpdateSetting');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Notifications IPC (New)
// ─────────────────────────────────────────────
ipcMain.handle('notifications:show', async (e, type, title, message, options) => {
  try {
    return notifications.show(type, title, message, options);
  } catch (error) {
    log.error({ error, type, title }, 'Handler failed: notifications:show');
    throw error;
  }
});

ipcMain.handle('notifications:showSystem', async (e, title, body, options) => {
  try {
    return notifications.showSystem(title, body, options);
  } catch (error) {
    log.error({ error, title }, 'Handler failed: notifications:showSystem');
    throw error;
  }
});

ipcMain.handle('notifications:getAll', async (e, filter) => {
  try {
    return notifications.getAll(filter);
  } catch (error) {
    log.error({ error }, 'Handler failed: notifications:getAll');
    throw error;
  }
});

ipcMain.handle('notifications:markAsRead', async (e, id) => {
  try {
    return notifications.markAsRead(id);
  } catch (error) {
    log.error({ error, id }, 'Handler failed: notifications:markAsRead');
    throw error;
  }
});

ipcMain.handle('notifications:clearAll', async () => {
  try {
    return notifications.clearAll();
  } catch (error) {
    log.error({ error }, 'Handler failed: notifications:clearAll');
    throw error;
  }
});

ipcMain.handle('notifications:getSettings', async () => {
  try {
    return notifications.getSettings();
  } catch (error) {
    log.error({ error }, 'Handler failed: notifications:getSettings');
    throw error;
  }
});

ipcMain.handle('notifications:updateSettings', async (e, settings) => {
  try {
    return notifications.updateSettings(settings);
  } catch (error) {
    log.error({ error }, 'Handler failed: notifications:updateSettings');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Hotkeys IPC (F17)
// ─────────────────────────────────────────────
ipcMain.handle('hotkeys-get', async () => {
  try {
    return hotkeys.getHotkeys();
  } catch (error) {
    log.error({ error }, 'Handler failed: hotkeys-get');
    throw error;
  }
});
ipcMain.handle('hotkeys-update', async (e, action, combo) => {
  try {
    return hotkeys.updateHotkey(action, combo, mainWindow);
  } catch (error) {
    log.error({ error, action, combo }, 'Handler failed: hotkeys-update');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Overlay builder IPC
// ─────────────────────────────────────────────
ipcMain.handle('build-overlay-vf', async (e, opts) => {
  try {
    return overlay.buildSimpleVF(opts);
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: build-overlay-vf');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Recording IPC (F18)
// ─────────────────────────────────────────────
ipcMain.handle('get-default-recording-dir', async () => {
  try {
    const dir = path.join(app.getPath('videos'), 'Tubelive');
    recorder.ensureDir(dir);
    return dir;
  } catch (error) {
    log.error({ error }, 'Handler failed: get-default-recording-dir');
    throw error;
  }
});
ipcMain.handle('pick-recording-dir', async () => {
  try {
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'], title: 'Pilih folder rekaman' });
    return r.canceled ? null : r.filePaths[0];
  } catch (error) {
    log.error({ error }, 'Handler failed: pick-recording-dir');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Screen Capture IPC (F19)
// ─────────────────────────────────────────────
ipcMain.handle('list-windows', async () => {
  try {
    return screencap.listWindows();
  } catch (error) {
    log.error({ error }, 'Handler failed: list-windows');
    throw error;
  }
});
ipcMain.handle('list-screen-devices', async () => {
  try {
    return await screencap.listScreenDevices(getFFmpegBin());
  } catch (error) {
    log.error({ error }, 'Handler failed: list-screen-devices');
    throw error;
  }
});
ipcMain.handle('start-screen-capture', (e, cfg) => {
  return new Promise((resolve) => {
    const args = screencap.buildScreenCaptureArgs({ ...cfg, ffmpegPath: getFFmpegBin() });
    const streamId = `screen_${Date.now()}`;
    let proc;
    try {
      proc = spawn(getFFmpegBin(), args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      return resolve({ success: false, error: err.message });
    }
    activeStreams.set(streamId, { proc, cfg, startTime: Date.now() });
    bitratemon.startTracking(streamId);
    healthmon.watch(streamId, cfg, () => {});

    proc.stderr.on('data', chunk => {
      const line = chunk.toString();
      if (mainWindow) mainWindow.webContents.send('stream-log', { streamId, line });
      bitratemon.parseLine(streamId, line);
      healthmon.heartbeat(streamId);
    });
    proc.on('close', code => {
      activeStreams.delete(streamId);
      bitratemon.stopTracking(streamId);
      healthmon.stopWatch(streamId);
      if (mainWindow) mainWindow.webContents.send('stream-ended', { streamId, code });
    });
    proc.on('error', err => {
      activeStreams.delete(streamId);
      if (mainWindow) mainWindow.webContents.send('stream-error', { streamId, error: err.message });
    });
    resolve({ success: true, streamId });
  });
});

// ─────────────────────────────────────────────
// Bandwidth Test IPC (F29)
// ─────────────────────────────────────────────
ipcMain.handle('bandwidth-test', async (e, quality) => {
  try {
    return await bwtest.runEncodeTest({ quality, ffmpegPath: getFFmpegBin(), durationSecs: 8 });
  } catch (error) {
    log.error({ error, quality }, 'Handler failed: bandwidth-test');
    throw error;
  }
});
ipcMain.handle('check-ffmpeg', async () => {
  try {
    return await bwtest.checkFFmpeg(getFFmpegBin());
  } catch (error) {
    log.error({ error }, 'Handler failed: check-ffmpeg');
    throw error;
  }
});
// ─────────────────────────────────────────────
// Stream Health Dashboard IPC (F3 - v4.1)
// ─────────────────────────────────────────────
ipcMain.handle('health-get-metrics', async (e, streamId) => {
  try {
    return streamhealth.getMetrics(streamId);
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: health-get-metrics');
    throw error;
  }
});

ipcMain.handle('health-get-history', async (e, streamId, duration) => {
  try {
    return streamhealth.getHistory(streamId, duration);
  } catch (error) {
    log.error({ error, streamId, duration }, 'Handler failed: health-get-history');
    throw error;
  }
});

ipcMain.handle('health-get-score', async (e, streamId) => {
  try {
    return streamhealth.getHealthScore(streamId);
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: health-get-score');
    throw error;
  }
});

ipcMain.handle('health-get-alerts', async (e, streamId) => {
  try {
    return streamhealth.getAlerts(streamId);
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: health-get-alerts');
    throw error;
  }
});

ipcMain.handle('health-set-thresholds', async (e, thresholds) => {
  try {
    return streamhealth.setThresholds(thresholds);
  } catch (error) {
    log.error({ error, thresholds }, 'Handler failed: health-set-thresholds');
    throw error;
  }
});

ipcMain.handle('health-export-report', async (e, streamId, format) => {
  try {
    return streamhealth.exportReport(streamId, format);
  } catch (error) {
    log.error({ error, streamId, format }, 'Handler failed: health-export-report');
    throw error;
  }
});

ipcMain.handle('health-get-all-streams', async () => {
  try {
    return streamhealth.getAllStreams();
  } catch (error) {
    log.error({ error }, 'Handler failed: health-get-all-streams');
    throw error;
  }
});

ipcMain.handle('health-start-monitoring', async (e, streamId, config) => {
  try {
    return streamhealth.startMonitoring(streamId, config);
  } catch (error) {
    log.error({ error, streamId, config }, 'Handler failed: health-start-monitoring');
    throw error;
  }
});

ipcMain.handle('health-stop-monitoring', async (e, streamId) => {
  try {
    return streamhealth.stopMonitoring(streamId);
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: health-stop-monitoring');
    throw error;
  }
});

// ─────────────────────────────────────────────
// F32: Scheduler IPC
// ─────────────────────────────────────────────
ipcMain.handle('scheduler-save', async (e, entry) => {
  try {
    return scheduler.save(entry);
  } catch (error) {
    log.error({ error, entry }, 'Handler failed: scheduler-save');
    throw error;
  }
});
ipcMain.handle('scheduler-list', async () => {
  try {
    return scheduler.list();
  } catch (error) {
    log.error({ error }, 'Handler failed: scheduler-list');
    throw error;
  }
});
ipcMain.handle('scheduler-get', async (e, id) => {
  try {
    return scheduler.get(id);
  } catch (error) {
    log.error({ error, id }, 'Handler failed: scheduler-get');
    throw error;
  }
});
ipcMain.handle('scheduler-delete', async (e, id) => {
  try {
    scheduler.delete(id);
    return true;
  } catch (error) {
    log.error({ error, id }, 'Handler failed: scheduler-delete');
    throw error;
  }
});
ipcMain.handle('scheduler-toggle', async (e, id, en) => {
  try {
    return scheduler.toggle(id, en);
  } catch (error) {
    log.error({ error, id, enabled: en }, 'Handler failed: scheduler-toggle');
    throw error;
  }
});

// ─────────────────────────────────────────────
// F33: Analytics IPC
// ─────────────────────────────────────────────
ipcMain.handle('analytics-report', async (e, opts) => {
  try {
    return await analytics.getReport(opts);
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: analytics-report');
    throw error;
  }
});
ipcMain.handle('analytics-quick-stats', async () => {
  try {
    return await analytics.getQuickStats();
  } catch (error) {
    log.error({ error }, 'Handler failed: analytics-quick-stats');
    throw error;
  }
});

// ─────────────────────────────────────────────
// F34: Local REST API IPC
// ─────────────────────────────────────────────
ipcMain.handle('localapi-start', async (e, port) => {
  try {
    localapi.setContext({
      getActiveStreams: () => Array.from(activeStreams.keys()),
      startStream,
      stopStream,
      stopAllStreams,
      history,
      analytics,
      sysmon,
      notifier,
      simulcast,
      scheduler,
      relay,
      ffmpegPath: () => getFFmpegBin(),
      getAppData: () => appData,
    });
    return await localapi.start(port || 7432);
  } catch (error) {
    log.error({ error, port }, 'Handler failed: localapi-start');
    throw error;
  }
});
ipcMain.handle('localapi-stop', async () => {
  try {
    localapi.stop();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: localapi-stop');
    throw error;
  }
});
ipcMain.handle('localapi-status', async () => {
  try {
    return localapi.getStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: localapi-status');
    throw error;
  }
});

// ─────────────────────────────────────────────
// F35: Intro/Outro IPC
// ─────────────────────────────────────────────
ipcMain.handle('introfade-start-with-intro', async (e, opts) => {
  try {
    return await introfade.startWithIntro({ ...opts, ffmpegPath: getFFmpegBin() });
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: introfade-start-with-intro');
    throw error;
  }
});
ipcMain.handle('introfade-play-outro', async (e, opts) => {
  try {
    return await introfade.playOutro({ ...opts, ffmpegPath: getFFmpegBin() });
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: introfade-play-outro');
    throw error;
  }
});
ipcMain.handle('introfade-stop', async () => {
  try {
    introfade.stop();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: introfade-stop');
    throw error;
  }
});
ipcMain.handle('introfade-status', async () => {
  try {
    return introfade.getStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: introfade-status');
    throw error;
  }
});

// ─────────────────────────────────────────────
// F36: Platform Auto-Detect IPC
// ─────────────────────────────────────────────
ipcMain.handle('platform-detect', async (e, rtmpUrl) => {
  try {
    return platformdetect.detect(rtmpUrl);
  } catch (error) {
    log.error({ error, rtmpUrl }, 'Handler failed: platform-detect');
    throw error;
  }
});
ipcMain.handle('platform-profiles', async () => {
  try {
    return platformdetect.getAllProfiles();
  } catch (error) {
    log.error({ error }, 'Handler failed: platform-profiles');
    throw error;
  }
});
ipcMain.handle('platform-get-profile', async (e, platform) => {
  try {
    return platformdetect.getProfile(platform);
  } catch (error) {
    log.error({ error, platform }, 'Handler failed: platform-get-profile');
    throw error;
  }
});
ipcMain.handle('platform-apply', async (e, cfg, platform) => {
  try {
    return platformdetect.applyProfile(cfg, platform);
  } catch (error) {
    log.error({ error, cfg, platform }, 'Handler failed: platform-apply');
    throw error;
  }
});

// ─────────────────────────────────────────────
// F37: Bitrate Alert Config IPC
// ─────────────────────────────────────────────
ipcMain.handle('bitrate-alert-set', async (e, streamId, opts) => {
  try {
    bitratemon.setAlertConfig(streamId, opts);
    return true;
  } catch (error) {
    log.error({ error, streamId, opts }, 'Handler failed: bitrate-alert-set');
    throw error;
  }
});
ipcMain.handle('bitrate-alert-clear', async (e, streamId) => {
  try {
    bitratemon.clearAlertConfig(streamId);
    return true;
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: bitrate-alert-clear');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Adaptive Bitrate IPC
// ─────────────────────────────────────────────
ipcMain.handle('abr-enable', async (e, streamId, opts) => {
  try {
    adaptivebitrate.enable(streamId, opts);
    return true;
  } catch (error) {
    log.error({ error, streamId, opts }, 'Handler failed: abr-enable');
    throw error;
  }
});
ipcMain.handle('abr-disable', async (e, streamId) => {
  try {
    adaptivebitrate.disable(streamId);
    return true;
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: abr-disable');
    throw error;
  }
});
ipcMain.handle('abr-status', async (e, streamId) => {
  try {
    return adaptivebitrate.getStatus(streamId);
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: abr-status');
    throw error;
  }
});

// Forward ABR adjustments to renderer
adaptivebitrate.on('adjust', (data) => {
  log.info(data, 'adaptive bitrate adjustment');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('abr-adjust', data);
  }
});

// ─────────────────────────────────────────────
// Chat Bot IPC
// ─────────────────────────────────────────────
ipcMain.handle('chatbot-start', async (e, opts) => {
  try {
    return await chatbot.start(opts);
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: chatbot-start');
    throw error;
  }
});
ipcMain.handle('chatbot-stop', async () => {
  try {
    chatbot.stop();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: chatbot-stop');
    throw error;
  }
});
ipcMain.handle('chatbot-status', async () => {
  try {
    return chatbot.getStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: chatbot-status');
    throw error;
  }
});
ipcMain.handle('chatbot-set-rules', async (e, rules) => {
  try {
    chatbot.setRules(rules);
    return true;
  } catch (error) {
    log.error({ error, rules }, 'Handler failed: chatbot-set-rules');
    throw error;
  }
});
ipcMain.handle('chatbot-get-rules', async () => {
  try {
    return chatbot.getRules();
  } catch (error) {
    log.error({ error }, 'Handler failed: chatbot-get-rules');
    throw error;
  }
});

chatbot.on('reply', (d) => {
  log.info(d, 'chatbot reply');
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('chatbot-reply', d);
});
chatbot.on('error', (err) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('chatbot-error', err);
});

// ─────────────────────────────────────────────
// Poll/Vote Overlay IPC
// ─────────────────────────────────────────────
ipcMain.handle('poll-create', async (e, opts) => {
  try {
    return polloverlay.create(opts);
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: poll-create');
    throw error;
  }
});
ipcMain.handle('poll-vote', async (e, name, msg) => {
  try {
    polloverlay.processMessage(name, msg);
    return true;
  } catch (error) {
    log.error({ error, name, msg }, 'Handler failed: poll-vote');
    throw error;
  }
});
ipcMain.handle('poll-results', async () => {
  try {
    return polloverlay.getResults();
  } catch (error) {
    log.error({ error }, 'Handler failed: poll-results');
    throw error;
  }
});
ipcMain.handle('poll-end', async () => {
  try {
    return polloverlay.end();
  } catch (error) {
    log.error({ error }, 'Handler failed: poll-end');
    throw error;
  }
});
ipcMain.handle('poll-reset', async () => {
  try {
    polloverlay.reset();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: poll-reset');
    throw error;
  }
});
ipcMain.handle('poll-status', async () => {
  try {
    return polloverlay.getStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: poll-status');
    throw error;
  }
});
ipcMain.handle('poll-get-filter', async (e, style) => {
  try {
    return polloverlay.getFFmpegFilter(style);
  } catch (error) {
    log.error({ error, style }, 'Handler failed: poll-get-filter');
    throw error;
  }
});

polloverlay.on('vote', (d) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('poll-vote', d);
});
polloverlay.on('ended', (d) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('poll-ended', d);
});

// ─────────────────────────────────────────────
// Alert Overlay IPC (Follower/Donation)
// ─────────────────────────────────────────────
ipcMain.handle('alert-start', async (e, opts) => {
  try {
    return await alertoverlay.start(opts);
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: alert-start');
    throw error;
  }
});
ipcMain.handle('alert-stop', async () => {
  try {
    alertoverlay.stop();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: alert-stop');
    throw error;
  }
});
ipcMain.handle('alert-status', async () => {
  try {
    return alertoverlay.getStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: alert-status');
    throw error;
  }
});
ipcMain.handle('alert-trigger', async (e, alert) => {
  try {
    alertoverlay.trigger(alert);
    return true;
  } catch (error) {
    log.error({ error, alert }, 'Handler failed: alert-trigger');
    throw error;
  }
});
ipcMain.handle('alert-process', async (e, item) => {
  try {
    alertoverlay.processEvent(item);
    return true;
  } catch (error) {
    log.error({ error, item }, 'Handler failed: alert-process');
    throw error;
  }
});
ipcMain.handle('alert-get-filter', async (e, style) => {
  try {
    return alertoverlay.getFFmpegFilter(style);
  } catch (error) {
    log.error({ error, style }, 'Handler failed: alert-get-filter');
    throw error;
  }
});

alertoverlay.on('alert', (d) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('alert-new', d);
});

// ─────────────────────────────────────────────
// Stream Health Dashboard IPC
// ─────────────────────────────────────────────
ipcMain.handle('stream-health-get', async (e, streamId) => {
  try {
    return streamhealth.getHealth(streamId);
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: stream-health-get');
    throw error;
  }
});
ipcMain.handle('stream-health-all', async () => {
  try {
    return streamhealth.getAll();
  } catch (error) {
    log.error({ error }, 'Handler failed: stream-health-all');
    throw error;
  }
});

streamhealth.on('status-change', (d) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('stream-health-change', d);
});

// ─────────────────────────────────────────────
// Post-stream Report IPC
// ─────────────────────────────────────────────
ipcMain.handle('report-get-active', async () => {
  try {
    return poststreamreport.getActive();
  } catch (error) {
    log.error({ error }, 'Handler failed: report-get-active');
    throw error;
  }
});

poststreamreport.on('report', (d) => {
  log.info({ streamId: d.streamId, duration: d.durationFormatted }, 'post-stream report');
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('post-stream-report', d);
});

// ─────────────────────────────────────────────
// Multi-stream Dashboard IPC
// ─────────────────────────────────────────────
ipcMain.handle('multidash-all', async () => {
  try {
    return multidash.getAll();
  } catch (error) {
    log.error({ error }, 'Handler failed: multidash-all');
    throw error;
  }
});
ipcMain.handle('multidash-channel', async (e, id) => {
  try {
    return multidash.getChannel(id);
  } catch (error) {
    log.error({ error, id }, 'Handler failed: multidash-channel');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Remote Control IPC
// ─────────────────────────────────────────────
remotecontrol.setContext({
  startStream,
  stopStream: (id) => stopStream(id),
  stopAllStreams,
  getActiveStreams: () => Array.from(activeStreams.keys()),
  sysmon,
});
ipcMain.handle('remote-start', async (e, port) => {
  try {
    return await remotecontrol.start(port);
  } catch (error) {
    log.error({ error, port }, 'Handler failed: remote-start');
    throw error;
  }
});
ipcMain.handle('remote-stop', async () => {
  try {
    remotecontrol.stop();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: remote-stop');
    throw error;
  }
});
ipcMain.handle('remote-status', async () => {
  try {
    return remotecontrol.getStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: remote-status');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Plugin System IPC
// ─────────────────────────────────────────────
ipcMain.handle('plugins-list', async () => {
  try {
    return plugins.list();
  } catch (error) {
    log.error({ error }, 'Handler failed: plugins-list');
    throw error;
  }
});
ipcMain.handle('plugins-activate', async (e, name) => {
  try {
    return plugins.activate(name);
  } catch (error) {
    log.error({ error, name }, 'Handler failed: plugins-activate');
    throw error;
  }
});
ipcMain.handle('plugins-deactivate', async (e, name) => {
  try {
    return plugins.deactivate(name);
  } catch (error) {
    log.error({ error, name }, 'Handler failed: plugins-deactivate');
    throw error;
  }
});
ipcMain.handle('plugins-reload', async () => {
  try {
    plugins.loadAll();
    return plugins.list();
  } catch (error) {
    log.error({ error }, 'Handler failed: plugins-reload');
    throw error;
  }
});
ipcMain.handle('plugins-dir', async () => {
  try {
    return plugins.getPluginsDir();
  } catch (error) {
    log.error({ error }, 'Handler failed: plugins-dir');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Cloud Backup IPC
// ─────────────────────────────────────────────
cloudbackup.init(userData);
ipcMain.handle('cloud-backup', async (e, token) => {
  try {
    return await cloudbackup.backup(token);
  } catch (error) {
    log.error({ error }, 'Handler failed: cloud-backup');
    throw error;
  }
});
ipcMain.handle('cloud-restore', async (e, token) => {
  try {
    return await cloudbackup.restore(token);
  } catch (error) {
    log.error({ error }, 'Handler failed: cloud-restore');
    throw error;
  }
});

// ─────────────────────────────────────────────
// AI Auto-Highlight IPC
// ─────────────────────────────────────────────
ipcMain.handle('highlight-start', async (e, opts) => {
  try {
    return await autohighlight.start({ ...opts, ffmpegPath: getFFmpegBin() });
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: highlight-start');
    throw error;
  }
});
ipcMain.handle('highlight-stop', async () => {
  try {
    autohighlight.stop();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: highlight-stop');
    throw error;
  }
});
ipcMain.handle('highlight-status', async () => {
  try {
    return autohighlight.getStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: highlight-status');
    throw error;
  }
});
ipcMain.handle('highlight-trigger', async () => {
  try {
    autohighlight.manualTrigger();
    return true;
  } catch (error) {
    log.error({ error }, 'Handler failed: highlight-trigger');
    throw error;
  }
});

autohighlight.on('highlight', (d) => {
  log.info(d, 'auto-highlight triggered');
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('highlight-detected', d);
});
autohighlight.on('clip-saved', (d) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('highlight-saved', d);
});

// ─────────────────────────────────────────────
// Multi-camera Switching IPC
// ─────────────────────────────────────────────
ipcMain.handle('multicam-list', async () => {
  try {
    multicamera.setFFmpegPath(getFFmpegBin());
    return await multicamera.listCameras();
  } catch (error) {
    log.error({ error }, 'Handler failed: multicam-list');
    throw error;
  }
});
ipcMain.handle('multicam-switch', async (e, name) => {
  try {
    return await multicamera.switchTo(name);
  } catch (error) {
    log.error({ error, name }, 'Handler failed: multicam-switch');
    throw error;
  }
});
ipcMain.handle('multicam-status', async () => {
  try {
    return multicamera.getStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: multicam-status');
    throw error;
  }
});
ipcMain.handle('multicam-active', async () => {
  try {
    return multicamera.getActive();
  } catch (error) {
    log.error({ error }, 'Handler failed: multicam-active');
    throw error;
  }
});

multicamera.on('switched', (d) => {
  log.info(d, 'camera switched');
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('multicam-switched', d);
});

// ─────────────────────────────────────────────
// F38: Description Template IPC
// ─────────────────────────────────────────────
ipcMain.handle('desctemplate-save', async (e, tpl) => {
  try {
    return desctemplate.save(tpl);
  } catch (error) {
    log.error({ error, template: tpl }, 'Handler failed: desctemplate-save');
    throw error;
  }
});
ipcMain.handle('desctemplate-list', async () => {
  try {
    return desctemplate.list();
  } catch (error) {
    log.error({ error }, 'Handler failed: desctemplate-list');
    throw error;
  }
});
ipcMain.handle('desctemplate-get', async (e, id) => {
  try {
    return desctemplate.get(id);
  } catch (error) {
    log.error({ error, id }, 'Handler failed: desctemplate-get');
    throw error;
  }
});
ipcMain.handle('desctemplate-delete', async (e, id) => {
  try {
    desctemplate.delete(id);
    return true;
  } catch (error) {
    log.error({ error, id }, 'Handler failed: desctemplate-delete');
    throw error;
  }
});
ipcMain.handle('desctemplate-render', async (e, body, ctx) => {
  try {
    return desctemplate.render(body, ctx);
  } catch (error) {
    log.error({ error, body, ctx }, 'Handler failed: desctemplate-render');
    throw error;
  }
});
ipcMain.handle('desctemplate-render-by-id', async (e, id, ctx) => {
  try {
    return desctemplate.renderById(id, ctx);
  } catch (error) {
    log.error({ error, id, ctx }, 'Handler failed: desctemplate-render-by-id');
    throw error;
  }
});
ipcMain.handle('desctemplate-tokens', async () => {
  try {
    return desctemplate.getAvailableTokens();
  } catch (error) {
    log.error({ error }, 'Handler failed: desctemplate-tokens');
    throw error;
  }
});
ipcMain.handle('desctemplate-set-custom', async (e, vars) => {
  try {
    desctemplate.setCustomVars(vars);
    return true;
  } catch (error) {
    log.error({ error, vars }, 'Handler failed: desctemplate-set-custom');
    throw error;
  }
});

// ─────────────────────────────────────────────
// F40: Overlay Editor IPC
// ─────────────────────────────────────────────
ipcMain.handle('overlay-preview-frame', async (e, opts) => {
  try {
    return await overlayeditor.generatePreviewFrame({ ...opts, ffmpegPath: getFFmpegBin() });
  } catch (error) {
    log.error({ error, opts }, 'Handler failed: overlay-preview-frame');
    throw error;
  }
});

// ─────────────────────────────────────────────
// Quality Presets IPC
// ─────────────────────────────────────────────
ipcMain.handle('quality-get-presets', async () => {
  try {
    return qualityPresets.getAllPresets();
  } catch (error) {
    log.error({ error }, 'Handler failed: quality-get-presets');
    throw error;
  }
});

ipcMain.handle('quality-get-preset', async (e, key) => {
  try {
    return qualityPresets.getPreset(key);
  } catch (error) {
    log.error({ error, key }, 'Handler failed: quality-get-preset');
    throw error;
  }
});

ipcMain.handle('quality-apply-preset', async (e, presetKey, currentConfig) => {
  try {
    return qualityPresets.applyPreset(presetKey, currentConfig);
  } catch (error) {
    log.error({ error, presetKey }, 'Handler failed: quality-apply-preset');
    throw error;
  }
});

ipcMain.handle('quality-recommend', async (e, uploadSpeed) => {
  try {
    return await qualityPresets.recommendPreset(uploadSpeed);
  } catch (error) {
    log.error({ error, uploadSpeed }, 'Handler failed: quality-recommend');
    throw error;
  }
});

ipcMain.handle('quality-test-bandwidth', async () => {
  try {
    return await qualityPresets.testBandwidth();
  } catch (error) {
    log.error({ error }, 'Handler failed: quality-test-bandwidth');
    throw error;
  }
});

ipcMain.handle('quality-get-platform-presets', async (e, platform) => {
  try {
    return qualityPresets.getPlatformPresets(platform);
  } catch (error) {
    log.error({ error, platform }, 'Handler failed: quality-get-platform-presets');
    throw error;
  }
});

ipcMain.handle('quality-detect-hardware', async () => {
  try {
    return await qualityPresets.detectHardwareCapabilities();
  } catch (error) {
    log.error({ error }, 'Handler failed: quality-detect-hardware');
    throw error;
  }
});

ipcMain.handle('quality-calculate-bandwidth', async (e, preset) => {
  try {
    return qualityPresets.calculateBandwidth(preset);
  } catch (error) {
    log.error({ error, preset }, 'Handler failed: quality-calculate-bandwidth');
    throw error;
  }
});

ipcMain.handle('quality-get-comparison', async () => {
  try {
    return qualityPresets.getPresetComparison();
  } catch (error) {
    log.error({ error }, 'Handler failed: quality-get-comparison');
    throw error;
  }
});

ipcMain.handle('quality-create-custom', async (e, name, config) => {
  try {
    return qualityPresets.createCustomPreset(name, config);
  } catch (error) {
    log.error({ error, name, config }, 'Handler failed: quality-create-custom');
    throw error;
  }
});

ipcMain.handle('quality-export-preset', async (e, presetKey) => {
  try {
    return qualityPresets.exportPreset(presetKey);
  } catch (error) {
    log.error({ error, presetKey }, 'Handler failed: quality-export-preset');
    throw error;
  }
});

ipcMain.handle('quality-import-preset', async (e, presetData) => {
  try {
    return qualityPresets.importPreset(presetData);
  } catch (error) {
    log.error({ error }, 'Handler failed: quality-import-preset');
    throw error;
  }
});
ipcMain.handle('overlay-last-frame', async () => {
  try {
    return overlayeditor.getLastFrame();
  } catch (error) {
    log.error({ error }, 'Handler failed: overlay-last-frame');
    throw error;
  }
});

// ═══════════════════════════════════════════════════════════════
// Recovery System (v4.1 Critical Feature 2)
// ═══════════════════════════════════════════════════════════════

ipcMain.handle('recovery:getBackups', async () => {
  try {
    return await recovery.getBackups();
  } catch (error) {
    log.error({ error }, 'Handler failed: recovery:getBackups');
    throw error;
  }
});

ipcMain.handle('recovery:createBackup', async (e, label) => {
  try {
    const data = {
      settings: appData.settings || {},
      channels: appData.channels || [],
      qualityPresets: qualityPresets ? qualityPresets.getAllPresets() : {},
      platformConfigs: appData.platformConfigs || {},
      overlaySettings: appData.overlaySettings || {}
    };
    return await recovery.createBackup(data, label || 'Manual backup');
  } catch (error) {
    log.error({ error, label }, 'Handler failed: recovery:createBackup');
    throw error;
  }
});

ipcMain.handle('recovery:restoreBackup', async (e, backupId) => {
  try {
    const result = await recovery.restoreBackup(backupId);
    if (result.success && result.data) {
      // Merge restored data into appData
      appData.settings = result.data.settings || appData.settings;
      appData.channels = result.data.channels || appData.channels;
      appData.platformConfigs = result.data.platformConfigs || appData.platformConfigs;
      appData.overlaySettings = result.data.overlaySettings || appData.overlaySettings;
      
      // Save merged data
      saveData(appData);
      
      log.info({ backupId }, 'Backup restored successfully');
    }
    return result;
  } catch (error) {
    log.error({ error, backupId }, 'Handler failed: recovery:restoreBackup');
    throw error;
  }
});

ipcMain.handle('recovery:deleteBackup', async (e, backupId) => {
  try {
    return await recovery.deleteBackup(backupId);
  } catch (error) {
    log.error({ error, backupId }, 'Handler failed: recovery:deleteBackup');
    throw error;
  }
});

ipcMain.handle('recovery:getStreamState', async () => {
  try {
    return await recovery.getStreamState();
  } catch (error) {
    log.error({ error }, 'Handler failed: recovery:getStreamState');
    throw error;
  }
});

ipcMain.handle('recovery:saveStreamState', async (e, state) => {
  try {
    await recovery.saveStreamState(state);
    return { success: true };
  } catch (error) {
    log.error({ error, state }, 'Handler failed: recovery:saveStreamState');
    throw error;
  }
});

ipcMain.handle('recovery:clearStreamState', async () => {
  try {
    await recovery.clearStreamState();
    return { success: true };
  } catch (error) {
    log.error({ error }, 'Handler failed: recovery:clearStreamState');
    throw error;
  }
});

ipcMain.handle('recovery:checkCrash', async () => {
  try {
    return await recovery.checkCrash();
  } catch (error) {
    log.error({ error }, 'Handler failed: recovery:checkCrash');
    throw error;
  }
});

ipcMain.handle('recovery:clearCrash', async () => {
  try {
    await recovery.clearCrash();
    return { success: true };
  } catch (error) {
    log.error({ error }, 'Handler failed: recovery:clearCrash');
    throw error;
  }
});

ipcMain.handle('recovery:emergencyStop', async () => {
  try {
    // Register emergency stop callback to stop all streams
    recovery.registerEmergencyStop(async () => {
      await stopAllStreams();
      log.info('Emergency stop: all streams stopped');
    });
    
    return await recovery.emergencyStop();
  } catch (error) {
    log.error({ error }, 'Handler failed: recovery:emergencyStop');
    throw error;
  }
});

ipcMain.handle('recovery:getRetryStatus', async () => {
  try {
    return recovery.getRetryStatus();
  } catch (error) {
    log.error({ error }, 'Handler failed: recovery:getRetryStatus');
    throw error;
  }
});

ipcMain.handle('recovery:startAutoReconnect', async (e, streamId) => {
  try {
    // Define reconnection callback
    const reconnectCallback = async (sid) => {
      try {
        // Get stream configuration from activeStreams
        const streamData = activeStreams.get(sid);
        if (!streamData) {
          log.warn({ streamId: sid }, 'Stream not found for reconnection');
          return false;
        }
        
        // Attempt to restart the stream
        const result = await startStream(streamData.cfg);
        return result.success;
      } catch (error) {
        log.error({ error, streamId: sid }, 'Reconnection attempt failed');
        return false;
      }
    };
    
    recovery.startAutoReconnect(streamId, reconnectCallback);
    return { success: true };
  } catch (error) {
    log.error({ error, streamId }, 'Handler failed: recovery:startAutoReconnect');
    throw error;
  }
});

ipcMain.handle('recovery:stopAutoReconnect', async () => {
  try {
    recovery.stopAutoReconnect();
    return { success: true };
  } catch (error) {
    log.error({ error }, 'Handler failed: recovery:stopAutoReconnect');
    throw error;
  }
});

// Recovery event forwarding to renderer
recovery.on('reconnecting', (data) => {
  if (mainWindow) {
    mainWindow.webContents.send('recovery:reconnecting', data);
  }
});

recovery.on('reconnected', (data) => {
  if (mainWindow) {
    mainWindow.webContents.send('recovery:reconnected', data);
  }
});

recovery.on('reconnect-failed', (data) => {
  if (mainWindow) {
    mainWindow.webContents.send('recovery:reconnectFailed', data);
  }
});

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────
function _dispatchStreamEvent(event, payload) {
  const notifCfg = appData?.notifications || {};
  if (notifCfg.telegram?.token && notifCfg.telegram?.chatId) {
    const msg = event === 'stream.start'
      ? `🔴 Stream dimulai: ${payload.cfg?.title || payload.streamId}`
      : event === 'stream.end'
      ? `⏹ Stream selesai: ${payload.cfg?.title || payload.streamId}`
      : `❌ Stream error: ${payload.error || ''}`;
    notifier.sendTelegram(notifCfg.telegram.token, notifCfg.telegram.chatId, msg).catch(() => {});
  }
  if (notifCfg.discord?.webhookUrl) {
    const embed = event === 'stream.start'
      ? notifier.buildStreamStartEmbed({ title: payload.cfg?.title, channelName: payload.cfg?.channelName, quality: payload.cfg?.quality, aspectRatio: payload.cfg?.aspectRatio })
      : event === 'stream.end'
      ? notifier.buildStreamEndEmbed({ title: payload.cfg?.title, channelName: payload.cfg?.channelName })
      : notifier.buildStreamErrorEmbed({ title: payload.cfg?.title, error: payload.error });
    notifier.sendDiscord(notifCfg.discord.webhookUrl, null, embed).catch(() => {});
  }
  webhook.dispatch(event, payload).catch(() => {});
}
