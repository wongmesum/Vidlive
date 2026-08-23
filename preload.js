'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // ── Window ──
  minimize:   () => ipcRenderer.send('window-minimize'),
  maximize:   () => ipcRenderer.send('window-maximize'),
  close:      () => ipcRenderer.send('window-close'),
  forceClose: () => ipcRenderer.send('force-close'),

  // ── Data ──
  loadData:         ()    => ipcRenderer.invoke('load-data'),
  saveData:         (d)   => ipcRenderer.invoke('save-data', d),
  getUserDataPath:  ()    => ipcRenderer.invoke('get-user-data-path'),

  // ── File / Shell ──
  pickFile:          (f)  => ipcRenderer.invoke('pick-file', f),
  pickFiles:         (f)  => ipcRenderer.invoke('pick-files', f),
  pickImage:         ()   => ipcRenderer.invoke('pick-image'),
  pickFfmpeg:        ()   => ipcRenderer.invoke('pick-ffmpeg'),
  saveFile:          (n,f)=> ipcRenderer.invoke('save-file', n, f),
  writeTextFile:     (fp, content) => ipcRenderer.invoke('write-text-file', fp, content),
  openPath:          (p)  => ipcRenderer.invoke('open-path', p),
  showInFolder:      (p)  => ipcRenderer.invoke('show-item-in-folder', p),
  openExternal:      (u)  => ipcRenderer.invoke('open-external', u),

  // ── Single Stream ──
  startStream:      (cfg) => ipcRenderer.invoke('start-stream', cfg),
  stopStream:       (id)  => ipcRenderer.invoke('stop-stream', id),
  stopAllStreams:   ()     => ipcRenderer.invoke('stop-all-streams'),
  getActiveStreams: ()     => ipcRenderer.invoke('get-active-streams'),

  // ── Simulcast (F1) ──
  startSimulcast:  (chs, cfg) => ipcRenderer.invoke('start-simulcast', chs, cfg),
  stopSimulcast:   (id)       => ipcRenderer.invoke('stop-simulcast', id),
  getSimulcasts:   ()         => ipcRenderer.invoke('get-simulcasts'),

  // ── Playlist (F2) ──
  playlistCreate: (id, opts) => ipcRenderer.invoke('playlist-create', id, opts),
  playlistStart:  (id)       => ipcRenderer.invoke('playlist-start', id),
  playlistStop:   (id)       => ipcRenderer.invoke('playlist-stop', id),
  playlistStatus: (id)       => ipcRenderer.invoke('playlist-status', id),
  playlistAll:    ()         => ipcRenderer.invoke('playlist-all'),

  // ── Countdown (F10) ──
  startCountdown: (cfg) => ipcRenderer.invoke('start-countdown', cfg),

  // ── Thumbnail (F9) ──
  generateThumbnail:  (v, o, s, w, h) => ipcRenderer.invoke('generate-thumbnail', v, o, s, w, h),
  generateThumbnails: (v, n, dir)     => ipcRenderer.invoke('generate-thumbnails', v, n, dir),

  // ── History (F5) ──
  historyGetAll:   (lim, off) => ipcRenderer.invoke('history-get-all', lim, off),
  historyGetStats: ()         => ipcRenderer.invoke('history-get-stats'),
  historyDelete:   (id)       => ipcRenderer.invoke('history-delete', id),
  historyClear:    ()         => ipcRenderer.invoke('history-clear'),
  historyExportCSV:(fp)       => ipcRenderer.invoke('history-export-csv', fp),

  // ── Bitrate / SysMon (F6, F7) ──
  bitrateSamples: (id, n) => ipcRenderer.invoke('bitrate-samples', id, n),
  sysmonSamples:  (n)     => ipcRenderer.invoke('sysmon-samples', n),
  sysmonStats:    ()      => ipcRenderer.invoke('sysmon-stats'),

  // ── Audio (F8) ──
  listAudioDevices: () => ipcRenderer.invoke('list-audio-devices'),

  // ── YouTube API (F11) ──
  ytOAuthStart:     (cId, cSec)     => ipcRenderer.invoke('yt-oauth-start', cId, cSec),
  ytRefreshToken:   (rt, cId, cSec) => ipcRenderer.invoke('yt-refresh-token', rt, cId, cSec),
  ytCreateBroadcast:(token, cfg)    => ipcRenderer.invoke('yt-create-broadcast', token, cfg),
  ytCreateStream:   (token, cfg)    => ipcRenderer.invoke('yt-create-stream', token, cfg),
  ytBind:           (token, b, s)   => ipcRenderer.invoke('yt-bind', token, b, s),
  ytGetBroadcasts:  (token, st)     => ipcRenderer.invoke('yt-get-broadcasts', token, st),
  ytTransition:     (token, id, st) => ipcRenderer.invoke('yt-transition', token, id, st),
  ytSetThumbnail:   (token, v, img) => ipcRenderer.invoke('yt-set-thumbnail', token, v, img),
  ytLoadTokens:     (fp)            => ipcRenderer.invoke('yt-load-tokens', fp),
  ytSaveTokens:     (tokens)        => ipcRenderer.invoke('yt-save-tokens', tokens),
  ytClearTokens:    ()              => ipcRenderer.invoke('yt-clear-tokens'),

  // ── Notifications (F12) ──
  notifyTelegram: (token, chatId, msg) => ipcRenderer.invoke('notify-telegram', token, chatId, msg),
  notifyDiscord:  (url, msg, embed)    => ipcRenderer.invoke('notify-discord', url, msg, embed),
  testTelegram:   (token, chatId)      => ipcRenderer.invoke('test-telegram', token, chatId),
  testDiscord:    (url)                => ipcRenderer.invoke('test-discord', url),

  // ── Webhooks (F13) ──
  webhookAdd:     (id, url, ev, sec) => ipcRenderer.invoke('webhook-add', id, url, ev, sec),
  webhookRemove:  (id)               => ipcRenderer.invoke('webhook-remove', id),
  webhookList:    ()                 => ipcRenderer.invoke('webhook-list'),
  webhookTest:    (id)               => ipcRenderer.invoke('webhook-test', id),
  webhookUpdate:  (id, ch)           => ipcRenderer.invoke('webhook-update', id, ch),
  webhookSaveAll: (arr)              => ipcRenderer.invoke('webhook-save-all', arr),

  // ── Templates (F14) ──
  templateSave:   (tpl)   => ipcRenderer.invoke('template-save', tpl),
  templateLoad:   (id)    => ipcRenderer.invoke('template-load', id),
  templateList:   ()      => ipcRenderer.invoke('template-list'),
  templateDelete: (id)    => ipcRenderer.invoke('template-delete', id),
  templateUpdate: (id, c) => ipcRenderer.invoke('template-update', id, c),
  templateExport: (id)    => ipcRenderer.invoke('template-export', id),
  templateImport: (json)  => ipcRenderer.invoke('template-import', json),
  templateDup:    (id)    => ipcRenderer.invoke('template-dup', id),

  // ── Updater (F15 - Enhanced) ──
  updater: {
    checkForUpdates: () => ipcRenderer.invoke('updater:checkForUpdates'),
    getUpdateInfo: () => ipcRenderer.invoke('updater:getUpdateInfo'),
    downloadUpdate: () => ipcRenderer.invoke('updater:downloadUpdate'),
    installUpdate: () => ipcRenderer.invoke('updater:installUpdate'),
    dismissUpdate: () => ipcRenderer.invoke('updater:dismissUpdate'),
    getChangelog: (version) => ipcRenderer.invoke('updater:getChangelog', version),
    getAllReleases: () => ipcRenderer.invoke('updater:getAllReleases'),
    getAutoUpdateSetting: () => ipcRenderer.invoke('updater:getAutoUpdateSetting'),
    setAutoUpdateSetting: (enabled) => ipcRenderer.invoke('updater:setAutoUpdateSetting', enabled),
    onUpdateAvailable: (callback) => ipcRenderer.on('updater:updateAvailable', (e, d) => callback(d)),
    onUpdateDownloaded: (callback) => ipcRenderer.on('updater:updateDownloaded', (e, d) => callback(d)),
    onDownloadProgress: (callback) => ipcRenderer.on('updater:downloadProgress', (e, d) => callback(d))
  },

  // ── Notifications (New) ──
  notifications: {
    show: (type, title, message, options) => ipcRenderer.invoke('notifications:show', type, title, message, options),
    showSystem: (title, body, options) => ipcRenderer.invoke('notifications:showSystem', title, body, options),
    getAll: (filter) => ipcRenderer.invoke('notifications:getAll', filter),
    markAsRead: (id) => ipcRenderer.invoke('notifications:markAsRead', id),
    clearAll: () => ipcRenderer.invoke('notifications:clearAll'),
    getSettings: () => ipcRenderer.invoke('notifications:getSettings'),
    updateSettings: (settings) => ipcRenderer.invoke('notifications:updateSettings', settings),
    onShow: (callback) => ipcRenderer.on('notifications:show', (e, d) => callback(d))
  },

  // ── Hotkeys (F17) ──
  hotkeysGet:    ()           => ipcRenderer.invoke('hotkeys-get'),
  hotkeysUpdate: (a, combo)   => ipcRenderer.invoke('hotkeys-update', a, combo),

  // ── Overlay builder ──
  buildOverlayVF: (opts) => ipcRenderer.invoke('build-overlay-vf', opts),

  // ── Recording (F18) ──
  getDefaultRecordingDir: ()      => ipcRenderer.invoke('get-default-recording-dir'),
  pickRecordingDir:       ()      => ipcRenderer.invoke('pick-recording-dir'),

  // ── Screen Capture (F19) ──
  listWindows:       ()      => ipcRenderer.invoke('list-windows'),
  listScreenDevices: ()      => ipcRenderer.invoke('list-screen-devices'),
  startScreenCapture:(cfg)   => ipcRenderer.invoke('start-screen-capture', cfg),

  // ── Bandwidth Test (F29) ──
  bandwidthTest: (quality) => ipcRenderer.invoke('bandwidth-test', quality),
  checkFFmpeg:   ()        => ipcRenderer.invoke('check-ffmpeg'),

  // ── Viewer Count (F31) ──
  ytGetViewers:          (token, videoId) => ipcRenderer.invoke('yt-get-viewers', token, videoId),
  ytGetActiveBroadcast:  (token)          => ipcRenderer.invoke('yt-get-active-broadcast', token),

  // ── Preview (F23) ──
  startPreview:  (opts)  => ipcRenderer.invoke('start-preview', opts),
  stopPreview:   ()      => ipcRenderer.invoke('stop-preview'),
  previewStatus: ()      => ipcRenderer.invoke('preview-status'),

  // ── Data Ticker (F28) ──
  tickerStart:     (cfg)   => ipcRenderer.invoke('ticker-start', cfg),
  tickerStop:      ()      => ipcRenderer.invoke('ticker-stop'),
  tickerStatus:    ()      => ipcRenderer.invoke('ticker-status'),
  tickerGetFilter: (style) => ipcRenderer.invoke('ticker-get-filter', style),

  // ── Clip Saver (F26) ──
  clipStartBuffer: (opts)  => ipcRenderer.invoke('clip-start-buffer', opts),
  clipStopBuffer:  ()      => ipcRenderer.invoke('clip-stop-buffer'),
  clipSave:        (opts)  => ipcRenderer.invoke('clip-save', opts),
  clipStatus:      ()      => ipcRenderer.invoke('clip-status'),
  clipPickDir:     ()      => ipcRenderer.invoke('clip-pick-dir'),

  // ── Scene Switcher (F21) ──
  sceneList:   ()           => ipcRenderer.invoke('scene-list'),
  sceneSave:   (s)          => ipcRenderer.invoke('scene-save', s),
  sceneDelete: (id)         => ipcRenderer.invoke('scene-delete', id),
  sceneLoad:   (id)         => ipcRenderer.invoke('scene-load', id),
  sceneSwitch: (id, chInfo) => ipcRenderer.invoke('scene-switch', id, chInfo),

  // ── RTMP Relay (F27) ──
  relayStart:  (opts) => ipcRenderer.invoke('relay-start', opts),
  relayStop:   ()     => ipcRenderer.invoke('relay-stop'),
  relayStatus: ()     => ipcRenderer.invoke('relay-status'),

  // ── Chat Overlay (F24) ──
  chatOverlayStart:  (opts)  => ipcRenderer.invoke('chat-overlay-start', opts),
  chatOverlayStop:   ()      => ipcRenderer.invoke('chat-overlay-stop'),
  chatOverlayStatus: ()      => ipcRenderer.invoke('chat-overlay-status'),
  chatGetFilter:     (style) => ipcRenderer.invoke('chat-get-filter', style),

  // ── Subtitle (F25) ──
  pickSubtitle: () => ipcRenderer.invoke('pick-subtitle'),

  // ── Relay events ──
  onRelayLog:     (cb) => ipcRenderer.on('relay-log',     (e, d) => cb(d)),
  onRelayStopped: (cb) => ipcRenderer.on('relay-stopped', (e, d) => cb(d)),
  onRelayError:   (cb) => ipcRenderer.on('relay-error',   (e, d) => cb(d)),

  // ── Events from main ──
  onSystemStats:     (cb) => ipcRenderer.on('system-stats',       (e, d) => cb(d)),
  onStreamLog:       (cb) => ipcRenderer.on('stream-log',         (e, d) => cb(d)),
  onStreamEnded:     (cb) => ipcRenderer.on('stream-ended',       (e, d) => cb(d)),
  onStreamError:     (cb) => ipcRenderer.on('stream-error',       (e, d) => cb(d)),
  onStreamReconnecting:    (cb) => ipcRenderer.on('stream-reconnecting', (e, d) => cb(d)),
  onStreamReconnected:  (cb) => ipcRenderer.on('stream-reconnected',  (e, d) => cb(d)), // FIX BUG-03
  onStreamFailed:       (cb) => ipcRenderer.on('stream-failed',       (e, d) => cb(d)),
  onBitrateSample:   (cb) => ipcRenderer.on('bitrate-sample',     (e, d) => cb(d)),
  onConfirmClose:    (cb) => ipcRenderer.on('confirm-close',      (e, n) => cb(n)),
  onUpdateAvailable: (cb) => ipcRenderer.on('update-available',   (e, d) => cb(d)),
  onUpdateDownloaded:(cb) => ipcRenderer.on('update-downloaded',  (e, d) => cb(d)),
  onUpdateProgress:  (cb) => ipcRenderer.on('update-progress',    (e, d) => cb(d)),
  onUpdateError:     (cb) => ipcRenderer.on('update-error',       (e, d) => cb(d)),
  onHotkeyStart:     (cb) => ipcRenderer.on('hotkey-start-stream',(e)    => cb()),
  onHotkeyStop:      (cb) => ipcRenderer.on('hotkey-stop-all',    (e)    => cb()),
  onHotkeySaveClip:  (cb) => ipcRenderer.on('hotkey-save-clip',   (e)    => cb()), // F26

  // ── F32: Scheduler ──
  schedulerSave:   (entry)   => ipcRenderer.invoke('scheduler-save',   entry),
  schedulerList:   ()        => ipcRenderer.invoke('scheduler-list'),
  schedulerGet:    (id)      => ipcRenderer.invoke('scheduler-get',    id),
  schedulerDelete: (id)      => ipcRenderer.invoke('scheduler-delete', id),
  schedulerToggle: (id, en)  => ipcRenderer.invoke('scheduler-toggle', id, en),

  onSchedulerTriggered:   (cb) => ipcRenderer.on('scheduler-triggered',    (e, d) => cb(d)),
  onSchedulerStarted:     (cb) => ipcRenderer.on('scheduler-started',      (e, d) => cb(d)),
  onSchedulerAutoStopped: (cb) => ipcRenderer.on('scheduler-auto-stopped', (e, d) => cb(d)),
  onSchedulerError:       (cb) => ipcRenderer.on('scheduler-error',        (e, d) => cb(d)),

  // ── F33: Analytics ──
  analyticsReport:     (opts) => ipcRenderer.invoke('analytics-report',      opts),
  analyticsQuickStats: ()     => ipcRenderer.invoke('analytics-quick-stats'),

  // ── F34: Local REST API ──
  localApiStart:  (port) => ipcRenderer.invoke('localapi-start',  port),
  localApiStop:   ()     => ipcRenderer.invoke('localapi-stop'),
  localApiStatus: ()     => ipcRenderer.invoke('localapi-status'),

  // ── F35: Intro/Outro ──
  introfadeStartWithIntro: (opts) => ipcRenderer.invoke('introfade-start-with-intro', opts),
  introfadePlayOutro:      (opts) => ipcRenderer.invoke('introfade-play-outro',       opts),
  introfadeStop:           ()     => ipcRenderer.invoke('introfade-stop'),
  introfadeStatus:         ()     => ipcRenderer.invoke('introfade-status'),

  onIntrofadeLog:   (cb) => ipcRenderer.on('introfade-log',   (e, d) => cb(d)),
  onIntrofadeEnded: (cb) => ipcRenderer.on('introfade-ended', (e, d) => cb(d)),
  onIntrofadeError: (cb) => ipcRenderer.on('introfade-error', (e, d) => cb(d)),
  onIntroDone:      (cb) => ipcRenderer.on('intro-done',      (e, d) => cb(d)),

  // ── F36: Platform Auto-Detect ──
  platformDetect:     (rtmpUrl)       => ipcRenderer.invoke('platform-detect',       rtmpUrl),
  platformProfiles:   ()              => ipcRenderer.invoke('platform-profiles'),
  platformGetProfile: (platform)      => ipcRenderer.invoke('platform-get-profile',  platform),
  platformApply:      (cfg, platform) => ipcRenderer.invoke('platform-apply',        cfg, platform),

  // ── F37: Bitrate Alert ──
  bitrateAlertSet:   (streamId, opts) => ipcRenderer.invoke('bitrate-alert-set',   streamId, opts),
  bitrateAlertClear: (streamId)       => ipcRenderer.invoke('bitrate-alert-clear', streamId),
  onBitrateAlert:    (cb)             => ipcRenderer.on('bitrate-alert', (e, d) => cb(d)),

  // ── F38: Description Template ──
  desctemplSave:       (tpl)        => ipcRenderer.invoke('desctemplate-save',         tpl),
  desctemplList:       ()           => ipcRenderer.invoke('desctemplate-list'),
  desctemplGet:        (id)         => ipcRenderer.invoke('desctemplate-get',          id),
  desctemplDelete:     (id)         => ipcRenderer.invoke('desctemplate-delete',       id),
  desctemplRender:     (body, ctx)  => ipcRenderer.invoke('desctemplate-render',       body, ctx),
  desctemplRenderById: (id, ctx)    => ipcRenderer.invoke('desctemplate-render-by-id', id, ctx),
  desctemplTokens:     ()           => ipcRenderer.invoke('desctemplate-tokens'),
  desctemplSetCustom:  (vars)       => ipcRenderer.invoke('desctemplate-set-custom',   vars),

  // ── F40: Overlay Editor ──
  overlayPreviewFrame: (opts) => ipcRenderer.invoke('overlay-preview-frame', opts),
  overlayLastFrame:    ()     => ipcRenderer.invoke('overlay-last-frame'),

  // ── F41: Logger ──
  loggerGetPath: ()     => ipcRenderer.invoke('logger-get-path'),
  loggerRead:    (n)    => ipcRenderer.invoke('logger-read', n),

  // ── F42: MessagePort Channel ──
  portChannelCreate: (name) => ipcRenderer.invoke('port-channel-create', name),
  onPortChannelReady: (cb) => ipcRenderer.on('port-channel-ready', (e, name) => {
    const [port] = e.ports;
    cb(name, port);
  }),

  // ── F43: Adaptive Bitrate ──
  abrEnable:  (streamId, opts) => ipcRenderer.invoke('abr-enable', streamId, opts),
  abrDisable: (streamId)       => ipcRenderer.invoke('abr-disable', streamId),
  abrStatus:  (streamId)       => ipcRenderer.invoke('abr-status', streamId),
  onAbrAdjust: (cb) => ipcRenderer.on('abr-adjust', (e, d) => cb(d)),

  // ── F44: Chat Bot ──
  chatbotStart:    (opts)  => ipcRenderer.invoke('chatbot-start', opts),
  chatbotStop:     ()      => ipcRenderer.invoke('chatbot-stop'),
  chatbotStatus:   ()      => ipcRenderer.invoke('chatbot-status'),
  chatbotSetRules: (rules) => ipcRenderer.invoke('chatbot-set-rules', rules),
  chatbotGetRules: ()      => ipcRenderer.invoke('chatbot-get-rules'),
  onChatbotReply:  (cb) => ipcRenderer.on('chatbot-reply', (e, d) => cb(d)),
  onChatbotError:  (cb) => ipcRenderer.on('chatbot-error', (e, d) => cb(d)),

  // ── F45: Poll/Vote Overlay ──
  pollCreate:    (opts)       => ipcRenderer.invoke('poll-create', opts),
  pollVote:      (name, msg)  => ipcRenderer.invoke('poll-vote', name, msg),
  pollResults:   ()           => ipcRenderer.invoke('poll-results'),
  pollEnd:       ()           => ipcRenderer.invoke('poll-end'),
  pollReset:     ()           => ipcRenderer.invoke('poll-reset'),
  pollStatus:    ()           => ipcRenderer.invoke('poll-status'),
  pollGetFilter: (style)      => ipcRenderer.invoke('poll-get-filter', style),
  onPollVote:    (cb) => ipcRenderer.on('poll-vote', (e, d) => cb(d)),
  onPollEnded:   (cb) => ipcRenderer.on('poll-ended', (e, d) => cb(d)),

  // ── F46: Alert Overlay (Follower/Donation) ──
  alertStart:     (opts)  => ipcRenderer.invoke('alert-start', opts),
  alertStop:      ()      => ipcRenderer.invoke('alert-stop'),
  alertStatus:    ()      => ipcRenderer.invoke('alert-status'),
  alertTrigger:   (alert) => ipcRenderer.invoke('alert-trigger', alert),
  alertProcess:   (item)  => ipcRenderer.invoke('alert-process', item),
  alertGetFilter: (style) => ipcRenderer.invoke('alert-get-filter', style),
  onAlertNew:     (cb) => ipcRenderer.on('alert-new', (e, d) => cb(d)),

  // ── F47: Stream Health Dashboard (Enhanced v4.1) ──
  healthGetMetrics:      (streamId)           => ipcRenderer.invoke('health-get-metrics', streamId),
  healthGetHistory:      (streamId, duration) => ipcRenderer.invoke('health-get-history', streamId, duration),
  healthGetScore:        (streamId)           => ipcRenderer.invoke('health-get-score', streamId),
  healthGetAlerts:       (streamId)           => ipcRenderer.invoke('health-get-alerts', streamId),
  healthSetThresholds:   (thresholds)         => ipcRenderer.invoke('health-set-thresholds', thresholds),
  healthExportReport:    (streamId, format)   => ipcRenderer.invoke('health-export-report', streamId, format),
  healthGetAllStreams:   ()                   => ipcRenderer.invoke('health-get-all-streams'),
  healthStartMonitoring: (streamId, config)   => ipcRenderer.invoke('health-start-monitoring', streamId, config),
  healthStopMonitoring:  (streamId)           => ipcRenderer.invoke('health-stop-monitoring', streamId),
  healthGet:             (streamId)           => ipcRenderer.invoke('stream-health-get', streamId),
  healthGetAll:          ()                   => ipcRenderer.invoke('stream-health-all'),

  // ── F48: Post-stream Report ──
  reportGetActive:    () => ipcRenderer.invoke('report-get-active'),
  onPostStreamReport: (cb) => ipcRenderer.on('post-stream-report', (e, d) => cb(d)),

  // ── F49: Multi-stream Dashboard ──
  multidashAll:     () => ipcRenderer.invoke('multidash-all'),
  multidashChannel: (id) => ipcRenderer.invoke('multidash-channel', id),

  // ── F50: Remote Control ──
  remoteStart:  (port) => ipcRenderer.invoke('remote-start', port),
  remoteStop:   ()     => ipcRenderer.invoke('remote-stop'),
  remoteStatus: ()     => ipcRenderer.invoke('remote-status'),

  // ── F51: Plugin System ──
  pluginsList:       () => ipcRenderer.invoke('plugins-list'),
  pluginsActivate:   (name) => ipcRenderer.invoke('plugins-activate', name),
  pluginsDeactivate: (name) => ipcRenderer.invoke('plugins-deactivate', name),
  pluginsReload:     () => ipcRenderer.invoke('plugins-reload'),
  pluginsDir:        () => ipcRenderer.invoke('plugins-dir'),

  // ── F52: Cloud Backup ──
  cloudBackup:  (token) => ipcRenderer.invoke('cloud-backup', token),
  cloudRestore: (token) => ipcRenderer.invoke('cloud-restore', token),

  // ── F53: AI Auto-Highlight ──
  highlightStart:   (opts) => ipcRenderer.invoke('highlight-start', opts),
  highlightStop:    ()     => ipcRenderer.invoke('highlight-stop'),
  highlightStatus:  ()     => ipcRenderer.invoke('highlight-status'),
  highlightTrigger: ()     => ipcRenderer.invoke('highlight-trigger'),
  onHighlightDetected: (cb) => ipcRenderer.on('highlight-detected', (e, d) => cb(d)),
  onHighlightSaved:    (cb) => ipcRenderer.on('highlight-saved', (e, d) => cb(d)),

  // ── F54: Multi-camera Switching ──
  multicamList:   () => ipcRenderer.invoke('multicam-list'),
  multicamSwitch: (name) => ipcRenderer.invoke('multicam-switch', name),
  multicamStatus: () => ipcRenderer.invoke('multicam-status'),
  multicamActive: () => ipcRenderer.invoke('multicam-active'),
  onMulticamSwitched: (cb) => ipcRenderer.on('multicam-switched', (e, d) => cb(d)),

  // ── Quality Presets ──
  qualityGetPresets:         () => ipcRenderer.invoke('quality-get-presets'),
  qualityGetPreset:          (key) => ipcRenderer.invoke('quality-get-preset', key),
  qualityApplyPreset:        (presetKey, currentConfig) => ipcRenderer.invoke('quality-apply-preset', presetKey, currentConfig),
  qualityRecommend:          (uploadSpeed) => ipcRenderer.invoke('quality-recommend', uploadSpeed),
  qualityTestBandwidth:      () => ipcRenderer.invoke('quality-test-bandwidth'),
  qualityGetPlatformPresets: (platform) => ipcRenderer.invoke('quality-get-platform-presets', platform),
  qualityDetectHardware:     () => ipcRenderer.invoke('quality-detect-hardware'),
  qualityCalculateBandwidth: (preset) => ipcRenderer.invoke('quality-calculate-bandwidth', preset),
  qualityGetComparison:      () => ipcRenderer.invoke('quality-get-comparison'),
  qualityCreateCustom:       (name, config) => ipcRenderer.invoke('quality-create-custom', name, config),
  qualityExportPreset:       (presetKey) => ipcRenderer.invoke('quality-export-preset', presetKey),
  qualityImportPreset:       (presetData) => ipcRenderer.invoke('quality-import-preset', presetData),

  // ── i18n (Multi-language Support) ──
  i18nGetLanguage:           () => ipcRenderer.invoke('i18n-get-language'),
  i18nSetLanguage:           (lang) => ipcRenderer.invoke('i18n-set-language', lang),
  i18nGetTranslations:       (lang) => ipcRenderer.invoke('i18n-get-translations', lang),
  i18nGetSupportedLanguages: () => ipcRenderer.invoke('i18n-get-supported-languages'),
  i18nTranslate:             (key, params) => ipcRenderer.invoke('i18n-translate', key, params),

  // ── Onboarding System ──
  onboardingGetStatus:        () => ipcRenderer.invoke('onboarding:getStatus'),
  onboardingSetStatus:        (completed) => ipcRenderer.invoke('onboarding:setStatus', completed),
  onboardingResetStatus:      () => ipcRenderer.invoke('onboarding:resetStatus'),
  onboardingGetCurrentStep:   () => ipcRenderer.invoke('onboarding:getCurrentStep'),
  onboardingSetCurrentStep:   (step) => ipcRenderer.invoke('onboarding:setCurrentStep', step),
  onboardingSkip:             () => ipcRenderer.invoke('onboarding:skip'),
  onboardingGetSteps:         () => ipcRenderer.invoke('onboarding:getSteps'),
  onboardingGetQuickStartGuide: () => ipcRenderer.invoke('onboarding:getQuickStartGuide'),
  onboardingMarkStepCompleted: (stepId) => ipcRenderer.invoke('onboarding:markStepCompleted', stepId),

  // ── Recovery System (v4.1 Critical Feature 2) ──
  recovery: {
    getBackups:         () => ipcRenderer.invoke('recovery:getBackups'),
    createBackup:       (label) => ipcRenderer.invoke('recovery:createBackup', label),
    restoreBackup:      (backupId) => ipcRenderer.invoke('recovery:restoreBackup', backupId),
    deleteBackup:       (backupId) => ipcRenderer.invoke('recovery:deleteBackup', backupId),
    getStreamState:     () => ipcRenderer.invoke('recovery:getStreamState'),
    saveStreamState:    (state) => ipcRenderer.invoke('recovery:saveStreamState', state),
    clearStreamState:   () => ipcRenderer.invoke('recovery:clearStreamState'),
    checkCrash:         () => ipcRenderer.invoke('recovery:checkCrash'),
    clearCrash:         () => ipcRenderer.invoke('recovery:clearCrash'),
    emergencyStop:      () => ipcRenderer.invoke('recovery:emergencyStop'),
    getRetryStatus:     () => ipcRenderer.invoke('recovery:getRetryStatus'),
    startAutoReconnect: (streamId) => ipcRenderer.invoke('recovery:startAutoReconnect', streamId),
    stopAutoReconnect:  () => ipcRenderer.invoke('recovery:stopAutoReconnect'),
    onReconnecting:     (callback) => ipcRenderer.on('recovery:reconnecting', (e, d) => callback(d)),
    onReconnected:      (callback) => ipcRenderer.on('recovery:reconnected', (e, d) => callback(d)),
    onReconnectFailed:  (callback) => ipcRenderer.on('recovery:reconnectFailed', (e, d) => callback(d))
  }
});
