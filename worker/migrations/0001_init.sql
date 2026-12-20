-- lilyco-ai-image D1 schema (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS image_jobs (
  id              TEXT PRIMARY KEY NOT NULL,
  user_id         INTEGER NOT NULL,
  username        TEXT NOT NULL,
  idempotency_key TEXT NOT NULL DEFAULT '',
  model_id        TEXT NOT NULL,
  prompt          TEXT NOT NULL,
  negative_prompt TEXT NOT NULL DEFAULT '',
  aspect_ratio    TEXT NOT NULL DEFAULT '1:1',
  points_cost     INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'completed',
  mode            TEXT NOT NULL DEFAULT 'live',
  image_url       TEXT NOT NULL DEFAULT '',
  r2_key          TEXT NOT NULL DEFAULT '',
  is_public       INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_image_jobs_user ON image_jobs(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_image_jobs_idem
  ON image_jobs(user_id, idempotency_key)
  WHERE idempotency_key <> '';
CREATE INDEX IF NOT EXISTS idx_image_jobs_public
  ON image_jobs(is_public, created_at DESC);
