// Daily expiring bonus points (UTC+8 Beijing midnight reset).
// Drives high daily return rate & converts seamlessly to paid wallet points once exhausted.

const BJ_OFFSET_SEC = 8 * 3600;

export const DAILY_BONUS_RANGE_BY_TIER = {
  free: { min: 60, max: 120 },
  go: { min: 90, max: 160 },
  pro: { min: 140, max: 240 },
  max: { min: 220, max: 400 },
};

export const DAILY_BONUS_BY_TIER = {
  free: 60,
  go: 90,
  pro: 140,
  max: 220,
};

export function bjDayYmd(nowSec = Math.floor(Date.now() / 1000)) {
  const d = new Date((nowSec + BJ_OFFSET_SEC) * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function bjNextMidnightSec(nowSec = Math.floor(Date.now() / 1000)) {
  const bjDays = Math.floor((nowSec + BJ_OFFSET_SEC) / 86400);
  return (bjDays + 1) * 86400 - BJ_OFFSET_SEC;
}

export function resolveDailyRange(membership) {
  const tier = String(membership?.tier || "free").toLowerCase();
  return DAILY_BONUS_RANGE_BY_TIER[tier] ?? DAILY_BONUS_RANGE_BY_TIER.free;
}

export function resolveDailyGrant(membership) {
  const { min, max } = resolveDailyRange(membership);
  const span = Math.max(1, max - min + 1);
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return min + (buf[0] % span);
}

async function ensureDailyBonusTable(env) {
  if (!env?.DB || env.__dailyBonusTableChecked) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS ai_daily_bonus (
        user_id INTEGER NOT NULL,
        day_ymd TEXT NOT NULL,
        granted_points INTEGER NOT NULL,
        spent_points INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, day_ymd)
      )`,
    ).run();
    env.__dailyBonusTableChecked = true;
  } catch {
    /* ignore in minimal mock DBs */
  }
}

export async function readDailyBonus(env, userId, membership, nowSec = Math.floor(Date.now() / 1000)) {
  const dayYmd = bjDayYmd(nowSec);
  const resetAt = bjNextMidnightSec(nowSec);
  const range = resolveDailyRange(membership);
  const base = {
    day_ymd: dayYmd,
    claimed: false,
    grant_min: range.min,
    grant_max: range.max,
    grant_amount: range.max,
    granted_points: 0,
    spent_points: 0,
    remaining_points: 0,
    reset_at: resetAt,
    seconds_until_reset: Math.max(0, resetAt - nowSec),
  };
  if (!env?.DB || userId == null) return base;
  await ensureDailyBonusTable(env);
  try {
    const row = await env.DB.prepare(
      `SELECT granted_points, spent_points
         FROM ai_daily_bonus
        WHERE user_id = ?1 AND day_ymd = ?2
        LIMIT 1`,
    )
      .bind(userId, dayYmd)
      .first();
    if (!row) return base;
    const granted = Math.max(0, Number(row.granted_points || 0));
    const spent = Math.max(0, Number(row.spent_points || 0));
    return {
      ...base,
      claimed: true,
      granted_points: granted,
      spent_points: spent,
      remaining_points: Math.max(0, granted - spent),
    };
  } catch {
    return base;
  }
}

export async function claimDailyBonus(env, userId, membership, nowSec = Math.floor(Date.now() / 1000)) {
  const dayYmd = bjDayYmd(nowSec);
  const range = resolveDailyRange(membership);
  const grantAmount = resolveDailyGrant(membership);
  if (!env?.DB || userId == null) {
    const fallback = await readDailyBonus(env, userId, membership, nowSec);
    return { newly_claimed: false, daily_bonus: fallback };
  }
  await ensureDailyBonusTable(env);
  const existing = await readDailyBonus(env, userId, membership, nowSec);
  if (existing.claimed) {
    // If user upgraded tier later today and their previous grant is below the new tier minimum, top up.
    if (range.min > existing.granted_points) {
      await env.DB.prepare(
        `UPDATE ai_daily_bonus SET granted_points = ?3, updated_at = ?4
          WHERE user_id = ?1 AND day_ymd = ?2 AND granted_points < ?3`,
      )
        .bind(userId, dayYmd, grantAmount, nowSec)
        .run()
        .catch(() => {});
      const upgraded = await readDailyBonus(env, userId, membership, nowSec);
      return { newly_claimed: true, daily_bonus: upgraded };
    }
    return { newly_claimed: false, daily_bonus: existing };
  }
  try {
    const res = await env.DB.prepare(
      `INSERT OR IGNORE INTO ai_daily_bonus
       (user_id, day_ymd, granted_points, spent_points, created_at, updated_at)
       VALUES (?1, ?2, ?3, 0, ?4, ?4)`,
    )
      .bind(userId, dayYmd, grantAmount, nowSec)
      .run();
    const newlyClaimed = Number(res?.meta?.changes ?? 1) > 0;
    const dailyBonus = await readDailyBonus(env, userId, membership, nowSec);
    return { newly_claimed: newlyClaimed, daily_bonus: dailyBonus };
  } catch {
    const dailyBonus = await readDailyBonus(env, userId, membership, nowSec);
    return { newly_claimed: false, daily_bonus: dailyBonus };
  }
}

/**
 * Spend up to `amount` from today's expiring daily bonus points atomically.
 * Returns the actual number of bonus points deducted (0..=amount).
 */
export async function spendDailyBonus(env, userId, amount, nowSec = Math.floor(Date.now() / 1000)) {
  const want = Math.max(0, Math.floor(Number(amount || 0)));
  if (want <= 0 || !env?.DB || userId == null) return 0;
  const dayYmd = bjDayYmd(nowSec);
  await ensureDailyBonusTable(env);
  try {
    const row = await env.DB.prepare(
      `SELECT granted_points, spent_points
         FROM ai_daily_bonus
        WHERE user_id = ?1 AND day_ymd = ?2
        LIMIT 1`,
    )
      .bind(userId, dayYmd)
      .first();
    if (!row) return 0;
    const remaining = Math.max(0, Number(row.granted_points || 0) - Number(row.spent_points || 0));
    const take = Math.min(want, remaining);
    if (take <= 0) return 0;
    const res = await env.DB.prepare(
      `UPDATE ai_daily_bonus
          SET spent_points = spent_points + ?3, updated_at = ?4
        WHERE user_id = ?1 AND day_ymd = ?2
          AND (granted_points - spent_points) >= ?3`,
    )
      .bind(userId, dayYmd, take, nowSec)
      .run();
    if (res?.meta && typeof res.meta.changes === "number" && res.meta.changes === 0) {
      return 0;
    }
    return take;
  } catch {
    return 0;
  }
}
