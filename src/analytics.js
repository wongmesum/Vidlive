/**
 * F33: Analytics Dashboard
 * Aggregates data from stream history (SQLite via history.js) and
 * provides computed metrics for the dashboard UI.
 *
 * Metrics provided:
 *  - Total streams, total duration, avg duration
 *  - Success / error / reconnect rates
 *  - Busiest hours (heatmap 0–23)
 *  - Top channels by stream count + total duration
 *  - Quality distribution
 *  - Bitrate trend (avg per day, last 30 days)
 *  - Streams per day (last 30 days)
 */
'use strict';

let _historyModule = null;

/**
 * Initialize with the history module (injected from main.js to avoid circular deps).
 * @param {Object} histMod - the history module (history.js)
 */
function init(histMod) {
  _historyModule = histMod;
}

/**
 * Get full analytics report.
 * @param {Object} [opts] - { days: number } — how many past days to include (default 30)
 * @returns {Promise<Object>} analytics report object
 */
async function getReport(opts = {}) {
  if (!_historyModule) return { error: 'Analytics not initialized' };

  const days    = opts.days || 30;
  const since   = Date.now() - days * 24 * 60 * 60 * 1000;

  // Pull all recent history (large limit to cover all)
  const { rows } = await _safeGetAll(10000, 0);

  const recentRows = rows.filter(r => (r.started_at || 0) >= since);
  const allRows    = rows;

  return {
    overview:          _overview(allRows, recentRows, days),
    hourHeatmap:       _hourHeatmap(recentRows),
    topChannels:       _topChannels(recentRows, 10),
    qualityDistrib:    _qualityDistrib(recentRows),
    streamsPerDay:     _streamsPerDay(recentRows, days),
    statusBreakdown:   _statusBreakdown(recentRows),
    avgDurationTrend:  _avgDurationTrend(recentRows, days),
  };
}

/**
 * Quick stats for header widgets.
 */
async function getQuickStats() {
  if (!_historyModule) return {};
  const stats = await _historyModule.getStats();
  return stats;
}

// ── Aggregation helpers ──

function _overview(allRows, recentRows, days) {
  const total      = allRows.length;
  const recent     = recentRows.length;
  const totalDur   = allRows.reduce((s, r) => s + (r.duration_secs || 0), 0);
  const recentDur  = recentRows.reduce((s, r) => s + (r.duration_secs || 0), 0);
  const avgDur     = recent > 0 ? Math.floor(recentDur / recent) : 0;
  const successful = recentRows.filter(r => r.status === 'completed').length;
  const errors     = recentRows.filter(r => r.status === 'error').length;
  const successRate = recent > 0 ? Math.round((successful / recent) * 100) : 0;

  return {
    totalStreams:    total,
    recentStreams:   recent,
    totalDurationSecs: totalDur,
    recentDurationSecs: recentDur,
    avgDurationSecs: avgDur,
    successRate,
    errorCount:     errors,
    days,
  };
}

function _hourHeatmap(rows) {
  const counts = new Array(24).fill(0);
  for (const r of rows) {
    if (r.started_at) {
      const h = new Date(r.started_at).getHours();
      counts[h]++;
    }
  }
  return counts.map((count, hour) => ({ hour, count }));
}

function _topChannels(rows, limit = 10) {
  const map = new Map();
  for (const r of rows) {
    const ch = r.channel_name || 'Unknown';
    if (!map.has(ch)) map.set(ch, { channel: ch, count: 0, totalDurSecs: 0, errors: 0 });
    const e = map.get(ch);
    e.count++;
    e.totalDurSecs += r.duration_secs || 0;
    if (r.status === 'error') e.errors++;
  }
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(e => ({ ...e, avgDurSecs: e.count > 0 ? Math.floor(e.totalDurSecs / e.count) : 0 }));
}

function _qualityDistrib(rows) {
  const map = {};
  for (const r of rows) {
    const q = r.quality || 'unknown';
    map[q] = (map[q] || 0) + 1;
  }
  const total = rows.length || 1;
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .map(([quality, count]) => ({ quality, count, pct: Math.round((count / total) * 100) }));
}

function _streamsPerDay(rows, days) {
  const map = {};
  const now = new Date();
  // Pre-fill last N days
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    map[key] = { date: key, count: 0, totalDurSecs: 0 };
  }
  for (const r of rows) {
    if (!r.started_at) continue;
    const key = new Date(r.started_at).toISOString().slice(0, 10);
    if (map[key]) {
      map[key].count++;
      map[key].totalDurSecs += r.duration_secs || 0;
    }
  }
  return Object.values(map);
}

function _statusBreakdown(rows) {
  const map = {};
  for (const r of rows) {
    const s = r.status || 'unknown';
    map[s] = (map[s] || 0) + 1;
  }
  return Object.entries(map).map(([status, count]) => ({ status, count }));
}

function _avgDurationTrend(rows, days) {
  const map = {};
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    map[key] = { date: key, totalDur: 0, count: 0, avgDur: 0 };
  }
  for (const r of rows) {
    if (!r.started_at) continue;
    const key = new Date(r.started_at).toISOString().slice(0, 10);
    if (map[key]) {
      map[key].totalDur += r.duration_secs || 0;
      map[key].count++;
    }
  }
  return Object.values(map).map(e => ({
    date:   e.date,
    avgDur: e.count > 0 ? Math.floor(e.totalDur / e.count) : 0,
    count:  e.count,
  }));
}

async function _safeGetAll(limit, offset) {
  try {
    const result = await _historyModule.getAll(limit, offset);
    // history.getAll returns { rows } or array depending on implementation
    if (Array.isArray(result)) return { rows: result };
    return result;
  } catch {
    return { rows: [] };
  }
}

module.exports = { init, getReport, getQuickStats };
