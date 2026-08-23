// Main process only — do not require from renderer
/**
 * F17: Global Hotkeys — Electron globalShortcut manager
 */
'use strict';

const { globalShortcut } = require('electron');

const DEFAULT_HOTKEYS = {
  'start-stream':  'CommandOrControl+Shift+S',
  'stop-all':      'CommandOrControl+Shift+X',
  'toggle-window': 'CommandOrControl+Shift+Y',
  'save-clip':     'CommandOrControl+Shift+C', // F26: Clip Saver
};

class HotkeyManager {
  constructor() {
    this._hotkeys    = { ...DEFAULT_HOTKEYS };
    this._mainWindow = null;
    this._registered = new Map(); // combo -> action
  }

  /**
   * Register all hotkeys.
   * @param {BrowserWindow} mainWindow
   * @param {Object} hotkeyMap - { action: combo }
   */
  register(mainWindow, hotkeyMap = {}) {
    this._mainWindow = mainWindow;
    this._hotkeys = { ...DEFAULT_HOTKEYS, ...hotkeyMap };
    this.unregisterAll();

    for (const [action, combo] of Object.entries(this._hotkeys)) {
      if (!combo) continue;
      try {
        const success = globalShortcut.register(combo, () => this._handle(action));
        if (success) {
          this._registered.set(combo, action);
        } else {
          console.warn(`[hotkeys] Could not register: ${combo} (${action})`);
        }
      } catch (e) {
        console.warn(`[hotkeys] Error registering ${combo}:`, e.message);
      }
    }
  }

  unregisterAll() {
    try { globalShortcut.unregisterAll(); } catch {}
    this._registered.clear();
  }

  updateHotkey(action, newCombo, mainWindow) {
    if (mainWindow) this._mainWindow = mainWindow;
    // Unregister old combo for this action
    for (const [combo, act] of this._registered) {
      if (act === action) {
        try { globalShortcut.unregister(combo); } catch {}
        this._registered.delete(combo);
        break;
      }
    }
    // Register new
    if (newCombo) {
      try {
        const success = globalShortcut.register(newCombo, () => this._handle(action));
        if (success) {
          this._hotkeys[action] = newCombo;
          this._registered.set(newCombo, action);
          return { success: true };
        }
        return { success: false, error: 'Combo already in use by another application' };
      } catch (e) {
        return { success: false, error: e.message };
      }
    }
    this._hotkeys[action] = '';
    return { success: true };
  }

  getHotkeys() {
    return { ...this._hotkeys };
  }

  isRegistered(combo) {
    return globalShortcut.isRegistered(combo);
  }

  _handle(action) {
    const win = this._mainWindow;
    if (!win || win.isDestroyed()) return;

    switch (action) {
      case 'start-stream':
        win.webContents.send('hotkey-start-stream');
        break;
      case 'stop-all':
        win.webContents.send('hotkey-stop-all');
        break;
      case 'toggle-window':
        if (win.isVisible()) { win.hide(); } else { win.show(); win.focus(); }
        break;
      default:
        win.webContents.send(`hotkey-${action}`);
    }
  }
}

module.exports = new HotkeyManager();
