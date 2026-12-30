CREATE TABLE keys (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('agent', 'full')),
  hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX keys_by_workspace ON keys (workspace, created_at);

CREATE TABLE facts (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  topic TEXT NOT NULL COLLATE NOCASE,
  text TEXT NOT NULL,
  source TEXT,
  author TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'current' CHECK (status IN ('current', 'replaced', 'forgotten', 'expired')),
  replaces TEXT,
  vector TEXT,
  uses INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  ended_at INTEGER,
  expires_at INTEGER
);
CREATE INDEX facts_by_workspace ON facts (workspace, status, created_at);
CREATE INDEX facts_by_topic ON facts (workspace, topic, status);
CREATE INDEX facts_by_replaced ON facts (replaces);
CREATE INDEX facts_expiring ON facts (status, expires_at);

CREATE VIRTUAL TABLE facts_search USING fts5 (text, topic, fact UNINDEXED, workspace UNINDEXED, tokenize = 'porter unicode61 remove_diacritics 2');
