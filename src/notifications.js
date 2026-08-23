/**
 * Notifications System - In-app and System Notifications
 * Supports toast notifications, system notifications, and notification center
 */
'use strict';

const { Notification } = require('electron');
const fs = require('fs');
const path = require('path');

let _mainWindow = null;
let _userData = null;
const notifications = []; // Store last 50 notifications
const MAX_NOTIFICATIONS = 50;

// Notification settings
let settings = {
  enabled: true,
  systemNotifications: true,
  soundEnabled: true,
  duration: 5000, // 5 seconds
  types: {
    success: true,
    info: true,
    warning: true,
    error: true
  }
};

/**
 * Initialize notifications module
 * @param {BrowserWindow} mainWindow - Main window instance
 * @param {string} userData - User data directory path
 */
function init(mainWindow, userData) {
  _mainWindow = mainWindow;
  _userData = userData;
  
  // Load settings
  loadSettings();
  
  console.log('[notifications] Initialized');
}

/**
 * Load notification settings from file
 */
function loadSettings() {
  try {
    const settingsPath = path.join(_userData, 'notifications.json');
    if (fs.existsSync(settingsPath)) {
      const data = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      settings = { ...settings, ...data.settings };
      
      // Load notification history
      if (data.notifications && Array.isArray(data.notifications)) {
        notifications.push(...data.notifications.slice(-MAX_NOTIFICATIONS));
      }
    }
  } catch (e) {
    console.error('[notifications] Failed to load settings:', e);
  }
}

/**
 * Save notification settings and history to file
 */
function saveSettings() {
  try {
    const settingsPath = path.join(_userData, 'notifications.json');
    const data = {
      settings: settings,
      notifications: notifications.slice(-MAX_NOTIFICATIONS)
    };
    fs.writeFileSync(settingsPath, JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('[notifications] Failed to save settings:', e);
  }
}

/**
 * Show in-app toast notification
 * @param {string} type - 'success', 'info', 'warning', 'error'
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {object} options - Additional options
 * @returns {object} Notification object
 */
function show(type, title, message, options = {}) {
  // Check if notifications are enabled
  if (!settings.enabled || !settings.types[type]) {
    return null;
  }

  const notification = {
    id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: type,
    title: title,
    message: message,
    timestamp: Date.now(),
    read: false,
    action: options.action || null,
    duration: options.duration !== undefined ? options.duration : settings.duration
  };

  // Add to history
  notifications.push(notification);
  if (notifications.length > MAX_NOTIFICATIONS) {
    notifications.shift();
  }

  // Save to disk
  saveSettings();

  // Send to renderer
  if (_mainWindow && !_mainWindow.isDestroyed()) {
    _mainWindow.webContents.send('notifications:show', notification);
  }

  return notification;
}

/**
 * Show system notification (native OS notification)
 * @param {string} title - Notification title
 * @param {string} body - Notification body
 * @param {object} options - Additional options
 * @returns {boolean} Success status
 */
function showSystem(title, body, options = {}) {
  // Check if system notifications are enabled
  if (!settings.enabled || !settings.systemNotifications) {
    return false;
  }

  try {
    const notification = new Notification({
      title: title,
      body: body,
      icon: options.icon || path.join(__dirname, '..', 'assets', 'icon.png'),
      silent: !settings.soundEnabled
    });

    notification.on('click', () => {
      // Bring app to foreground
      if (_mainWindow) {
        if (_mainWindow.isMinimized()) _mainWindow.restore();
        _mainWindow.focus();
      }
      
      // Execute callback if provided
      if (options.onClick && typeof options.onClick === 'function') {
        options.onClick();
      }
    });

    notification.show();
    return true;
  } catch (e) {
    console.error('[notifications] Failed to show system notification:', e);
    return false;
  }
}

/**
 * Get all notifications
 * @param {object} filter - Filter options
 * @returns {Array} Array of notifications
 */
function getAll(filter = {}) {
  let result = [...notifications];

  // Filter by type
  if (filter.type && filter.type !== 'all') {
    result = result.filter(n => n.type === filter.type);
  }

  // Filter by read status
  if (filter.unreadOnly) {
    result = result.filter(n => !n.read);
  }

  // Sort by timestamp (newest first)
  result.sort((a, b) => b.timestamp - a.timestamp);

  return result;
}

/**
 * Mark notification as read
 * @param {string} id - Notification ID
 * @returns {boolean} Success status
 */
function markAsRead(id) {
  const notification = notifications.find(n => n.id === id);
  if (notification) {
    notification.read = true;
    saveSettings();
    return true;
  }
  return false;
}

/**
 * Mark all notifications as read
 * @returns {number} Number of notifications marked
 */
function markAllAsRead() {
  let count = 0;
  notifications.forEach(n => {
    if (!n.read) {
      n.read = true;
      count++;
    }
  });
  if (count > 0) {
    saveSettings();
  }
  return count;
}

/**
 * Clear all notifications
 * @returns {number} Number of notifications cleared
 */
function clearAll() {
  const count = notifications.length;
  notifications.length = 0;
  saveSettings();
  return count;
}

/**
 * Delete specific notification
 * @param {string} id - Notification ID
 * @returns {boolean} Success status
 */
function deleteNotification(id) {
  const index = notifications.findIndex(n => n.id === id);
  if (index !== -1) {
    notifications.splice(index, 1);
    saveSettings();
    return true;
  }
  return false;
}

/**
 * Get notification settings
 * @returns {object} Current settings
 */
function getSettings() {
  return { ...settings };
}

/**
 * Update notification settings
 * @param {object} newSettings - New settings to apply
 * @returns {boolean} Success status
 */
function updateSettings(newSettings) {
  try {
    settings = { ...settings, ...newSettings };
    saveSettings();
    return true;
  } catch (e) {
    console.error('[notifications] Failed to update settings:', e);
    return false;
  }
}

/**
 * Get unread notification count
 * @returns {number} Count of unread notifications
 */
function getUnreadCount() {
  return notifications.filter(n => !n.read).length;
}

/**
 * Predefined notification templates for common events
 */
const templates = {
  streamStarted: (channelName) => ({
    type: 'success',
    title: 'Stream Started',
    message: `Stream to ${channelName} has started successfully`
  }),
  
  streamStopped: (channelName, duration) => ({
    type: 'info',
    title: 'Stream Stopped',
    message: `Stream to ${channelName} stopped after ${duration}`
  }),
  
  streamDisconnected: (channelName) => ({
    type: 'error',
    title: 'Stream Disconnected',
    message: `Connection to ${channelName} lost. Attempting to reconnect...`
  }),
  
  streamReconnected: (channelName, attempts) => ({
    type: 'success',
    title: 'Stream Reconnected',
    message: `Successfully reconnected to ${channelName} (attempt ${attempts})`
  }),
  
  recordingComplete: (filename, size) => ({
    type: 'success',
    title: 'Recording Complete',
    message: `Recording saved: ${filename} (${size})`
  }),
  
  updateAvailable: (version) => ({
    type: 'info',
    title: 'Update Available',
    message: `Version ${version} is now available for download`
  }),
  
  errorOccurred: (errorMsg) => ({
    type: 'error',
    title: 'Error Occurred',
    message: errorMsg
  }),
  
  bitrateWarning: (bitrate, target) => ({
    type: 'warning',
    title: 'Bitrate Warning',
    message: `Current bitrate (${bitrate} kbps) is below target (${target} kbps)`
  }),
  
  highCpuUsage: (usage) => ({
    type: 'warning',
    title: 'High CPU Usage',
    message: `CPU usage is at ${usage}%. Consider reducing quality.`
  }),
  
  scheduledStreamStarting: (name, minutes) => ({
    type: 'info',
    title: 'Scheduled Stream',
    message: `"${name}" will start in ${minutes} minutes`
  })
};

/**
 * Show notification using template
 * @param {string} templateName - Template name
 * @param {...any} args - Template arguments
 * @returns {object} Notification object
 */
function showTemplate(templateName, ...args) {
  if (!templates[templateName]) {
    console.error(`[notifications] Template not found: ${templateName}`);
    return null;
  }

  const template = templates[templateName](...args);
  return show(template.type, template.title, template.message);
}

/**
 * Show notification with system notification
 * @param {string} type - Notification type
 * @param {string} title - Title
 * @param {string} message - Message
 * @param {object} options - Options
 */
function showBoth(type, title, message, options = {}) {
  // Show in-app notification
  show(type, title, message, options);
  
  // Show system notification if app is minimized or in background
  if (_mainWindow && (_mainWindow.isMinimized() || !_mainWindow.isFocused())) {
    showSystem(title, message, options);
  }
}

module.exports = {
  init,
  show,
  showSystem,
  showBoth,
  showTemplate,
  getAll,
  markAsRead,
  markAllAsRead,
  clearAll,
  deleteNotification,
  getSettings,
  updateSettings,
  getUnreadCount,
  templates
};

// Made with Bob
