// SHA-256 hashed OpenAI-compatible API key lifecycle for Lilyco AI Members (`sk-lilyco-*`).

const enc = new TextEncoder();
const MAX_ACTIVE_KEYS = 5;

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(byteLen = 20) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function extractApiKey(request) {
  const auth = request.headers.get("Authorization") ?? "";
  const m = auth.match(/^Bearer\s+(sk-lilyco-[A-Za-z0-9_-]{16,})$/i);
  if (m) return m[1].trim();
  const xKey = (request.headers.get("x-api-key") ?? "").trim();
  if (/^sk-lilyco-[A-Za-z0-9_-]{16,}$/i.test(xKey)) return xKey;
  return null;
}

export async function listUserApiKeys(env, userId) {
  if (!env?.DB) return [];
  const { results } = await env.DB.prepare(
    `SELECT id, label, key_prefix, last_used_at, req_count, created_at
       FROM ai_api_keys
      WHERE user_id = ?1 AND revoked_at = 0
      ORDER BY created_at DESC`,
  )
    .bind(userId)
    .all();
  return results ?? [];
}

export async function createUserApiKey(env, user, rawLabel = "Default Key") {
  if (!env?.DB) {
    throw new Error("数据库未绑定，无法签发 API Key");
  }
  const existing = await listUserApiKeys(env, user.id);
  if (existing.length >= MAX_ACTIVE_KEYS) {
    throw new Error(`最多同时保留 ${MAX_ACTIVE_KEYS} 个有效 API Key，请先吊销不再使用的密钥`);
  }
  const label = String(rawLabel || "Default Key").trim().slice(0, 48) || "Default Key";
  const secret = `sk-lilyco-${randomHex(20)}`;
  const keyPrefix = `${secret.slice(0, 14)}…${secret.slice(-4)}`;
  const keyHash = await sha256Hex(secret);
  const id = `key_${randomHex(8)}`;
  const now = Math.floor(Date.now() / 1000);

  await env.DB.prepare(
    `INSERT INTO ai_api_keys (id, user_id, username, label, key_prefix, key_hash, revoked_at, last_used_at, req_count, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, 0, 0, ?7)`,
  )
    .bind(id, user.id, user.username || "", label, keyPrefix, keyHash, now)
    .run();

  return {
    id,
    label,
    key_prefix: keyPrefix,
    api_key: secret,
    created_at: now,
  };
}

export async function revokeUserApiKey(env, userId, keyId) {
  if (!env?.DB) return false;
  const now = Math.floor(Date.now() / 1000);
  const res = await env.DB.prepare(
    `UPDATE ai_api_keys SET revoked_at = ?1 WHERE id = ?2 AND user_id = ?3 AND revoked_at = 0`,
  )
    .bind(now, keyId, userId)
    .run();
  return Number(res?.meta?.changes ?? 0) > 0;
}

export async function resolveApiKeyUser(request, env) {
  const secret = extractApiKey(request);
  if (!secret || !env?.DB) return null;
  const keyHash = await sha256Hex(secret);
  const row = await env.DB.prepare(
    `SELECT id, user_id, username, label
       FROM ai_api_keys
      WHERE key_hash = ?1 AND revoked_at = 0
      LIMIT 1`,
  )
    .bind(keyHash)
    .first();
  if (!row?.user_id) return null;
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `UPDATE ai_api_keys SET last_used_at = ?1, req_count = req_count + 1 WHERE id = ?2`,
  )
    .bind(now, row.id)
    .run()
    .catch(() => {});
  return {
    id: Number(row.user_id),
    username: String(row.username || ""),
    key_id: String(row.id),
  };
}
