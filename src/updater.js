/**
 * F15: Auto-Update — Enhanced with GitHub API integration
 * Supports both electron-updater and manual GitHub releases
 */
'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');

let autoUpdater;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

let _mainWindow = null;
let _userData = null;
const CURRENT_VERSION = 'v4.1.0';
const GITHUB_REPO = 'pbmjayabaru/tubelive';
const UPDATE_CHECK_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
const RATE_LIMIT_INTERVAL = 60 * 60 * 1000; // 1 hour
let lastCheckTime = 0;
let updateCheckTimer = null;
let currentUpdateInfo = null;

/**
 * Initialize updater module
 * @param {BrowserWindow} mainWindow - Main window instance
 * @param {string} userData - User data directory path
 */
function init(mainWindow, userData) {
  _mainWindow = mainWindow;
  _userData = userData;
  
  if (!autoUpdater) {
    console.log('[updater] electron-updater not available, using GitHub API fallback');
  } else {
    autoUpdater.logger = null;
    autoUpdater.autoDownload = false; // Manual download control
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      _send('update-status', { status: 'checking' });
    });

    autoUpdater.on('update-available', (info) => {
      currentUpdateInfo = {
        version: info.version,
        releaseDate: info.releaseDate,
        releaseNotes: info.releaseNotes,
        updateType: compareVersions(CURRENT_VERSION, info.version)
      };
      _send('updater:updateAvailable', currentUpdateInfo);
    });

    autoUpdater.on('update-not-available', () => {
      _send('update-status', { status: 'up-to-date' });
    });

    autoUpdater.on('download-progress', (progress) => {
      _send('updater:downloadProgress', {
        percent: Math.round(progress.percent),
        transferred: progress.transferred,
        total: progress.total,
        bytesPerSecond: progress.bytesPerSecond,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      _send('updater:updateDownloaded', { version: info.version });
    });

    autoUpdater.on('error', (err) => {
      _send('update-error', { error: err.message });
    });
  }

  // Check silently on startup after 5 seconds
  setTimeout(() => checkForUpdates(true), 5000);
  
  // Set up periodic check every 24 hours
  updateCheckTimer = setInterval(() => {
    checkForUpdates(true);
  }, UPDATE_CHECK_INTERVAL);
}

/**
 * Compare semantic versions
 * @param {string} current - Current version (e.g., "v4.1.0")
 * @param {string} latest - Latest version (e.g., "v4.2.0")
 * @returns {string} - 'major', 'minor', 'patch', or 'none'
 */
function compareVersions(current, latest) {
  const cleanCurrent = current.replace('v', '');
  const cleanLatest = latest.replace('v', '');
  
  const [cMajor, cMinor, cPatch] = cleanCurrent.split('.').map(Number);
  const [lMajor, lMinor, lPatch] = cleanLatest.split('.').map(Number);
  
  if (lMajor > cMajor) return 'major';
  if (lMinor > cMinor) return 'minor';
  if (lPatch > cPatch) return 'patch';
  return 'none';
}

/**
 * Check for updates (GitHub API or electron-updater)
 * @param {boolean} silent - If true, don't show UI notifications
 * @returns {Promise<object|null>} Update info or null
 */
async function checkForUpdates(silent = false) {
  // Rate limiting
  const now = Date.now();
  if (now - lastCheckTime < RATE_LIMIT_INTERVAL) {
    if (!silent) {
      _send('update-error', { error: 'Please wait before checking again' });
    }
    return null;
  }
  lastCheckTime = now;

  if (!silent) {
    _send('update-status', { status: 'checking' });
  }

  try {
    // Try electron-updater first
    if (autoUpdater) {
      await autoUpdater.checkForUpdates();
      return currentUpdateInfo;
    }

    // Fallback to GitHub API
    const releaseInfo = await fetchGitHubRelease();
    if (!releaseInfo) {
      if (!silent) {
        _send('update-status', { status: 'up-to-date' });
      }
      return null;
    }

    const updateType = compareVersions(CURRENT_VERSION, releaseInfo.tag_name);
    if (updateType === 'none') {
      if (!silent) {
        _send('update-status', { status: 'up-to-date' });
      }
      return null;
    }

    currentUpdateInfo = {
      version: releaseInfo.tag_name,
      releaseDate: releaseInfo.published_at,
      releaseNotes: releaseInfo.body,
      downloadUrl: releaseInfo.assets[0]?.browser_download_url,
      updateType: updateType
    };

    _send('updater:updateAvailable', currentUpdateInfo);
    return currentUpdateInfo;

  } catch (error) {
    console.error('[updater] Check failed:', error);
    if (!silent) {
      _send('update-error', { error: error.message });
    }
    return null;
  }
}

/**
 * Fetch latest release from GitHub API
 * @returns {Promise<object|null>}
 */
function fetchGitHubRelease() {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.github.com',
      path: `/repos/${GITHUB_REPO}/releases/latest`,
      method: 'GET',
      headers: {
        'User-Agent': 'Tubelive-App',
        'Accept': 'application/vnd.github.v3+json'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        if (res.statusCode === 200) {
          try {
            const release = JSON.parse(data);
            resolve(release);
          } catch (e) {
            reject(new Error('Failed to parse release data'));
          }
        } else if (res.statusCode === 404) {
          resolve(null); // No releases found
        } else {
          reject(new Error(`GitHub API error: ${res.statusCode}`));
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.setTimeout(10000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    req.end();
  });
}

/**
 * Get all releases from GitHub
 * @returns {Promise<Array>}
 */
async function getAllReleases() {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.github.com',
      path: `/repos/${GITHUB_REPO}/releases?per_page=5`,
      method: 'GET',
      headers: {
        'User-Agent': 'Tubelive-App',
        'Accept': 'application/vnd.github.v3+json'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        if (res.statusCode === 200) {
          try {
            const releases = JSON.parse(data);
            resolve(releases);
          } catch (e) {
            reject(new Error('Failed to parse releases data'));
          }
        } else {
          reject(new Error(`GitHub API error: ${res.statusCode}`));
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.setTimeout(10000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    req.end();
  });
}

/**
 * Get changelog for specific version
 * @param {string} version - Version to get changelog for
 * @returns {Promise<object|null>}
 */
async function getChangelog(version) {
  try {
    const releases = await getAllReleases();
    const release = releases.find(r => r.tag_name === version);
    
    if (!release) return null;

    return {
      version: release.tag_name,
      releaseDate: release.published_at,
      releaseNotes: release.body,
      downloadUrl: release.assets[0]?.browser_download_url
    };
  } catch (error) {
    console.error('[updater] Failed to get changelog:', error);
    return null;
  }
}

/**
 * Download update
 * @returns {Promise<boolean>}
 */
async function downloadUpdate() {
  if (autoUpdater) {
    try {
      await autoUpdater.downloadUpdate();
      return true;
    } catch (error) {
      console.error('[updater] Download failed:', error);
      _send('update-error', { error: error.message });
      return false;
    }
  } else {
    // Manual download - open browser
    if (currentUpdateInfo && currentUpdateInfo.downloadUrl) {
      require('electron').shell.openExternal(currentUpdateInfo.downloadUrl);
      return true;
    }
    return false;
  }
}

/**
 * Install downloaded update
 */
function installUpdate() {
  if (!autoUpdater) {
    console.log('[updater] Manual installation required');
    return;
  }
  
  try {
    autoUpdater.quitAndInstall();
  } catch (e) {
    console.error('[updater] Install error:', e);
  }
}

/**
 * Get current update info
 * @returns {object|null}
 */
function getUpdateInfo() {
  return currentUpdateInfo;
}

/**
 * Dismiss update notification
 */
function dismissUpdate() {
  currentUpdateInfo = null;
  _send('updater:updateDismissed', {});
}

/**
 * Get auto-update setting
 * @returns {boolean}
 */
function getAutoUpdateSetting() {
  try {
    const settingsPath = path.join(_userData, 'update-settings.json');
    if (fs.existsSync(settingsPath)) {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      return settings.autoUpdate !== false; // Default true
    }
  } catch (e) {
    console.error('[updater] Failed to read settings:', e);
  }
  return true; // Default enabled
}

/**
 * Set auto-update setting
 * @param {boolean} enabled
 */
function setAutoUpdateSetting(enabled) {
  try {
    const settingsPath = path.join(_userData, 'update-settings.json');
    const settings = { autoUpdate: enabled };
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
    
    if (autoUpdater) {
      autoUpdater.autoDownload = enabled;
    }
    
    return true;
  } catch (e) {
    console.error('[updater] Failed to save settings:', e);
    return false;
  }
}

/**
 * Send message to renderer
 * @param {string} channel
 * @param {object} data
 */
function _send(channel, data) {
  if (_mainWindow && !_mainWindow.isDestroyed()) {
    _mainWindow.webContents.send(channel, data);
  }
}

/**
 * Cleanup on app quit
 */
function cleanup() {
  if (updateCheckTimer) {
    clearInterval(updateCheckTimer);
    updateCheckTimer = null;
  }
}

module.exports = {
  init,
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  getUpdateInfo,
  dismissUpdate,
  getChangelog,
  getAllReleases,
  getAutoUpdateSetting,
  setAutoUpdateSetting,
  cleanup
};
