-- Daily per-user AI quota accounting for Gemini 3 Flash/Pro chat, Cloud TTS, and member free daily images.
CREATE TABLE IF NOT EXISTS ai_usage_daily (
  user_id          INTEGER NOT NULL,
  day_ymd          TEXT NOT NULL,
  flash_calls      INTEGER NOT NULL DEFAULT 0,
  pro_calls        INTEGER NOT NULL DEFAULT 0,
  image_free_calls INTEGER NOT NULL DEFAULT 0,
  tts_calls        INTEGER NOT NULL DEFAULT 0,
  updated_at       INTEGER NOT NULL,
  PRIMARY KEY (user_id, day_ymd)
);
CREATE INDEX IF NOT EXISTS ai_usage_daily_day ON ai_usage_daily(day_ymd);
