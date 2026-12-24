// Unified Lilyco SSO verifier + real-time Rapid sync receiver — reads shared
// lilyco-account D1 directly when bound, falling back to ACCOUNT_API_BASE HTTP
// session verification, and enforces instant HMAC-signed revocation/profile sync.

const COOKIE_NAME = "lilyco_session";
const enc = new TextEncoder();
const dec = new TextDecoder();

// Bounded in-isolate caches for real-time webhook sync (zero-cost even if D1 hits quota).
const MAX_CACHE = 4096;
const revokedBefore = new Map();
const projectedAccounts = new Map();

function boundedSet(map, key, value) {
  if (map.size >= MAX_CACHE && !map.has(key)) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

export function resetSyncStateForTests() {
  revokedBefore.clear();
  projectedAccounts.clear();
}

export function extractSessionTokens(request) {
  const out = [];
  const seen = new Set();
  const push = (val) => {
    const t = String(val ?? "").trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  };
  const cookie = request.headers.get("Cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE_NAME && v.length > 0) push(v.join("="));
  }
  const auth = request.headers.get("Authorization") ?? "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (m) push(m[1]);
  return out;
}

export function extractSessionToken(request) {
  return extractSessionTokens(request)[0] ?? null;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacSha256Hex(secret, text) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function decodeLs2Metadata(token) {
  if (!token.startsWith("ls2.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const pad = parts[1].length % 4 === 0 ? "" : "=".repeat(4 - (parts[1].length % 4));
    const bin = atob(parts[1].replace(/-/g, "+").replace(/_/g, "/") + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(dec.decode(bytes));
    const sub = parsed?.uid != null ? String(parsed.uid) : "";
    const iat =
      typeof parsed?.iat === "number"
        ? parsed.iat
        : typeof parsed?.exp === "number"
          ? parsed.exp - 2592000
          : 0;
    return sub ? { subject: sub, iat } : null;
  } catch {
    return null;
  }
}

export function isSubjectRevoked(subject, issuedAt) {
  const floor = revokedBefore.get(String(subject));
  return typeof floor === "number" && floor > 0 && issuedAt <= floor;
}

export async function verifyRapidSyncSignature(secret, headerValue, bodyText) {
  if (!secret || typeof headerValue !== "string") return false;
  const trimmed = headerValue.trim();
  if (!trimmed.startsWith("sha256=")) return false;
  const provided = trimmed.slice(7).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) return false;
  const expected = await hmacSha256Hex(secret, bodyText);
  return constantTimeEqual(expected, provided);
}

export async function handleSyncWebhook(request, env) {
  const secret = String(env?.RAPID_SYNC_WEBHOOK_SECRET ?? "").trim();
  if (!secret) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const sig = request.headers.get("X-Rapid-Signature") ?? "";
  const rawBody = await request.text();
  const valid = await verifyRapidSyncSignature(secret, sig, rawBody);
  if (!valid) {
    return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(null, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const event = String(payload?.event ?? "");
  const subject = String(payload?.subject ?? "").trim();
  if (!subject) {
    return new Response(null, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (event === "account.updated") {
    const prev = projectedAccounts.get(subject) ?? {};
    boundedSet(projectedAccounts, subject, {
      username: payload.username ?? prev.username ?? "",
      email: payload.email ?? prev.email ?? "",
      plan: payload.plan ?? prev.plan ?? "",
      synced_at: nowSec,
    });
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }
  if (event === "account.revoked" || event === "session.logout" || event === "account.deleted") {
    const floor = typeof payload.revoked_before === "number" ? payload.revoked_before : nowSec;
    const prevFloor = revokedBefore.get(subject) ?? 0;
    boundedSet(revokedBefore, subject, Math.max(prevFloor, floor));
    if (event === "account.deleted") {
      projectedAccounts.delete(subject);
    }
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(null, { status: 400, headers: { "Cache-Control": "no-store" } });
}

export async function readWalletPoints(env, userId) {
  if (!env.DB) return 0;
  try {
    const row = await env.DB.prepare(
      "SELECT COALESCE(SUM(delta), 0) AS points FROM points_ledger WHERE user_id = ?1",
    )
      .bind(userId)
      .first();
    return Number(row?.points ?? 0);
  } catch {
    return 0;
  }
}

function applyProjection(user) {
  const projected = projectedAccounts.get(String(user.id));
  if (!projected) return user;
  return {
    ...user,
    username: projected.username || user.username,
    email: projected.email || user.email,
  };
}

export async function resolveUser(request, env) {
  const tokens = extractSessionTokens(request);
  if (!tokens.length) return null;

  for (const token of tokens) {
    const ls2Meta = decodeLs2Metadata(token);
    if (ls2Meta && isSubjectRevoked(ls2Meta.subject, ls2Meta.iat)) {
      continue;
    }

    if (env.DB && !token.startsWith("ls2.")) {
      try {
        const digest = await sha256Hex(token);
        const nowSec = Math.floor(Date.now() / 1000);
        const row = await env.DB.prepare(
          `SELECT u.id, u.username, u.email
             FROM account_sessions s JOIN users u ON u.id = s.user_id
            WHERE s.digest = ?1 AND s.expires_at > ?2 AND u.enabled = 1`,
        )
          .bind(digest, nowSec)
          .first();
        if (row?.id) {
          const points = await readWalletPoints(env, Number(row.id));
          return applyProjection({
            id: Number(row.id),
            username: String(row.username || ""),
            email: String(row.email || ""),
            points,
          });
        }
      } catch {
        /* fall through to HTTP verification if DB lacks account_sessions (e.g. unit test mock) */
      }
    }

    const base = String(env.ACCOUNT_API_BASE || "https://lilyco42.top").replace(/\/+$/, "");
    const headers = { Accept: "application/json", Authorization: `Bearer ${token}` };
    try {
      const req = new Request(`${base}/api/v1/account/session`, { method: "GET", headers });
      const resp =
        env.ACCOUNT && typeof env.ACCOUNT.fetch === "function"
          ? await env.ACCOUNT.fetch(req)
          : await fetch(req, { signal: AbortSignal.timeout(6000) });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (!data?.ok || !data?.user?.id) continue;
      if (ls2Meta && isSubjectRevoked(String(data.user.id), ls2Meta.iat)) {
        continue;
      }
      const parsedId = Number(data.user.id);
      const resolvedId = Number.isFinite(parsedId) ? parsedId : String(data.user.id);
      const apiPoints =
        typeof data.user.points === "number" && Number.isFinite(data.user.points)
          ? data.user.points
          : null;
      const points =
        apiPoints !== null
          ? apiPoints
          : typeof resolvedId === "number" && env.DB
            ? await readWalletPoints(env, resolvedId)
            : 0;
      return applyProjection({
        id: resolvedId,
        username: String(data.user.username || ""),
        email: String(data.user.email || ""),
        points,
      });
    } catch {
      continue;
    }
  }
  return null;
}
