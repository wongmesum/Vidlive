/**
 * F32: Stream Scheduler — Jadwalkan stream mulai/berhenti otomatis.
 * Uses node-cron (already in package.json) for cron-style scheduling.
 * Also supports one-shot "at timestamp" scheduling via setTimeout.
 *
 * Schedule types:
 *   - 'once'  : run at specific ISO datetime (e.g. "2025-03-15T20:00:00")
 *   - 'daily' : run at HH:MM every day (cron: "MM HH * * *")
 *   - 'cron'  : raw cron expression (e.g. "0 20 * * 1" = every Monday 20:00)
 *
 * Each schedule entry: { id, name, type, expression, cfg, action, enabled, lastRun, nextRun, stopAfterMins }
 */
'use strict';

const { EventEmitter } = require('events');
const fs      = require('fs');
const path    = require('path');

// Optional dependency: node-cron
let cron;
try {
  cron = require('node-cron');
} catch (err) {
  console.warn('[scheduler] node-cron package not installed, scheduler feature disabled');
  cron = null;
}

class StreamScheduler extends EventEmitter {
  constructor() {
    super();
    this._schedules    = new Map();  // id → ScheduleEntry
    this._tasks        = new Map();  // id → cron.ScheduledTask | setTimeout handle
    this._schedulesFile = null;
    this._spawnFn      = null;       // injected: async (cfg) → { success, streamId }
    this._stopFn       = null;       // injected: (streamId) → void
    this._activeStreamIds = new Map(); // scheduleId → streamId (for auto-stop)
  }

  /**
   * Initialize with userData path and stream spawn/stop functions from main.js.
   * @param {string} userDataPath
   * @param {Function} spawnFn  - async (cfg) => { success, streamId }
   * @param {Function} stopFn   - (streamId) => void
   */
  init(userDataPath, spawnFn, stopFn) {
    this._schedulesFile = path.join(userDataPath, 'schedules.json');
    this._spawnFn       = spawnFn;
    this._stopFn        = stopFn;
    this._load();
    // Re-arm all enabled schedules on startup
    for (const [id, entry] of this._schedules) {
      if (entry.enabled) this._arm(id);
    }
  }

  // ── CRUD ──

  /**
   * Add or update a schedule.
   * @param {Object} entry - { id?, name, type, expression, cfg, action, enabled, stopAfterMins }
   * @returns {Object} saved entry with id
   */
  save(entry) {
    if (!cron && (entry.type === 'cron' || entry.type === 'daily')) {
      console.warn('[scheduler] Cannot save cron/daily schedule: node-cron not installed');
      throw new Error('node-cron package not installed');
    }

    const id = entry.id || `sched_${Date.now()}`;
    const now = Date.now();

    // Validate cron expression for cron/daily types
    if (entry.type === 'cron' || entry.type === 'daily') {
      const expr = entry.type === 'daily'
        ? _dailyToCron(entry.expression)
        : entry.expression;
      if (!cron.validate(expr)) {
        throw new Error(`Invalid cron expression: ${expr}`);
      }
    }

    const saved = {
      id,
      name:          entry.name || `Schedule ${id}`,
      type:          entry.type || 'once',
      expression:    entry.expression || '',
      cfg:           entry.cfg   || {},
      action:        entry.action || 'start',   // 'start' | 'stop-all'
      enabled:       entry.enabled !== false,
      stopAfterMins: entry.stopAfterMins || null,
      createdAt:     entry.createdAt || now,
      updatedAt:     now,
      lastRun:       entry.lastRun || null,
      nextRun:       null,
    };

    // Disarm old task if exists
    this._disarm(id);
    this._schedules.set(id, saved);
    this._save();

    if (saved.enabled) {
      saved.nextRun = this._arm(id);
      this._save();
    }

    return { ...saved };
  }

  list() {
    return Array.from(this._schedules.values()).map(e => ({ ...e }));
  }

  get(id) {
    const e = this._schedules.get(id);
    return e ? { ...e } : null;
  }

  delete(id) {
    this._disarm(id);
    const existed = this._schedules.delete(id);
    if (existed) this._save();
    return existed;
  }

  toggle(id, enabled) {
    const entry = this._schedules.get(id);
    if (!entry) return false;
    entry.enabled = enabled;
    entry.updatedAt = Date.now();
    if (enabled) {
      entry.nextRun = this._arm(id);
    } else {
      this._disarm(id);
      entry.nextRun = null;
    }
    this._save();
    return true;
  }

  // ── Execution ──

  async _execute(id) {
    const entry = this._schedules.get(id);
    if (!entry) return;

    entry.lastRun  = Date.now();
    entry.nextRun  = this._getNextRun(entry);
    this._save();

    this.emit('triggered', { id, name: entry.name, action: entry.action });

    if (entry.action === 'stop-all') {
      this._stopFn && this._stopFn();
      return;
    }

    // action === 'start'
    if (!this._spawnFn) return;

    try {
      const result = await this._spawnFn(entry.cfg);
      if (result && result.success) {
        this.emit('started', { id, name: entry.name, streamId: result.streamId });

        // Auto-stop after N minutes if configured
        if (entry.stopAfterMins && entry.stopAfterMins > 0) {
          const stopMs = entry.stopAfterMins * 60 * 1000;
          setTimeout(() => {
            const streamId = this._activeStreamIds.get(id);
            if (streamId && this._stopFn) {
              this._stopFn(streamId);
              this.emit('auto-stopped', { id, name: entry.name, streamId });
            }
          }, stopMs);
          this._activeStreamIds.set(id, result.streamId);
        }
      } else {
        this.emit('error', { id, name: entry.name, error: result?.error || 'spawn failed' });
      }
    } catch (err) {
      this.emit('error', { id, name: entry.name, error: err.message });
    }
  }

  // ── Scheduling internals ──

  _arm(id) {
    const entry = this._schedules.get(id);
    if (!entry) return null;

    this._disarm(id);

    if (entry.type === 'once') {
      const target = new Date(entry.expression).getTime();
      const now    = Date.now();
      const delay  = target - now;
      if (isNaN(delay) || delay <= 0) {
        // Invalid or past time — don't arm, disable it
        entry.enabled = false;
        this._save();
        return null;
      }
      const handle = setTimeout(() => {
        this._execute(id);
        // One-shot: disable after firing
        if (entry) { entry.enabled = false; this._save(); }
        this._tasks.delete(id);
      }, delay);
      this._tasks.set(id, { type: 'timeout', handle });
      return new Date(target).toISOString();
    }

    if (entry.type === 'daily' || entry.type === 'cron') {
      if (!cron) {
        console.warn('[scheduler] Cannot arm cron schedule: node-cron not installed');
        return null;
      }
      
      const expr = entry.type === 'daily'
        ? _dailyToCron(entry.expression)
        : entry.expression;

      const task = cron.schedule(expr, () => this._execute(id), { scheduled: true });
      this._tasks.set(id, { type: 'cron', task });
      return _nextCronRun(expr);
    }

    return null;
  }

  _disarm(id) {
    const t = this._tasks.get(id);
    if (!t) return;
    if (t.type === 'timeout') clearTimeout(t.handle);
    if (t.type === 'cron')    t.task.destroy();
    this._tasks.delete(id);
  }

  _getNextRun(entry) {
    if (!entry.enabled) return null;
    if (entry.type === 'once') return null; // already fired
    const expr = entry.type === 'daily'
      ? _dailyToCron(entry.expression)
      : entry.expression;
    return _nextCronRun(expr);
  }

  // ── Persistence ──

  _load() {
    if (!this._schedulesFile || !fs.existsSync(this._schedulesFile)) return;
    try {
      const raw = fs.readFileSync(this._schedulesFile, 'utf8');
      const arr = JSON.parse(raw) || [];
      for (const e of arr) this._schedules.set(e.id, e);
    } catch {}
  }

  _save() {
    if (!this._schedulesFile) return;
    try {
      fs.writeFileSync(this._schedulesFile, JSON.stringify(Array.from(this._schedules.values()), null, 2));
    } catch {}
  }
}

// ── Helpers ──

/** Convert "HH:MM" to cron expression "MM HH * * *" */
function _dailyToCron(hhmm) {
  const [hh, mm] = (hhmm || '00:00').split(':');
  return `${parseInt(mm, 10) || 0} ${parseInt(hh, 10) || 0} * * *`;
}

/** Get approximate next run time for a cron expression (next minute resolution). */
function _nextCronRun(expr) {
  try {
    // Simple approximation: find next date that matches (within 1 week scan)
    // For accuracy use 'cronstrue' or 'cron-parser', but we keep zero deps here.
    const parts = expr.trim().split(/\s+/);
    if (parts.length < 5) return null;
    const [minPart, hourPart] = parts;
    const minute = parseInt(minPart, 10);
    const hour   = parseInt(hourPart, 10);
    if (isNaN(minute) || isNaN(hour)) return null;

    const now = new Date();
    const next = new Date(now);
    next.setSeconds(0, 0);
    next.setMinutes(minute);
    next.setHours(hour);
    if (next <= now) next.setDate(next.getDate() + 1);
    return next.toISOString();
  } catch {
    return null;
  }
}

module.exports = new StreamScheduler();
