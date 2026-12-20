// Unified Lilyco SSO verifier — reads shared lilyco-account D1 directly when bound,
// falling back to ACCOUNT_API_BASE HTTP session verification.

const COOKIE_NAME = "lilyco_session";

export function extractSessionToken(request) {
  const cookie = request.headers.get("Cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE_NAME && v.length > 0) return v.join("=");
  }
  const auth = request.headers.get("Authorization") ?? "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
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

export async function resolveUser(request, env) {
  const token = extractSessionToken(request);
  if (!token) return null;

  if (env.DB) {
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
        return {
          id: Number(row.id),
          username: String(row.username || ""),
          email: String(row.email || ""),
          points,
        };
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
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data?.ok || !data?.user?.id) return null;
    return {
      id: Number(data.user.id),
      username: String(data.user.username || ""),
      email: String(data.user.email || ""),
      points: Number(data.user.points ?? 0),
    };
  } catch {
    return null;
  }
}
