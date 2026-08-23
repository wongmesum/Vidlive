/**
 * Tubelive v4.1 — Renderer (Full UI Logic)
 * Features: F1–F54
 */
'use strict';

// ─────────────────────────────────────────────
// State — App / Data
// ─────────────────────────────────────────────
let appData = { channels: [], schedules: [], settings: {}, notifications: {}, webhooks: [] };
let selectedChannelIndex = -1;
let currentTheme = 'dark';
let hotkeysCurrent = {};

// ─────────────────────────────────────────────
// State — Streaming
// ─────────────────────────────────────────────
let currentStreamIds  = new Set();
let streamItemsData   = {};
let schedulerTimers   = [];
let activeSimulcastId = null;
let activePlaylistId  = null;
let videoPath1 = '', videoPath2 = '', watermarkPath = '';
let schedVideoPath = '', plVideos = [];
let bgmPath   = '';
let recordDir = '';
let _srcMode  = 'file'; // 'file' | 'desktop' | 'window'
let ytAccessToken = null;

// ─────────────────────────────────────────────
// State — Charts
// ─────────────────────────────────────────────
let sysChartData     = { cpu: [], mem: [] };
let bitrateChartData = [];

// ─────────────────────────────────────────────
// State — i18n
// ─────────────────────────────────────────────
let currentLanguage = 'id';
let translations    = {};

// ─────────────────────────────────────────────
// State — Onboarding
// ─────────────────────────────────────────────
let onboardingActive      = false;
let onboardingCurrentStep = 0;
let onboardingSteps       = [];

// ─────────────────────────────────────────────
// Theme module (inline, no require)
// ─────────────────────────────────────────────
const THEMES = {
  dark: {
    '--bg-base':'#0d1117','--bg-surface':'#161b22','--bg-card':'#1a2030',
    '--bg-input':'#0f1117','--bg-hover':'#1f2937','--border':'#2d3748',
    '--border-light':'#374151','--text-primary':'#e6edf3','--text-secondary':'#8b949e','--text-muted':'#4a5568',
  },
  light: {
    '--bg-base':'#f6f8fa','--bg-surface':'#ffffff','--bg-card':'#f1f5f9',
    '--bg-input':'#ffffff','--bg-hover':'#e2e8f0','--border':'#d1d5db',
    '--border-light':'#9ca3af','--text-primary':'#0f172a','--text-secondary':'#475569','--text-muted':'#94a3b8',
  },
};
function applyTheme(name) {
  if (!THEMES[name]) return;
  currentTheme = name;
  const root = document.documentElement;
  for (const [k,v] of Object.entries(THEMES[name])) root.style.setProperty(k, v);
  document.body.dataset.theme = name;
  try { localStorage.setItem('tubelive-theme', name); } catch (e) { console.warn('[theme]', e?.message); }
  const tBtn = el('theme-toggle-btn');
  if (tBtn) tBtn.textContent = name === 'dark' ? '🌙' : '☀️';
  document.querySelectorAll('input[name="theme-radio"]').forEach(r => { r.checked = r.value === name; });
}
function toggleThemeUI() { applyTheme(currentTheme === 'dark' ? 'light' : 'dark'); }
function applyThemeFromSettings(n) { applyTheme(n); }

// ─────────────────────────────────────────────
// i18n Functions
// ─────────────────────────────────────────────
async function initI18n() {
  try {
    currentLanguage = await window.api.i18nGetLanguage();
    translations = await window.api.i18nGetTranslations();
    document.documentElement.lang = currentLanguage;
  } catch (err) {
    console.error('[i18n] init failed:', err);
    // fallback to key-based rendering — translations stays {}
  }
}

function t(key, params = {}) {
  // Get nested value from translations object
  const keys = key.split('.');
  let value = translations;
  
  for (const k of keys) {
    if (value && typeof value === 'object' && k in value) {
      value = value[k];
    } else {
      console.warn(`Translation missing for key: ${key}`);
      return key;
    }
  }
  
  // Interpolate parameters
  if (typeof value === 'string') {
    return value.replace(/\{(\w+)\}/g, (match, paramKey) => {
      return params[paramKey] !== undefined ? params[paramKey] : match;
    });
  }
  
  return value || key;
}

async function switchLanguage(lang) {
  try {
    const success = await window.api.i18nSetLanguage(lang);
    if (success) {
      currentLanguage = lang;
      translations = await window.api.i18nGetTranslations();
      document.documentElement.lang = lang;
      updateUITranslations();
      toast(t('messages.success.saved') || 'Bahasa disimpan', 'success');
    } else {
      toast(t('messages.error.failed') || 'Gagal ganti bahasa', 'error');
    }
  } catch (err) {
    console.error('[i18n] switchLanguage failed:', err);
    toast('Gagal mengganti bahasa', 'error');
  }
}

function updateUITranslations() {
  // Update all elements with data-i18n attribute
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    const text = t(key);
    
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      if (el.placeholder !== undefined) {
        el.placeholder = text;
      }
    } else {
      el.textContent = text;
    }
  });
  
  // Update specific UI elements that need manual updates
  renderChannelSelect();
  renderSchedules();
  loadSettingsToUI();
  
  // Re-render current page
  const activePage = document.querySelector('.page.active');
  if (activePage) {
    const pageId = activePage.id.replace('page-', '');
    if (pageId === 'streams') renderStreamsPage();
    if (pageId === 'analytics') loadAnalytics();
    if (pageId === 'templates') renderTemplatesPage();
    if (pageId === 'playlist') renderPlaylistPage();
    if (pageId === 'scenes' && typeof loadAndRenderScenes === 'function') loadAndRenderScenes();
    if (pageId === 'scheduler') loadSchedulerPage();
  }
}

// ─────────────────────────────────────────────
// Onboarding Functions
// ─────────────────────────────────────────────
// Initialize onboarding system
async function initOnboarding() {
  try {
    const status = await window.api.onboardingGetStatus();
    
    // Check if should show onboarding
    if (!status.completed && !status.skipped) {
      onboardingSteps = await window.api.onboardingGetSteps();
      onboardingCurrentStep = status.currentStep || 0;
      
      // Show welcome modal after a short delay
      setTimeout(() => {
        showOnboardingWelcome();
      }, 1000);
    }
  } catch (error) {
    console.error('Failed to initialize onboarding:', error);
  }
}

// Show onboarding welcome modal
function showOnboardingWelcome() {
  const modal = el('onboarding-welcome-modal');
  if (modal) {
    modal.style.display = 'flex';
    onboardingActive = true;
  }
}

// Start onboarding tutorial
async function startOnboardingTutorial() {
  try {
    closeModal('onboarding-welcome-modal');
    onboardingCurrentStep = 0;
    await window.api.onboardingSetCurrentStep(0);
    showOnboardingStep(0);
  } catch(e) { console.warn('[onboarding] start:', e?.message); }
}

// Skip onboarding
async function skipOnboarding() {
  try {
    await window.api.onboardingSkip();
    closeModal('onboarding-welcome-modal');
    closeOnboardingTutorial();
    toast(t('onboarding.messages.skipped'), 'info');
  } catch(e) { console.warn('[onboarding] skip:', e?.message); }
}

// Show specific onboarding step
function showOnboardingStep(stepIndex) {
  if (stepIndex < 0 || stepIndex >= onboardingSteps.length) return;
  
  const step = onboardingSteps[stepIndex];
  onboardingCurrentStep = stepIndex;
  
  // Update modal content
  const _title = el('onboarding-step-title');
  const _desc  = el('onboarding-step-description');
  const _prog  = el('onboarding-progress-text');
  const _bar   = el('onboarding-progress-bar');
  const _prev  = el('onboarding-prev-btn');
  const _next  = el('onboarding-next-btn');
  if (_title) _title.textContent = t(step.title);
  if (_desc)  _desc.textContent  = t(step.description);
  if (_prog)  _prog.textContent  = `${stepIndex + 1} / ${onboardingSteps.length}`;
  if (_bar)   _bar.style.width   = `${((stepIndex + 1) / onboardingSteps.length) * 100}%`;
  // Show/hide navigation buttons
  if (_prev) _prev.style.display = stepIndex > 0 ? 'inline-block' : 'none';
  if (_next) _next.textContent   = stepIndex < onboardingSteps.length - 1 ? t('onboarding.buttons.next') : t('onboarding.buttons.finish');
  
  // Show modal
  el('onboarding-tutorial-modal').style.display = 'flex';
  
  // Highlight target element if specified
  if (step.target) {
    highlightElement(step.target, step.position);
  } else {
    removeHighlight();
  }
  
  // Navigate to appropriate page for the step
  if (stepIndex === 1) navigate('dashboard'); // Platform connection
  if (stepIndex === 2) navigate('dashboard'); // Quality preset
  if (stepIndex === 3) navigate('settings');  // Settings
  if (stepIndex === 4) navigate('dashboard'); // Test stream
}

// Go to next onboarding step
async function onboardingNext() {
  try {
    if (onboardingCurrentStep < onboardingSteps.length - 1) {
      const nextStep = onboardingCurrentStep + 1;
      await window.api.onboardingSetCurrentStep(nextStep);
      await window.api.onboardingMarkStepCompleted(onboardingSteps[onboardingCurrentStep].id);
      showOnboardingStep(nextStep);
    } else {
      await finishOnboarding();
    }
  } catch(e) { console.warn('[onboarding] next:', e?.message); }
}

// Go to previous onboarding step
async function onboardingPrevious() {
  try {
    if (onboardingCurrentStep > 0) {
      const prevStep = onboardingCurrentStep - 1;
      await window.api.onboardingSetCurrentStep(prevStep);
      showOnboardingStep(prevStep);
    }
  } catch(e) { console.warn('[onboarding] previous:', e?.message); }
}

// Finish onboarding
async function finishOnboarding() {
  try {
    await window.api.onboardingSetStatus(true);
    await window.api.onboardingMarkStepCompleted(onboardingSteps[onboardingCurrentStep].id);
    closeOnboardingTutorial();
    toast(t('onboarding.messages.completed'), 'success');
    onboardingActive = false;
  } catch(e) { console.warn('[onboarding] finish:', e?.message); }
}

// Close onboarding tutorial
function closeOnboardingTutorial() {
  el('onboarding-tutorial-modal').style.display = 'none';
  removeHighlight();
  onboardingActive = false;
}

// Highlight element for onboarding
function highlightElement(selector, position = 'bottom') {
  removeHighlight();
  
  const target = document.querySelector(selector);
  if (!target) return;
  
  // Create highlight overlay
  const highlight = document.createElement('div');
  highlight.className = 'onboarding-highlight';
  highlight.id = 'onboarding-highlight';
  
  // Position highlight
  const rect = target.getBoundingClientRect();
  highlight.style.top = `${rect.top - 4}px`;
  highlight.style.left = `${rect.left - 4}px`;
  highlight.style.width = `${rect.width + 8}px`;
  highlight.style.height = `${rect.height + 8}px`;
  
  document.body.appendChild(highlight);
  
  // Scroll element into view
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Remove highlight
function removeHighlight() {
  const highlight = el('onboarding-highlight');
  if (highlight) highlight.remove();
}

// Show quick start guide
async function showQuickStartGuide() {
  try {
    const guide = await window.api.onboardingGetQuickStartGuide();
    
    // Build guide HTML
    let html = '';
    for (const section of guide.sections) {
      html += `<div class="guide-section">`;
      html += `<h3>${t(section.title)}</h3>`;
      html += `<ul>`;
      for (const item of section.items) {
        html += `<li>${t(item)}</li>`;
      }
      html += `</ul></div>`;
    }
    
    const _qsContent = el('quick-start-guide-content');
    if (_qsContent) _qsContent.innerHTML = html;
    openModal('modal-quick-start-guide');
  } catch (error) {
    console.error('Failed to load quick start guide:', error);
    toast(t('messages.error.failed'), 'error');
  }
}

// Reset onboarding (for testing)
async function resetOnboarding() {
  if (confirm(t('onboarding.messages.resetConfirm'))) {
    await window.api.onboardingResetStatus();
    toast(t('onboarding.messages.reset'), 'success');
    setTimeout(() => initOnboarding(), 1000);
  }
}

// ─────────────────────────────────────────────
// Init
// ─────────────────────────────────────────────
async function init() {
  // Load theme first
  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem('tubelive-theme') || 'dark'; } catch (e) { console.warn('[theme]', e?.message); }
  applyTheme(savedTheme);

  // Initialize i18n
  await initI18n();

  try {
    appData = await window.api.loadData() || {};
  } catch (err) {
    console.error('[init] loadData failed:', err);
    appData = {};
  }
  if (!appData.channels)      appData.channels      = [];
  if (!appData.schedules)     appData.schedules      = [];
  if (!appData.settings)      appData.settings       = {};
  if (!appData.notifications) appData.notifications  = {};
  if (!appData.webhooks)      appData.webhooks       = [];

  renderChannelSelect();
  renderSchedules();
  loadSettingsToUI();
  loadNotifSettingsToUI();
  renderWebhooks();
  updateScheduleCount();
  startSchedulerWatcher();
  await loadHotkeys();

  // Initialize onboarding
  await initOnboarding();

  // Defer heavy page-specific inits — run after first paint
  setTimeout(async () => {
    await loadAnalytics();
    await renderTemplatesPage();
    await initQualityPresets();
  }, 0);

  // IPC listeners
  window.api.onSystemStats(updateStats);
  window.api.onStreamLog(handleStreamLog);
  window.api.onStreamEnded(handleStreamEnded);
  window.api.onStreamError(handleStreamError);
  window.api.onStreamReconnecting(({ streamId, attempt }) => {
    appendLog(`[${streamId}] Reconnecting... attempt ${attempt}`, false, 'warn');
    toast(`Auto-reconnect stream (attempt ${attempt})`, 'warn');
  });
  window.api.onStreamFailed(({ streamId, reason }) => {
    appendLog(`[${streamId}] Reconnect gagal: ${reason}`, true);
    toast(`Stream gagal reconnect: ${reason}`, 'error');
  });
  window.api.onBitrateSample(handleBitrateSample);
  window.api.onConfirmClose(n => {
    const msg = el('confirm-close-msg');
    if (msg) msg.textContent = `Ada ${n} stream aktif. Tutup & hentikan semua?`;
    openModal('modal-confirm-close');
  });
  window.api.onUpdateAvailable(info => {
    const bannerMsg = el('update-banner-msg');
    const banner    = el('update-banner');
    if (bannerMsg) bannerMsg.textContent = `🎉 Update v${info.version} tersedia! Sedang mengunduh...`;
    if (banner)    banner.style.display = 'flex';
  });
  window.api.onUpdateDownloaded(info => {
    const bannerMsg = el('update-banner-msg');
    const banner    = el('update-banner');
    if (bannerMsg) bannerMsg.textContent = `✅ Update v${info.version} siap diinstall`;
    if (banner)    banner.style.display = 'flex';
  });
  window.api.onHotkeyStart(() => startLive());
  window.api.onHotkeyStop(() => stopAll());
  window.api.onHotkeySaveClip(() => clipSaveUI()); // F26

  // Charts
  startChartLoop();

  // Check YT tokens
  try {
    const tokens = await window.api.ytLoadTokens();
    if (tokens?.access_token) {
      ytAccessToken = tokens.access_token;
      const ytStatus = el('yt-auth-status');
      if (ytStatus) { ytStatus.textContent = '✅ Terhubung ke YouTube'; ytStatus.style.color = '#22c55e'; }
      const logoutBtn = el('yt-logout-btn');
      if (logoutBtn) logoutBtn.style.display = '';
    }
  } catch (err) { console.error('[init] ytLoadTokens failed:', err); }
}

document.addEventListener('DOMContentLoaded', init);

// ─────────────────────────────────────────────
// Navigation
// ─────────────────────────────────────────────
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const target  = el(`page-${page}`);
  const navItem = document.querySelector(`[data-page="${page}"]`);
  if (target)  target.classList.add('active');
  if (navItem) navItem.classList.add('active');
  if (page === 'streams')   renderStreamsPage();
  if (page === 'analytics') { loadAnalytics(); }
  if (page === 'templates') renderTemplatesPage();
  if (page === 'playlist')  renderPlaylistPage();
  if (page === 'scenes')    { if (typeof loadAndRenderScenes === 'function') loadAndRenderScenes(); }
  
  // Extended functionality for additional pages
  if (page === 'scheduler') loadSchedulerPage();
  if (page === 'analytics') loadAnalyticsEnhanced();
  if (page === 'settings')  { loadApiStatus(); loadBitrateAlertSettings(); }
  if (page === 'health')    initHealthDashboard();
  if (page === 'multidash') initMultiDash();
  if (page === 'tools')     initToolsPage();
}

// ─────────────────────────────────────────────
// Stats
// ─────────────────────────────────────────────
function updateStats(data) {
  const sCpu = el('stat-cpu'); if (sCpu) sCpu.textContent = `${data.cpu}%`;
  const sMem = el('stat-mem'); if (sMem) sMem.textContent = data.memory;
  const sAct = el('stat-active'); if (sAct) sAct.textContent = data.activeStreams;
  // Store for chart
  sysChartData.cpu.push(parseFloat(data.cpu));
  sysChartData.mem.push(parseFloat(data.memPercent || 0));
  if (sysChartData.cpu.length > 60) { sysChartData.cpu.shift(); sysChartData.mem.shift(); }
}

// ─────────────────────────────────────────────
// Charts (F6, F7)
// ─────────────────────────────────────────────
function startChartLoop() {
  setInterval(() => {
    drawSysChart();
    drawBitrateChart();
  }, 2000);
}

function drawSysChart() {
  const canvas = el('sys-chart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth || 560;
  const H = 180;
  canvas.width  = W * devicePixelRatio;
  canvas.height = H * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);

  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-input').trim() || '#0f1117';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (!sysChartData.cpu.length) return;

  const gridColor = 'rgba(255,255,255,0.06)';
  for (let i = 0; i <= 4; i++) {
    const y = (H - 30) * (i / 4) + 10;
    ctx.strokeStyle = gridColor; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(W - 10, y); ctx.stroke();
    ctx.fillStyle = '#4a5568'; ctx.font = '10px sans-serif';
    ctx.fillText(`${100 - i * 25}%`, 2, y + 4);
  }

  const drawLine = (data, color) => {
    if (!data.length) return;
    const step = (W - 50) / Math.max(data.length - 1, 1);
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath();
    data.forEach((v, i) => {
      const x = 40 + i * step;
      const y = 10 + (H - 30) * (1 - v / 100);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  drawLine(sysChartData.cpu, '#2563eb');
  drawLine(sysChartData.mem, '#16a34a');

  ctx.fillStyle = '#2563eb'; ctx.fillRect(W - 100, 10, 10, 10);
  ctx.fillStyle = '#e6edf3'; ctx.font = '10px sans-serif'; ctx.fillText('CPU', W - 86, 19);
  ctx.fillStyle = '#16a34a'; ctx.fillRect(W - 50, 10, 10, 10);
  ctx.fillStyle = '#e6edf3'; ctx.fillText('RAM', W - 36, 19);
}

function handleBitrateSample(sample) {
  if (sample.bitrate_kbps) {
    bitrateChartData.push(sample.bitrate_kbps);
    if (bitrateChartData.length > 60) bitrateChartData.shift();
    // Update stat
    const avg = bitrateChartData.reduce((a, b) => a + b, 0) / bitrateChartData.length;
    el('stat-avg-bitrate') && (el('stat-avg-bitrate').textContent = `${Math.round(avg)} kbps`);
  }
}

function drawBitrateChart() {
  const canvas = el('bitrate-chart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth || 560;
  const H = 120;
  canvas.width  = W * devicePixelRatio;
  canvas.height = H * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);

  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-input').trim() || '#0f1117';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (!bitrateChartData.length) {
    ctx.fillStyle = '#4a5568'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Bitrate data akan muncul saat stream aktif', W / 2, H / 2);
    ctx.textAlign = 'left';
    return;
  }

  const max = Math.max(...bitrateChartData, 1000);
  const step = (W - 50) / Math.max(bitrateChartData.length - 1, 1);

  ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2;
  ctx.beginPath();
  bitrateChartData.forEach((v, i) => {
    const x = 40 + i * step;
    const y = 10 + (H - 30) * (1 - v / max);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = '#4a5568'; ctx.font = '10px sans-serif';
  ctx.fillText(`${Math.round(max)} kbps`, 2, 16);
  ctx.fillText('0', 2, H - 14);
  ctx.fillStyle = '#f59e0b'; ctx.fillText('Bitrate', W / 2, H - 4);
}

// ─────────────────────────────────────────────
// Channel management
// ─────────────────────────────────────────────
function renderChannelSelect() {
  const sel = el('channel-select');
  const prev = sel.value;
  sel.innerHTML = '<option value="">Belum Ada Channel</option>';
  appData.channels.forEach((ch, i) => {
    const opt = document.createElement('option');
    opt.value = i; opt.textContent = ch.name;
    sel.appendChild(opt);
  });
  if (prev !== '' && appData.channels[parseInt(prev)]) sel.value = prev;
  onChannelChange();
  ['sch-channel', 'pl-channel'].forEach(id => {
    const s = el(id); if (!s) return;
    s.innerHTML = '';
    appData.channels.forEach((ch, i) => {
      const o = document.createElement('option');
      o.value = i; o.textContent = ch.name; s.appendChild(o);
    });
  });
  renderSimulcastGrid();
}

function openAddChannel() {
  el('ch-name').value = ''; el('ch-rtmp').value = 'rtmp://a.rtmp.youtube.com/live2'; el('ch-key').value = '';
  openModal('modal-channel');
}

function addChannel() {
  const name = el('ch-name')?.value.trim() ?? '';
  const rtmp = el('ch-rtmp')?.value.trim() ?? '';
  const key  = el('ch-key')?.value.trim() ?? '';
  if (!name || !key) { toast('Nama dan Stream Key wajib diisi', 'error'); return; }
  appData.channels.push({ name, rtmpUrl: rtmp, streamKey: key });
  window.api.saveData(appData).catch(console.error);
  renderChannelSelect();
  closeModal('modal-channel');
  toast(`Channel "${name}" ditambahkan`, 'success');
}

function removeChannel() {
  if (selectedChannelIndex < 0) { toast('Pilih channel yang akan dihapus', 'warn'); return; }
  const name = appData.channels[selectedChannelIndex].name;
  if (!confirm(`Hapus channel "${name}"?`)) return;
  appData.channels.splice(selectedChannelIndex, 1);
  selectedChannelIndex = -1;
  window.api.saveData(appData).catch(console.error);
  renderChannelSelect();
  toast(`Channel "${name}" dihapus`, 'info');
}

function toggleKeyVisibility() {
  const inp = el('ch-key');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

// ─────────────────────────────────────────────
// File picking
// ─────────────────────────────────────────────
async function pickVideo() {
  try {
    const p = await window.api.pickFile();
    if (p) { videoPath1 = p; const d = el('video-path-display'); if (d) d.value = p.split(/[\\/]/).pop(); }
  } catch(e) { console.warn('[pick] video:', e?.message); }
}
async function pickVideo2() {
  try {
    const p = await window.api.pickFile();
    if (p) { videoPath2 = p; const d = el('video-path2-display'); if (d) d.value = p.split(/[\\/]/).pop(); }
  } catch(e) { console.warn('[pick] video2:', e?.message); }
}
async function pickWatermark() {
  try {
    const p = await window.api.pickImage();
    if (p) { watermarkPath = p; const d = el('watermark-path-display'); if (d) d.value = p.split(/[\\/]/).pop(); }
  } catch(e) { console.warn('[pick] watermark:', e?.message); }
}
async function pickFfmpegPath() {
  try {
    const p = await window.api.pickFfmpeg();
    if (p) { const d = el('settings-ffmpeg'); if (d) d.value = p; }
  } catch(e) { console.warn('[pick] ffmpeg:', e?.message); }
}
async function addPlaylistVideo() {
  try {
    const paths = await window.api.pickFiles();
    for (const p of paths) plVideos.push(p);
    renderPlVideoList();
  } catch(e) { console.warn('[pick] playlistVideos:', e?.message); }
}

function renderPlVideoList() {
  const container = el('pl-videos-list');
  container.innerHTML = '';
  plVideos.forEach((p, i) => {
    const row = document.createElement('div');
    row.className = 'pl-video-row';
    row.innerHTML = `<span>${i+1}. ${escHtml(p.split(/[\\/]/).pop())}</span><button class="btn-icon" onclick="removePlVideo(${i})" style="width:24px;height:24px;background:var(--accent-red)"><svg viewBox="0 0 24 24" width="10" height="10"><path d="M18 6L6 18M6 6l12 12" stroke="white" stroke-width="2"/></svg></button>`;
    container.appendChild(row);
  });
}
function removePlVideo(i) { plVideos.splice(i, 1); renderPlVideoList(); }

// ─────────────────────────────────────────────
// Audio (F8)
// ─────────────────────────────────────────────
function onAudioSourceChange() {
  const src = el('audio-source')?.value;
  const micRow = el('mic-device-row');
  if (micRow) micRow.style.display = (src === 'mic' || src === 'mix') ? '' : 'none';
}
async function refreshAudioDevices() {
  try {
    const devices = await window.api.listAudioDevices();
    const sel = el('mic-device');
    if (!sel) return;
    sel.innerHTML = '<option value="">Pilih microphone...</option>';
    devices.forEach(d => { const o = document.createElement('option'); o.value = d; o.textContent = d; sel.appendChild(o); });
    toast(`${devices.length} audio device ditemukan`, 'info');
  } catch(e) { console.warn('[audio] listDevices:', e?.message); }
}

// ─────────────────────────────────────────────
// Start / Stop stream
// ─────────────────────────────────────────────
async function startLive() {
  // F19: Screen capture mode bypass file requirement
  if (_srcMode === 'file' && !videoPath1) { toast('Pilih file video terlebih dahulu', 'error'); return; }
  if (_srcMode === 'window' && !el('window-list-select')?.value) { toast('Pilih window yang akan di-capture', 'error'); return; }
  if (selectedChannelIndex < 0) { toast('Pilih channel terlebih dahulu', 'error'); return; }

  // F19: Screen capture — handled separately
  if (_srcMode === 'desktop' || _srcMode === 'window') {
    await startScreenCaptureLive();
    return;
  }

  try {
    const ch = appData.channels[selectedChannelIndex];

    // Overlay opts
    const overlayOpts = {};
    const crawlText = el('crawl-text')?.value.trim();
    if (crawlText) overlayOpts.crawlText = crawlText;
    if (watermarkPath) {
      overlayOpts.watermarkPath    = watermarkPath;
      overlayOpts.watermarkPos     = el('watermark-pos')?.value;
      overlayOpts.watermarkOpacity = parseInt(el('watermark-opacity')?.value || 100) / 100;
    }
    if (el('chroma-key-enabled')?.checked) {
      overlayOpts.chromaKey = {
        enabled:    true,
        color:      el('chroma-color')?.value || '#00FF00',
        similarity: parseFloat(el('chroma-similarity')?.value || 10) / 100,
        blend:      parseFloat(el('chroma-blend')?.value || 5) / 100,
      };
    }
    if (typeof subtitlePath !== 'undefined' && subtitlePath) {
      overlayOpts.subtitlePath      = subtitlePath;
      overlayOpts.subtitleFontSize  = parseInt(el('subtitle-fontsize')?.value) || 18;
      overlayOpts.subtitleFontColor = el('subtitle-fontcolor')?.value || 'white';
    }

    const audioSrc  = el('audio-source')?.value || 'file';
    const audioOpts = { source: audioSrc, micDevice: el('mic-device')?.value || '' };
    const bgmOpts   = bgmPath ? {
      bgmPath,
      bgmVolume:  parseInt(el('bgm-volume')?.value || 30) / 100,
      fileVolume: parseInt(el('bgm-file-volume')?.value || 100) / 100,
      loop:       el('bgm-loop')?.checked !== false,
    } : null;

    let recordOpts = null;
    if (el('record-enabled')?.checked && recordDir) {
      const fmt   = el('record-format')?.value || 'mp4';
      const title = el('stream-title')?.value?.trim() || 'stream';
      const ts    = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const safe  = title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
      recordOpts  = { recordPath: `${recordDir}/${safe}_${ts}.${fmt}`, outputFormat: fmt };
    }

    const cfg = {
      videoPath:   videoPath1,
      rtmpUrl:     ch.rtmpUrl,
      streamKey:   ch.streamKey,
      channelName: ch.name,
      aspectRatio: el('aspect-ratio')?.value || '16:9',
      quality:     el('quality')?.value || '1080p',
      loop:        el('loop-video')?.checked ?? true,
      title:       el('stream-title')?.value?.trim() || '',
      duration:    parseInt(el('duration')?.value) || 0,
      overlayOpts: Object.keys(overlayOpts).length ? overlayOpts : null,
      audioOpts:   audioSrc !== 'file' ? audioOpts : null,
      bgmOpts,
      recordOpts,
      tickerOpts: (el('ticker-enabled')?.checked && el('ticker-url')?.value?.trim()) ? {
        enabled: true, position: el('ticker-position')?.value || 'bottom',
        fontColor: 'yellow', fontSize: 20, bgOpacity: 0.5,
      } : null,
      chatOpts: (el('chat-overlay-enabled')?.checked && _tickerChatActive) ? {
        enabled: true, position: el('chat-position')?.value || 'right',
        fontSize: parseInt(el('chat-fontsize')?.value) || 16, bgOpacity: 0.6,
      } : null,
    };

    toast('Memulai stream...', 'info');
    const result = await window.api.startStream(cfg);
    if (result.success) {
      currentStreamIds.add(result.streamId);
      updateLiveMonitor(true);
      addStreamItemToMonitor(result.streamId, cfg.title || 'Stream', ch.name, cfg.quality);
      toast('Stream dimulai! 🎬', 'success');
      if (typeof maybeEnableABR === 'function') maybeEnableABR(result.streamId, cfg.quality || '1080p');
      if (typeof startViewerCountPoll === 'function' && ytAccessToken) setTimeout(startViewerCountPoll, 3000);
      if (cfg.duration > 0) {
        setTimeout(async () => {
          await window.api.stopStream(result.streamId);
          currentStreamIds.delete(result.streamId);
          toast(`Stream selesai (durasi ${cfg.duration} mnt)`, 'info');
        }, cfg.duration * 60000);
      }
    } else {
      toast(`Gagal mulai: ${result.error}`, 'error');
      appendLog(`ERROR: ${result.error}`, true);
    }
  } catch(e) {
    console.error('[startLive]', e);
    toast('Gagal memulai stream: ' + e.message, 'error');
    appendLog(`[ERROR] ${e.message}`, true);
  }
}

async function stopAll() {
  try {
    await window.api.stopAllStreams();
    currentStreamIds.clear();
    updateLiveMonitor(false);
    clearStreamItems();
    toast('Semua stream dihentikan', 'info');
  } catch(e) {
    console.error('[stopAll]', e);
    toast('Gagal menghentikan stream: ' + e.message, 'error');
  }
}

async function stopSingleStream(id) {
  try {
    await window.api.stopStream(id);
    currentStreamIds.delete(id);
    removeStreamItem(id);
    if (currentStreamIds.size === 0) updateLiveMonitor(false);
    toast('Stream dihentikan', 'info');
  } catch(e) {
    console.error('[stopSingleStream]', e);
    toast('Gagal menghentikan stream: ' + e.message, 'error');
  }
}

// ─────────────────────────────────────────────
// Stream events
// ─────────────────────────────────────────────
function handleStreamLog({ streamId, line }) { appendLog(line); }
function handleStreamEnded({ streamId, code }) {
  currentStreamIds.delete(streamId);
  removeStreamItem(streamId);
  if (!currentStreamIds.size) {
    updateLiveMonitor(false);
    // F31: Stop viewer count poll when no streams remain
    if (typeof stopViewerCountPoll === 'function') stopViewerCountPoll();
  }
  appendLog(`[${streamId}] ended (code ${code})`);
  toast('Stream berakhir', 'info');
  loadAnalytics();
  // F49: Refresh multidash jika halaman aktif
  const mdPage = document.getElementById('page-multidash');
  if (mdPage && mdPage.classList.contains('active')) refreshMultiDash();
}
function handleStreamError({ streamId, error }) {
  currentStreamIds.delete(streamId);
  removeStreamItem(streamId);
  if (!currentStreamIds.size) updateLiveMonitor(false);
  appendLog(`[ERROR] ${error}`, true);
  toast(`Stream error: ${error}`, 'error');
}

// ─────────────────────────────────────────────
// Live Monitor
// ─────────────────────────────────────────────
function updateLiveMonitor(isLive) {
  const indicator = el('live-indicator');
  if (indicator) { isLive ? indicator.classList.add('active') : indicator.classList.remove('active'); }
  const statusTxt = el('live-status-text');
  if (statusTxt) statusTxt.textContent = isLive ? 'LIVE' : 'Idle';
  const emergencyBtn = el('emergency-stop-btn');
  if (emergencyBtn) emergencyBtn.style.display = isLive ? '' : 'none';
}

// Alias for compatibility
function updateLiveIndicator() { updateLiveMonitor(currentStreamIds.size > 0); }
function appendLog(line, isError = false, level = '') {
  const area = el('log-area');
  if (!area) return;
  const ph = area.querySelector('.log-placeholder');
  if (ph) ph.remove();
  const div = document.createElement('div');
  div.className = 'log-line' + (isError ? ' error' : level === 'warn' ? ' warn' : '');
  div.textContent = line.replace(/\n$/, '');
  area.appendChild(div);
  area.scrollTop = area.scrollHeight;
  if (area.querySelectorAll('.log-line').length > 500) area.querySelector('.log-line').remove();
}
function addStreamItemToMonitor(id, title, channel, quality) {
  streamItemsData[id] = { title, channel, quality, startTime: Date.now() };
  renderStreamItems();
}
function removeStreamItem(id) { delete streamItemsData[id]; renderStreamItems(); }
function clearStreamItems() { streamItemsData = {}; renderStreamItems(); }
function renderStreamItems() {
  const container = el('active-streams-list');
  if (!container) return;
  container.innerHTML = '';
  for (const [id, info] of Object.entries(streamItemsData)) {
    const elapsed = Math.floor((Date.now() - info.startTime) / 1000);
    const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const secs = String(elapsed % 60).padStart(2, '0');
    const div = document.createElement('div');
    div.className = 'stream-item';
    div.innerHTML = `<div class="stream-item-info"><div class="stream-item-name">${escHtml(info.title)}</div><div class="stream-item-meta">${escHtml(info.channel)} · ${info.quality} · ${mins}:${secs}</div></div><div class="stream-item-controls"><button class="btn btn-danger btn-sm" onclick="stopSingleStream('${id}')">Stop</button></div>`;
    container.appendChild(div);
  }
}
setInterval(() => { if (currentStreamIds.size > 0) renderStreamItems(); }, 1000);

// ─────────────────────────────────────────────
// Streams Page (F1 simulcast)
// ─────────────────────────────────────────────
function renderStreamsPage() {
  const container = el('streams-list-container');
  if (!Object.keys(streamItemsData).length) {
    container.innerHTML = '<div class="empty-state"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><circle cx="12" cy="12" r="10"/><polygon points="10,8 16,12 10,16"/></svg><p>Tidak ada stream aktif</p></div>';
    return;
  }
  let html = '<table class="streams-table"><thead><tr><th>Judul</th><th>Channel</th><th>Quality</th><th>Durasi</th><th>Bitrate</th><th>Status</th><th>Aksi</th></tr></thead><tbody>';
  for (const [id, info] of Object.entries(streamItemsData)) {
    const e = Math.floor((Date.now() - info.startTime) / 1000);
    const m = String(Math.floor(e / 60)).padStart(2,'0'), s = String(e%60).padStart(2,'0');
    html += `<tr><td>${escHtml(info.title)}</td><td>${escHtml(info.channel)}</td><td>${info.quality}</td><td>${m}:${s}</td><td id="br-${id}">—</td><td><span class="badge badge-live">● LIVE</span></td><td><button class="btn btn-danger btn-sm" onclick="stopSingleStream('${id}')">Stop</button></td></tr>`;
  }
  html += '</tbody></table>';
  container.innerHTML = html;
  renderSimulcastGrid();
}

function renderSimulcastGrid() {
  const grid = el('simulcast-channels-grid');
  if (!grid) return;
  grid.innerHTML = '';
  if (!appData.channels.length) {
    grid.innerHTML = '<p style="font-size:11px;color:var(--text-muted)">Belum ada channel. Tambahkan channel dulu.</p>';
    return;
  }
  appData.channels.forEach((ch, i) => {
    const item = document.createElement('div');
    item.className = 'simulcast-channel-item';
    // F30: per-channel quality selector
    item.innerHTML = `
      <label style="display:flex;align-items:center;gap:6px;flex:1;cursor:pointer">
        <input type="checkbox" class="simulcast-channel-check" id="sim-ch-${i}" value="${i}" data-idx="${i}"/>
        <span style="font-size:12px;flex:1">${escHtml(ch.name)}</span>
      </label>
      <select class="form-select simulcast-ch-quality" id="sim-ch-quality-${i}"
        title="Quality untuk channel ini (kosongkan = pakai global)"
        style="font-size:10px;padding:3px 6px;width:80px;flex-shrink:0">
        <option value="">Global</option>
        <option value="480p">480p</option>
        <option value="720p">720p</option>
        <option value="1080p">1080p</option>
        <option value="4K">4K</option>
      </select>`;
    grid.appendChild(item);
  });
}

async function startSimulcastUI() {
  if (!videoPath1 && _srcMode === 'file') { toast('Pilih video di Dashboard terlebih dahulu', 'warn'); return; }
  const selected = Array.from(document.querySelectorAll('.simulcast-channel-check:checked')).map(cb => {
    const idx = parseInt(cb.value);
    const ch  = appData.channels[idx];
    if (!ch) return null;
    const qualityOverride = el(`sim-ch-quality-${idx}`)?.value || '';
    return {
      name:       ch.name,
      rtmpUrl:    ch.rtmpUrl,
      streamKey:  ch.streamKey,
      quality:    qualityOverride || undefined,
      aspectRatio: undefined,
    };
  }).filter(Boolean);

  if (!selected.length) { toast('Pilih minimal 1 channel', 'warn'); return; }
  const cfg = {
    videoPath:   videoPath1,
    aspectRatio: el('aspect-ratio')?.value || '16:9',
    quality:     el('quality')?.value || '1080p',
    loop:        el('loop-video')?.checked || false,
  };
  try {
    toast(`Memulai simulcast ke ${selected.length} channel...`, 'info');
    const result = await window.api.startSimulcast(selected, cfg);
    activeSimulcastId = result.simulcastId;
    const _simSt = el('simulcast-status');
    if (_simSt) _simSt.textContent = `Simulcast aktif: ${result.results.filter(r=>r.success).length}/${selected.length} channels`;
    for (const r of result.results) {
      const chQuality = selected.find(s => s.name === r.channelName)?.quality || cfg.quality;
      if (r.success) { currentStreamIds.add(r.streamId); addStreamItemToMonitor(r.streamId, `[SIM] ${r.channelName}`, r.channelName, chQuality); }
      else toast(`Channel ${r.channelName} gagal: ${r.error}`, 'error');
    }
    updateLiveMonitor(currentStreamIds.size > 0);
  } catch(e) {
    toast('Simulcast error: ' + e.message, 'error');
  }
}

async function stopSimulcastUI() {
  try {
    if (activeSimulcastId) { await window.api.stopSimulcast(activeSimulcastId); activeSimulcastId = null; }
  } catch(e) { console.warn('[simulcast] stop:', e?.message); }
  const _simSt2 = el('simulcast-status');
  if (_simSt2) _simSt2.textContent = '';
  toast('Simulcast dihentikan', 'info');
}

// ─────────────────────────────────────────────
// Playlist (F2)
// ─────────────────────────────────────────────
async function createPlaylistUI() {
  const name = el('pl-name')?.value.trim() ?? '';
  const chIdx = parseInt(el('pl-channel')?.value ?? '0');
  if (!name) { toast('Nama playlist wajib diisi', 'error'); return; }
  if (!plVideos.length) { toast('Tambahkan minimal 1 video', 'error'); return; }
  const ch = appData.channels[chIdx];
  if (!ch) { toast('Pilih channel terlebih dahulu', 'error'); return; }
  const plId = `pl_${Date.now()}`;
  try {
    await window.api.playlistCreate(plId, {
      videos: plVideos, channelIndex: chIdx, rtmpUrl: ch.rtmpUrl, streamKey: ch.streamKey,
      quality: el('pl-quality')?.value, aspectRatio: el('pl-aspect')?.value, loop: el('pl-loop')?.checked,
    });
    plVideos = [];
    renderPlVideoList();
    closeModal('modal-playlist');
    renderPlaylistPage();
    toast(`Playlist "${name}" dibuat`, 'success');
  } catch(e) { toast('Buat playlist gagal: ' + e.message, 'error'); }
}

async function renderPlaylistPage() {
  const container = el('playlist-list-container');
  if (!container) return;
  let playlists = [];
  try { playlists = await window.api.playlistAll(); } catch(e) { console.warn('[playlist] all:', e?.message); return; }
  if (!playlists.length) {
    container.innerHTML = '<div class="empty-state"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg><p>Belum ada playlist</p></div>';
    return;
  }
  container.innerHTML = playlists.map(pl => `
    <div class="playlist-item">
      <div class="playlist-item-header">
        <div>
          <div class="playlist-item-name">${escHtml(pl.id)}</div>
          <div class="playlist-item-meta">Status: <b>${pl.status}</b> · ${pl.currentIndex+1}/${pl.total} video · Loop: ${pl.loop ? '✅' : '❌'}</div>
        </div>
        <div class="playlist-item-controls">
          ${pl.status !== 'playing' ? `<button class="btn btn-primary btn-sm" onclick="playlistStartUI('${pl.id}')">▶ Play</button>` : `<button class="btn btn-danger btn-sm" onclick="playlistStopUI('${pl.id}')">⏹ Stop</button>`}
        </div>
      </div>
      <div class="playlist-video-list">
        ${pl.current ? `<div class="playlist-video-item current">▶ ${escHtml(pl.current.split(/[\\/]/).pop())}</div>` : ''}
      </div>
    </div>`).join('');
}

async function playlistStartUI(id) {
  try { await window.api.playlistStart(id); renderPlaylistPage(); toast('Playlist dimulai', 'success'); }
  catch(e) { toast('Playlist error: ' + e.message, 'error'); }
}
async function playlistStopUI(id) {
  try { await window.api.playlistStop(id); renderPlaylistPage(); toast('Playlist dihentikan', 'info'); }
  catch(e) { console.warn('[playlist] stop:', e?.message); }
}

// ─────────────────────────────────────────────
// Analytics / History (F5, F6, F7)
// ─────────────────────────────────────────────
async function loadAnalytics() {
  try {
    const stats = await window.api.historyGetStats();
    if (el('stat-total-streams'))  el('stat-total-streams').textContent  = stats.totalStreams;
    if (el('stat-total-duration')) el('stat-total-duration').textContent = `${Math.round(stats.totalDuration/60)} mnt`;
    const sysStats = await window.api.sysmonStats();
    if (sysStats && el('stat-cpu-peak')) el('stat-cpu-peak').textContent = `${sysStats.cpuMax}%`;
    renderHistoryTable();
  } catch(e) { console.warn('[analytics]', e?.message); }
}

async function renderHistoryTable() {
  const container = el('history-container');
  if (!container) return;
  let rows = [];
  try { rows = await window.api.historyGetAll(100, 0); } catch(e) { console.warn('[history]', e?.message); return; }
  if (!rows.length) { container.innerHTML = '<div class="empty-state"><p>Belum ada riwayat stream</p></div>'; return; }
  let html = '<table class="streams-table"><thead><tr><th>#</th><th>Judul</th><th>Channel</th><th>Quality</th><th>Tanggal</th><th>Durasi</th><th>Status</th><th></th></tr></thead><tbody>';
  for (const r of rows) {
    const dt = r.started_at ? new Date(r.started_at).toLocaleString('id-ID') : '-';
    const dur = r.duration_secs ? `${Math.floor(r.duration_secs/60)} mnt` : '-';
    const badge = r.status === 'completed' ? 'badge-live' : 'badge-stopped';
    html += `<tr><td>${r.id}</td><td>${escHtml(r.title||'')}</td><td>${escHtml(r.channel_name||'')}</td><td>${r.quality||'-'}</td><td>${dt}</td><td>${dur}</td><td><span class="badge ${badge}">${r.status}</span></td><td><button class="btn btn-danger btn-sm" onclick="deleteHistoryRow(${r.id})">🗑</button></td></tr>`;
  }
  html += '</tbody></table>';
  container.innerHTML = html;
}

async function deleteHistoryRow(id) {
  try { await window.api.historyDelete(id); renderHistoryTable(); toast('Riwayat dihapus', 'info'); }
  catch(e) { toast('Hapus gagal: ' + e.message, 'error'); }
}

async function clearHistory() {
  if (!confirm('Hapus semua riwayat stream?')) return;
  try { await window.api.historyClear(); renderHistoryTable(); loadAnalytics(); toast('Riwayat dihapus', 'info'); }
  catch(e) { toast('Hapus gagal: ' + e.message, 'error'); }
}

async function exportHistoryCSV() {
  try {
    const filePath = await window.api.saveFile('stream-history.csv', [{ name: 'CSV', extensions: ['csv'] }]);
    if (!filePath) return;
    await window.api.historyExportCSV(filePath);
    toast('CSV disimpan!', 'success');
    window.api.showInFolder(filePath);
  } catch(e) { toast('Export gagal: ' + e.message, 'error'); }
}

function renderSchedules() {
  const container = el('schedule-list-container');
  if (!container) return;
  if (!appData.schedules?.length) { container.innerHTML = '<div class="empty-state"><p>Belum ada jadwal stream</p></div>'; return; }
  const badges = { pending:'badge-scheduled', running:'badge-live', done:'', error:'badge-stopped' };
  const labels = { pending:'Menunggu', running:'Berjalan', done:'Selesai', error:'Error' };
  container.innerHTML = `<ul class="schedule-list">${appData.schedules.map((s,i) => {
    const ch = appData.channels[s.channelIndex];
    return `<li class="schedule-item"><div class="schedule-item-info"><div class="schedule-name">${escHtml(s.name)}</div><div class="schedule-meta">${ch?ch.name:'?'} · ${new Date(s.time).toLocaleString('id-ID')} · ${s.duration}mnt · ${s.quality} <span class="badge ${badges[s.status]||''}">${labels[s.status]||s.status}</span></div></div><div class="schedule-actions"><button class="btn btn-danger btn-sm" onclick="deleteSchedule(${i})">Hapus</button></div></li>`;
  }).join('')}</ul>`;
}

function deleteSchedule(i) {
  appData.schedules.splice(i, 1);
  window.api.saveData(appData).catch(console.error);
  renderSchedules();
  updateScheduleCount();
  toast('Jadwal dihapus', 'info');
}

function updateScheduleCount() {
  const el_ = el('stat-schedules');
  if (el_) el_.textContent = (appData.schedules||[]).filter(s=>s.status==='pending').length;
}

function startSchedulerWatcher() {
  schedulerTimers.forEach(t => clearTimeout(t));
  schedulerTimers = [];
  const now = Date.now();
  (appData.schedules||[]).forEach((sch, i) => {
    if (sch.status !== 'pending') return;
    const delay = new Date(sch.time).getTime() - now;
    if (delay < 0) return;
    const t = setTimeout(async () => {
      const ch = appData.channels[sch.channelIndex];
      if (!ch) return;
      sch.status = 'running';
      window.api.saveData(appData).catch(console.error); renderSchedules();
      toast(`Memulai jadwal "${sch.name}"`, 'info');
      const result = await window.api.startStream({ videoPath: sch.videoPath, rtmpUrl: ch.rtmpUrl, streamKey: ch.streamKey, channelName: ch.name, quality: sch.quality, aspectRatio: '16:9', loop: false, title: sch.name, duration: sch.duration });
      if (result.success) {
        currentStreamIds.add(result.streamId);
        updateLiveMonitor(true);
        addStreamItemToMonitor(result.streamId, sch.name, ch.name, sch.quality);
        setTimeout(async () => {
          await window.api.stopStream(result.streamId);
          currentStreamIds.delete(result.streamId);
          sch.status = 'done'; window.api.saveData(appData).catch(console.error); renderSchedules(); updateScheduleCount();
          toast(`Jadwal "${sch.name}" selesai`, 'success');
        }, sch.duration * 60000);
      } else { sch.status = 'error'; window.api.saveData(appData).catch(console.error); renderSchedules(); toast(`Jadwal gagal: ${result.error}`, 'error'); }
    }, delay);
    schedulerTimers.push(t);
  });
}

// ─────────────────────────────────────────────
// Templates (F14)
// ─────────────────────────────────────────────
function openLoadTemplate() {
  renderLoadTemplateList();
  openModal('modal-load-template');
}

async function renderLoadTemplateList() {
  const list = el('load-template-list');
  if (!list) return;
  let templates = [];
  try { templates = await window.api.templateList(); } catch(e) { console.warn('[template] list:', e?.message); return; }
  if (!templates.length) { list.innerHTML = '<p style="font-size:12px;color:var(--text-muted)">Belum ada template tersimpan.</p>'; return; }
  list.innerHTML = templates.map(t => `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><div><div style="font-size:12px;font-weight:600">${escHtml(t.name)}</div><div style="font-size:10px;color:var(--text-muted)">${t.quality} · ${t.aspectRatio}</div></div><button class="btn btn-primary btn-sm" onclick="applyTemplate('${t.id}')">Load</button></div>`).join('');
}

async function applyTemplate(id) {
  try {
    const t = await window.api.templateLoad(id);
    if (!t) { toast('Template tidak ditemukan', 'error'); return; }
    if (t.videoPath) { videoPath1 = t.videoPath; const vpd = el('video-path-display'); if (vpd) vpd.value = t.videoPath.split(/[\\/]/).pop(); }
    if (t.title) { const e = el('stream-title'); if (e) e.value = t.title; }
    if (t.description) { const e = el('stream-desc'); if (e) e.value = t.description; }
    if (t.aspectRatio) { const e = el('aspect-ratio'); if (e) e.value = t.aspectRatio; }
    if (t.quality) { const e = el('quality'); if (e) e.value = t.quality; }
    if (t.duration) { const e = el('duration'); if (e) e.value = t.duration; }
    const loopEl = el('loop-video'); if (loopEl) loopEl.checked = !!t.loop;
    if (t.channelIndex >= 0 && appData.channels[t.channelIndex]) {
      const sel = el('channel-select'); if (sel) sel.value = t.channelIndex;
      onChannelChange();
    }
    closeModal('modal-load-template');
    toast(`Template "${t.name}" dimuat`, 'success');
  } catch (err) { toast(`Gagal load template: ${err.message}`, 'error'); }
}

function saveAsTemplate() {
  const tplName = el('tpl-name'); const titleEl = el('stream-title');
  if (tplName) tplName.value = titleEl?.value || '';
  openModal('modal-save-template');
}

async function doSaveTemplate() {
  const nameEl = el('tpl-name');
  const name = nameEl?.value?.trim();
  if (!name) { toast('Nama template wajib diisi', 'error'); return; }
  try {
    await window.api.templateSave({
      name, videoPath: videoPath1,
      title:       el('stream-title')?.value || '',
      description: el('stream-desc')?.value || '',
      aspectRatio: el('aspect-ratio')?.value || '16:9',
      quality:     el('quality')?.value || '1080p',
      loop:        el('loop-video')?.checked ?? true,
      duration:    parseInt(el('duration')?.value) || 0,
      channelIndex: selectedChannelIndex,
      overlay: { crawlText: el('crawl-text')?.value || '' },
      audio: { source: el('audio-source')?.value || 'file' },
    });
    closeModal('modal-save-template');
    renderTemplatesPage();
    toast(`Template "${name}" disimpan`, 'success');
  } catch (err) { toast(`Gagal simpan template: ${err.message}`, 'error'); }
}

async function renderTemplatesPage() {
  const grid = el('templates-grid');
  if (!grid) return;
  let templates = [];
  try { templates = await window.api.templateList(); } catch(e) { console.warn('[template] list:', e?.message); return; }
  if (!templates.length) { grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><p>Belum ada template. Buat stream lalu klik "Simpan Template".</p></div>'; return; }
  grid.innerHTML = templates.map(t => `
    <div class="template-card">
      <div class="template-card-name">${escHtml(t.name)}</div>
      <div class="template-card-meta">${t.quality} · ${t.aspectRatio} · Loop:${t.loop?'✅':'❌'} · ${new Date(t.createdAt).toLocaleDateString('id-ID')}</div>
      <div class="template-card-actions">
        <button class="btn btn-primary btn-sm" onclick="applyTemplateFromGrid('${t.id}')">Load</button>
        <button class="btn btn-secondary btn-sm" onclick="duplicateTemplate('${t.id}')">Copy</button>
        <button class="btn btn-secondary btn-sm" onclick="exportTemplate('${t.id}')">Export</button>
        <button class="btn btn-danger btn-sm" onclick="deleteTemplate('${t.id}')">🗑</button>
      </div>
    </div>`).join('');
}

async function applyTemplateFromGrid(id) {
  try { renderLoadTemplateList(); await applyTemplate(id); navigate('dashboard'); }
  catch(e) { toast('Load template gagal: ' + e.message, 'error'); }
}
async function duplicateTemplate(id) {
  try { await window.api.templateDup(id); renderTemplatesPage(); toast('Template diduplikat', 'success'); }
  catch(e) { toast('Duplikat gagal: ' + e.message, 'error'); }
}
async function exportTemplate(id) {
  try {
    const json = await window.api.templateExport(id);
    if (!json) { toast('Template tidak ditemukan', 'error'); return; }
    const fp = await window.api.saveFile('template.json', [{ name: 'JSON', extensions: ['json'] }]);
    if (!fp) return;
    await window.api.writeTextFile(fp, json);
    toast('Template diekspor ke ' + fp.split(/[\\/]/).pop(), 'success');
    window.api.showInFolder(fp);
  } catch (err) { toast(`Export gagal: ${err.message}`, 'error'); }
}
async function deleteTemplate(id) {
  if (!confirm('Hapus template ini?')) return;
  try { await window.api.templateDelete(id); renderTemplatesPage(); toast('Template dihapus', 'info'); }
  catch(e) { toast('Hapus gagal: ' + e.message, 'error'); }
}
async function importTemplate() {
  const json = el('import-template-json')?.value.trim() ?? '';
  if (!json) { toast('Paste JSON template terlebih dahulu', 'warn'); return; }
  try {
    await window.api.templateImport(json);
    el('import-template-json').value = '';
    renderTemplatesPage();
    toast('Template diimport', 'success');
  } catch(e) { toast(`Import gagal: ${e.message}`, 'error'); }
}

// ─────────────────────────────────────────────
// Settings
// ─────────────────────────────────────────────
function loadSettingsToUI() {
  const s = appData.settings || {};
  el('settings-ffmpeg').value  = s.ffmpegPath  || '';
  el('settings-rtmp').value    = s.defaultRtmp || 'rtmp://a.rtmp.youtube.com/live2';
  el('settings-quality').value = s.defaultQuality || '1080p';
  el('settings-aspect').value  = s.defaultAspect  || '16:9';
  document.querySelectorAll('input[name="theme-radio"]').forEach(r => { r.checked = r.value === (s.theme||'dark'); });
  if (s.theme) applyTheme(s.theme);
  
  // Set language selector
  if (el('language-select')) {
    el('language-select').value = currentLanguage || s.language || 'id';
  }
}

function saveSettings() {
  const theme = document.querySelector('input[name="theme-radio"]:checked')?.value || 'dark';
  appData.settings = { ...appData.settings,
    ffmpegPath:     el('settings-ffmpeg').value.trim() || 'ffmpeg',
    defaultRtmp:    el('settings-rtmp').value.trim(),
    defaultQuality: el('settings-quality').value,
    defaultAspect:  el('settings-aspect').value,
    theme,
  };
  window.api.saveData(appData).catch(console.error);
  applyTheme(theme);
  toast('Settings disimpan', 'success');
}

function resetSettings() {
  appData.settings = { ffmpegPath:'ffmpeg', defaultRtmp:'rtmp://a.rtmp.youtube.com/live2', defaultQuality:'1080p', defaultAspect:'16:9', theme:'dark' };
  window.api.saveData(appData).catch(console.error);
  loadSettingsToUI();
  applyTheme('dark');
  toast('Settings direset', 'info');
}

// ─────────────────────────────────────────────
// Notifications (F12)
// ─────────────────────────────────────────────
function loadNotifSettingsToUI() {
  const n = appData.notifications || {};
  if (el('notif-tg-enabled')) el('notif-tg-enabled').checked = !!(n.telegram?.enabled);
  if (el('notif-tg-token'))   el('notif-tg-token').value    = n.telegram?.token || '';
  if (el('notif-tg-chatid'))  el('notif-tg-chatid').value   = n.telegram?.chatId || '';
  if (el('notif-dc-enabled')) el('notif-dc-enabled').checked = !!(n.discord?.enabled);
  if (el('notif-dc-url'))     el('notif-dc-url').value      = n.discord?.webhookUrl || '';
}

function saveNotifSettings() {
  appData.notifications = {
    telegram: { enabled: el('notif-tg-enabled')?.checked, token: el('notif-tg-token')?.value.trim(), chatId: el('notif-tg-chatid')?.value.trim() },
    discord:  { enabled: el('notif-dc-enabled')?.checked, webhookUrl: el('notif-dc-url')?.value.trim() },
  };
  window.api.saveData(appData).catch(console.error);
  toast('Notifikasi settings disimpan', 'success');
}

async function testTelegramUI() {
  const token  = el('notif-tg-token')?.value.trim();
  const chatId = el('notif-tg-chatid')?.value.trim();
  if (!token || !chatId) { toast('Isi token dan chat ID', 'warn'); return; }
  toast('Mengirim test Telegram...', 'info');
  try {
    const r = await window.api.testTelegram(token, chatId);
    r?.success ? toast('✅ Test Telegram berhasil!', 'success') : toast(`❌ Gagal: ${r?.error || 'unknown'}`, 'error');
  } catch (err) { toast(`❌ Gagal: ${err.message}`, 'error'); }
}

async function testDiscordUI() {
  const url = el('notif-dc-url')?.value.trim();
  if (!url) { toast('Isi webhook URL Discord', 'warn'); return; }
  toast('Mengirim test Discord...', 'info');
  try {
    const r = await window.api.testDiscord(url);
    r?.success ? toast('✅ Test Discord berhasil!', 'success') : toast(`❌ Gagal: ${r?.error || 'unknown'}`, 'error');
  } catch (err) { toast(`❌ Gagal: ${err.message}`, 'error'); }
}

// ─────────────────────────────────────────────
// Webhooks (F13)
// ─────────────────────────────────────────────
async function addWebhookUI() {
  const url = el('wh-url')?.value.trim();
  if (!url) { toast('Masukkan URL webhook', 'warn'); return; }
  const events = ['wh-ev-start','wh-ev-end','wh-ev-error','wh-ev-reconnect'].filter(id => el(id)?.checked).map(id => el(id).value);
  const secret = el('wh-secret')?.value.trim();
  const id = `wh_${Date.now()}`;
  try {
    await window.api.webhookAdd(id, url, events, secret);
    const u = el('wh-url'); if (u) u.value = '';
    const s = el('wh-secret'); if (s) s.value = '';
    renderWebhooks();
    toast('Webhook ditambahkan', 'success');
  } catch(e) { toast('Webhook error: ' + e.message, 'error'); }
}

async function renderWebhooks() {
  const container = el('webhooks-list');
  if (!container) return;
  let eps = [];
  try { eps = await window.api.webhookList(); } catch(e) { console.warn('[webhook] list:', e?.message); return; }
  if (!eps.length) { container.innerHTML = '<p style="font-size:12px;color:var(--text-muted)">Belum ada webhook terdaftar.</p>'; return; }
  container.innerHTML = eps.map(ep => `
    <div class="webhook-item">
      <div class="webhook-item-info"><div class="webhook-url">${escHtml(ep.url)}</div><div class="webhook-events">Events: ${ep.events.join(', ')} · Status: ${ep.lastStatus||'—'}</div></div>
      <div class="webhook-item-actions">
        <button class="btn btn-secondary btn-sm" onclick="testWebhookUI('${ep.id}')">Test</button>
        <button class="btn btn-danger btn-sm" onclick="removeWebhookUI('${ep.id}')">🗑</button>
      </div>
    </div>`).join('');
}

async function testWebhookUI(id) {
  toast('Mengirim test ping...', 'info');
  try {
    const r = await window.api.webhookTest(id);
    r.success ? toast('✅ Webhook test berhasil', 'success') : toast(`❌ Gagal: ${r.error}`, 'error');
  } catch(e) { toast('Webhook test error: ' + e.message, 'error'); }
}
async function removeWebhookUI(id) {
  try { await window.api.webhookRemove(id); renderWebhooks(); toast('Webhook dihapus', 'info'); }
  catch(e) { toast('Hapus webhook gagal: ' + e.message, 'error'); }
}

// ─────────────────────────────────────────────
// YouTube API (F11)
// ─────────────────────────────────────────────
async function connectYouTube() {
  const clientId = el('yt-client-id')?.value.trim();
  const clientSecret = el('yt-client-secret')?.value.trim();
  if (!clientId || !clientSecret) { toast('Isi Client ID dan Client Secret', 'warn'); return; }
  toast('Membuka browser untuk autentikasi...', 'info');
  try {
    const tokens = await window.api.ytOAuthStart(clientId, clientSecret);
    if (tokens?.access_token) {
      await window.api.ytSaveTokens(tokens);
      ytAccessToken = tokens.access_token;
      const ytStatus = el('yt-auth-status');
      if (ytStatus) { ytStatus.textContent = '✅ Terhubung ke YouTube'; ytStatus.style.color = '#22c55e'; }
      const logoutBtn = el('yt-logout-btn');
      if (logoutBtn) logoutBtn.style.display = '';
      toast('YouTube terhubung!', 'success');
    }
  } catch(e) { toast(`OAuth gagal: ${e.message}`, 'error'); }
}

async function logoutYouTube() {
  try { await window.api.ytClearTokens(); } catch(e) { console.warn('[youtube] clearTokens:', e?.message); }
  ytAccessToken = null;
  const ytStatus = el('yt-auth-status');
  if (ytStatus) { ytStatus.textContent = 'Belum terhubung'; ytStatus.style.color = ''; }
  const logoutBtn = el('yt-logout-btn');
  if (logoutBtn) logoutBtn.style.display = 'none';
  toast('Logout YouTube berhasil', 'success');
}

async function refreshBroadcasts() {
  if (!ytAccessToken) { toast('Login YouTube terlebih dahulu', 'warn'); return; }
  const container = el('broadcasts-list');
  container.innerHTML = '<p style="font-size:12px;color:var(--text-muted)">Memuat...</p>';
  try {
    const items = await window.api.ytGetBroadcasts(ytAccessToken, 'upcoming');
    if (!items.length) { container.innerHTML = '<p style="font-size:12px;color:var(--text-muted)">Tidak ada broadcast upcoming.</p>'; return; }
    container.innerHTML = items.map(b => `
      <div class="broadcast-item">
        <div class="broadcast-info"><div class="broadcast-title">${escHtml(b.snippet?.title||'')}</div><div class="broadcast-meta">${b.status?.lifeCycleStatus||''} · ${b.snippet?.scheduledStartTime?new Date(b.snippet.scheduledStartTime).toLocaleString('id-ID'):'-'}</div></div>
        <div class="broadcast-actions"><span class="badge badge-scheduled" style="font-size:10px">${b.status?.lifeCycleStatus||''}</span></div>
      </div>`).join('');
  } catch(e) { container.innerHTML = `<p style="font-size:12px;color:#f87171">Error: ${e.message}</p>`; }
}

async function createBroadcastUI() {
  if (!ytAccessToken) { toast('Login YouTube terlebih dahulu', 'warn'); return; }
  const title = prompt('Judul broadcast:');
  if (!title) return;
  try {
    const b = await window.api.ytCreateBroadcast(ytAccessToken, { title, scheduledStartTime: new Date(Date.now()+300000).toISOString() });
    toast(`Broadcast "${title}" dibuat (ID: ${b.broadcastId})`, 'success');
    refreshBroadcasts();
  } catch(e) { toast(`Gagal: ${e.message}`, 'error'); }
}

// ─────────────────────────────────────────────
// Hotkeys (F17)
// ─────────────────────────────────────────────
async function loadHotkeys() {
  try {
    hotkeysCurrent = await window.api.hotkeysGet();
    const map = { 'start-stream':'hk-start-stream','stop-all':'hk-stop-all','toggle-window':'hk-toggle-window','save-clip':'hk-save-clip' };
    for (const [action, elemId] of Object.entries(map)) {
      const e = el(elemId);
      if (e) e.textContent = hotkeysCurrent[action] || '—';
    }
  } catch(e) { console.warn('[hotkeys] load:', e?.message); }
}

async function editHotkey(action) {
  const current = hotkeysCurrent[action] || '';
  const newCombo = prompt(`Masukkan kombinasi baru untuk "${action}":\n(contoh: CommandOrControl+Shift+S)\nKosongkan untuk menonaktifkan`, current);
  if (newCombo === null) return;
  try {
    const result = await window.api.hotkeysUpdate(action, newCombo.trim());
    if (result?.success !== false) {
      hotkeysCurrent[action] = newCombo;
      loadHotkeys();
      toast(`Hotkey "${action}" diperbarui`, 'success');
    } else {
      toast(`Gagal: ${result?.error}`, 'error');
    }
  } catch(e) { toast('Update hotkey gagal: ' + e.message, 'error'); }
}

// ─────────────────────────────────────────────
// Collapsible
// ─────────────────────────────────────────────
function toggleCollapse(id) {
  const panel = el(id);
  panel.style.display = panel.style.display === 'none' ? '' : 'none';
}

// ─────────────────────────────────────────────
// Tabs
// ─────────────────────────────────────────────
function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  const btn = document.querySelector(`[onclick="switchTab('${name}')"]`);
  const panel = el(`tab-${name}`);
  if (btn)   btn.classList.add('active');
  if (panel) panel.classList.add('active');
  if (name === 'webhooks') renderWebhooks();
}

// ─────────────────────────────────────────────
// Modal helpers
// ─────────────────────────────────────────────
function openModal(id)  { el(id)?.classList.add('open'); }
function closeModal(id) { el(id)?.classList.remove('open'); }

// ─────────────────────────────────────────────
// Toast
// ─────────────────────────────────────────────
function toast(msg, type = 'info') {
  const icons = { success:'✅', error:'❌', warn:'⚠️', info:'ℹ️' };
  const div = document.createElement('div');
  div.className = `toast ${type}`;
  div.innerHTML = `<span>${icons[type]||''}</span><span>${escHtml(msg)}</span>`;
  el('toast-container').appendChild(div);
  setTimeout(() => { div.style.animation = 'fadeOut .3s forwards'; setTimeout(() => div.remove(), 300); }, 3500);
}

// ─────────────────────────────────────────────
// Utility
// ─────────────────────────────────────────────
function el(id) { return document.getElementById(id); }
function escHtml(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
// ─────────────────────────────────────────────
// Quality Presets
// ─────────────────────────────────────────────
let qualityPresets = {};
let currentPreset = null;
let hardwareCapabilities = null;

async function initQualityPresets() {
  try {
    qualityPresets = await window.api.qualityGetPresets();
    hardwareCapabilities = await window.api.qualityDetectHardware();
    
    // Populate preset selector if it exists
    const presetSelect = el('quality-preset-select');
    if (presetSelect) {
      presetSelect.innerHTML = '<option value="">-- ' + t('quality.select_preset') + ' --</option>';
      for (const [key, preset] of Object.entries(qualityPresets)) {
        if (!preset.isCustom) {
          const opt = document.createElement('option');
          opt.value = key;
          opt.textContent = t(`quality.preset.${key}.name`) || preset.name;
          presetSelect.appendChild(opt);
        }
      }
    }
    
    // Get recommended preset
    const recommendation = await window.api.qualityRecommend();
    if (recommendation && recommendation.recommended) {
      toast(t('quality.recommended_preset', { preset: recommendation.recommended }), 'info');
    }
  } catch (error) {
    console.error('Failed to initialize quality presets:', error);
  }
}

async function applyQualityPreset(presetKey) {
  if (!presetKey) return;
  
  try {
    const preset = await window.api.qualityGetPreset(presetKey);
    if (!preset) {
      toast(t('quality.preset_not_found'), 'error');
      return;
    }
    
    currentPreset = presetKey;
    
    // Apply preset to UI elements
    const qualitySelect = el('quality');
    const bitrateInput = el('bitrate');
    const fpsInput = el('fps');
    const encoderSelect = el('encoder');
    
    // Map resolution to quality dropdown
    const resolutionMap = {
      '854x480': '480p',
      '1280x720': '720p',
      '1920x1080': '1080p',
      '3840x2160': '4K'
    };
    
    const resKey = `${preset.resolution.width}x${preset.resolution.height}`;
    const qualityValue = resolutionMap[resKey] || '720p';
    
    if (qualitySelect) qualitySelect.value = qualityValue;
    if (bitrateInput) bitrateInput.value = preset.bitrate;
    if (fpsInput) fpsInput.value = preset.fps;
    if (encoderSelect && preset.encoder) {
      // Map encoder names
      const encoderMap = {
        'libx264': 'x264',
        'h264_nvenc': 'nvenc',
        'h264_qsv': 'qsv',
        'h264_amf': 'amf'
      };
      encoderSelect.value = encoderMap[preset.encoder] || 'x264';
    }
    
    // Update audio settings if available
    const audioBitrateInput = el('audio-bitrate');
    if (audioBitrateInput && preset.audioBitrate) {
      audioBitrateInput.value = preset.audioBitrate;
    }
    
    toast(t('quality.preset_applied', { preset: preset.name }), 'success');
    
    // Show bandwidth requirements
    const bandwidth = await window.api.qualityCalculateBandwidth(presetKey);
    if (bandwidth) {
      showBandwidthInfo(bandwidth);
    }
  } catch (error) {
    console.error('Failed to apply preset:', error);
    toast(t('quality.preset_apply_failed'), 'error');
  }
}

function showBandwidthInfo(bandwidth) {
  const info = `
    ${t('quality.bandwidth.video')}: ${bandwidth.videoBitrate} kbps
    ${t('quality.bandwidth.audio')}: ${bandwidth.audioBitrate} kbps
    ${t('quality.bandwidth.total')}: ${bandwidth.totalBitrate} kbps
    ${t('quality.bandwidth.recommended')}: ${bandwidth.recommendedUploadSpeed} Mbps
  `;
  
  const bandwidthInfo = el('bandwidth-info');
  if (bandwidthInfo) {
    bandwidthInfo.textContent = info;
    bandwidthInfo.style.display = 'block';
  }
}

async function showQualityPresetComparison() {
  try {
    const comparison = await window.api.qualityGetComparison();
    const modal = el('quality-comparison-modal');
    const tbody = el('quality-comparison-tbody');
    
    if (!modal || !tbody) return;
    
    tbody.innerHTML = '';
    
    comparison.forEach(preset => {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${t(`quality.preset.${preset.key}.name`) || preset.name}</td>
        <td>${preset.resolution}</td>
        <td>${preset.fps}</td>
        <td>${preset.bitrate} kbps</td>
        <td>${preset.minUploadSpeed} Mbps</td>
        <td>${preset.recommendedCPU || '-'} ${t('quality.cores')}</td>
        <td>${preset.recommendedRAM || '-'} GB</td>
        <td>${preset.requiresGPU ? t('common.yes') : t('common.no')}</td>
        <td><button class="btn-sm" onclick="applyQualityPreset('${preset.key}')">${t('quality.apply')}</button></td>
      `;
      tbody.appendChild(row);
    });
    
    modal.style.display = 'flex';
  } catch (error) {
    console.error('Failed to show comparison:', error);
    toast(t('quality.comparison_failed'), 'error');
  }
}

function closeQualityComparisonModal() {
  const modal = el('quality-comparison-modal');
  if (modal) modal.style.display = 'none';
}

async function testBandwidth() {
  const testBtn = el('test-bandwidth-btn');
  const resultDiv = el('bandwidth-test-result');
  
  if (testBtn) {
    testBtn.disabled = true;
    testBtn.textContent = t('quality.testing_bandwidth');
  }
  
  try {
    const result = await window.api.qualityTestBandwidth();
    
    if (resultDiv) {
      resultDiv.innerHTML = `
        <div class="bandwidth-result">
          <p><strong>${t('quality.bandwidth.download')}:</strong> ${result.downloadSpeed} Mbps</p>
          <p><strong>${t('quality.bandwidth.upload')}:</strong> ${result.uploadSpeed} Mbps</p>
          <p><strong>${t('quality.bandwidth.latency')}:</strong> ${result.latency} ms</p>
          <p><strong>${t('quality.bandwidth.jitter')}:</strong> ${result.jitter} ms</p>
        </div>
      `;
      resultDiv.style.display = 'block';
    }
    
    // Get recommended preset based on upload speed
    const recommendation = await window.api.qualityRecommend(result.uploadSpeed);
    if (recommendation && recommendation.recommended) {
      toast(t('quality.recommended_for_bandwidth', { 
        preset: t(`quality.preset.${recommendation.recommended}.name`),
        speed: result.uploadSpeed 
      }), 'info');
    }
  } catch (error) {
    console.error('Bandwidth test failed:', error);
    toast(t('quality.bandwidth_test_failed'), 'error');
  } finally {
    if (testBtn) {
      testBtn.disabled = false;
      testBtn.textContent = t('quality.test_bandwidth');
    }
  }
}

async function showQuickSetupWizard() {
  const modal = el('quick-setup-modal');
  if (!modal) return;
  
  try {
    // Get hardware capabilities
    const hardware = await window.api.qualityDetectHardware();
    const recommendation = await window.api.qualityRecommend();
    
    const wizardContent = el('quick-setup-content');
    if (wizardContent) {
      wizardContent.innerHTML = `
        <h3>${t('quality.wizard.title')}</h3>
        <div class="wizard-step">
          <h4>${t('quality.wizard.system_info')}</h4>
          <p><strong>${t('quality.wizard.cpu')}:</strong> ${hardware.cpu.cores} ${t('quality.cores')} - ${hardware.cpu.model}</p>
          <p><strong>${t('quality.wizard.ram')}:</strong> ${hardware.memory.totalGB} GB</p>
          <p><strong>${t('quality.wizard.gpu')}:</strong> ${hardware.gpu.available ? hardware.gpu.name : t('quality.wizard.no_gpu')}</p>
        </div>
        <div class="wizard-step">
          <h4>${t('quality.wizard.recommendation')}</h4>
          <p>${t('quality.wizard.recommended_preset')}: <strong>${t(`quality.preset.${recommendation.recommended}.name`)}</strong></p>
          <p>${t(`quality.preset.${recommendation.recommended}.description`)}</p>
          <button class="btn-primary" onclick="applyQualityPreset('${recommendation.recommended}'); closeQuickSetupWizard();">
            ${t('quality.wizard.apply_and_close')}
          </button>
        </div>
        <div class="wizard-step">
          <h4>${t('quality.wizard.alternatives')}</h4>
          <ul>
            ${recommendation.alternatives.map(alt => `
              <li>
                ${t(`quality.preset.${alt}.name`)} - 
                <button class="btn-sm" onclick="applyQualityPreset('${alt}'); closeQuickSetupWizard();">
                  ${t('quality.apply')}
                </button>
              </li>
            `).join('')}
          </ul>
        </div>
      `;
    }
    
    modal.style.display = 'flex';
  } catch (error) {
    console.error('Failed to show quick setup wizard:', error);
    toast(t('quality.wizard_failed'), 'error');
  }
}

function closeQuickSetupWizard() {
  const modal = el('quick-setup-modal');
  if (modal) modal.style.display = 'none';
}

async function exportQualityPreset() {
  if (!currentPreset) {
    toast(t('quality.no_preset_selected'), 'error');
    return;
  }
  
  try {
    const presetData = await window.api.qualityExportPreset(currentPreset);
    const blob = new Blob([presetData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `preset-${currentPreset}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast(t('quality.preset_exported'), 'success');
  } catch (error) {
    console.error('Failed to export preset:', error);
    toast(t('quality.export_failed'), 'error');
  }
}

async function importQualityPreset() {
  try {
    const file = await window.api.pickFile({ filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (!file) return;
    
    const response = await fetch(`file://${file}`);
    const presetData = await response.text();
    
    const presetKey = await window.api.qualityImportPreset(presetData);
    toast(t('quality.preset_imported'), 'success');
    
    // Refresh preset list
    await initQualityPresets();
  } catch (error) {
    console.error('Failed to import preset:', error);
    toast(t('quality.import_failed'), 'error');
  }
}

// ═══════════════════════════════════════════════════════
// v4.0 TIER 1 FEATURES
// ═══════════════════════════════════════════════════════

// ─────────────────────────────────────────────
// F19: Source Mode (File / Desktop / Window)
// ─────────────────────────────────────────────

function setSourceMode(mode) {
  _srcMode = mode;
  ['file','desktop','window'].forEach(m => {
    const btn = el(`src-btn-${m}`);
    if (btn) btn.classList.toggle('active', m === _srcMode);
    const panel = el(`src-${m}-panel`);
    if (panel) panel.style.display = m === _srcMode ? '' : 'none';
  });
}

async function refreshWindowList() {
  const sel = el('window-list-select');
  if (!sel) return;
  sel.innerHTML = '<option value="">Memuat...</option>';
  try {
    const wins = await window.api.listWindows();
    sel.innerHTML = '<option value="">Pilih window...</option>';
    wins.forEach(w => {
      const opt = document.createElement('option');
      opt.value = w.title;
      opt.textContent = `${w.title} (PID: ${w.pid})`;
      sel.appendChild(opt);
    });
    toast(`${wins.length} window ditemukan`, 'info');
  } catch(e) {
    sel.innerHTML = '<option value="">Gagal memuat</option>';
    toast('Gagal list windows: ' + e.message, 'error');
  }
}

async function startScreenCaptureLive() {
  if (selectedChannelIndex < 0) { toast('Pilih channel terlebih dahulu', 'error'); return; }
  const ch = appData.channels[selectedChannelIndex];
  const resMap = {
    '16:9': { '480p':'854x480','720p':'1280x720','1080p':'1920x1080','4K':'3840x2160' },
    '9:16': { '480p':'480x854','720p':'720x1280','1080p':'1080x1920','4K':'2160x3840' },
    '1:1':  { '480p':'480x480','720p':'720x720','1080p':'1080x1080','4K':'2160x2160' },
    '4:3':  { '480p':'640x480','720p':'960x720','1080p':'1440x1080','4K':'2880x2160' },
  };
  const bmap = { '480p':'1500k','720p':'3000k','1080p':'6000k','4K':'15000k' };
  const quality = el('quality')?.value || '1080p';
  const aspect  = el('aspect-ratio')?.value || '16:9';
  const res     = (resMap[aspect] || resMap['16:9'])[quality] || '1280x720';
  const vb      = bmap[quality] || '3000k';

  const cfg = {
    mode:         _srcMode,
    windowTitle:  _srcMode === 'window' ? (el('window-list-select')?.value || '') : '',
    framerate:    30,
    captureAudio: true,
    rtmpUrl:      `${ch.rtmpUrl}/${ch.streamKey}`,
    resolution:   res,
    videoBitrate: vb,
  };

  try {
    toast(`Memulai screen capture (${_srcMode})...`, 'info');
    const result = await window.api.startScreenCapture(cfg);
    if (result.success) {
      currentStreamIds.add(result.streamId);
      updateLiveMonitor(true);
      addStreamItemToMonitor(result.streamId, `[SCREEN] ${_srcMode}`, ch.name, quality);
      toast('Screen capture dimulai! 🖥', 'success');
    } else {
      toast(`Gagal: ${result.error}`, 'error');
      appendLog(`[SCREEN ERROR] ${result.error}`, true);
    }
  } catch(e) {
    console.error('[startScreenCaptureLive]', e);
    toast('Gagal screen capture: ' + e.message, 'error');
    appendLog(`[SCREEN ERROR] ${e.message}`, true);
  }
}

// ─────────────────────────────────────────────
// F20: BGM
// ─────────────────────────────────────────────
async function pickBGM() {
  try {
    const p = await window.api.pickFile([{ name: 'Audio', extensions: ['mp3','aac','ogg','wav','m4a','flac'] }]);
    if (p) { bgmPath = p; if(el('bgm-path-display')) el('bgm-path-display').value = p.split(/[\\\/]/).pop(); }
  } catch(e) { console.warn('[pick] bgm:', e?.message); }
}

// ─────────────────────────────────────────────
// F22: Chroma Key UI toggle
// ─────────────────────────────────────────────
function toggleChromaKeyUI() {
  const enabled = el('chroma-key-enabled')?.checked;
  if (el('chroma-key-opts')) el('chroma-key-opts').style.display = enabled ? '' : 'none';
}

// ─────────────────────────────────────────────
// F18: Recording
// ─────────────────────────────────────────────
async function onRecordToggle() {
  const enabled = el('record-enabled')?.checked;
  if (el('record-opts')) el('record-opts').style.display = enabled ? '' : 'none';
  if (enabled && !recordDir) {
    try {
      recordDir = await window.api.getDefaultRecordingDir();
      if (el('record-dir-display')) el('record-dir-display').value = recordDir;
    } catch(e) { console.warn('[record] getDefaultDir:', e?.message); }
  }
}

async function pickRecordDir() {
  try {
    const p = await window.api.pickRecordingDir();
    if (p) { recordDir = p; if(el('record-dir-display')) el('record-dir-display').value = p; }
  } catch(e) { console.warn('[record] pickDir:', e?.message); }
}

// ─────────────────────────────────────────────
// F29: Bandwidth / Encode Speed Test
// ─────────────────────────────────────────────
async function runBandwidthTest() {
  const quality = el('quality')?.value || '1080p';
  const btn     = el('bwtest-btn');
  const result  = el('bwtest-result');
  if (!result) return;

  if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
  result.className = 'bwtest-result';
  result.innerHTML = '<span class="bwtest-spinner"></span>&nbsp;Testing encode speed...';
  result.style.display = 'flex';

  try {
    const r = await window.api.bandwidthTest(quality);
    const cls = r.status === 'PASS' ? 'pass' : r.status === 'WARNING' ? 'warning' : r.status === 'ERROR' ? 'error' : 'fail';
    result.className = `bwtest-result ${cls}`;
    const fps = r.fps ? ` &nbsp;·&nbsp; fps: ${r.fps}` : '';
    result.innerHTML = escHtml(r.message) + fps;
  } catch(e) {
    result.className = 'bwtest-result error';
    result.textContent = '❌ Test gagal: ' + e.message;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔍 Test'; }
  }
}

// ═══════════════════════════════════════════════════════
// TUBELIVE v4.0 TIER 2 FEATURES
// ═══════════════════════════════════════════════════════

// ─────────────────────────────────────────────
// F31: Stream Analytics — Viewer Count
// ─────────────────────────────────────────────
let _viewerCountTimer = null;
let _activeBroadcastVideoId = null;

async function startViewerCountPoll() {
  if (!ytAccessToken) return;
  stopViewerCountPoll();
  // Get active broadcast first
  try {
    const info = await window.api.ytGetActiveBroadcast(ytAccessToken);
    if (info && info.videoId) {
      _activeBroadcastVideoId = info.videoId;
      el('viewer-count-widget').style.display = '';
      await _pollViewerCount();
      _viewerCountTimer = setInterval(_pollViewerCount, 30000);
    }
  } catch (e) { console.warn('[viewerPoll]', e?.message); }
}

async function _pollViewerCount() {
  if (!ytAccessToken || !_activeBroadcastVideoId) return;
  try {
    const r = await window.api.ytGetViewers(ytAccessToken, _activeBroadcastVideoId);
    const val = r?.viewers != null ? r.viewers : '--';
    const w = el('viewer-count-val');
    if (w) w.textContent = val;
  } catch (e) { console.warn('[viewers] poll error:', e.message); }
}

function stopViewerCountPoll() {
  if (_viewerCountTimer) { clearInterval(_viewerCountTimer); _viewerCountTimer = null; }
  _activeBroadcastVideoId = null;
  const w = el('viewer-count-widget');
  if (w) w.style.display = 'none';
}

// ─────────────────────────────────────────────
// F25: Subtitle Burn-in
// ─────────────────────────────────────────────
let subtitlePath = '';

async function pickSubtitleFile() {
  try {
    const p = await window.api.pickSubtitle();
    if (p) {
      subtitlePath = p;
      const d = el('subtitle-path-display');
      if (d) d.value = p.split(/[\\\/]/).pop();
    }
  } catch(e) { console.warn('[pick] subtitle:', e?.message); }
}

function clearSubtitle() {
  subtitlePath = '';
  const d = el('subtitle-path-display');
  if (d) d.value = '';
}

// ─────────────────────────────────────────────
// F28: Data Ticker
// ─────────────────────────────────────────────
let _tickerActive = false;
let _tickerChatActive = false; // true when chat overlay is running

function toggleTickerUI() {
  const enabled = el('ticker-enabled')?.checked;
  if (el('ticker-opts')) el('ticker-opts').style.display = enabled ? '' : 'none';
}

async function toggleTickerActive() {
  const btn = el('ticker-toggle-btn');
  const statusDiv = el('ticker-status-display');

  if (_tickerActive) {
    await window.api.tickerStop();
    _tickerActive = false;
    if (btn) btn.textContent = '▶ Mulai Ticker';
    if (statusDiv) statusDiv.style.display = 'none';
    toast('Data Ticker dihentikan', 'info');
  } else {
    const url = el('ticker-url')?.value?.trim();
    if (!url) { toast('URL ticker wajib diisi', 'error'); return; }
    const cfg = {
      url,
      jsonKey:      el('ticker-jsonkey')?.value?.trim() || null,
      prefix:       el('ticker-prefix')?.value || '',
      suffix:       el('ticker-suffix')?.value || '',
      intervalSecs: parseInt(el('ticker-interval')?.value) || 10,
    };
    try {
      const r = await window.api.tickerStart(cfg);
      if (r.success) {
        _tickerActive = true;
        if (btn) btn.textContent = '⏹ Stop Ticker';
        if (statusDiv) {
          statusDiv.style.display = '';
          statusDiv.textContent = `✅ Aktif — menulis ke ${r.tickerFile}`;
        }
        toast('Data Ticker dimulai', 'success');
      } else {
        toast('Ticker error: ' + (r.error || 'unknown'), 'error');
      }
    } catch(e) {
      toast('Ticker error: ' + e.message, 'error');
    }
  }
}

// ─────────────────────────────────────────────
// F23: Preview Window
// ─────────────────────────────────────────────
async function startPreviewUI() {
  const vp = videoPath1 || videoPath2;
  if (!vp && _srcMode === 'file') {
    toast('Pilih file video terlebih dahulu', 'error');
    return;
  }
  const btn     = el('preview-btn');
  const stopBtn = el('preview-stop-btn');
  try {
    const r = await window.api.startPreview({ videoPath: vp });
    if (r.success) {
      if (btn)     btn.style.display     = 'none';
      if (stopBtn) stopBtn.style.display = '';
      toast(`Preview dimulai (${r.method})`, 'success');
    } else {
      toast('Preview gagal: ' + (r.error || 'unknown'), 'error');
    }
  } catch(e) {
    toast('Preview error: ' + e.message, 'error');
  }
}

async function stopPreviewUI() {
  try { await window.api.stopPreview(); } catch(e) { console.warn('[preview] stop:', e?.message); }
  const btn     = el('preview-btn');
  const stopBtn = el('preview-stop-btn');
  if (btn)     btn.style.display     = '';
  if (stopBtn) stopBtn.style.display = 'none';
  toast('Preview dihentikan', 'info');
}

// ─────────────────────────────────────────────
// F26: Clip Saver
// ─────────────────────────────────────────────
async function clipSaveUI() {
  const durationStr = prompt('Durasi clip (detik):', '60');
  const duration = parseInt(durationStr);
  if (!duration || duration < 5) { toast('Durasi tidak valid', 'error'); return; }

  toast('Menyimpan clip...', 'info');
  try {
    const r = await window.api.clipSave({ durationSecs: duration });
    if (r.success) {
      toast(`✅ Clip disimpan: ${r.outputPath?.split(/[\\\/]/).pop()}`, 'success');
    } else {
      toast('Clip error: ' + (r.error || 'Buffer mungkin belum aktif'), 'error');
    }
  } catch(e) {
    toast('Clip error: ' + e.message, 'error');
  }
}

// ─────────────────────────────────────────────
// F21: Scene Switcher
// ─────────────────────────────────────────────
let _scenes = [];

async function loadAndRenderScenes() {
  try { _scenes = await window.api.sceneList(); renderScenesGrid(); }
  catch(e) { console.warn('[scenes] load:', e?.message); }
}

function renderScenesGrid() {
  const grid  = el('scenes-grid');
  const empty = el('scenes-empty');
  if (!grid) return;

  if (_scenes.length === 0) {
    grid.innerHTML = '';
    if (empty) empty.style.display = '';
    return;
  }
  if (empty) empty.style.display = 'none';

  grid.innerHTML = _scenes.map(s => `
    <div class="scene-card" id="scene-card-${s.id}">
      <div class="scene-card-name">🎬 ${escHtml(s.name)}</div>
      <div class="scene-card-meta">📹 ${escHtml((s.videoPath || 'Screen').split(/[\\\/]/).pop())}</div>
      <div class="scene-card-meta">🎚 ${s.quality || '720p'} · ${s.aspectRatio || '16:9'} · ${s.loop ? '🔁' : '▶'}</div>
      <div class="scene-card-actions">
        <button class="btn btn-primary btn-sm flex1" onclick="switchSceneUI('${s.id}')">🔀 Switch</button>
        <button class="btn btn-secondary btn-sm" onclick="deleteSceneUI('${s.id}')">🗑</button>
      </div>
    </div>
  `).join('');
}

function openSaveSceneModal() {
  if (el('scene-name-input')) el('scene-name-input').value = '';
  openModal('modal-save-scene');
}

async function doSaveScene() {
  const name = el('scene-name-input')?.value?.trim();
  if (!name) { toast('Nama scene wajib diisi', 'error'); return; }

  // Build scene from current dashboard state
  const overlayOpts = buildOverlayOptsFromUI();
  const audioOpts   = buildAudioOptsFromUI();
  const bgmOpts     = buildBGMOptsFromUI();

  const scene = {
    name,
    videoPath:   videoPath1 || videoPath2 || '',
    quality:     el('quality')?.value     || '720p',
    aspectRatio: el('aspect-ratio')?.value || '16:9',
    loop:        el('loop-video')?.checked !== false,
    overlayOpts,
    audioOpts,
    bgmPath:     bgmPath,
    bgmVolume:   parseInt(el('bgm-volume')?.value) || 30,
    sourceMode:  _srcMode,
    windowTitle: el('window-list-select')?.value || '',
  };

  try {
    await window.api.sceneSave(scene);
    await loadAndRenderScenes();
    closeModal('modal-save-scene');
    toast(`Scene "${name}" disimpan`, 'success');
  } catch(e) {
    toast('Gagal simpan scene: ' + e.message, 'error');
  }
}

async function switchSceneUI(sceneId) {
  const scene = _scenes.find(s => s.id === sceneId);
  if (!scene) return;

  const ch = appData.channels?.[selectedChannelIndex >= 0 ? selectedChannelIndex : 0];
  if (!ch) { toast('Pilih channel terlebih dahulu', 'error'); return; }

  toast(`Switching ke scene "${scene.name}"...`, 'info');

  // Update UI to reflect scene
  if (scene.videoPath && el('video-path-display')) {
    videoPath1 = scene.videoPath;
    el('video-path-display').value = scene.videoPath.split(/[\\\/]/).pop();
  }
  if (el('quality'))       el('quality').value       = scene.quality || '720p';
  if (el('aspect-ratio'))  el('aspect-ratio').value  = scene.aspectRatio || '16:9';
  if (el('loop-video'))    el('loop-video').checked   = scene.loop !== false;
  if (scene.bgmPath) { bgmPath = scene.bgmPath; }

  // Mark active card
  document.querySelectorAll('.scene-card').forEach(c => c.classList.remove('active'));
  const card = el(`scene-card-${sceneId}`);
  if (card) card.classList.add('active');

  try {
    const r = await window.api.sceneSwitch(sceneId, {
      rtmpUrl:     ch.rtmpUrl,
      streamKey:   ch.streamKey,
      channelName: ch.name,
    });
    if (r.success) {
      currentStreamIds.add(r.streamId);
      streamItemsData[r.streamId] = { cfg: { title: scene.name } };
      updateLiveIndicator();
      toast(`Scene "${scene.name}" live!`, 'success');
      if (ytAccessToken) startViewerCountPoll();
    } else {
      toast('Switch scene gagal: ' + (r.error || ''), 'error');
    }
  } catch(e) {
    toast('Switch error: ' + e.message, 'error');
  }
}

async function deleteSceneUI(sceneId) {
  const scene = _scenes.find(s => s.id === sceneId);
  if (!confirm(`Hapus scene "${scene?.name}"?`)) return;
  try { await window.api.sceneDelete(sceneId); await loadAndRenderScenes(); toast('Scene dihapus', 'info'); }
  catch(e) { toast('Hapus scene gagal: ' + e.message, 'error'); }
}

// ─────────────────────────────────────────────
// F27: RTMP Relay
// ─────────────────────────────────────────────
async function relayStartUI() {
  const port      = parseInt(el('relay-port')?.value) || 1935;
  const streamKey = el('relay-stream-key')?.value?.trim() || 'stream';

  // Use selected simulcast channels as targets
  const targets = [];
  document.querySelectorAll('.simulcast-channel-check:checked').forEach(cb => {
    const idx = parseInt(cb.dataset.idx);
    const ch = appData.channels?.[idx];
    if (ch) targets.push({ rtmpUrl: ch.rtmpUrl, streamKey: ch.streamKey });
  });

  if (targets.length === 0) {
    toast('Centang minimal 1 channel di Simulcast sebagai target relay', 'error');
    return;
  }

  try {
    const r = await window.api.relayStart({ port, streamKey, targets });
    if (r.success) {
      const st = el('relay-status-text');
      if (st) { st.textContent = '🔴 Aktif — menunggu koneksi'; st.classList.add('active'); }
      const ingestUrl = el('relay-ingest-url');
      if (ingestUrl) ingestUrl.style.display = '';
      const ingestDisp = el('relay-ingest-display');
      if (ingestDisp) ingestDisp.value = r.ingestUrl;
      toast('RTMP Relay dimulai: ' + r.ingestUrl, 'success');
    } else {
      toast('Relay error: ' + (r.error || 'unknown'), 'error');
    }
  } catch(e) {
    toast('Relay error: ' + e.message, 'error');
  }
}

async function relayStopUI() {
  try { await window.api.relayStop(); } catch(e) { console.error('[relay] stop:', e); }
  const st = el('relay-status-text');
  if (st) { st.textContent = 'Tidak aktif'; st.classList.remove('active'); }
  const ingestUrl = el('relay-ingest-url');
  if (ingestUrl) ingestUrl.style.display = 'none';
  toast('RTMP Relay dihentikan', 'info');
}

function copyRelayUrl() {
  const url = el('relay-ingest-display')?.value;
  if (url) {
    navigator.clipboard.writeText(url).then(() => toast('URL disalin!', 'success')).catch(() => {
      el('relay-ingest-display').select();
      document.execCommand('copy');
      toast('URL disalin!', 'success');
    });
  }
}

// ─────────────────────────────────────────────
// F24: YouTube Chat Overlay
// ─────────────────────────────────────────────
function toggleChatOverlayUI() {
  const enabled = el('chat-overlay-enabled')?.checked;
  if (el('chat-overlay-opts')) el('chat-overlay-opts').style.display = enabled ? '' : 'none';
}

async function startChatOverlayUI() {
  if (!ytAccessToken) {
    toast('Hubungkan akun YouTube terlebih dahulu', 'error');
    return;
  }
  try {
    // Get active broadcast chat ID
    const info = await window.api.ytGetActiveBroadcast(ytAccessToken);
    if (!info?.activeLiveChatId) {
      toast('Tidak ada live chat aktif ditemukan', 'error');
      return;
    }
    const r = await window.api.chatOverlayStart({
      accessToken:   ytAccessToken,
      liveChatId:    info.activeLiveChatId,
      maxMessages:   parseInt(el('chat-max-messages')?.value) || 5,
      pollIntervalMs: 8000,
    });
    if (r.success) {
      const cs = el('chat-overlay-status'); if (cs) cs.textContent = '🟢 Aktif';
      _tickerChatActive = true;
      toast('Chat overlay dimulai', 'success');
    } else {
      toast('Chat overlay error: ' + (r.error || ''), 'error');
    }
  } catch(e) {
    toast('Chat overlay error: ' + e.message, 'error');
  }
}

async function stopChatOverlayUI() {
  try { await window.api.chatOverlayStop(); } catch(e) { console.error('[chat overlay] stop:', e); }
  _tickerChatActive = false;
  const cs = el('chat-overlay-status'); if (cs) cs.textContent = 'Tidak aktif';
  toast('Chat overlay dihentikan', 'info');
}

// ─────────────────────────────────────────────
// Helpers: build opts from UI (used by scene save)
// ─────────────────────────────────────────────
function buildOverlayOptsFromUI() {
  return {
    crawlText:        el('crawl-text')?.value?.trim() || '',
    watermarkPath:    watermarkPath || '',
    watermarkPos:     el('watermark-pos')?.value || 'bottom-right',
    watermarkOpacity: (parseInt(el('watermark-opacity')?.value) || 100) / 100,
    showTimestamp:    false,
    chromaKey: {
      enabled:    el('chroma-key-enabled')?.checked || false,
      color:      el('chroma-color')?.value || '#00FF00',
      similarity: (parseInt(el('chroma-similarity')?.value) || 10) / 100,
      blend:      (parseInt(el('chroma-blend')?.value) || 5) / 100,
    },
    subtitlePath:     subtitlePath || '',
    subtitleFontSize: parseInt(el('subtitle-fontsize')?.value) || 18,
    subtitleFontColor:el('subtitle-fontcolor')?.value || 'white',
  };
}

function buildAudioOptsFromUI() {
  const src = el('audio-source')?.value;
  if (!src || src === 'file') return null;
  return {
    source:    src,
    micDevice: el('mic-device')?.value || '',
    micVolume: 1.0,
    fileVolume: 1.0,
  };
}

function buildBGMOptsFromUI() {
  if (!bgmPath) return null;
  return {
    bgmPath,
    bgmVolume:  (parseInt(el('bgm-volume')?.value) || 30) / 100,
    fileVolume: (parseInt(el('bgm-file-volume')?.value) || 100) / 100,
    loop:       el('bgm-loop')?.checked !== false,
  };
}

// ─────────────────────────────────────────────
// Page navigation hook — load scenes when entering scenes page
// ─────────────────────────────────────────────
const _origNavigate = typeof navigate === 'function' ? navigate : null;
// Extend navigate to load scenes
window._onNavigateScenes = loadAndRenderScenes;

// ═══════════════════════════════════════════════════════════════
// F32 — SCHEDULER UI (upgrade ke backend scheduler.js)
// ═══════════════════════════════════════════════════════════════

// Schedule type panel switcher (dipanggil dari onchange di modal)
function onSchedTypeChange() {
  const t = el('sch-type')?.value;
  const _once  = el('sch-once-panel');
  const _daily = el('sch-daily-panel');
  const _cron  = el('sch-cron-panel');
  if (_once)  _once.style.display  = t === 'once'  ? '' : 'none';
  if (_daily) _daily.style.display = t === 'daily' ? '' : 'none';
  if (_cron)  _cron.style.display  = t === 'cron'  ? '' : 'none';
}

let _schedEditId = null;
let _schedVideoPath = '';

async function loadSchedulerPage() {
  await renderSchedulerList();
  // Populate channel select in modal
  _populateScheduleChannelSelect();
  // Update stat-schedules badge
  try {
    const list = await window.api.schedulerList();
    const badge = el('stat-schedules');
    if (badge) badge.textContent = list.filter(s => s.enabled).length;
  } catch (e) { console.warn('[schedulerPage] badge:', e?.message); }
}

function _populateScheduleChannelSelect() {
  const sel = el('sch-channel-new');
  if (!sel) return;
  sel.innerHTML = appData.channels.map((ch, i) =>
    `<option value="${i}">${escHtml(ch.name)}</option>`
  ).join('');
}

async function renderSchedulerList() {
  const container = el('schedule-list-container');
  if (!container) return;

  let list = [];
  try { list = await window.api.schedulerList(); } catch (e) { console.warn('[scheduler]', e?.message); }

  if (!list.length) {
    container.innerHTML = '<div class="empty-state"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg><p>Belum ada jadwal stream</p></div>';
    return;
  }

  const typeLabel = { once: '⏱ Sekali', daily: '🔁 Harian', cron: '⚙ Cron' };
  const html = list.map(s => {
    const nextRun = s.nextRun ? new Date(s.nextRun).toLocaleString('id-ID') : '-';
    const lastRun = s.lastRun ? new Date(s.lastRun).toLocaleString('id-ID') : 'Belum pernah';
    const badgeClass = s.enabled ? 'badge-live' : 'badge-stopped';
    const badgeText  = s.enabled ? 'Aktif' : 'Nonaktif';
    return `
    <div class="schedule-item-card" id="scard-${s.id}">
      <div class="schedule-item-left">
        <div class="schedule-name">${escHtml(s.name)}</div>
        <div class="schedule-meta">
          ${typeLabel[s.type] || s.type} · ${escHtml(s.expression)} ·
          Berikutnya: <b>${nextRun}</b> · Terakhir: ${lastRun}
          ${s.stopAfterMins ? ` · Auto-stop ${s.stopAfterMins} mnt` : ''}
        </div>
      </div>
      <div class="schedule-item-right">
        <span class="badge ${badgeClass}">${badgeText}</span>
        <button class="btn btn-secondary btn-sm" onclick="toggleSchedule('${s.id}', ${!s.enabled})">
          ${s.enabled ? '⏸ Nonaktifkan' : '▶ Aktifkan'}
        </button>
        <button class="btn btn-secondary btn-sm" onclick="editSchedule('${s.id}')">✏ Edit</button>
        <button class="btn btn-danger btn-sm"    onclick="deleteScheduleNew('${s.id}')">🗑</button>
      </div>
    </div>`;
  }).join('');
  container.innerHTML = html;
  const _schedBadge = el('stat-schedules');
  if (_schedBadge) _schedBadge.textContent = list.filter(s => s.enabled).length;
}

function openAddSchedule() {
  _schedEditId = null;
  _schedVideoPath = '';
  const d = new Date(Date.now() + 3600000);
  const _name  = el('sch-name');        if (_name)  _name.value  = '';
  const _vid   = el('sch-video-display'); if (_vid)  _vid.value  = '';
  const _dur   = el('sch-duration');    if (_dur)   _dur.value   = '60';
  const _qual  = el('sch-quality');     if (_qual)  _qual.value  = '1080p';
  const _time  = el('sch-time');        if (_time)  _time.value  = d.toISOString().slice(0, 16);
  if (el('sch-type')) el('sch-type').value = 'once';
  _populateScheduleChannelSelect();
  openModal('modal-schedule');
}

function editSchedule(id) {
  window.api.schedulerGet(id).then(s => {
    if (!s) return;
    _schedEditId = id;
    el('sch-name').value = s.name || '';
    el('sch-duration').value = s.stopAfterMins || '';
    if (el('sch-type')) el('sch-type').value = s.type || 'once';
    // fill time/expression
    if (s.type === 'once' && el('sch-time')) el('sch-time').value = s.expression?.slice(0, 16) || '';
    else if (el('sch-cron-expr')) el('sch-cron-expr').value = s.expression || '';
    if (s.cfg?.videoPath) { _schedVideoPath = s.cfg.videoPath; el('sch-video-display').value = s.cfg.videoPath.split(/[\\/]/).pop(); }
    _populateScheduleChannelSelect();
    openModal('modal-schedule');
  });
}

async function addSchedule() {
  const name  = el('sch-name')?.value.trim() ?? '';
  const type  = el('sch-type')?.value || 'once';
  const chIdx = parseInt(el('sch-channel')?.value ?? el('sch-channel-new')?.value ?? '0');
  const ch    = appData.channels[chIdx];
  const stopAfterMins = parseInt(el('sch-duration')?.value) || null;
  const quality = el('sch-quality')?.value || '1080p';

  let expression = '';
  if (type === 'once') {
    expression = el('sch-time')?.value ? new Date(el('sch-time').value).toISOString() : '';
  } else if (type === 'daily') {
    expression = el('sch-daily-time')?.value || el('sch-time')?.value?.slice(11, 16) || '20:00';
  } else {
    expression = el('sch-cron-expr')?.value?.trim() || '';
  }

  if (!name || !expression || !ch) { toast('Lengkapi nama, waktu, dan channel', 'error'); return; }

  const cfg = {
    videoPath:   _schedVideoPath || el('sch-video-display')?.dataset?.full || '',
    rtmpUrl:     ch.rtmpUrl,
    streamKey:   ch.streamKey,
    channelName: ch.name,
    quality,
    aspectRatio: '16:9',
    loop:        false,
    title:       name,
  };

  try {
    await window.api.schedulerSave({
      id:          _schedEditId || undefined,
      name, type, expression, cfg, stopAfterMins,
      action:      'start',
      enabled:     true,
    });
    closeModal('modal-schedule');
    renderSchedulerList();
    toast(`Jadwal "${name}" disimpan`, 'success');
  } catch(e) {
    toast('Error: ' + e.message, 'error');
  }
}

async function deleteScheduleNew(id) {
  if (!confirm('Hapus jadwal ini?')) return;
  try { await window.api.schedulerDelete(id); renderSchedulerList(); toast('Jadwal dihapus', 'info'); }
  catch(e) { toast('Hapus gagal: ' + e.message, 'error'); }
}

async function toggleSchedule(id, enabled) {
  try { await window.api.schedulerToggle(id, enabled); renderSchedulerList(); toast(enabled ? 'Jadwal diaktifkan' : 'Jadwal dinonaktifkan', 'info'); }
  catch(e) { toast('Toggle gagal: ' + e.message, 'error'); }
}

async function pickScheduleVideo() {
  try {
    const p = await window.api.pickFile();
    if (!p) return;
    _schedVideoPath = p;
    const d = el('sch-video-display');
    if (d) { d.value = p.split(/[\\/]/).pop(); d.dataset.full = p; }
  } catch(e) { console.warn('[pick] schedule video:', e?.message); }
}

// Wire scheduler backend events
window.api.onSchedulerTriggered?.(d => toast(`⏰ Jadwal triggered: ${d.name}`, 'info'));
window.api.onSchedulerStarted?.(d => {
  toast(`🔴 Jadwal "${d.name}" dimulai!`, 'success');
  renderSchedulerList();
});
window.api.onSchedulerAutoStopped?.(d => {
  toast(`⏹ Jadwal "${d.name}" auto-stop`, 'info');
});
window.api.onSchedulerError?.(d => toast(`❌ Jadwal error: ${d.error}`, 'error'));

// ═══════════════════════════════════════════════════════════════
// F33 — ANALYTICS UI (enhanced with F33 backend)
// ═══════════════════════════════════════════════════════════════

let _analyticsReport = null;
let _analyticsChartMode = 'streams'; // 'streams' | 'duration' | 'heatmap'

async function loadAnalyticsEnhanced() {
  try {
    const stats = await window.api.historyGetStats();
    if (el('stat-total-streams'))  el('stat-total-streams').textContent  = stats.totalStreams || 0;
    if (el('stat-total-duration')) el('stat-total-duration').textContent = `${Math.round((stats.totalDuration||0)/60)} mnt`;
    const sysStats = await window.api.sysmonStats();
    if (sysStats && el('stat-cpu-peak')) el('stat-cpu-peak').textContent = `${sysStats.cpuMax||0}%`;
  } catch(e) { console.warn('[analytics] stats:', e?.message); }

  try {
    _analyticsReport = await window.api.analyticsReport({ days: 30 });
    renderAnalyticsEnhanced();
  } catch (e) { console.warn('[analytics] report:', e?.message); }

  renderHistoryTable();
}

// Override existing loadAnalytics
loadAnalytics = loadAnalyticsEnhanced;

function renderAnalyticsEnhanced() {
  const r = _analyticsReport;
  if (!r) return;

  // Overview stats
  if (el('ana-success-rate')) el('ana-success-rate').textContent = `${r.overview?.successRate || 0}%`;
  if (el('ana-avg-duration')) el('ana-avg-duration').textContent = `${Math.floor((r.overview?.avgDurationSecs||0)/60)} mnt`;

  // Streams per day chart
  drawStreamsPerDayChart(r.streamsPerDay || []);
  // Hour heatmap
  drawHourHeatmap(r.hourHeatmap || []);
  // Top channels
  renderTopChannels(r.topChannels || []);
  // Quality dist
  renderQualityDistrib(r.qualityDistrib || []);
  // Status breakdown
  renderStatusBreakdown(r.statusBreakdown || []);
}

function drawStreamsPerDayChart(data) {
  const canvas = el('ana-streams-chart');
  if (!canvas || !data.length) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth || 560; const H = 140;
  canvas.width = W * devicePixelRatio; canvas.height = H * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);

  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-input').trim() || '#0f1117';
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  const maxVal = Math.max(...data.map(d => d.count), 1);
  const barW   = Math.max(2, (W - 50) / data.length - 2);

  data.forEach((d, i) => {
    const x = 40 + i * ((W - 50) / data.length);
    const barH = d.count > 0 ? Math.max(3, (H - 30) * (d.count / maxVal)) : 0;
    const y = H - 20 - barH;
    ctx.fillStyle = d.count > 0 ? '#2563eb' : '#1f2937';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, barW, barH, 2) : ctx.rect(x, y, barW, barH);
    ctx.fill();
  });

  // Y axis
  ctx.fillStyle = '#4a5568'; ctx.font = '9px sans-serif';
  ctx.fillText(maxVal, 2, 14);
  ctx.fillText('0', 2, H - 16);

  // Title
  ctx.fillStyle = '#8b949e'; ctx.font = '10px sans-serif';
  ctx.fillText('Streams per hari (30 hari terakhir)', 42, 12);
}

function drawHourHeatmap(data) {
  const canvas = el('ana-heatmap-chart');
  if (!canvas || !data.length) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth || 560; const H = 60;
  canvas.width = W * devicePixelRatio; canvas.height = H * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);

  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-input').trim() || '#0f1117';
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  const maxVal = Math.max(...data.map(d => d.count), 1);
  const cellW = (W - 50) / 24;

  data.forEach(({ hour, count }) => {
    const x = 40 + hour * cellW;
    const alpha = count / maxVal;
    ctx.fillStyle = `rgba(37,99,235,${alpha * 0.9 + 0.05})`;
    ctx.fillRect(x + 1, 10, cellW - 2, 28);
    if (hour % 4 === 0) {
      ctx.fillStyle = '#4a5568'; ctx.font = '9px sans-serif';
      ctx.fillText(`${hour}:00`, x + 1, 50);
    }
  });

  ctx.fillStyle = '#8b949e'; ctx.font = '10px sans-serif';
  ctx.fillText('Jam paling aktif', 42, 8);
}

function renderTopChannels(data) {
  const el2 = el('ana-top-channels');
  if (!el2) return;
  if (!data.length) { el2.innerHTML = '<p style="color:var(--text-muted);font-size:11px">Belum ada data</p>'; return; }
  el2.innerHTML = data.slice(0, 5).map((ch, i) => `
    <div class="ana-channel-row">
      <span class="ana-rank">${i+1}</span>
      <span class="ana-ch-name">${escHtml(ch.channel)}</span>
      <span class="ana-ch-count">${ch.count}x</span>
      <span class="ana-ch-dur">${Math.floor(ch.totalDurSecs/60)} mnt</span>
    </div>`).join('');
}

function renderQualityDistrib(data) {
  const el2 = el('ana-quality-distrib');
  if (!el2) return;
  el2.innerHTML = data.map(q =>
    `<div class="ana-bar-row">
      <span class="ana-bar-label">${q.quality}</span>
      <div class="ana-bar-track"><div class="ana-bar-fill" style="width:${q.pct}%;background:var(--accent-blue)"></div></div>
      <span class="ana-bar-pct">${q.pct}%</span>
    </div>`
  ).join('');
}

function renderStatusBreakdown(data) {
  const el2 = el('ana-status-breakdown');
  if (!el2) return;
  const colors = { completed: '#22c55e', error: '#ef4444', stopped: '#6b7280' };
  el2.innerHTML = data.map(s =>
    `<span class="ana-status-chip" style="background:${colors[s.status]||'#374151'}">${s.status}: ${s.count}</span>`
  ).join('');
}

function switchAnalyticsChart(mode) {
  _analyticsChartMode = mode;
  document.querySelectorAll('.ana-tab').forEach(t => t.classList.toggle('active', t.dataset.mode === mode));
  if (mode === 'streams' && _analyticsReport) drawStreamsPerDayChart(_analyticsReport.streamsPerDay || []);
  if (mode === 'duration' && _analyticsReport) drawAvgDurationChart(_analyticsReport.avgDurationTrend || []);
  if (mode === 'heatmap' && _analyticsReport) drawHourHeatmap(_analyticsReport.hourHeatmap || []);
}

function drawAvgDurationChart(data) {
  const canvas = el('ana-streams-chart');
  if (!canvas || !data.length) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth || 560; const H = 140;
  canvas.width = W * devicePixelRatio; canvas.height = H * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);

  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-input').trim() || '#0f1117';
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  const maxVal = Math.max(...data.map(d => d.avgDur), 1);
  const step = (W - 50) / Math.max(data.length - 1, 1);

  ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2;
  ctx.beginPath();
  data.forEach((d, i) => {
    const x = 40 + i * step;
    const y = 10 + (H - 30) * (1 - d.avgDur / maxVal);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = '#8b949e'; ctx.font = '10px sans-serif';
  ctx.fillText('Rata-rata durasi per hari (detik)', 42, 12);
}

// ═══════════════════════════════════════════════════════════════
// F34 — LOCAL REST API UI
// ═══════════════════════════════════════════════════════════════

async function loadApiStatus() {
  try {
    const s = await window.api.localApiStatus();
    if (el('api-status-badge')) {
      el('api-status-badge').textContent = s.active ? '🟢 Aktif' : '⚪ Nonaktif';
      el('api-status-badge').className   = 'badge ' + (s.active ? 'badge-live' : 'badge-stopped');
    }
    if (el('api-url-display')) {
      el('api-url-display').value = s.url || '';
      el('api-url-display').parentElement.style.display = s.active ? '' : 'none';
    }
  } catch (e) { console.warn('[localApi] status:', e?.message); }
}

async function toggleLocalApi() {
  const enabled = el('api-enabled-toggle')?.checked;
  const port    = parseInt(el('api-port-input')?.value) || 7432;
  try {
    if (enabled) {
      const r = await window.api.localApiStart(port);
      if (r.success) {
        toast(`API aktif di ${r.url}`, 'success');
        appData.settings.localApiEnabled = true;
        appData.settings.localApiPort    = port;
        await window.api.saveData(appData).catch(console.error);
      } else {
        toast('Gagal mulai API: ' + r.error, 'error');
        if (el('api-enabled-toggle')) el('api-enabled-toggle').checked = false;
      }
    } else {
      await window.api.localApiStop();
      appData.settings.localApiEnabled = false;
      await window.api.saveData(appData).catch(console.error);
      toast('Local REST API dimatikan', 'info');
    }
    loadApiStatus();
  } catch(e) { toast('Local API error: ' + e.message, 'error'); }
}

async function copyApiUrl() {
  try {
    const url = el('api-url-display')?.value;
    if (url) { await navigator.clipboard?.writeText(url); toast('URL disalin!', 'success'); }
  } catch(e) { console.warn('[api] copyUrl:', e?.message); }
}

// ═══════════════════════════════════════════════════════════════
// F35 — INTRO / OUTRO UI
// ═══════════════════════════════════════════════════════════════

let _introPath = '';
let _outroPath = '';
let _introActive = false;

async function pickIntroVideo() {
  try {
    const p = await window.api.pickFile();
    if (!p) return;
    _introPath = p;
    if (el('intro-path-display')) el('intro-path-display').value = p.split(/[\\/]/).pop();
  } catch(e) { console.warn('[pick] intro:', e?.message); }
}

async function pickOutroVideo() {
  try {
    const p = await window.api.pickFile();
    if (!p) return;
    _outroPath = p;
    if (el('outro-path-display')) el('outro-path-display').value = p.split(/[\\/]/).pop();
  } catch(e) { console.warn('[pick] outro:', e?.message); }
}

async function startWithIntroUI(mainCfg) {
  if (!_introPath) return mainCfg;
  const ch = appData.channels[selectedChannelIndex];
  if (!ch) return mainCfg;
  try {
    const rtmp = `${ch.rtmpUrl}/${ch.streamKey}`;
    const res  = mainCfg.resolution || '1280x720';
    toast('▶ Memutar intro...', 'info');
    const r = await window.api.introfadeStartWithIntro({
      introPath:    _introPath,
      mainVideoPath: mainCfg.videoPath || '',
      outroPath:    _outroPath || undefined,
      rtmpUrl:      rtmp,
      loopMain:     mainCfg.loop !== false,
      resolution:   res,
      videoBitrate: mainCfg.videoBitrate || '3000k',
      audioBitrate: '128k',
    });
    if (r.success) {
      _introActive = true;
      if (el('intro-status')) el('intro-status').textContent = '▶ Intro berjalan...';
      return null;
    } else {
      toast('Intro error: ' + r.error, 'error');
      return mainCfg;
    }
  } catch(e) {
    toast('Intro error: ' + e.message, 'error');
    return mainCfg;
  }
}

// When intro finishes, auto-start main stream
window.api.onIntroDone?.(async ({ opts }) => {
  _introActive = false;
  if (el('intro-status')) el('intro-status').textContent = '✅ Intro selesai, stream dimulai';
  toast('Intro selesai, memulai stream utama...', 'info');
  // Rebuild and start main stream from saved state
  if (window._pendingMainCfg) {
    const result = await window.api.startStream(window._pendingMainCfg);
    if (result.success) {
      currentStreamIds.add(result.streamId);
      updateLiveMonitor(true);
    }
    window._pendingMainCfg = null;
  }
});

window.api.onIntrofadeEnded?.(({ code, phase }) => {
  _introActive = false;
  if (el('intro-status')) el('intro-status').textContent = '';
  if (phase === 'outro') toast('Outro selesai', 'info');
});

window.api.onIntrofadeError?.(({ error }) => {
  _introActive = false;
  toast('Intro/Outro error: ' + error, 'error');
});

// ═══════════════════════════════════════════════════════════════
// F36 — PLATFORM AUTO-DETECT UI
// ═══════════════════════════════════════════════════════════════

let _detectedPlatform = null;

async function detectPlatformFromInput() {
  const rtmpUrl = el('ch-rtmp')?.value?.trim();
  if (!rtmpUrl) return;
  try {
    const { platform, profile } = await window.api.platformDetect(rtmpUrl);
    _detectedPlatform = { platform, profile };
    showPlatformBadge(platform, profile);
  } catch (e) { console.warn('[platform] detect:', e?.message); }
}

function showPlatformBadge(platform, profile) {
  const badge = el('platform-detect-badge');
  if (!badge) return;
  if (!profile || platform === 'custom') {
    badge.style.display = 'none';
    return;
  }
  badge.style.display = 'inline-flex';
  badge.innerHTML = `
    <span style="font-size:16px">${profile.icon}</span>
    <span style="font-weight:600">${profile.name}</span>
    <button class="btn btn-secondary btn-sm" style="padding:2px 8px;font-size:10px" onclick="applyPlatformSettings()">Apply</button>
  `;
  badge.style.background = profile.color + '22';
  badge.style.borderColor = profile.color + '55';
}

async function applyPlatformSettings() {
  if (!_detectedPlatform?.profile) return;
  const p = _detectedPlatform.profile;
  // Apply recommended quality
  if (el('quality') && p.recQuality) el('quality').value = p.recQuality;
  if (el('aspect-ratio') && p.recAspect) el('aspect-ratio').value = p.recAspect;
  if (el('settings-quality') && p.recQuality) el('settings-quality').value = p.recQuality;
  toast(`✅ Settings dioptimalkan untuk ${p.name}`, 'success');

  // Show notes
  if (p.notes) toast(p.notes, 'info', 5000);
}

// Detect saat RTMP URL berubah di Add Channel modal
function onRtmpUrlInput(val) {
  detectPlatformFromInputVal(val);
}

async function detectPlatformFromInputVal(val) {
  if (!val) { const b = el('platform-detect-badge'); if (b) b.style.display = 'none'; return; }
  try {
    const { platform, profile } = await window.api.platformDetect(val);
    _detectedPlatform = { platform, profile };
    showPlatformBadge(platform, profile);
  } catch (e) { console.warn('[platform] detectVal:', e?.message); }
}

// Also detect when channel RTMP URL changes on dashboard
function onChannelChange() {
  const ch = appData.channels[selectedChannelIndex];
  if (!ch) return;
  selectedChannelIndex = parseInt(el('channel-select')?.value ?? '-1');
  const chNew = appData.channels[selectedChannelIndex];
  if (chNew?.rtmpUrl) detectPlatformFromInputVal(chNew.rtmpUrl);
}

// ═══════════════════════════════════════════════════════════════
// F37 — BITRATE ALERT UI
// ═══════════════════════════════════════════════════════════════

let _bitrateAlertSet = false;

async function saveBitrateAlertSettings() {
  const minKbps = parseInt(el('alert-min-bitrate')?.value) || null;
  const minFPS  = parseInt(el('alert-min-fps')?.value)     || null;
  if (!minKbps && !minFPS) { toast('Isi setidaknya satu threshold', 'warn'); return; }
  try {
    const streams = await window.api.getActiveStreams?.() || [];
    for (const sid of streams) {
      await window.api.bitrateAlertSet(sid, { minBitrateKbps: minKbps, minFPS, windowSamples: 5, cooldownSecs: 60 });
    }
    appData.settings.bitrateAlert = { minBitrateKbps: minKbps, minFPS };
    await window.api.saveData(appData).catch(console.error);
    _bitrateAlertSet = true;
    toast(`Alert dikonfigurasi: ${minKbps ? minKbps + ' kbps' : ''}${minFPS ? ', ' + minFPS + ' fps' : ''}`, 'success');
  } catch(e) { toast('Simpan alert gagal: ' + e.message, 'error'); }
}

function loadBitrateAlertSettings() {
  const a = appData.settings?.bitrateAlert;
  if (!a) return;
  if (el('alert-min-bitrate') && a.minBitrateKbps) el('alert-min-bitrate').value = a.minBitrateKbps;
  if (el('alert-min-fps')     && a.minFPS)          el('alert-min-fps').value     = a.minFPS;
}

// Wire bitrate alert event
window.api.onBitrateAlert?.(({ streamId, alerts, avgBitrate, avgFPS }) => {
  const msg = alerts.map(a => a.message).join('\n');
  // Show toast alert
  toast(`⚠️ Bitrate Alert!\n${msg}`, 'error', 8000);
  // Show in alert banner if exists
  const banner = el('bitrate-alert-banner');
  if (banner) {
    banner.style.display = 'flex';
    banner.querySelector('.alert-msg').textContent = `⚠️ ${msg}`;
    setTimeout(() => { banner.style.display = 'none'; }, 10000);
  }
});

// ═══════════════════════════════════════════════════════════════
// F38 — DESCRIPTION TEMPLATE UI
// ═══════════════════════════════════════════════════════════════

let _descTplList = [];
let _descTplEditId = null;

async function loadDescTemplates() {
  try {
    _descTplList = await window.api.desctemplList() || [];
    renderDescTemplateSelect();
    renderDescTemplateList();
  } catch (e) { console.warn('[descTemplate] load:', e?.message); }
}

function renderDescTemplateSelect() {
  const sel = el('desc-tpl-select');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih template deskripsi --</option>' +
    _descTplList.map(t => `<option value="${t.id}">${escHtml(t.name)}</option>`).join('');
}

function renderDescTemplateList() {
  const container = el('desc-tpl-list');
  if (!container) return;
  if (!_descTplList.length) { container.innerHTML = '<p style="color:var(--text-muted);font-size:11px">Belum ada template</p>'; return; }
  container.innerHTML = _descTplList.map(t => `
    <div class="desc-tpl-item">
      <div class="desc-tpl-name">${escHtml(t.name)}</div>
      <div class="desc-tpl-actions">
        <button class="btn btn-secondary btn-sm" onclick="useDescTemplate('${t.id}')">Gunakan</button>
        <button class="btn btn-secondary btn-sm" onclick="editDescTemplate('${t.id}')">✏</button>
        <button class="btn btn-danger btn-sm"    onclick="deleteDescTemplate('${t.id}')">🗑</button>
      </div>
    </div>`).join('');
}

async function useDescTemplate(id) {
  try {
    const title   = el('stream-title')?.value || '';
    const channel = appData.channels[selectedChannelIndex]?.name || '';
    const quality = el('quality')?.value || '';
    const aspect  = el('aspect-ratio')?.value || '';
    const rendered = await window.api.desctemplRenderById(id, { title, channel, quality, aspectRatio: aspect, platform: _detectedPlatform?.platform || '' });
    if (rendered && el('stream-desc')) el('stream-desc').value = rendered;
    toast('Template deskripsi diterapkan', 'success');
  } catch(e) { toast('Gagal apply template: ' + e.message, 'error'); }
}

function editDescTemplate(id) {
  const t = _descTplList.find(x => x.id === id);
  if (!t) return;
  _descTplEditId = id;
  if (el('desc-tpl-edit-name')) el('desc-tpl-edit-name').value = t.name;
  if (el('desc-tpl-edit-body')) el('desc-tpl-edit-body').value = t.body;
  openModal('modal-desc-template');
}

function openNewDescTemplate() {
  _descTplEditId = null;
  if (el('desc-tpl-edit-name')) el('desc-tpl-edit-name').value = '';
  if (el('desc-tpl-edit-body')) el('desc-tpl-edit-body').value = '🔴 {title}\n\n📅 {date} pukul {time}\n📺 Channel: {channel}\n🎬 Kualitas: {quality}\n\n#{platform}';
  openModal('modal-desc-template');
}

async function saveDescTemplate() {
  const name = el('desc-tpl-edit-name')?.value?.trim();
  const body = el('desc-tpl-edit-body')?.value?.trim();
  if (!name || !body) { toast('Nama dan body diperlukan', 'error'); return; }
  try {
    await window.api.desctemplSave({ id: _descTplEditId || undefined, name, body });
    closeModal('modal-desc-template');
    await loadDescTemplates();
    toast('Template disimpan', 'success');
  } catch(e) {
    toast('Error: ' + e.message, 'error');
  }
}

async function deleteDescTemplate(id) {
  if (!confirm('Hapus template ini?')) return;
  try { await window.api.desctemplDelete(id); await loadDescTemplates(); toast('Template dihapus', 'info'); }
  catch(e) { toast('Hapus gagal: ' + e.message, 'error'); }
}

async function showDescTokenHelp() {
  try {
    const tokens = await window.api.desctemplTokens();
    const text = tokens.map(t => `${t.token}  →  ${t.description}`).join('\n');
    alert('Variabel tersedia:\n\n' + text);
  } catch (e) { console.warn('[descTemplate] tokens:', e?.message); }
}

// ═══════════════════════════════════════════════════════════════
// F40 — OVERLAY EDITOR / LIVE PREVIEW UI
// ═══════════════════════════════════════════════════════════════

let _overlayPreviewBusy = false;

async function refreshOverlayPreview() {
  if (_overlayPreviewBusy) return;
  _overlayPreviewBusy = true;

  const btn = el('overlay-preview-btn');
  if (btn) btn.textContent = '⏳ Generating...';

  try {
    const overlayOpts = buildOverlayOptsFromUI();
    const quality     = el('quality')?.value || '720p';
    const aspect      = el('aspect-ratio')?.value || '16:9';
    const resMap = {
      '16:9': { '480p':'854x480','720p':'1280x720','1080p':'1920x1080','4K':'3840x2160' },
      '9:16': { '480p':'480x854','720p':'720x1280','1080p':'1080x1920','4K':'2160x3840' },
      '1:1':  { '480p':'480x480','720p':'720x720', '1080p':'1080x1080','4K':'2160x2160' },
      '4:3':  { '480p':'640x480','720p':'960x720', '1080p':'1440x1080','4K':'2880x2160' },
    };
    const resolution = (resMap[aspect] || resMap['16:9'])[quality] || '1280x720';

    const r = await window.api.overlayPreviewFrame({
      videoPath:   videoPath1 || undefined,
      resolution,
      seekSecs:    5,
      overlayOpts,
    });

    if (r.success) {
      const img = el('overlay-preview-img');
      if (img) {
        // Use file:// protocol for local paths (Electron allows this with webSecurity disabled or via preload)
        img.src = `file:///${r.framePath.replace(/\\/g, '/')}?t=${Date.now()}`;
        img.style.display = '';
        el('overlay-preview-placeholder')?.style && (el('overlay-preview-placeholder').style.display = 'none');
      }
    } else {
      toast('Preview error: ' + r.error, 'error');
    }
  } catch(e) {
    toast('Preview error: ' + e.message, 'error');
  } finally {
    _overlayPreviewBusy = false;
    if (btn) btn.textContent = '🔄 Refresh Preview';
  }
}

// ═══════════════════════════════════════════════════════════════
// INIT EXTENSIONS — attach new features to existing init flow
// ═══════════════════════════════════════════════════════════════

const _origInit = init;
document.removeEventListener('DOMContentLoaded', init);

async function initExtended() {
  try { await _origInit?.(); } catch(e) { console.warn('[init] _origInit:', e?.message); }

  window.api.onStreamReconnected?.((d) => {
    toast(`✅ Stream reconnected (attempt ${d.attempt})`, 'success');
  });

  try { await initRecovery(); } catch(e) { console.warn('[init] recovery:', e?.message); }
  try { await initUpdateAndNotifications(); } catch(e) { console.warn('[init] updateNotif:', e?.message); }

  // Defer non-critical page data — after first paint
  setTimeout(async () => {
    // F38: Load desc templates
    await loadDescTemplates();

    // F34: Load API status
    await loadApiStatus();
    if (el('api-enabled-toggle') && appData.settings?.localApiEnabled) {
      el('api-enabled-toggle').checked = true;
    }
    if (el('api-port-input') && appData.settings?.localApiPort) {
      el('api-port-input').value = appData.settings.localApiPort;
    }

    // F37: Load alert settings
    loadBitrateAlertSettings();

    // F32: Load scheduler (backend) — only needed when user opens scheduler page,
    // but pre-fetch here for instant feel once deferred
    await renderSchedulerList();
  }, 0);
}

document.addEventListener('DOMContentLoaded', initExtended);

// ═══════════════════════════════════════════════════════════════
// Recovery System (v4.1 Critical Feature 2)
// ═══════════════════════════════════════════════════════════════

let recoveryAutoBackupTimer = null;
let recoveryStatePersistTimer = null;
let reconnectionOverlayVisible = false;

// Initialize recovery system
async function initRecovery() {
  try {
    // Check for crash on startup
    const crashed = await window.api.recovery.checkCrash();
    
    if (crashed) {
      // Show crash recovery dialog
      showCrashRecoveryDialog();
    } else {
      // Clear crash flag for normal startup
      await window.api.recovery.clearCrash();
    }
    
    // Check for saved stream state
    const streamState = await window.api.recovery.getStreamState();
    if (streamState && streamState.active) {
      // Offer to restore previous session
      showStreamStateRecoveryDialog(streamState);
    }
    
    // Start auto-backup timer (every 5 minutes)
    startAutoBackup();
    
    // Start stream state persistence (every 30 seconds)
    startStatePersistence();
    
    // Setup recovery event listeners
    setupRecoveryEventListeners();
    
    console.log('[Recovery] System initialized');
  } catch (error) {
    console.error('[Recovery] Initialization error:', error);
  }
}

// Show crash recovery dialog
function showCrashRecoveryDialog() {
  const modal = el('crash-recovery-dialog');
  if (modal) {
    modal.style.display = 'flex';
  }
}

// Handle crash recovery - restore last session
async function recoverFromCrash() {
  try {
    // Get latest backup
    const backups = await window.api.recovery.getBackups();
    
    if (backups && backups.length > 0) {
      const latestBackup = backups[0];
      const result = await window.api.recovery.restoreBackup(latestBackup.id);
      
      if (result.success) {
        toast(t('recovery.messages.restored'), 'success');
        
        // Reload data
        appData = await window.api.loadData();
        renderChannelSelect();
        loadSettingsToUI();
      } else {
        toast(t('recovery.messages.restoreFailed'), 'error');
      }
    }
    
    // Clear crash flag
    await window.api.recovery.clearCrash();
    closeModal('crash-recovery-dialog');
  } catch (error) {
    console.error('[Recovery] Crash recovery error:', error);
    toast(t('recovery.messages.error'), 'error');
  }
}

// Dismiss crash recovery dialog
async function dismissCrashRecovery() {
  try { await window.api.recovery.clearCrash(); } catch(e) { console.warn('[recovery] clearCrash:', e?.message); }
  closeModal('crash-recovery-dialog');
}

// Show stream state recovery dialog
function showStreamStateRecoveryDialog(state) {
  const modal = el('stream-state-recovery-dialog');
  if (modal) {
    const _plat = el('recovery-stream-platform');
    const _dur  = el('recovery-stream-duration');
    if (_plat) _plat.textContent = state.platform || 'Unknown';
    if (_dur)  _dur.textContent  = formatDuration(state.duration * 1000 || 0);
    modal.style.display = 'flex';
  }
}

// Restore previous stream session
async function restoreStreamSession() {
  try {
    const state = await window.api.recovery.getStreamState();
    
    if (state && state.settings) {
      // Restore stream settings to UI
      // This would populate the stream form with previous settings
      toast(t('recovery.messages.sessionRestored'), 'info');
    }
    
    closeModal('stream-state-recovery-dialog');
  } catch (error) {
    console.error('[Recovery] Stream session restore error:', error);
    toast(t('recovery.messages.error'), 'error');
  }
}

// Dismiss stream state recovery
async function dismissStreamStateRecovery() {
  try { await window.api.recovery.clearStreamState(); } catch(e) { console.warn('[recovery] clearStreamState:', e?.message); }
  closeModal('stream-state-recovery-dialog');
}

// Start auto-backup timer
function startAutoBackup() {
  if (recoveryAutoBackupTimer) {
    clearInterval(recoveryAutoBackupTimer);
  }
  
  recoveryAutoBackupTimer = setInterval(async () => {
    try {
      // Only backup if there are active streams
      if (currentStreamIds.size > 0) {
        await window.api.recovery.createBackup('Auto backup');
        console.log('[Recovery] Auto-backup completed');
      }
    } catch (error) {
      console.error('[Recovery] Auto-backup error:', error);
    }
  }, 5 * 60 * 1000); // 5 minutes
}

// Start stream state persistence
function startStatePersistence() {
  if (recoveryStatePersistTimer) {
    clearInterval(recoveryStatePersistTimer);
  }
  
  recoveryStatePersistTimer = setInterval(async () => {
    try {
      // Save current stream state if streaming
      if (currentStreamIds.size > 0) {
        const streamId = Array.from(currentStreamIds)[0];
        const streamData = streamItemsData[streamId];
        
        if (streamData) {
          const state = {
            active: true,
            streamId: streamId,
            platform: streamData.platform || 'unknown',
            settings: streamData.cfg || {},
            startTime: streamData.startTime || Date.now(),
            duration: Math.floor((Date.now() - (streamData.startTime || Date.now())) / 1000)
          };
          
          await window.api.recovery.saveStreamState(state);
        }
      } else {
        // Clear state if no active streams
        await window.api.recovery.clearStreamState();
      }
    } catch (error) {
      console.error('[Recovery] State persistence error:', error);
    }
  }, 30 * 1000); // 30 seconds
}

// Setup recovery event listeners
function setupRecoveryEventListeners() {
  // Listen for reconnection events
  window.api.recovery.onReconnecting((data) => {
    showReconnectionOverlay(data);
  });
  
  window.api.recovery.onReconnected((data) => {
    hideReconnectionOverlay();
    toast(t('recovery.messages.reconnected', { attempts: data.attempts }), 'success');
  });
  
  window.api.recovery.onReconnectFailed((data) => {
    hideReconnectionOverlay();
    toast(t('recovery.messages.reconnectFailed', { attempts: data.attempts }), 'error');
  });
}

// Show reconnection overlay
function showReconnectionOverlay(data) {
  if (reconnectionOverlayVisible) return;
  
  const overlay = el('reconnection-overlay');
  if (overlay) {
    const _attempt  = el('reconnection-attempt');
    const _maxAtmpt = el('reconnection-max-attempts');
    const _cdwn     = el('reconnection-countdown');
    if (_attempt)  _attempt.textContent  = `${data.attempt}`;
    if (_maxAtmpt) _maxAtmpt.textContent = `${data.maxAttempts}`;
    if (_cdwn)     _cdwn.textContent     = `${Math.ceil(data.delay / 1000)}s`;
    
    overlay.style.display = 'flex';
    reconnectionOverlayVisible = true;
    
    // Update countdown
    let remaining = Math.ceil(data.delay / 1000);
    const countdownInterval = setInterval(() => {
      remaining--;
      if (remaining <= 0) {
        clearInterval(countdownInterval);
      } else {
        const countdownEl = el('reconnection-countdown');
        if (countdownEl) {
          countdownEl.textContent = `${remaining}s`;
        }
      }
    }, 1000);
  }
}

// Hide reconnection overlay
function hideReconnectionOverlay() {
  const overlay = el('reconnection-overlay');
  if (overlay) {
    overlay.style.display = 'none';
    reconnectionOverlayVisible = false;
  }
}

// Emergency stop all streams
async function emergencyStop() {
  // Show confirmation dialog
  const confirmed = confirm(t('recovery.emergencyStop.confirm'));
  
  if (confirmed) {
    try {
      const result = await window.api.recovery.emergencyStop();
      
      if (result.success) {
        toast(t('recovery.messages.emergencyStopped'), 'warning');
        
        // Clear UI
        currentStreamIds.clear();
        streamItemsData = {};
        renderStreamItems();
      } else {
        toast(t('recovery.messages.error'), 'error');
      }
    } catch (error) {
      console.error('[Recovery] Emergency stop error:', error);
      toast(t('recovery.messages.error'), 'error');
    }
  }
}

// Load backup manager
async function loadBackupManager() {
  try {
    const backups = await window.api.recovery.getBackups();
    const container = el('backup-list');
    
    if (!container) return;
    
    if (backups.length === 0) {
      container.innerHTML = `<p class="no-backups">${t('recovery.backup.noBackups')}</p>`;
      return;
    }
    
    container.innerHTML = backups.map(backup => `
      <div class="backup-item">
        <div class="backup-info">
          <div class="backup-label">${backup.label}</div>
          <div class="backup-date">${backup.date}</div>
        </div>
        <div class="backup-actions">
          <button class="btn-small btn-primary" onclick="restoreBackup('${backup.id}')">
            ${t('recovery.backup.restore')}
          </button>
          <button class="btn-small btn-danger" onclick="deleteBackup('${backup.id}')">
            ${t('recovery.backup.delete')}
          </button>
        </div>
      </div>
    `).join('');
  } catch (error) {
    console.error('[Recovery] Load backup manager error:', error);
  }
}

// Create manual backup
async function createManualBackup() {
  try {
    const label = prompt(t('recovery.backup.labelPrompt'), 'Manual backup');
    
    if (label) {
      const result = await window.api.recovery.createBackup(label);
      
      if (result.success) {
        toast(t('recovery.messages.backupCreated'), 'success');
        await loadBackupManager();
      } else {
        toast(t('recovery.messages.backupFailed'), 'error');
      }
    }
  } catch (error) {
    console.error('[Recovery] Create backup error:', error);
    toast(t('recovery.messages.error'), 'error');
  }
}

// Restore from backup
async function restoreBackup(backupId) {
  const confirmed = confirm(t('recovery.backup.restoreConfirm'));
  
  if (confirmed) {
    try {
      const result = await window.api.recovery.restoreBackup(backupId);
      
      if (result.success) {
        toast(t('recovery.messages.restored'), 'success');
        
        // Reload data
        appData = await window.api.loadData();
        renderChannelSelect();
        loadSettingsToUI();
        await loadBackupManager();
      } else {
        toast(t('recovery.messages.restoreFailed'), 'error');
      }
    } catch (error) {
      console.error('[Recovery] Restore backup error:', error);
      toast(t('recovery.messages.error'), 'error');
    }
  }
}

// Delete backup
async function deleteBackup(backupId) {
  const confirmed = confirm(t('recovery.backup.deleteConfirm'));
  
  if (confirmed) {
    try {
      const result = await window.api.recovery.deleteBackup(backupId);
      
      if (result.success) {
        toast(t('recovery.messages.backupDeleted'), 'success');
        await loadBackupManager();
      } else {
        toast(t('recovery.messages.deleteFailed'), 'error');
      }
    } catch (error) {
      console.error('[Recovery] Delete backup error:', error);
      toast(t('recovery.messages.error'), 'error');
    }
  }
}

// Trigger backup on settings change
async function onSettingsChange() {
  try {
    // Create backup when settings change
    await window.api.recovery.createBackup('Settings changed');
    console.log('[Recovery] Settings backup created');
  } catch (error) {
    console.error('[Recovery] Settings backup error:', error);
  }
}

// ─────────────────────────────────────────────
// Navigate function extended functionality merged into main function (line 131)
// ─────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════
// Stream Health Dashboard (F3 - v4.1)
// ═══════════════════════════════════════════════════════════════

let healthCharts = {
  bitrate: null,
  fps: null,
  latency: null,
  resources: null
};
let healthRefreshInterval = null;
let currentHealthStreamId = null;
let healthAutoRefresh = true;

// Initialize health dashboard when page loads
async function initHealthDashboard() {
  try {
    await _waitForChart();
    initHealthCharts();
    await refreshHealthStreamList();
    if (healthAutoRefresh) startHealthAutoRefresh();
  } catch(e) { console.warn('[health] initDashboard:', e?.message); }
}

// Wait until window.Chart is available (CDN or fallback)
function _waitForChart() {
  if (typeof Chart !== 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    const interval = setInterval(() => {
      if (typeof Chart !== 'undefined') {
        clearInterval(interval);
        resolve();
      }
    }, 50);
    // Give up after 10 seconds — charts just won't render
    setTimeout(() => { clearInterval(interval); resolve(); }, 10000);
  });
}

// Initialize Chart.js charts for health dashboard
function initHealthCharts() {
  if (typeof Chart === 'undefined') {
    console.warn('[health] Chart.js not available, skipping chart init');
    return;
  }
  const chartConfig = {
    type: 'line',
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 0 },
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: {
          type: 'time',
          time: { unit: 'second', displayFormats: { second: 'HH:mm:ss' } },
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: 'var(--text-muted)', maxTicksLimit: 6 }
        },
        y: {
          beginAtZero: true,
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: 'var(--text-muted)' }
        }
      }
    }
  };

  // Bitrate chart
  const ctxBitrate = document.getElementById('chart-bitrate')?.getContext('2d');
  if (ctxBitrate) {
    healthCharts.bitrate = new Chart(ctxBitrate, {
      ...chartConfig,
      data: {
        datasets: [{
          label: 'Bitrate (kbps)',
          data: [],
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          fill: true,
          tension: 0.4
        }]
      }
    });
  }

  // FPS chart
  const ctxFps = document.getElementById('chart-fps')?.getContext('2d');
  if (ctxFps) {
    healthCharts.fps = new Chart(ctxFps, {
      ...chartConfig,
      data: {
        datasets: [{
          label: 'FPS',
          data: [],
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          fill: true,
          tension: 0.4
        }]
      }
    });
  }

  // Latency chart
  const ctxLatency = document.getElementById('chart-latency')?.getContext('2d');
  if (ctxLatency) {
    healthCharts.latency = new Chart(ctxLatency, {
      ...chartConfig,
      data: {
        datasets: [{
          label: 'Latency (ms)',
          data: [],
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.1)',
          fill: true,
          tension: 0.4
        }]
      }
    });
  }

  // Resources chart (CPU & RAM)
  const ctxResources = document.getElementById('chart-resources')?.getContext('2d');
  if (ctxResources) {
    healthCharts.resources = new Chart(ctxResources, {
      ...chartConfig,
      data: {
        datasets: [
          {
            label: 'CPU %',
            data: [],
            borderColor: '#ef4444',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            fill: true,
            tension: 0.4
          },
          {
            label: 'Encoder %',
            data: [],
            borderColor: '#8b5cf6',
            backgroundColor: 'rgba(139, 92, 246, 0.1)',
            fill: true,
            tension: 0.4
          }
        ]
      },
      options: {
        ...chartConfig.options,
        plugins: {
          legend: { display: true, position: 'top', labels: { color: 'var(--text-muted)' } }
        }
      }
    });
  }
}

// Refresh list of active streams
async function refreshHealthStreamList() {
  try {
    const result = await window.api.healthGetAllStreams();
    const select = document.getElementById('health-stream-select');
    
    if (!select) return;
    
    if (result.success && result.streams.length > 0) {
      select.innerHTML = result.streams.map(s => 
        `<option value="${s.streamId}">${s.streamId}</option>`
      ).join('');
      
      // Select first stream if none selected
      if (!currentHealthStreamId || !result.streams.find(s => s.streamId === currentHealthStreamId)) {
        currentHealthStreamId = result.streams[0].streamId;
        select.value = currentHealthStreamId;
        await loadHealthData(currentHealthStreamId);
      }
      
      document.getElementById('health-no-stream').style.display = 'none';
    } else {
      select.innerHTML = '<option value="">No active streams</option>';
      currentHealthStreamId = null;
      document.getElementById('health-no-stream').style.display = 'flex';
      clearHealthDisplay();
    }
  } catch (error) {
    console.error('Failed to refresh health stream list:', error);
  }
}

// Switch to monitoring a different stream
async function switchHealthStream(streamId) {
  if (!streamId) return;
  currentHealthStreamId = streamId;
  await loadHealthData(streamId);
}

// Load health data for a stream
async function loadHealthData(streamId) {
  if (!streamId) return;
  
  try {
    // Get current metrics
    const metricsResult = await window.api.healthGetMetrics(streamId);
    if (metricsResult.success) {
      updateHealthMetrics(metricsResult.metrics);
    }
    
    // Get health score
    const scoreResult = await window.api.healthGetScore(streamId);
    if (scoreResult.success) {
      updateHealthScore(scoreResult.score);
    }
    
    // Get alerts
    const alertsResult = await window.api.healthGetAlerts(streamId);
    if (alertsResult.success) {
      updateHealthAlerts(alertsResult.alerts);
    }
    
    // Get history for charts
    const historyResult = await window.api.healthGetHistory(streamId, 300000); // 5 minutes
    if (historyResult.success) {
      updateHealthCharts(historyResult.history);
    }
  } catch (error) {
    console.error('Failed to load health data:', error);
  }
}

// Update health metrics display
function updateHealthMetrics(metrics) {
  const _set = (id, val) => { const e = el(id); if (e) e.textContent = val; };
  // Stream metrics
  _set('metric-bitrate',        `${metrics.bitrate || 0} kbps`);
  _set('metric-target-bitrate', `${metrics.targetBitrate || 0} kbps`);
  _set('metric-fps',            `${metrics.fps || 0} fps`);
  _set('metric-dropped',        `${metrics.droppedFrames || 0} (${metrics.droppedFramesPercent?.toFixed(2) || 0}%)`);
  _set('metric-uptime',         formatDuration(metrics.uptime || 0));
  _set('metric-data-sent',      `${((metrics.totalDataSent || 0) / 1024 / 1024).toFixed(2)} MB`);
  // Network metrics
  _set('metric-latency',        `${metrics.latency || 0} ms`);
  _set('metric-packet-loss',    `${metrics.packetLoss?.toFixed(2) || 0}%`);
  _set('metric-jitter',         `${metrics.jitter || 0} ms`);
  _set('metric-stability',      `${metrics.connectionStability || 100}%`);
  // System metrics
  _set('metric-cpu',            `${metrics.cpuUsage || 0}%`);
  _set('metric-ram',            `${metrics.ramUsage || 0} MB`);
  _set('metric-encoder',        `${metrics.encoderLoad || 0}%`);
}

// Update health score display
function updateHealthScore(scoreData) {
  const { score, rating, breakdown } = scoreData;
  
  // Update score value
  const _scoreVal = el('health-score-value');
  if (_scoreVal) _scoreVal.textContent = score;
  
  // Update score circle
  const circle = document.getElementById('health-score-circle');
  if (circle) {
    const circumference = 339.292;
    circle.style.strokeDashoffset = circumference - (score / 100) * circumference;
    let color = '#10b981';
    if (score < 50) color = '#ef4444';
    else if (score < 70) color = '#f59e0b';
    else if (score < 90) color = '#3b82f6';
    circle.style.stroke = color;
  }
  
  // Update badge
  const badge = el('health-score-badge');
  if (badge) {
    badge.textContent = rating;
    badge.className = 'badge';
    if (score >= 90) badge.classList.add('badge-excellent');
    else if (score >= 70) badge.classList.add('badge-good');
    else if (score >= 50) badge.classList.add('badge-fair');
    else badge.classList.add('badge-poor');
  }
  
  // Update breakdown bars
  updateHealthBar('bitrate', breakdown.bitrateStability, 30);
  updateHealthBar('fps', breakdown.fpsStability, 25);
  updateHealthBar('dropped', breakdown.droppedFrames, 20);
  updateHealthBar('latency', breakdown.networkLatency, 15);
  updateHealthBar('resources', breakdown.systemResources, 10);
}

// Update individual health bar
function updateHealthBar(name, value, max) {
  const bar = document.getElementById(`health-bar-${name}`);
  const val = document.getElementById(`health-val-${name}`);
  if (bar && val) {
    const percent = (value / max) * 100;
    bar.style.width = `${percent}%`;
    val.textContent = Math.round(value);
    
    // Color based on percentage
    if (percent >= 80) bar.style.backgroundColor = '#10b981';
    else if (percent >= 60) bar.style.backgroundColor = '#3b82f6';
    else if (percent >= 40) bar.style.backgroundColor = '#f59e0b';
    else bar.style.backgroundColor = '#ef4444';
  }
}

// Update health alerts display
function updateHealthAlerts(alerts) {
  const alertsCard = document.getElementById('health-alerts-card');
  const alertsList = document.getElementById('health-alerts-list');
  
  if (!alerts || alerts.length === 0) {
    alertsCard.style.display = 'none';
    return;
  }
  
  alertsCard.style.display = 'block';
  alertsList.innerHTML = alerts.map(alert => {
    let severityClass = 'alert-info';
    let icon = 'ℹ️';
    
    if (alert.severity === 'critical') {
      severityClass = 'alert-critical';
      icon = '🔴';
    } else if (alert.severity === 'high') {
      severityClass = 'alert-high';
      icon = '🟠';
    } else if (alert.severity === 'medium') {
      severityClass = 'alert-medium';
      icon = '🟡';
    }
    
    return `
      <div class="health-alert ${severityClass}">
        <div class="health-alert-icon">${icon}</div>
        <div class="health-alert-content">
          <div class="health-alert-message">${alert.message}</div>
          <div class="health-alert-suggestion">💡 ${alert.suggestion}</div>
        </div>
      </div>
    `;
  }).join('');
}

// Update health charts with historical data
function updateHealthCharts(history) {
  if (!history || history.length === 0) return;
  
  // Prepare data
  const bitrateData = history.map(h => ({ x: h.timestamp, y: h.bitrate || 0 }));
  const fpsData = history.map(h => ({ x: h.timestamp, y: h.fps || 0 }));
  const latencyData = history.map(h => ({ x: h.timestamp, y: h.latency || 0 }));
  const cpuData = history.map(h => ({ x: h.timestamp, y: h.cpuUsage || 0 }));
  const encoderData = history.map(h => ({ x: h.timestamp, y: h.encoderLoad || 0 }));
  
  // Update charts
  if (healthCharts.bitrate) {
    healthCharts.bitrate.data.datasets[0].data = bitrateData;
    healthCharts.bitrate.update('none');
  }
  
  if (healthCharts.fps) {
    healthCharts.fps.data.datasets[0].data = fpsData;
    healthCharts.fps.update('none');
  }
  
  if (healthCharts.latency) {
    healthCharts.latency.data.datasets[0].data = latencyData;
    healthCharts.latency.update('none');
  }
  
  if (healthCharts.resources) {
    healthCharts.resources.data.datasets[0].data = cpuData;
    healthCharts.resources.data.datasets[1].data = encoderData;
    healthCharts.resources.update('none');
  }
}

// Clear health display
function clearHealthDisplay() {
  // Clear metrics
  document.querySelectorAll('.metric-value').forEach(el => el.textContent = '--');
  
  // Clear score
  const _sv = el('health-score-value');
  if (_sv) _sv.textContent = '--';
  const _sc = document.getElementById('health-score-circle');
  if (_sc) _sc.style.strokeDashoffset = 339.292;
  
  // Clear alerts
  document.getElementById('health-alerts-card')?.style && (document.getElementById('health-alerts-card').style.display = 'none');
  
  // Clear charts
  Object.values(healthCharts).forEach(chart => {
    if (chart) {
      chart.data.datasets.forEach(dataset => dataset.data = []);
      chart.update('none');
    }
  });
}

// Start auto-refresh
function startHealthAutoRefresh() {
  if (healthRefreshInterval) return;
  
  healthRefreshInterval = setInterval(async () => {
    if (currentHealthStreamId) {
      await loadHealthData(currentHealthStreamId);
    }
    await refreshHealthStreamList();
  }, 1000); // Update every second
}

// Stop auto-refresh
function stopHealthAutoRefresh() {
  if (healthRefreshInterval) {
    clearInterval(healthRefreshInterval);
    healthRefreshInterval = null;
  }
}

// Toggle auto-refresh
function toggleHealthAutoRefresh() {
  healthAutoRefresh = document.getElementById('health-auto-refresh-toggle').checked;
  
  if (healthAutoRefresh) {
    startHealthAutoRefresh();
  } else {
    stopHealthAutoRefresh();
  }
}

// Open health settings modal
function openHealthSettings() {
  openModal('modal-health-settings');
}

// Save health thresholds
async function saveHealthThresholds() {
  const thresholds = {
    droppedFramesPercent: parseFloat(el('threshold-dropped-frames').value),
    bitrateStability: parseFloat(el('threshold-bitrate-stability').value),
    latency: parseFloat(el('threshold-latency').value),
    cpuUsage: parseFloat(el('threshold-cpu').value),
    gpuUsage: parseFloat(el('threshold-gpu').value),
    packetLoss: parseFloat(el('threshold-packet-loss').value)
  };
  
  try {
    const result = await window.api.healthSetThresholds(thresholds);
    if (result.success) {
      toast('Health thresholds updated', 'success');
      closeModal('modal-health-settings');
    } else {
      toast('Failed to update thresholds', 'error');
    }
  } catch (error) {
    console.error('Failed to save health thresholds:', error);
    toast('Error saving thresholds', 'error');
  }
}

// Export health report
async function exportHealthReport() {
  if (!currentHealthStreamId) {
    toast('No stream selected', 'error');
    return;
  }
  
  try {
    const result = await window.api.healthExportReport(currentHealthStreamId, 'json');
    if (result.success) {
      const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `health-report-${currentHealthStreamId}-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Health report exported', 'success');
    } else {
      toast('Failed to export report', 'error');
    }
  } catch (error) {
    console.error('Failed to export health report:', error);
    toast('Error exporting report', 'error');
  }
}

// Format duration in ms to HH:MM:SS
function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// ═══════════════════════════════════════════════════════════════
// Update & Notification System (v4.1 - Critical Feature 3)
// ═══════════════════════════════════════════════════════════════

// ─────────────────────────────────────────────
// Updater Integration
// ─────────────────────────────────────────────
let currentUpdateInfo = null;
let updateBannerDismissed = false;

// Initialize updater on app load
async function initUpdater() {
  // Check for updates after 5 seconds
  setTimeout(async () => {
    try {
      const updateInfo = await window.api.updater.checkForUpdates();
      if (updateInfo) {
        showUpdateBanner(updateInfo);
      }
    } catch (error) {
      console.error('[Updater] Check failed:', error);
    }
  }, 5000);

  // Listen for update events
  window.api.updater.onUpdateAvailable((updateInfo) => {
    currentUpdateInfo = updateInfo;
    if (!updateBannerDismissed) {
      showUpdateBanner(updateInfo);
    }
  });

  window.api.updater.onDownloadProgress((progress) => {
    updateDownloadProgress(progress);
  });

  window.api.updater.onUpdateDownloaded((info) => {
    showInstallPrompt(info);
  });
}

// Show update banner
function showUpdateBanner(updateInfo) {
  const banner = el('update-banner');
  if (!banner) return;

  currentUpdateInfo = updateInfo;
  
  // Set banner color based on update type
  banner.className = 'update-banner';
  if (updateInfo.updateType === 'major') {
    banner.classList.add('major');
  } else if (updateInfo.updateType === 'minor') {
    banner.classList.add('minor');
  } else {
    banner.classList.add('patch');
  }

  // Update message
  const msg = el('update-banner-msg');
  if (msg) {
    msg.textContent = t('updater.banner.message', { version: updateInfo.version });
  }

  banner.style.display = 'flex';
  updateBannerDismissed = false;
}

// Dismiss update banner
async function dismissUpdateBanner() {
  const banner = el('update-banner');
  if (banner) {
    banner.style.display = 'none';
  }
  updateBannerDismissed = true;
  
  try {
    await window.api.updater.dismissUpdate();
  } catch (error) {
    console.error('[Updater] Dismiss failed:', error);
  }
}

// View update details (changelog)
async function viewUpdateDetails() {
  if (!currentUpdateInfo) return;

  try {
    const changelog = await window.api.updater.getChangelog(currentUpdateInfo.version);
    if (changelog) {
      showChangelogModal(changelog);
    }
  } catch (error) {
    console.error('[Updater] Get changelog failed:', error);
    toast(t('updater.error.changelog'), 'error');
  }
}

// Download update
async function downloadUpdate() {
  try {
    toast(t('updater.downloading'), 'info');
    const success = await window.api.updater.downloadUpdate();
    
    if (success) {
      // Show progress in banner
      const banner = el('update-banner');
      if (banner) {
        banner.innerHTML = `
          <span>${t('updater.downloading')}</span>
          <div class="download-progress">
            <div class="download-progress-bar" id="download-progress-bar"></div>
            <span id="download-progress-text">0%</span>
          </div>
          <button class="btn-close-banner" onclick="dismissUpdateBanner()">✕</button>
        `;
      }
    }
  } catch (error) {
    console.error('[Updater] Download failed:', error);
    toast(t('updater.error.download'), 'error');
  }
}

// Update download progress
function updateDownloadProgress(progress) {
  const progressBar = el('download-progress-bar');
  const progressText = el('download-progress-text');
  
  if (progressBar) {
    progressBar.style.width = `${progress.percent}%`;
  }
  
  if (progressText) {
    progressText.textContent = `${progress.percent}%`;
  }
}

// Show install prompt
function showInstallPrompt(info) {
  const banner = el('update-banner');
  if (banner) {
    banner.innerHTML = `
      <span>${t('updater.ready', { version: info.version })}</span>
      <button class="btn btn-primary btn-sm" onclick="installUpdate()">${t('updater.installNow')}</button>
      <button class="btn btn-secondary btn-sm" onclick="dismissUpdateBanner()">${t('updater.later')}</button>
    `;
  }
  
  toast(t('updater.downloadComplete'), 'success');
}

// Install update
async function installUpdate() {
  try {
    await window.api.updater.installUpdate();
  } catch (error) {
    console.error('[Updater] Install failed:', error);
    toast(t('updater.error.install'), 'error');
  }
}

// Manual check for updates
async function manualCheckForUpdates() {
  try {
    toast(t('updater.checking'), 'info');
    const updateInfo = await window.api.updater.checkForUpdates();
    
    if (updateInfo) {
      showUpdateBanner(updateInfo);
      toast(t('updater.available', { version: updateInfo.version }), 'success');
    } else {
      toast(t('updater.upToDate'), 'success');
    }
  } catch (error) {
    console.error('[Updater] Check failed:', error);
    toast(t('updater.error.check'), 'error');
  }
}

// Show changelog modal
function showChangelogModal(changelog) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal changelog-modal">
      <div class="modal-header">
        <h2>${t('updater.changelog.title')} ${changelog.version}</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">✕</button>
      </div>
      <div class="modal-body">
        <div class="changelog-content">
          <div class="changelog-meta">
            <span class="changelog-version">${changelog.version}</span>
            <span class="changelog-date">${new Date(changelog.releaseDate).toLocaleDateString()}</span>
          </div>
          <div class="changelog-notes">${parseMarkdown(changelog.releaseNotes)}</div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" onclick="downloadUpdate(); this.closest('.modal-overlay').remove();">
          ${t('updater.download')}
        </button>
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">
          ${t('buttons.close')}
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}

// Simple markdown parser for release notes
function parseMarkdown(markdown) {
  if (!markdown) return '';
  
  return markdown
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
    .replace(/\n/g, '<br>');
}

// Toggle auto-update setting
async function toggleAutoUpdate(enabled) {
  try {
    const success = await window.api.updater.setAutoUpdateSetting(enabled);
    if (success) {
      toast(t('updater.autoUpdate.' + (enabled ? 'enabled' : 'disabled')), 'success');
    }
  } catch (error) {
    console.error('[Updater] Toggle auto-update failed:', error);
    toast(t('updater.error.settings'), 'error');
  }
}

// ─────────────────────────────────────────────
// Notifications Integration
// ─────────────────────────────────────────────
let notificationQueue = [];
let notificationCenter = { open: false, notifications: [] };
let notificationSettings = {};

// Initialize notifications system
async function initNotifications() {
  try {
    // Load settings
    notificationSettings = await window.api.notifications.getSettings();
    
    // Load notification history
    notificationCenter.notifications = await window.api.notifications.getAll();
    
    // Update badge count
    updateNotificationBadge();
    
    // Listen for new notifications
    window.api.notifications.onShow((notification) => {
      showToastNotification(notification);
      notificationCenter.notifications.unshift(notification);
      updateNotificationBadge();
    });
  } catch (error) {
    console.error('[Notifications] Init failed:', error);
  }
}

// Show toast notification
function showToastNotification(notification) {
  const container = el('toast-container') || createToastContainer();
  
  const toast = document.createElement('div');
  toast.className = `toast-notification toast-${notification.type}`;
  toast.dataset.id = notification.id;
  
  const icon = {
    success: '✓',
    info: 'ℹ',
    warning: '⚠',
    error: '✕'
  }[notification.type] || 'ℹ';
  
  toast.innerHTML = `
    <div class="toast-icon">${icon}</div>
    <div class="toast-content">
      <div class="toast-title">${notification.title}</div>
      <div class="toast-message">${notification.message}</div>
    </div>
    <button class="toast-close" onclick="dismissToast('${notification.id}')">✕</button>
  `;
  
  container.appendChild(toast);
  
  // Slide in animation
  setTimeout(() => toast.classList.add('show'), 10);
  
  // Auto-dismiss
  if (notification.duration > 0) {
    setTimeout(() => dismissToast(notification.id), notification.duration);
  }
  
  // Click to view details
  if (notification.action) {
    toast.style.cursor = 'pointer';
    toast.addEventListener('click', (e) => {
      if (!e.target.classList.contains('toast-close')) {
        notification.action.callback();
        dismissToast(notification.id);
      }
    });
  }
}

// Create toast container if not exists
function createToastContainer() {
  const container = document.createElement('div');
  container.id = 'toast-container';
  container.className = 'toast-container';
  document.body.appendChild(container);
  return container;
}

// Dismiss toast notification
function dismissToast(id) {
  const toast = document.querySelector(`.toast-notification[data-id="${id}"]`);
  if (toast) {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }
}

// Toggle notification center
async function toggleNotificationCenter() {
  notificationCenter.open = !notificationCenter.open;
  const panel = el('notification-center');
  if (!panel) {
    createNotificationCenter();
  } else {
    panel.classList.toggle('open');
  }
  if (notificationCenter.open) {
    try { await loadNotificationCenter(); } catch(e) { console.warn('[notifications] load:', e?.message); }
  }
}

// Create notification center panel
function createNotificationCenter() {
  const panel = document.createElement('div');
  panel.id = 'notification-center';
  panel.className = 'notification-center open';
  panel.innerHTML = `
    <div class="notification-center-header">
      <h3>${t('notifications.center.title')}</h3>
      <button class="btn-icon" onclick="toggleNotificationCenter()">✕</button>
    </div>
    <div class="notification-center-filters">
      <button class="filter-btn active" data-filter="all" onclick="filterNotifications('all')">
        ${t('notifications.filter.all')}
      </button>
      <button class="filter-btn" data-filter="success" onclick="filterNotifications('success')">
        ${t('notifications.filter.success')}
      </button>
      <button class="filter-btn" data-filter="info" onclick="filterNotifications('info')">
        ${t('notifications.filter.info')}
      </button>
      <button class="filter-btn" data-filter="warning" onclick="filterNotifications('warning')">
        ${t('notifications.filter.warning')}
      </button>
      <button class="filter-btn" data-filter="error" onclick="filterNotifications('error')">
        ${t('notifications.filter.error')}
      </button>
    </div>
    <div class="notification-center-actions">
      <button class="btn btn-sm" onclick="markAllNotificationsRead()">
        ${t('notifications.markAllRead')}
      </button>
      <button class="btn btn-sm btn-danger" onclick="clearAllNotifications()">
        ${t('notifications.clearAll')}
      </button>
    </div>
    <div class="notification-center-list" id="notification-list"></div>
  `;
  document.body.appendChild(panel);
}

// Load notification center content
async function loadNotificationCenter() {
  try {
    notificationCenter.notifications = await window.api.notifications.getAll();
    renderNotificationList();
    updateNotificationBadge();
  } catch (error) {
    console.error('[Notifications] Load failed:', error);
  }
}

// Render notification list
function renderNotificationList(filter = 'all') {
  const list = el('notification-list');
  if (!list) return;
  
  let notifications = notificationCenter.notifications;
  if (filter !== 'all') {
    notifications = notifications.filter(n => n.type === filter);
  }
  
  if (notifications.length === 0) {
    list.innerHTML = `<div class="notification-empty">${t('notifications.empty')}</div>`;
    return;
  }
  
  list.innerHTML = notifications.map(n => `
    <div class="notification-item ${n.read ? 'read' : 'unread'}" data-id="${n.id}">
      <div class="notification-item-icon notification-icon-${n.type}">
        ${getNotificationIcon(n.type)}
      </div>
      <div class="notification-item-content">
        <div class="notification-item-title">${n.title}</div>
        <div class="notification-item-message">${n.message}</div>
        <div class="notification-item-time">${formatNotificationTime(n.timestamp)}</div>
      </div>
      <button class="notification-item-close" onclick="deleteNotification('${n.id}')">✕</button>
    </div>
  `).join('');
}

// Get notification icon
function getNotificationIcon(type) {
  const icons = {
    success: '✓',
    info: 'ℹ',
    warning: '⚠',
    error: '✕'
  };
  return icons[type] || 'ℹ';
}

// Format notification time
function formatNotificationTime(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;
  
  if (diff < 60000) return t('notifications.time.justNow');
  if (diff < 3600000) return t('notifications.time.minutesAgo', { minutes: Math.floor(diff / 60000) });
  if (diff < 86400000) return t('notifications.time.hoursAgo', { hours: Math.floor(diff / 3600000) });
  return new Date(timestamp).toLocaleDateString();
}

// Filter notifications
function filterNotifications(filter) {
  // Update active filter button
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === filter);
  });
  
  renderNotificationList(filter);
}

// Mark all notifications as read
async function markAllNotificationsRead() {
  try {
    await window.api.notifications.clearAll();
    notificationCenter.notifications = [];
    renderNotificationList();
    updateNotificationBadge();
    toast(t('notifications.allRead'), 'success');
  } catch (error) {
    console.error('[Notifications] Mark all read failed:', error);
  }
}

// Clear all notifications
async function clearAllNotifications() {
  if (!confirm(t('notifications.confirmClearAll'))) return;
  
  try {
    await window.api.notifications.clearAll();
    notificationCenter.notifications = [];
    renderNotificationList();
    updateNotificationBadge();
    toast(t('notifications.cleared'), 'success');
  } catch (error) {
    console.error('[Notifications] Clear all failed:', error);
  }
}

// Delete single notification
async function deleteNotification(id) {
  try {
    await window.api.notifications.markAsRead(id);
    notificationCenter.notifications = notificationCenter.notifications.filter(n => n.id !== id);
    renderNotificationList();
    updateNotificationBadge();
  } catch (error) {
    console.error('[Notifications] Delete failed:', error);
  }
}

// Update notification badge count
function updateNotificationBadge() {
  const unreadCount = notificationCenter.notifications.filter(n => !n.read).length;
  const badge = el('notification-badge');
  
  if (badge) {
    if (unreadCount > 0) {
      badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }
  }
}

// Show notification (helper function)
async function showNotification(type, title, message, options = {}) {
  try {
    await window.api.notifications.show(type, title, message, options);
  } catch (error) {
    console.error('[Notifications] Show failed:', error);
  }
}

// Initialize on app load — called from initExtended
async function initUpdateAndNotifications() {
  try { await initUpdater(); } catch(e) { console.warn('[updater] init:', e?.message); }
  try { await initNotifications(); } catch(e) { console.warn('[notifications] init:', e?.message); }
}

// ═══════════════════════════════════════════════════════
// PRIORITAS 1A: Adaptive Bitrate (ABR) UI — F43
// ═══════════════════════════════════════════════════════

// State ABR per-stream
let _abrActiveStreamId = null;
let _abrStatusTimer   = null;
let _lastPostReport   = null;   // simpan report terakhir untuk export
let _chatBotRules     = [];     // list rules chatbot di UI

// Dipanggil saat stream berhasil dimulai — aktifkan ABR jika user centang
async function maybeEnableABR(streamId, qualityValue) {
  if (!el('abr-enabled')?.checked) return;
  const bitrateMap = { '480p': 1500, '720p': 3000, '1080p': 6000, '4K': 15000 };
  const targetKbps = bitrateMap[qualityValue] || 3000;
  const minKbps    = parseInt(el('abr-min-kbps')?.value)  || 1000;
  const stepKbps   = parseInt(el('abr-step-kbps')?.value) || 500;

  try {
    await window.api.abrEnable(streamId, { targetKbps, minKbps, stepKbps });
    _abrActiveStreamId = streamId;
    showABRStatusPanel(true);
    const _abrKbps = el('abr-current-kbps');
    if (_abrKbps) _abrKbps.textContent = `${targetKbps} kbps`;
    startABRStatusPoller(streamId);
    toast(`ABR aktif — target ${targetKbps} kbps`, 'info');
  } catch(e) {
    console.error('[ABR] enable failed:', e);
  }
}

function showABRStatusPanel(show) {
  const panel = el('abr-status-panel');
  if (panel) panel.style.display = show ? '' : 'none';
}

function startABRStatusPoller(streamId) {
  stopABRStatusPoller();
  _abrStatusTimer = setInterval(async () => {
    try {
      const status = await window.api.abrStatus(streamId);
      if (!status) { stopABRStatusPoller(); showABRStatusPanel(false); return; }
      const kbpsEl   = el('abr-current-kbps');
      const speedEl  = el('abr-avg-speed');
      if (kbpsEl)  kbpsEl.textContent  = `${status.currentKbps} kbps`;
      if (speedEl) speedEl.textContent = `${status.avgSpeed}x`;
    } catch (e) { console.warn('[ABR] poll:', e?.message); }
  }, 3000);
}

function stopABRStatusPoller() {
  if (_abrStatusTimer) { clearInterval(_abrStatusTimer); _abrStatusTimer = null; }
}

// Listen to ABR adjust events
window.api.onAbrAdjust((data) => {
  const action = data.action === 'decrease' ? '⬇ Turun' : '⬆ Naik';
  const msg = `${action}: ${data.from} → ${data.to} kbps (speed ${data.avgSpeed}x)`;

  // Update status panel
  const kbpsEl  = el('abr-current-kbps');
  const actionEl = el('abr-last-action');
  if (kbpsEl)   kbpsEl.textContent  = `${data.to} kbps`;
  if (actionEl) actionEl.textContent = msg;

  // Show brief non-blocking toast
  toast(`📶 ABR ${msg}`, data.action === 'decrease' ? 'warn' : 'success');
});

window.api.onPostStreamReport((report) => {
  _lastPostReport = report;
  // Cek apakah ABR aktif untuk stream ini, lalu disable
  if (_abrActiveStreamId === report.streamId) {
    window.api.abrDisable(_abrActiveStreamId).catch(e => console.warn('[ABR] disable:', e?.message));
    _abrActiveStreamId = null;
    stopABRStatusPoller();
    showABRStatusPanel(false);
  }
  // Tampilkan modal laporan
  showPostStreamReportModal(report);
});

// ═══════════════════════════════════════════════════════
// PRIORITAS 1C: Post-stream Report Modal
// ═══════════════════════════════════════════════════════

function showPostStreamReportModal(report) {
  if (!report) return;
  const dur = report.durationFormatted || '--';
  const html = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px 20px;margin-bottom:16px">
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Judul</div>
        <div style="font-size:13px;font-weight:600">${escHtml(report.title || '—')}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Channel</div>
        <div style="font-size:13px;font-weight:600">${escHtml(report.channelName || '—')}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Durasi</div>
        <div style="font-size:13px;font-weight:600;color:var(--accent-blue)">${dur}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Avg Bitrate</div>
        <div style="font-size:13px;font-weight:600">${report.avgBitrateKbps ? report.avgBitrateKbps + ' kbps' : '—'}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Peak Viewers</div>
        <div style="font-size:13px;font-weight:600;color:var(--accent-green)">${report.peakViewers || 0}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Avg Viewers</div>
        <div style="font-size:13px;font-weight:600">${report.avgViewers || 0}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Chat Messages</div>
        <div style="font-size:13px;font-weight:600">${report.chatMessages || 0}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Clips Tersimpan</div>
        <div style="font-size:13px;font-weight:600">${report.clipsSaved || 0}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Dropped Frames</div>
        <div style="font-size:13px;font-weight:600${report.droppedFrames > 0 ? ';color:var(--accent-red)' : ''}">${report.droppedFrames || 0}</div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-muted)">Reconnects</div>
        <div style="font-size:13px;font-weight:600${report.reconnects > 0 ? ';color:var(--accent-yellow)' : ''}">${report.reconnects || 0}</div>
      </div>
    </div>
    <div style="border-top:1px solid var(--border);padding-top:10px;font-size:10px;color:var(--text-muted)">
      Stream ID: ${escHtml(report.streamId)} &nbsp;·&nbsp;
      Mulai: ${new Date(report.startTime).toLocaleString('id-ID')} &nbsp;·&nbsp;
      Selesai: ${new Date(report.endTime).toLocaleString('id-ID')}
    </div>
  `;
  const body = el('post-report-body');
  if (body) body.innerHTML = html;
  openModal('modal-post-report');
}

function exportPostReport() {
  if (!_lastPostReport) return;
  const json = JSON.stringify(_lastPostReport, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `report-${_lastPostReport.streamId}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ═══════════════════════════════════════════════════════
// PRIORITAS 1B: Chat Bot UI — F44
// ═══════════════════════════════════════════════════════

// Render daftar rules chatbot
function renderChatBotRules() {
  const container = el('chatbot-rules-list');
  const countEl   = el('chatbot-rules-count');
  if (!container) return;
  if (countEl) countEl.textContent = `${_chatBotRules.length} rule${_chatBotRules.length !== 1 ? 's' : ''}`;
  if (!_chatBotRules.length) {
    container.innerHTML = '<p style="font-size:12px;color:var(--text-muted)">Belum ada rule. Klik "+ Tambah Rule" untuk membuat auto-reply pertama.</p>';
    return;
  }
  container.innerHTML = _chatBotRules.map((rule, idx) => `
    <div style="display:flex;align-items:flex-start;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border)">
      <div style="flex:1;min-width:0">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
          <span style="font-size:12px;font-weight:600;background:var(--bg-input);padding:2px 8px;border-radius:12px;color:var(--accent-blue)">${escHtml(rule.keyword)}</span>
          ${rule.caseSensitive ? '<span style="font-size:10px;color:var(--text-muted)">[case]</span>' : ''}
          <span style="font-size:10px;color:var(--text-muted)">⏱ ${rule.cooldownSecs || 30}s</span>
        </div>
        <div style="font-size:11px;color:var(--text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(rule.response)}</div>
      </div>
      <div style="display:flex;gap:4px;margin-left:8px;flex-shrink:0">
        <button class="btn btn-secondary btn-sm" onclick="editChatBotRule(${idx})" style="padding:3px 8px">✏</button>
        <button class="btn btn-danger btn-sm" onclick="deleteChatBotRule(${idx})" style="padding:3px 8px">🗑</button>
      </div>
    </div>
  `).join('');
}

// Buka modal tambah rule baru
function addChatBotRule() {
  const _t = el('chatbot-rule-modal-title'); if (_t) _t.textContent = 'Tambah Rule';
  const _i = el('chatbot-rule-idx');         if (_i) _i.value  = '-1';
  const _k = el('rule-keyword');             if (_k) _k.value  = '';
  const _r = el('rule-response');            if (_r) _r.value  = '';
  const _c = el('rule-cooldown');            if (_c) _c.value  = '30';
  const _cs = el('rule-case-sensitive');     if (_cs) _cs.checked = false;
  openModal('modal-chatbot-rule');
}

// Buka modal edit rule yang sudah ada
function editChatBotRule(idx) {
  const rule = _chatBotRules[idx];
  if (!rule) return;
  const _t = el('chatbot-rule-modal-title'); if (_t) _t.textContent = 'Edit Rule';
  const _i = el('chatbot-rule-idx');         if (_i) _i.value   = idx;
  const _k = el('rule-keyword');             if (_k) _k.value   = rule.keyword;
  const _r = el('rule-response');            if (_r) _r.value   = rule.response;
  const _c = el('rule-cooldown');            if (_c) _c.value   = rule.cooldownSecs || 30;
  const _cs = el('rule-case-sensitive');     if (_cs) _cs.checked = !!rule.caseSensitive;
  openModal('modal-chatbot-rule');
}

// Simpan rule dari modal
async function saveChatBotRule() {
  const keyword  = el('rule-keyword')?.value?.trim();
  const response = el('rule-response')?.value?.trim();
  if (!keyword)  { toast('Keyword wajib diisi', 'error'); return; }
  if (!response) { toast('Balasan wajib diisi', 'error'); return; }

  const rule = {
    keyword,
    response,
    cooldownSecs:  parseInt(el('rule-cooldown')?.value) || 30,
    caseSensitive: el('rule-case-sensitive')?.checked || false,
  };

  const idx = parseInt(el('chatbot-rule-idx')?.value);
  if (idx >= 0) {
    _chatBotRules[idx] = rule;
  } else {
    _chatBotRules.push(rule);
  }

  // Sync ke backend jika bot sudah aktif
  try { await window.api.chatbotSetRules(_chatBotRules); } catch (e) { console.warn('[chatbot]', e?.message); }

  renderChatBotRules();
  closeModal('modal-chatbot-rule');
  toast(idx >= 0 ? 'Rule diperbarui' : 'Rule ditambahkan', 'success');
}

// Hapus rule
async function deleteChatBotRule(idx) {
  if (!confirm('Hapus rule ini?')) return;
  _chatBotRules.splice(idx, 1);
  try { await window.api.chatbotSetRules(_chatBotRules); } catch (e) { console.warn('[chatbot]', e?.message); }
  renderChatBotRules();
  toast('Rule dihapus', 'info');
}

// Mulai chatbot
async function startChatBotUI() {
  const liveChatId = el('chatbot-livechat-id')?.value?.trim();
  if (!liveChatId) { toast('Masukkan Live Chat ID terlebih dahulu', 'warn'); return; }
  if (!ytAccessToken) { toast('Login YouTube API terlebih dahulu di tab YouTube API', 'warn'); return; }
  if (!_chatBotRules.length) { toast('Tambahkan minimal 1 rule', 'warn'); return; }

  const pollIntervalMs = (parseInt(el('chatbot-interval')?.value) || 5) * 1000;
  try {
    const r = await window.api.chatbotStart({
      accessToken:    ytAccessToken,
      liveChatId,
      rules:          _chatBotRules,
      pollIntervalMs,
    });
    if (r.success) {
      setChatBotUIState(true);
      toast('Chat Bot dimulai 🤖', 'success');
    } else {
      toast('Gagal: ' + (r.error || 'unknown'), 'error');
    }
  } catch(e) {
    toast('Error: ' + e.message, 'error');
  }
}

// Hentikan chatbot
async function stopChatBotUI() {
  try {
    await window.api.chatbotStop();
    setChatBotUIState(false);
    toast('Chat Bot dihentikan', 'info');
  } catch(e) {
    toast('Error: ' + e.message, 'error');
  }
}

// Update tampilan status bot
function setChatBotUIState(active) {
  const badge    = el('chatbot-status-badge');
  const startBtn = el('chatbot-start-btn');
  const stopBtn  = el('chatbot-stop-btn');
  if (badge) {
    badge.textContent = active ? '🟢 Aktif' : '⚪ Tidak Aktif';
    badge.className   = `badge ${active ? 'badge-live' : 'badge-stopped'}`;
  }
  if (startBtn) startBtn.style.display = active ? 'none' : '';
  if (stopBtn)  stopBtn.style.display  = active ? '' : 'none';
}

// Append log balasan bot
function appendChatBotLog(msg) {
  const log = el('chatbot-reply-log');
  if (!log) return;
  // Hapus placeholder jika ada
  const ph = log.querySelector('span[style*="text-muted"]');
  if (ph) ph.remove();
  const time = new Date().toLocaleTimeString('id-ID');
  const div  = document.createElement('div');
  div.style.borderBottom = '1px solid var(--border)';
  div.style.padding      = '3px 0';
  div.textContent        = `[${time}] ${msg}`;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  // Batasi log ke 100 baris
  const lines = log.querySelectorAll('div');
  if (lines.length > 100) lines[0].remove();
}

// Listen ke event reply dari chatbot
window.api.onChatbotReply((data) => {
  appendChatBotLog(`✅ "${data.keyword}" → "${data.response}" (oleh: ${data.triggeredBy || '?'})`);
});
window.api.onChatbotError((errMsg) => {
  appendChatBotLog(`❌ Error: ${errMsg}`);
});

// ═══════════════════════════════════════════════════════
// PRIORITAS 2A: Multi-stream Dashboard
// ═══════════════════════════════════════════════════════

let _multiDashTimer = null;

async function initMultiDash() {
  await refreshMultiDash();
  // Auto-refresh setiap 3 detik saat halaman aktif
  if (_multiDashTimer) clearInterval(_multiDashTimer);
  _multiDashTimer = setInterval(async () => {
    const page = document.getElementById('page-multidash');
    if (page && page.classList.contains('active')) refreshMultiDash();
    else { clearInterval(_multiDashTimer); _multiDashTimer = null; }
  }, 3000);
}

async function refreshMultiDash() {
  try {
    const streams = await window.api.multidashAll();
    renderMultiDashGrid(streams);
  } catch(e) {
    console.error('[MultiDash]', e);
  }
}

function renderMultiDashGrid(streams) {
  const grid = el('multidash-grid');
  if (!grid) return;

  // Update summary stats
  const count = streams.length;
  const totalBitrate = streams.reduce((s, c) => s + (c.bitrate || 0), 0);
  const avgFps = count ? Math.round(streams.reduce((s, c) => s + (c.fps || 0), 0) / count) : 0;
  const longestMs = count ? Math.max(...streams.map(c => c.uptimeMs || 0)) : 0;

  const mdActive  = el('md-active-count');
  const mdBitrate = el('md-total-bitrate');
  const mdFps     = el('md-avg-fps');
  const mdUptime  = el('md-longest-uptime');
  if (mdActive)  mdActive.textContent  = count;
  if (mdBitrate) mdBitrate.textContent = `${Math.round(totalBitrate)} kbps`;
  if (mdFps)     mdFps.textContent     = `${avgFps} fps`;
  if (mdUptime)  mdUptime.textContent  = _fmtMs(longestMs);

  if (!streams.length) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1"><div class="empty-state">
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><rect x="2" y="3" width="9" height="9" rx="1"/><rect x="13" y="3" width="9" height="9" rx="1"/><rect x="2" y="13" width="9" height="9" rx="1"/><rect x="13" y="13" width="9" height="9" rx="1"/></svg>
      <p>Tidak ada stream aktif. Mulai stream dari Dashboard.</p></div></div>`;
    return;
  }

  grid.innerHTML = streams.map(ch => {
    const uptimeFmt  = _fmtMs(ch.uptimeMs || 0);
    const bitrateBar = Math.min(100, Math.round((ch.bitrate || 0) / 80)); // 8000kbps = 100%
    const statusColor = ch.status === 'live' ? '#22c55e' : '#f59e0b';
    return `
    <div class="card" style="border-left:3px solid ${statusColor}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">${escHtml(ch.channelName)}</div>
        <span class="badge ${ch.status === 'live' ? 'badge-live' : 'badge-scheduled'}" style="margin-left:8px;flex-shrink:0">● ${ch.status}</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 16px;font-size:11px;margin-bottom:10px">
        <div><div style="color:var(--text-muted)">Bitrate</div><div style="font-weight:600;color:var(--accent-blue)">${Math.round(ch.bitrate || 0)} kbps</div></div>
        <div><div style="color:var(--text-muted)">FPS</div><div style="font-weight:600">${ch.fps || 0}</div></div>
        <div><div style="color:var(--text-muted)">Uptime</div><div style="font-weight:600;color:var(--accent-green)">${uptimeFmt}</div></div>
        <div><div style="color:var(--text-muted)">Stream ID</div><div style="font-size:10px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis">${ch.streamId.slice(-8)}</div></div>
      </div>
      <!-- Bitrate mini-bar -->
      <div style="background:var(--bg-input);border-radius:3px;height:4px;overflow:hidden;margin-bottom:10px">
        <div style="height:100%;width:${bitrateBar}%;background:var(--accent-blue);transition:width 0.3s"></div>
      </div>
      <button class="btn btn-danger btn-sm" style="width:100%" onclick="stopSingleStream('${escHtml(ch.streamId)}')">⏹ Stop Stream</button>
    </div>`;
  }).join('');
}

async function stopAllFromDash() {
  if (!confirm('Hentikan semua stream?')) return;
  try { await stopAll(); await refreshMultiDash(); }
  catch(e) { toast('Error: ' + e.message, 'error'); }
}

function _fmtMs(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2,'0')}m`;
  return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
}

// ═══════════════════════════════════════════════════════
// PRIORITAS 2B: Tools Page init
// ═══════════════════════════════════════════════════════

async function initToolsPage() {
  await Promise.allSettled([
    refreshAlertStatus(),
    refreshPollResults(),
    refreshRemoteStatus(),
    refreshPluginsUI(),
  ]);
}

// ─────────────────────────────────────────────
// F46: Alert Overlay
// ─────────────────────────────────────────────

async function refreshAlertStatus() {
  try {
    const st = await window.api.alertStatus();
    _setAlertBadge(st.active);
  } catch (e) { console.warn('[alert] status:', e?.message); }
}

function _setAlertBadge(active) {
  const badge = el('alert-status-badge');
  const startBtn = el('alert-start-btn');
  const stopBtn  = el('alert-stop-btn');
  if (badge) {
    badge.textContent = active ? '🟢 Aktif' : '⚪ Nonaktif';
    badge.className   = `badge ${active ? 'badge-live' : 'badge-stopped'}`;
  }
  if (startBtn) startBtn.style.display = active ? 'none' : '';
  if (stopBtn)  stopBtn.style.display  = active ? '' : 'none';
}

async function startAlertOverlayUI() {
  const displayMs = (parseInt(el('alert-display-secs')?.value) || 5) * 1000;
  try {
    const r = await window.api.alertStart({ displayMs });
    if (r.success) {
      _setAlertBadge(true);
      toast(`🔔 Alert Overlay aktif`, 'success');
      appendAlertLog(`✅ Started — alert file: ${r.alertFile}`);
    }
  } catch(e) { toast('Error: ' + e.message, 'error'); }
}

async function stopAlertOverlayUI() {
  try { await window.api.alertStop(); } catch(e) { console.warn('[alert] stop:', e?.message); }
  _setAlertBadge(false);
  toast('Alert Overlay dihentikan', 'info');
}

async function triggerTestAlert() {
  const text = el('alert-test-text')?.value?.trim() || '💰 Test Alert — Donasi Rp 50.000 dari Penonton!';
  try {
    await window.api.alertTrigger({ type: 'test', text });
    appendAlertLog(`🧪 Test: "${text}"`);
    toast('Test alert dikirim', 'info');
  } catch(e) { toast('Error: ' + e.message, 'error'); }
}

function appendAlertLog(msg) {
  const log = el('alert-log');
  if (!log) return;
  if (log.textContent.trim() === 'Log alert muncul di sini...') log.textContent = '';
  const time = new Date().toLocaleTimeString('id-ID');
  log.textContent = `[${time}] ${msg}\n` + log.textContent;
  // Keep max 30 lines
  const lines = log.textContent.split('\n');
  if (lines.length > 30) log.textContent = lines.slice(0, 30).join('\n');
}

// Listen to alert events
window.api.onAlertNew((alert) => {
  appendAlertLog(`🔔 ${alert.text || JSON.stringify(alert)}`);
});

// ─────────────────────────────────────────────
// F45: Poll Overlay
// ─────────────────────────────────────────────

function openCreatePollModal() {
  if (el('poll-question')) el('poll-question').value = '';
  [0,1,2,3].forEach(i => { const e = el(`poll-opt-${i}`); if(e) e.value = ''; });
  openModal('modal-create-poll');
}

async function createPollUI() {
  const question = el('poll-question')?.value?.trim();
  if (!question) { toast('Pertanyaan wajib diisi', 'error'); return; }
  const options = [0,1,2,3]
    .map(i => el(`poll-opt-${i}`)?.value?.trim())
    .filter(Boolean);
  if (options.length < 2) { toast('Minimal 2 pilihan', 'error'); return; }
  try {
    const r = await window.api.pollCreate({ question, options });
    if (r.success) {
      closeModal('modal-create-poll');
      setPollUIState(true);
      await refreshPollResults();
      toast(`Poll "${question}" dimulai!`, 'success');
    } else {
      toast('Gagal: ' + r.error, 'error');
    }
  } catch(e) { toast('Error: ' + e.message, 'error'); }
}

async function refreshPollResults() {
  try {
    const st = await window.api.pollStatus();
    setPollUIState(st.active);
    if (st.results) renderPollResults(st.results);
  } catch (e) { console.warn('[poll] status:', e?.message); }
}

function renderPollResults(results) {
  const div = el('poll-results-display');
  if (!div) return;
  if (!results) { div.innerHTML = '<p style="font-size:11px;color:var(--text-muted)">Belum ada poll aktif.</p>'; return; }

  const totalVotes = results.totalVotes || 0;
  let html = `<div style="font-size:12px;font-weight:600;margin-bottom:8px">❓ ${escHtml(results.question)}</div>`;
  html += results.options.map((opt, i) => {
    const pct = opt.percent || 0;
    const barColor = ['#2563eb','#16a34a','#d97706','#9333ea'][i] || '#2563eb';
    return `
      <div style="margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px">
          <span>${i+1}. ${escHtml(opt.text)}</span>
          <span style="color:var(--text-muted)">${opt.votes} vote (${pct}%)</span>
        </div>
        <div style="background:var(--bg-input);border-radius:3px;height:8px;overflow:hidden">
          <div style="height:100%;width:${pct}%;background:${barColor};transition:width 0.5s;border-radius:3px"></div>
        </div>
      </div>`;
  }).join('');
  html += `<div style="font-size:10px;color:var(--text-muted);margin-top:4px">Total: ${totalVotes} votes · ${results.active ? '🟢 Aktif' : '⏹ Selesai'}</div>`;
  div.innerHTML = html;
}

function setPollUIState(active) {
  const badge   = el('poll-status-badge');
  const endBtn  = el('poll-end-btn');
  if (badge) {
    badge.textContent = active ? '🟢 Poll Aktif' : '⚪ Belum Ada Poll';
    badge.className   = `badge ${active ? 'badge-live' : 'badge-stopped'}`;
  }
  if (endBtn) endBtn.style.display = active ? '' : 'none';
}

async function endPollUI() {
  try {
    const results = await window.api.pollEnd();
    setPollUIState(false);
    if (results) renderPollResults({ ...results, active: false });
    toast('Poll selesai', 'info');
  } catch(e) { toast('Error: ' + e.message, 'error'); }
}

async function resetPollUI() {
  if (!confirm('Reset poll saat ini?')) return;
  try { await window.api.pollReset(); } catch(e) { console.warn('[poll] reset:', e?.message); }
  setPollUIState(false);
  const div = el('poll-results-display');
  if (div) div.innerHTML = '<p style="font-size:11px;color:var(--text-muted)">Buat poll untuk mulai menerima vote dari penonton.</p>';
  toast('Poll di-reset', 'info');
}

// Listen to vote events
window.api.onPollVote((data) => {
  // Auto-refresh results setiap ada vote baru
  const page = document.getElementById('page-tools');
  if (page && page.classList.contains('active')) refreshPollResults();
});
window.api.onPollEnded((results) => {
  setPollUIState(false);
  if (results) renderPollResults({ ...results, active: false });
  toast('Poll berakhir!', 'info');
});

// ─────────────────────────────────────────────
// F50: Remote Control
// ─────────────────────────────────────────────

async function refreshRemoteStatus() {
  try {
    const st = await window.api.remoteStatus();
    _setRemoteBadge(st.active, st.port, st.clients);
  } catch (e) { console.warn('[remote] status:', e?.message); }
}

function _setRemoteBadge(active, port, clients) {
  const badge    = el('remote-status-badge');
  const startBtn = el('remote-start-btn');
  const stopBtn  = el('remote-stop-btn');
  const urlRow   = el('remote-url-row');
  const urlDisp  = el('remote-url-display');
  const clientEl = el('remote-clients');

  if (badge) {
    badge.textContent = active ? '🟢 Aktif' : '⚪ Nonaktif';
    badge.className   = `badge ${active ? 'badge-live' : 'badge-stopped'}`;
  }
  if (startBtn) startBtn.style.display = active ? 'none' : '';
  if (stopBtn)  stopBtn.style.display  = active ? '' : 'none';
  if (urlRow)   urlRow.style.display   = active ? '' : 'none';
  if (active && urlDisp) urlDisp.value = `http://localhost:${port}/remote`;
  if (clientEl) clientEl.textContent = clients || 0;
}

async function startRemoteUI() {
  const port = parseInt(el('remote-port-input')?.value) || 7433;
  try {
    const r = await window.api.remoteStart(port);
    if (r.success) {
      _setRemoteBadge(true, r.port, 0);
      toast(`📱 Remote Control aktif di port ${r.port}`, 'success');
    } else {
      toast('Gagal: ' + (r.error || 'unknown'), 'error');
    }
  } catch(e) { toast('Error: ' + e.message, 'error'); }
}

async function stopRemoteUI() {
  try { await window.api.remoteStop(); } catch(e) { console.warn('[remote] stop:', e?.message); }
  _setRemoteBadge(false, 0, 0);
  toast('Remote Control dihentikan', 'info');
}

function copyRemoteUrl() {
  const url = el('remote-url-display')?.value;
  if (!url) return;
  navigator.clipboard.writeText(url).then(() => toast('URL disalin!', 'success'));
}

function openRemoteUrl() {
  const url = el('remote-url-display')?.value;
  if (url) window.api.openExternal(url);
}

// ─────────────────────────────────────────────
// F51: Plugin Manager
// ─────────────────────────────────────────────

async function refreshPluginsUI() {
  const container = el('plugins-list-container');
  if (!container) return;
  try {
    const plugins = await window.api.pluginsList();
    if (!plugins.length) {
      container.innerHTML = '<p style="font-size:11px;color:var(--text-muted)">Belum ada plugin terpasang. Buka folder plugins dan tambahkan plugin Anda.</p>';
      return;
    }
    container.innerHTML = plugins.map(p => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1;min-width:0">
          <div style="font-size:12px;font-weight:600">${escHtml(p.name)} <span style="font-size:10px;color:var(--text-muted)">v${escHtml(p.version||'?')}</span></div>
          <div style="font-size:10px;color:var(--text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(p.description||'')}</div>
        </div>
        <div style="display:flex;gap:4px;margin-left:8px;flex-shrink:0">
          ${p.active
            ? `<button class="btn btn-danger btn-sm" onclick="deactivatePluginUI('${escHtml(p.name)}')">Nonaktifkan</button>`
            : `<button class="btn btn-primary btn-sm" onclick="activatePluginUI('${escHtml(p.name)}')">Aktifkan</button>`}
        </div>
      </div>
    `).join('');
  } catch(e) {
    container.innerHTML = `<p style="font-size:11px;color:var(--accent-red)">Error: ${escHtml(e.message)}</p>`;
  }
}

async function activatePluginUI(name) {
  try { await window.api.pluginsActivate(name); await refreshPluginsUI(); toast(`Plugin "${name}" diaktifkan`, 'success'); }
  catch(e) { toast('Error: ' + e.message, 'error'); }
}

async function deactivatePluginUI(name) {
  try { await window.api.pluginsDeactivate(name); await refreshPluginsUI(); toast(`Plugin "${name}" dinonaktifkan`, 'info'); }
  catch(e) { toast('Error: ' + e.message, 'error'); }
}

async function openPluginsFolderUI() {
  try {
    const dir = await window.api.pluginsDir();
    if (dir) window.api.openPath(dir);
  } catch(e) { toast('Error: ' + e.message, 'error'); }
}

// ─────────────────────────────────────────────
// F52: Cloud Backup
// ─────────────────────────────────────────────

async function cloudBackupUI() {
  const token = el('cloud-token-input')?.value?.trim();
  if (!token) { toast('Masukkan Google OAuth token terlebih dahulu', 'warn'); return; }
  const statusEl = el('cloud-backup-status');
  if (statusEl) statusEl.textContent = '⏳ Backing up...';
  try {
    const r = await window.api.cloudBackup(token);
    if (r.success) {
      if (statusEl) statusEl.textContent = `✅ Backup berhasil (${Math.round(r.size/1024)} KB) — ${new Date().toLocaleTimeString('id-ID')}`;
      toast('☁ Backup ke Google Drive berhasil!', 'success');
    } else {
      if (statusEl) statusEl.textContent = `❌ ${r.error}`;
      toast('Backup gagal: ' + r.error, 'error');
    }
  } catch(e) {
    if (statusEl) statusEl.textContent = `❌ ${e.message}`;
    toast('Error: ' + e.message, 'error');
  }
}

async function cloudRestoreUI() {
  const token = el('cloud-token-input')?.value?.trim();
  if (!token) { toast('Masukkan Google OAuth token terlebih dahulu', 'warn'); return; }
  if (!confirm('Restore akan menimpa settings lokal dengan data dari Google Drive. Lanjutkan?')) return;
  const statusEl = el('cloud-backup-status');
  if (statusEl) statusEl.textContent = '⏳ Restoring...';
  try {
    const r = await window.api.cloudRestore(token);
    if (r.success) {
      if (statusEl) statusEl.textContent = `✅ Restore berhasil — reload app untuk melihat perubahan`;
      toast('📥 Restore berhasil! Restart app untuk apply settings.', 'success');
    } else {
      if (statusEl) statusEl.textContent = `❌ ${r.error || 'No backup found'}`;
      toast('Restore gagal: ' + (r.error || 'No backup found'), 'error');
    }
  } catch(e) {
    if (statusEl) statusEl.textContent = `❌ ${e.message}`;
    toast('Error: ' + e.message, 'error');
  }
}

// ─────────────────────────────────────────────
// F54: Multi Camera
// ─────────────────────────────────────────────

async function listCamerasUI() {
  const container = el('cameras-list');
  if (!container) return;
  container.innerHTML = '<p style="font-size:11px;color:var(--text-muted)">⏳ Scanning...</p>';
  try {
    const cameras = await window.api.multicamList();
    if (!cameras.length) {
      container.innerHTML = '<p style="font-size:11px;color:var(--text-muted)">Tidak ada kamera ditemukan.</p>';
      return;
    }
    // Get active camera
    const active = await window.api.multicamActive();
    container.innerHTML = cameras.map(cam => {
      const isActive = active === cam.name;
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 8px;background:var(--bg-input);border-radius:6px;${isActive ? 'border:1px solid var(--accent-green)' : ''}">
          <div style="flex:1">
            <div style="font-size:12px;font-weight:${isActive ? '600' : '400'}">${escHtml(cam.name)}</div>
            ${isActive ? '<div style="font-size:10px;color:var(--accent-green)">▶ Aktif</div>' : ''}
          </div>
          <button class="btn btn-${isActive ? 'secondary' : 'primary'} btn-sm" onclick="switchCameraUI('${escHtml(cam.name)}')"
            ${isActive ? 'disabled' : ''}>${isActive ? '✓ Aktif' : 'Switch'}</button>
        </div>`;
    }).join('');
  } catch(e) {
    container.innerHTML = `<p style="font-size:11px;color:var(--accent-red)">Error: ${escHtml(e.message)}</p>`;
  }
}

async function switchCameraUI(cameraName) {
  try {
    const r = await window.api.multicamSwitch(cameraName);
    if (r.success) {
      const activeEl = el('multicam-active-display');
      if (activeEl) activeEl.textContent = `Aktif: ${cameraName}`;
      await listCamerasUI(); // re-render list
      toast(`📷 Switch ke kamera "${cameraName}"`, 'success');
    }
  } catch(e) { toast('Error: ' + e.message, 'error'); }
}

// Listen to multicam switch events
window.api.onMulticamSwitched((data) => {
  const activeEl = el('multicam-active-display');
  if (activeEl) activeEl.textContent = `Aktif: ${data.camera}`;
  toast(`📷 Camera switched: ${data.camera}`, 'info');
});

