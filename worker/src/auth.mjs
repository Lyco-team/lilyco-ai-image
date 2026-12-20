// Lilyco SSO session verifier — delegates identity check to lilyco-account.

export async function resolveUser(request, env) {
  const auth = request.headers.get("Authorization") ?? "";
  const cookie = request.headers.get("Cookie") ?? "";
  if (!auth && !cookie) return null;

  const base = String(env.ACCOUNT_API_BASE || "https://lilyco42.top").replace(/\/+$/, "");
  const headers = { Accept: "application/json" };
  if (auth) headers.Authorization = auth;
  if (cookie) headers.Cookie = cookie;

  try {
    const resp = await fetch(`${base}/api/v1/account/session`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data?.ok || !data?.user?.id) return null;
    return {
      id: Number(data.user.id),
      username: String(data.user.username || ""),
      email: String(data.user.email || ""),
    };
  } catch {
    return null;
  }
}
