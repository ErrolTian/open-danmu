-- OpenDanmu v0.2 D1 Schema
-- Canonical Episode ID format: tmdb:{tmdb_id}:s{season}:e{episode} (e.g. tmdb:2316:s01:e01)

CREATE TABLE IF NOT EXISTS episodes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  canonical_anchors TEXT DEFAULT NULL, -- Reserved JSON for v0.3 subtitle auto-alignment
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  episode_id TEXT NOT NULL,
  time_sec REAL NOT NULL,
  text TEXT NOT NULL,
  color TEXT DEFAULT '#ffffff',
  author_hash TEXT DEFAULT '',
  reports INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comments_episode_time
  ON comments (episode_id, time_sec);

CREATE TABLE IF NOT EXISTS trivia (
  id TEXT PRIMARY KEY,
  episode_id TEXT NOT NULL,
  time_sec REAL NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 8,
  category TEXT NOT NULL DEFAULT 'AI 科普',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  source TEXT DEFAULT 'community',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trivia_episode_time
  ON trivia (episode_id, time_sec);
