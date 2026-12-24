// AI Membership entitlement resolver & daily quota guardrails backed by shared D1.

export const AI_TIERS = {
  free: {
    tier: "free",
    rank: 0,
    label: "免费体验",
    label_en: "Free Tier",
    flash_daily: 5,
    pro_daily: 0,
    image_free_daily: 0,
    image_discount: 1.0,
    tts_daily: 5,
    tts_max_chars: 300,
  },
  go: {
    tier: "go",
    rank: 1,
    label: "AI Go 轻享会员",
    label_en: "AI Go Member",
    flash_daily: 80,
    pro_daily: 10,
    image_free_daily: 3,
    image_discount: 0.8,
    tts_daily: 100,
    tts_max_chars: 1000,
  },
  pro: {
    tier: "pro",
    rank: 2,
    label: "AI Pro 旗舰会员",
    label_en: "AI Pro Member",
    flash_daily: 300,
    pro_daily: 50,
    image_free_daily: 10,
    image_discount: 0.6,
    tts_daily: 300,
    tts_max_chars: 1500,
  },
  max: {
    tier: "max",
    rank: 3,
    label: "AI Max 工作室会员",
    label_en: "AI Max Studio",
    flash_daily: 1000,
    pro_daily: 200,
    image_free_daily: 30,
    image_discount: 0.5,
    tts_daily: 500,
    tts_max_chars: 2000,
  },
};

export function utcDayYmd(nowSec = Math.floor(Date.now() / 1000)) {
  const d = new Date(nowSec * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeTier(rawTier, rawSku) {
  const s = `${String(rawTier || "")} ${String(rawSku || "")}`.toLowerCase();
  if (s.includes("max") || s.includes("studio")) return "max";
  if (s.includes("pro") || s.includes("flagship")) return "pro";
  if (s.includes("go") || s.includes("member") || s.includes("monthly") || s.includes("ai")) return "go";
  return "free";
}

export async function resolveAiMembership(env, userId, nowSec = Math.floor(Date.now() / 1000)) {
  let best = AI_TIERS.free;
  let bestExpireAt = 0;

  if (env?.DB && userId != null) {
    try {
      const { results } = await env.DB.prepare(
        `SELECT sku, tier, duration_days, created_at
           FROM ecosystem_orders
          WHERE user_id = ?1 AND product = 'ai'`,
      )
        .bind(userId)
        .all();

      // Accumulate duration per tier or pick highest currently active tier.
      const expireByTier = new Map();
      for (const row of results ?? []) {
        const tierKey = normalizeTier(row.tier, row.sku);
        const created = Number(row.created_at || 0);
        const days = Math.max(1, Number(row.duration_days || 30));
        const prev = expireByTier.get(tierKey) || 0;
        const base = Math.max(prev, created);
        expireByTier.set(tierKey, base + days * 86400);
      }

      for (const [tierKey, exp] of expireByTier.entries()) {
        if (exp > nowSec) {
          const cfg = AI_TIERS[tierKey] || AI_TIERS.go;
          if (cfg.rank > best.rank || (cfg.rank === best.rank && exp > bestExpireAt)) {
            best = cfg;
            bestExpireAt = exp;
          }
        }
      }
    } catch {
      /* fallback cleanly to free tier if ecosystem_orders is unavailable in tests */
    }
  }

  return {
    ...best,
    active: best.rank > 0,
    expire_at: bestExpireAt,
  };
}

export async function readDailyAiUsage(env, userId, dayYmd = utcDayYmd()) {
  const empty = { flash_calls: 0, pro_calls: 0, image_free_calls: 0, tts_calls: 0 };
  if (!env?.DB || userId == null) return empty;
  try {
    const row = await env.DB.prepare(
      `SELECT flash_calls, pro_calls, image_free_calls, tts_calls
         FROM ai_usage_daily
        WHERE user_id = ?1 AND day_ymd = ?2
        LIMIT 1`,
    )
      .bind(userId, dayYmd)
      .first();
    if (!row) return empty;
    return {
      flash_calls: Math.max(0, Number(row.flash_calls || 0)),
      pro_calls: Math.max(0, Number(row.pro_calls || 0)),
      image_free_calls: Math.max(0, Number(row.image_free_calls || 0)),
      tts_calls: Math.max(0, Number(row.tts_calls || 0)),
    };
  } catch {
    return empty;
  }
}

const VALID_COUNTERS = new Set(["flash_calls", "pro_calls", "image_free_calls", "tts_calls"]);

export async function incrementDailyAiUsage(env, userId, column, nowSec = Math.floor(Date.now() / 1000)) {
  if (!env?.DB || userId == null || !VALID_COUNTERS.has(column)) return;
  const dayYmd = utcDayYmd(nowSec);
  const f = column === "flash_calls" ? 1 : 0;
  const p = column === "pro_calls" ? 1 : 0;
  const i = column === "image_free_calls" ? 1 : 0;
  const t = column === "tts_calls" ? 1 : 0;
  try {
    await env.DB.prepare(
      `INSERT INTO ai_usage_daily (user_id, day_ymd, flash_calls, pro_calls, image_free_calls, tts_calls, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(user_id, day_ymd) DO UPDATE SET
         flash_calls = flash_calls + ?3,
         pro_calls = pro_calls + ?4,
         image_free_calls = image_free_calls + ?5,
         tts_calls = tts_calls + ?6,
         updated_at = ?7`,
    )
      .bind(userId, dayYmd, f, p, i, t, nowSec)
      .run();
  } catch {
    /* non-fatal if table not yet migrated in mock tests */
  }
}

export function buildQuotaSummary(membership, usage) {
  return {
    tier: membership.tier,
    label: membership.label,
    label_en: membership.label_en,
    active: membership.active,
    expire_at: membership.expire_at,
    image_discount: membership.image_discount,
    tts_max_chars: membership.tts_max_chars,
    daily_limits: {
      flash: membership.flash_daily,
      pro: membership.pro_daily,
      image_free: membership.image_free_daily,
      tts: membership.tts_daily,
    },
    daily_used: {
      flash: usage.flash_calls,
      pro: usage.pro_calls,
      image_free: usage.image_free_calls,
      tts: usage.tts_calls,
    },
    daily_remaining: {
      flash: Math.max(0, membership.flash_daily - usage.flash_calls),
      pro: Math.max(0, membership.pro_daily - usage.pro_calls),
      image_free: Math.max(0, membership.image_free_daily - usage.image_free_calls),
      tts: Math.max(0, membership.tts_daily - usage.tts_calls),
    },
  };
}
