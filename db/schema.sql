-- Tubelive v4.1.0 — SQLite Schema
-- Used by src/history.js via sql.js

CREATE TABLE IF NOT EXISTS stream_history (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  title         TEXT,
  channel_name  TEXT,
  rtmp_url      TEXT,
  quality       TEXT,
  aspect_ratio  TEXT,
  started_at    INTEGER,
  ended_at      INTEGER,
  duration_secs INTEGER,
  bytes_sent    INTEGER DEFAULT 0,
  status        TEXT DEFAULT 'completed'
);

CREATE INDEX IF NOT EXISTS idx_started_at ON stream_history (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_status     ON stream_history (status);
