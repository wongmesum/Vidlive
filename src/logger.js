'use strict';
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

// Optional dependency: pino
let pino;
try {
  pino = require('pino');
} catch (err) {
  console.warn('[logger] pino package not installed, falling back to console logging');
  pino = null;
}

let logDir;
let logFile;
let logger;
let isAppReady = false;

// Helper to create console logger
const createConsoleLogger = (prefix = '') => ({
  info: (...args) => console.log(`[INFO]${prefix}`, ...args),
  warn: (...args) => console.warn(`[WARN]${prefix}`, ...args),
  error: (...args) => console.error(`[ERROR]${prefix}`, ...args),
  debug: (...args) => console.debug(`[DEBUG]${prefix}`, ...args),
  trace: (...args) => console.trace(`[TRACE]${prefix}`, ...args),
  fatal: (...args) => console.error(`[FATAL]${prefix}`, ...args),
  child: (bindings) => createConsoleLogger(` [${bindings.module || 'child'}]`),
});

// Start with console logger (safe before app is ready)
logger = createConsoleLogger();

// Initialize file logger when app is ready
function initFileLogger() {
  if (isAppReady || !app.isReady()) return;
  isAppReady = true;

  try {
    logDir = path.join(app.getPath('userData'), 'logs');
    if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

    logFile = path.join(logDir, 'tubelive.log');

    if (pino) {
      // Rotate: if log > 5MB, rename to .old
      try {
        const stat = fs.statSync(logFile);
        if (stat.size > 5 * 1024 * 1024) {
          fs.renameSync(logFile, logFile + '.old');
        }
      } catch {}

      logger = pino({
        level: process.env.LOG_LEVEL || 'info',
        timestamp: pino.stdTimeFunctions.isoTime,
        formatters: {
          level(label) { return { level: label }; },
        },
      }, pino.destination({ dest: logFile, sync: false }));

      // Child loggers for modules
      logger.child = logger.child.bind(logger);
      
      console.log('[logger] File logging initialized:', logFile);
    }
  } catch (err) {
    console.error('[logger] Failed to initialize file logging:', err.message);
  }
}

// Don't auto-initialize - let main.js call initFileLogger when ready
// This avoids issues with app not being ready at module load time

module.exports = logger;
module.exports.initFileLogger = initFileLogger;
module.exports.logDir = () => logDir || (app && app.getPath ? path.join(app.getPath('userData'), 'logs') : null);
