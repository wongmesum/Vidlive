/**
 * Tubelive v4.1 - Error Recovery & Backup System
 * Critical Feature 2: Auto-reconnect, Backup, Crash Recovery, Emergency Stop
 */
'use strict';

const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const { app } = require('electron');
const EventEmitter = require('events');

class RecoveryManager extends EventEmitter {
  constructor(userDataPath = null) {
    super();
    
    // Directories - defer initialization if app not ready
    if (userDataPath) {
      this.userDataPath = userDataPath;
    } else if (app && app.getPath) {
      this.userDataPath = app.getPath('userData');
    } else {
      this.userDataPath = null;
    }
    
    this.backupDir = this.userDataPath ? path.join(this.userDataPath, 'backups') : null;
    this.streamStatePath = this.userDataPath ? path.join(this.userDataPath, 'stream-state.json') : null;
    this.crashFlagPath = this.userDataPath ? path.join(this.userDataPath, 'crash-flag.json') : null;
    
    // Auto-reconnect state
    this.reconnectState = {
      active: false,
      streamId: null,
      retryCount: 0,
      maxRetries: 10,
      baseDelay: 1000, // 1 second
      maxDelay: 30000, // 30 seconds
      timer: null
    };
    
    // Auto-backup state
    this.autoBackupTimer = null;
    this.autoBackupInterval = 5 * 60 * 1000; // 5 minutes
    
    // Stream state persistence
    this.statePersistTimer = null;
    this.statePersistInterval = 30 * 1000; // 30 seconds
    this.currentStreamState = null;
    
    // Emergency stop callback
    this.emergencyStopCallback = null;
    
    // Initialize if paths are available
    if (this.userDataPath) {
      this.init();
    }
  }

  /**
   * Initialize paths (call when app is ready)
   */
  initPaths(userDataPath) {
    if (!this.userDataPath) {
      this.userDataPath = userDataPath;
      this.backupDir = path.join(this.userDataPath, 'backups');
      this.streamStatePath = path.join(this.userDataPath, 'stream-state.json');
      this.crashFlagPath = path.join(this.userDataPath, 'crash-flag.json');
      this.init();
    }
  }

  /**
   * Initialize recovery system
   */
  async init() {
    if (!this.userDataPath) {
      console.warn('[Recovery] Cannot initialize - user data path not set');
      return;
    }
    
    try {
      // Create backup directory if not exists
      await this.ensureBackupDir();
      
      // Set crash flag on startup
      await this.setCrashFlag();
      
      console.log('[Recovery] System initialized');
    } catch (error) {
      console.error('[Recovery] Initialization error:', error);
    }
  }

  /**
   * Ensure backup directory exists
   */
  async ensureBackupDir() {
    if (!this.backupDir) return;
    
    try {
      await fs.mkdir(this.backupDir, { recursive: true });
    } catch (error) {
      console.error('[Recovery] Error creating backup directory:', error);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // AUTO-RECONNECT SYSTEM
  // ═══════════════════════════════════════════════════════════════

  /**
   * Start auto-reconnect process
   * @param {string} streamId - Stream ID to reconnect
   * @param {Function} reconnectCallback - Function to call for reconnection
   */
  startAutoReconnect(streamId, reconnectCallback) {
    if (this.reconnectState.active) {
      console.warn('[Recovery] Auto-reconnect already active');
      return;
    }

    this.reconnectState.active = true;
    this.reconnectState.streamId = streamId;
    this.reconnectState.retryCount = 0;
    this.reconnectState.reconnectCallback = reconnectCallback;

    console.log(`[Recovery] Starting auto-reconnect for stream ${streamId}`);
    this.attemptReconnect();
  }

  /**
   * Attempt reconnection with exponential backoff
   */
  async attemptReconnect() {
    if (!this.reconnectState.active) return;

    const { retryCount, maxRetries, streamId } = this.reconnectState;

    if (retryCount >= maxRetries) {
      console.error('[Recovery] Max reconnection attempts reached');
      this.emit('reconnect-failed', { streamId, attempts: retryCount });
      this.stopAutoReconnect();
      return;
    }

    // Calculate delay with exponential backoff
    const delay = this.calculateReconnectDelay();
    
    console.log(`[Recovery] Reconnect attempt ${retryCount + 1}/${maxRetries} in ${delay}ms`);
    
    // Emit reconnecting event
    this.emit('reconnecting', {
      streamId,
      attempt: retryCount + 1,
      maxAttempts: maxRetries,
      delay
    });

    // Wait for delay
    this.reconnectState.timer = setTimeout(async () => {
      try {
        // Attempt reconnection
        const success = await this.reconnectState.reconnectCallback(streamId);
        
        if (success) {
          console.log('[Recovery] Reconnection successful');
          this.emit('reconnected', { streamId, attempts: retryCount + 1 });
          this.stopAutoReconnect();
        } else {
          // Increment retry count and try again
          this.reconnectState.retryCount++;
          this.attemptReconnect();
        }
      } catch (error) {
        console.error('[Recovery] Reconnection attempt failed:', error);
        this.reconnectState.retryCount++;
        this.attemptReconnect();
      }
    }, delay);
  }

  /**
   * Calculate reconnection delay with exponential backoff
   * @returns {number} Delay in milliseconds
   */
  calculateReconnectDelay() {
    const { retryCount, baseDelay, maxDelay } = this.reconnectState;
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 30s (capped)
    const delay = Math.min(
      baseDelay * Math.pow(2, retryCount),
      maxDelay
    );
    return delay;
  }

  /**
   * Stop auto-reconnect process
   */
  stopAutoReconnect() {
    if (this.reconnectState.timer) {
      clearTimeout(this.reconnectState.timer);
      this.reconnectState.timer = null;
    }
    
    this.reconnectState.active = false;
    this.reconnectState.streamId = null;
    this.reconnectState.retryCount = 0;
    this.reconnectState.reconnectCallback = null;
    
    console.log('[Recovery] Auto-reconnect stopped');
  }

  /**
   * Get current retry status
   * @returns {object} Retry status
   */
  getRetryStatus() {
    return {
      active: this.reconnectState.active,
      streamId: this.reconnectState.streamId,
      attempt: this.reconnectState.retryCount + 1,
      maxAttempts: this.reconnectState.maxRetries,
      nextDelay: this.reconnectState.active ? this.calculateReconnectDelay() : 0
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // AUTOMATIC SETTINGS BACKUP
  // ═══════════════════════════════════════════════════════════════

  /**
   * Create backup of settings
   * @param {object} data - Data to backup
   * @param {string} label - Backup label (optional)
   * @returns {object} Backup info
   */
  async createBackup(data, label = 'Auto backup') {
    try {
      const timestamp = Date.now();
      const backupId = `backup_${timestamp}`;
      const backupPath = path.join(this.backupDir, `${backupId}.json`);

      const backup = {
        id: backupId,
        timestamp,
        label,
        data: {
          settings: data.settings || {},
          qualityPresets: data.qualityPresets || {},
          platformConfigs: data.platformConfigs || {},
          overlaySettings: data.overlaySettings || {},
          channels: data.channels || []
        }
      };

      await fs.writeFile(backupPath, JSON.stringify(backup, null, 2), 'utf8');
      
      // Clean old backups (keep last 10)
      await this.cleanOldBackups();

      console.log(`[Recovery] Backup created: ${backupId}`);
      return { success: true, backupId, timestamp };
    } catch (error) {
      console.error('[Recovery] Error creating backup:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get list of all backups
   * @returns {array} List of backups
   */
  async getBackups() {
    try {
      const files = await fs.readdir(this.backupDir);
      const backups = [];

      for (const file of files) {
        if (file.endsWith('.json')) {
          const filePath = path.join(this.backupDir, file);
          const content = await fs.readFile(filePath, 'utf8');
          const backup = JSON.parse(content);
          
          // Return metadata only (not full data)
          backups.push({
            id: backup.id,
            timestamp: backup.timestamp,
            label: backup.label,
            date: new Date(backup.timestamp).toLocaleString()
          });
        }
      }

      // Sort by timestamp (newest first)
      backups.sort((a, b) => b.timestamp - a.timestamp);

      return backups;
    } catch (error) {
      console.error('[Recovery] Error getting backups:', error);
      return [];
    }
  }

  /**
   * Restore from backup
   * @param {string} backupId - Backup ID to restore
   * @returns {object} Restored data
   */
  async restoreBackup(backupId) {
    try {
      const backupPath = path.join(this.backupDir, `${backupId}.json`);
      const content = await fs.readFile(backupPath, 'utf8');
      const backup = JSON.parse(content);

      console.log(`[Recovery] Restored backup: ${backupId}`);
      return { success: true, data: backup.data };
    } catch (error) {
      console.error('[Recovery] Error restoring backup:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Delete specific backup
   * @param {string} backupId - Backup ID to delete
   * @returns {object} Result
   */
  async deleteBackup(backupId) {
    try {
      const backupPath = path.join(this.backupDir, `${backupId}.json`);
      await fs.unlink(backupPath);

      console.log(`[Recovery] Deleted backup: ${backupId}`);
      return { success: true };
    } catch (error) {
      console.error('[Recovery] Error deleting backup:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Clean old backups (keep last 10)
   */
  async cleanOldBackups() {
    try {
      const backups = await this.getBackups();
      
      // Keep only last 10 backups
      if (backups.length > 10) {
        const toDelete = backups.slice(10);
        
        for (const backup of toDelete) {
          await this.deleteBackup(backup.id);
        }
        
        console.log(`[Recovery] Cleaned ${toDelete.length} old backups`);
      }
    } catch (error) {
      console.error('[Recovery] Error cleaning old backups:', error);
    }
  }

  /**
   * Start auto-backup timer
   * @param {Function} getDataCallback - Function to get current data
   */
  startAutoBackup(getDataCallback) {
    if (this.autoBackupTimer) {
      clearInterval(this.autoBackupTimer);
    }

    this.autoBackupTimer = setInterval(async () => {
      try {
        const data = await getDataCallback();
        await this.createBackup(data, 'Auto backup');
        console.log('[Recovery] Auto-backup completed');
      } catch (error) {
        console.error('[Recovery] Auto-backup error:', error);
      }
    }, this.autoBackupInterval);

    console.log('[Recovery] Auto-backup started (every 5 minutes)');
  }

  /**
   * Stop auto-backup timer
   */
  stopAutoBackup() {
    if (this.autoBackupTimer) {
      clearInterval(this.autoBackupTimer);
      this.autoBackupTimer = null;
      console.log('[Recovery] Auto-backup stopped');
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // CRASH RECOVERY
  // ═══════════════════════════════════════════════════════════════

  /**
   * Set crash flag (called on app start)
   */
  async setCrashFlag() {
    try {
      const flag = {
        timestamp: Date.now(),
        version: app.getVersion()
      };
      await fs.writeFile(this.crashFlagPath, JSON.stringify(flag), 'utf8');
    } catch (error) {
      console.error('[Recovery] Error setting crash flag:', error);
    }
  }

  /**
   * Check if app crashed last time
   * @returns {boolean} True if crashed
   */
  async checkCrash() {
    try {
      // Check if crash flag exists
      const exists = fsSync.existsSync(this.crashFlagPath);
      
      if (exists) {
        const content = await fs.readFile(this.crashFlagPath, 'utf8');
        const flag = JSON.parse(content);
        
        // Check if flag is from previous session (older than 10 seconds)
        const age = Date.now() - flag.timestamp;
        if (age > 10000) {
          console.log('[Recovery] Crash detected from previous session');
          return true;
        }
      }
      
      return false;
    } catch (error) {
      console.error('[Recovery] Error checking crash:', error);
      return false;
    }
  }

  /**
   * Clear crash flag (called after successful recovery or normal start)
   */
  async clearCrash() {
    try {
      if (fsSync.existsSync(this.crashFlagPath)) {
        await fs.unlink(this.crashFlagPath);
        console.log('[Recovery] Crash flag cleared');
      }
    } catch (error) {
      console.error('[Recovery] Error clearing crash flag:', error);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // STREAM STATE PERSISTENCE
  // ═══════════════════════════════════════════════════════════════

  /**
   * Save stream state to disk
   * @param {object} state - Stream state
   */
  async saveStreamState(state) {
    try {
      this.currentStreamState = state;
      await fs.writeFile(this.streamStatePath, JSON.stringify(state, null, 2), 'utf8');
      console.log('[Recovery] Stream state saved');
    } catch (error) {
      console.error('[Recovery] Error saving stream state:', error);
    }
  }

  /**
   * Get saved stream state
   * @returns {object|null} Stream state or null
   */
  async getStreamState() {
    try {
      if (fsSync.existsSync(this.streamStatePath)) {
        const content = await fs.readFile(this.streamStatePath, 'utf8');
        return JSON.parse(content);
      }
      return null;
    } catch (error) {
      console.error('[Recovery] Error getting stream state:', error);
      return null;
    }
  }

  /**
   * Clear stream state
   */
  async clearStreamState() {
    try {
      this.currentStreamState = null;
      if (fsSync.existsSync(this.streamStatePath)) {
        await fs.unlink(this.streamStatePath);
        console.log('[Recovery] Stream state cleared');
      }
    } catch (error) {
      console.error('[Recovery] Error clearing stream state:', error);
    }
  }

  /**
   * Start stream state persistence timer
   */
  startStatePersistence() {
    if (this.statePersistTimer) {
      clearInterval(this.statePersistTimer);
    }

    this.statePersistTimer = setInterval(async () => {
      if (this.currentStreamState) {
        await this.saveStreamState(this.currentStreamState);
      }
    }, this.statePersistInterval);

    console.log('[Recovery] Stream state persistence started (every 30 seconds)');
  }

  /**
   * Stop stream state persistence timer
   */
  stopStatePersistence() {
    if (this.statePersistTimer) {
      clearInterval(this.statePersistTimer);
      this.statePersistTimer = null;
      console.log('[Recovery] Stream state persistence stopped');
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // EMERGENCY STOP
  // ═══════════════════════════════════════════════════════════════

  /**
   * Register emergency stop callback
   * @param {Function} callback - Function to call on emergency stop
   */
  registerEmergencyStop(callback) {
    this.emergencyStopCallback = callback;
  }

  /**
   * Execute emergency stop
   * @returns {object} Result
   */
  async emergencyStop() {
    try {
      console.log('[Recovery] EMERGENCY STOP initiated');
      
      // Save current state before stopping
      if (this.currentStreamState) {
        await this.saveStreamState(this.currentStreamState);
      }

      // Call emergency stop callback
      if (this.emergencyStopCallback) {
        await this.emergencyStopCallback();
      }

      // Stop all timers
      this.stopAutoReconnect();
      this.stopAutoBackup();
      this.stopStatePersistence();

      console.log('[Recovery] Emergency stop completed');
      return { success: true };
    } catch (error) {
      console.error('[Recovery] Emergency stop error:', error);
      return { success: false, error: error.message };
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // CLEANUP
  // ═══════════════════════════════════════════════════════════════

  /**
   * Cleanup on app exit
   */
  async cleanup() {
    this.stopAutoReconnect();
    this.stopAutoBackup();
    this.stopStatePersistence();
    await this.clearCrash();
    console.log('[Recovery] Cleanup completed');
  }
}

// Export singleton instance
const recovery = new RecoveryManager();
module.exports = recovery;

// Made with Bob