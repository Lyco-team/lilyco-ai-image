-- Daily expiring bonus points (UTC+8 Beijing date, resets every midnight).
CREATE TABLE IF NOT EXISTS ai_daily_bonus (
  user_id INTEGER NOT NULL,
  day_ymd TEXT NOT NULL,
  granted_points INTEGER NOT NULL,
  spent_points INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day_ymd)
);

CREATE INDEX IF NOT EXISTS idx_ai_daily_bonus_day ON ai_daily_bonus(day_ymd);
