-- AI Member OpenAI-compatible API keys (plaintext never stored; SHA-256 hash only).
CREATE TABLE IF NOT EXISTS ai_api_keys (
  id           TEXT PRIMARY KEY NOT NULL,
  user_id      INTEGER NOT NULL,
  username     TEXT NOT NULL DEFAULT '',
  label        TEXT NOT NULL DEFAULT 'Default Key',
  key_prefix   TEXT NOT NULL,
  key_hash     TEXT NOT NULL UNIQUE,
  revoked_at   INTEGER NOT NULL DEFAULT 0,
  last_used_at INTEGER NOT NULL DEFAULT 0,
  req_count    INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_api_keys_user ON ai_api_keys(user_id, revoked_at);
