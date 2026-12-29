import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../src/index.mjs";

function createMockDb() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes("COUNT(*) AS cnt FROM image_jobs")) {
                const cnt = rows.filter((r) => r.user_id === args[0] && r.status === "completed").length;
                return { cnt };
              }
              if (sql.includes("idempotency_key")) {
                return rows.find((r) => r.user_id === args[0] && r.idempotency_key === args[1]) ?? null;
              }
              if (sql.includes("SELECT id, r2_key")) {
                return rows.find((r) => r.id === args[0] && r.user_id === args[1]) ?? null;
              }
              return null;
            },
            async all() {
              return { results: rows.filter((r) => r.user_id === args[0]) };
            },
            async run() {
              if (sql.startsWith("INSERT INTO image_jobs")) {
                rows.push({
                  id: args[0],
                  user_id: args[1],
                  username: args[2],
                  idempotency_key: args[3],
                  model_id: args[4],
                  prompt: args[5],
                  negative_prompt: args[6],
                  aspect_ratio: args[7],
                  points_cost: args[8],
                  status: args[9],
                  mode: args[10],
                  image_url: args[11],
                  r2_key: args[12],
                  is_public: args[13],
                  created_at: args[14],
                });
              } else if (sql.startsWith("DELETE FROM image_jobs")) {
                const idx = rows.findIndex((r) => r.id === args[0] && r.user_id === args[1]);
                if (idx >= 0) rows.splice(idx, 1);
              }
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
  };
}

test("GET /api/v1/health and /api/v1/image/models return catalog", async () => {
  const h = await handleRequest(new Request("https://ai.lilyco42.top/api/v1/health"), {});
  assert.equal(h.status, 200);
  const hJson = await h.json();
  assert.equal(hJson.ok, true);
  assert.equal(hJson.service, "lilyco-ai-image");

  const m = await handleRequest(new Request("https://ai.lilyco42.top/api/v1/image/models"), {});
  assert.equal(m.status, 200);
  const mJson = await m.json();
  assert.equal(mJson.ok, true);
  assert.ok(mJson.models.length >= 5);
  assert.ok(mJson.templates.length >= 6);
});

test("POST /api/v1/image/assist expands Chinese idea into structured prompt", async () => {
  const resp = await handleRequest(
    new Request("https://ai.lilyco42.top/api/v1/image/assist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idea: "画一个赛博朋克雨夜少女壁纸" }),
    }),
    {},
  );
  assert.equal(resp.status, 200);
  const data = await resp.json();
  assert.equal(data.ok, true);
  assert.equal(data.aspect_ratio, "16:9");
  assert.ok(data.prompt.includes("赛博朋克雨夜少女"));
});

test("POST /api/v1/image/generate enforces auth, idempotency, preview mode, and delete", async () => {
  const unauth = await handleRequest(
    new Request("https://ai.lilyco42.top/api/v1/image/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "a cat" }),
    }),
    {},
  );
  assert.equal(unauth.status, 401);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true, user: { id: 37, username: "lilyco42ovo", email: "a@b.c" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  try {
    const db = createMockDb();
    const env = { DB: db, ACCOUNT_API_BASE: "https://lilyco42.top" };
    const reqInit = {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
      body: JSON.stringify({
        prompt: "silver hair cyberpunk girl",
        model_id: "nano-banana",
        aspect_ratio: "3:4",
        idempotency_key: "idem-1",
      }),
    };
    const r1 = await handleRequest(new Request("https://ai.lilyco42.top/api/v1/image/generate", reqInit), env);
    assert.equal(r1.status, 201);
    const d1 = await r1.json();
    assert.equal(d1.job.mode, "preview");
    assert.ok(d1.job.image_url.startsWith("data:image/svg+xml"));

    // Idempotent replay
    const r2 = await handleRequest(new Request("https://ai.lilyco42.top/api/v1/image/generate", reqInit), env);
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.idempotent, true);
    assert.equal(d2.job.id, d1.job.id);

    // List and delete
    const list = await handleRequest(
      new Request("https://ai.lilyco42.top/api/v1/image/jobs", { headers: { Authorization: "Bearer tok" } }),
      env,
    );
    const listJson = await list.json();
    assert.equal(listJson.jobs.length, 1);

    const del = await handleRequest(
      new Request(`https://ai.lilyco42.top/api/v1/image/jobs/${d1.job.id}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer tok" },
      }),
      env,
    );
    assert.equal(del.status, 200);
    assert.equal(db.rows.length, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("openapi.json and llms.txt expose machine-readable AI/CLI contract", async () => {
  const specRes = await handleRequest(new Request("https://draw.lilyco42.top/openapi.json"), {});
  assert.equal(specRes.status, 200);
  const spec = await specRes.json();
  assert.equal(spec.openapi, "3.1.0");
  assert.ok(spec.paths["/api/v1/image/generate"]);
  assert.ok(spec.paths["/api/v1/image/models"]);

  const llmsRes = await handleRequest(new Request("https://draw.lilyco42.top/llms.txt"), {});
  assert.equal(llmsRes.status, 200);
  const text = await llmsRes.text();
  assert.match(text, /https:\/\/draw\.lilyco42\.top\/openapi\.json/);
  assert.match(text, /lilyco_session/);
});

test("POST /auth/sso/sync verifies HMAC-SHA256, updates profile projection, and revokes ls2.* immediately", async () => {
  const { createHmac } = await import("node:crypto");
  const { resetSyncStateForTests } = await import("../src/auth.mjs");
  resetSyncStateForTests();

  const webhookSecret = "draw-sync-webhook-secret-0123456789abcdef";
  const now = Math.floor(Date.now() / 1000);
  const ls2Body = Buffer.from(JSON.stringify({ uid: 88, u: "oldname", iat: now, exp: now + 3600 })).toString("base64url");
  const ls2Token = `ls2.${ls2Body}.dummySig`;

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true, user: { id: 88, username: "oldname", email: "old@lilyco42.top", points: 50 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  try {
    const env = { RAPID_SYNC_WEBHOOK_SECRET: webhookSecret, ACCOUNT_API_BASE: "https://lilyco42.top" };

    // Unsigned webhook rejected with 401.
    const badRes = await handleRequest(
      new Request("https://draw.lilyco42.top/auth/sso/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Rapid-Signature": "sha256=deadbeef" },
        body: JSON.stringify({ event: "account.updated", subject: "88", username: "newname" }),
      }),
      env,
    );
    assert.equal(badRes.status, 401);

    // Signed account.updated updates projected username immediately.
    const updBody = JSON.stringify({ event: "account.updated", subject: "88", username: "newname" });
    const updSig = "sha256=" + createHmac("sha256", webhookSecret).update(updBody).digest("hex");
    const updRes = await handleRequest(
      new Request("https://draw.lilyco42.top/auth/sso/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Rapid-Signature": updSig },
        body: updBody,
      }),
      env,
    );
    assert.equal(updRes.status, 204);

    const meRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/image/me", {
        headers: { Cookie: `lilyco_session=stale; lilyco_session=${ls2Token}` },
      }),
      env,
    );
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.user.username, "newname");

    // Signed account.revoked immediately rejects the ls2.* token.
    const revBody = JSON.stringify({ event: "account.revoked", subject: "88", revoked_before: now });
    const revSig = "sha256=" + createHmac("sha256", webhookSecret).update(revBody).digest("hex");
    const revRes = await handleRequest(
      new Request("https://draw.lilyco42.top/auth/sso/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Rapid-Signature": revSig },
        body: revBody,
      }),
      env,
    );
    assert.equal(revRes.status, 204);

    const revokedMe = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/image/me", {
        headers: { Cookie: `lilyco_session=${ls2Token}` },
      }),
      env,
    );
    assert.equal(revokedMe.status, 401);
  } finally {
    globalThis.fetch = origFetch;
    resetSyncStateForTests();
  }
});

test("New users get 2 free live trials, then 3rd render requires points (402)", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/images/generations")) {
      return new Response(
        JSON.stringify({ data: [{ b64_json: "iVBORw0KGgo=", content_type: "image/png" }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({ ok: true, user: { id: 99, username: "newbie", email: "n@b.c", points: 0 } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  try {
    const db = createMockDb();
    const env = {
      DB: db,
      ACCOUNT_API_BASE: "https://lilyco42.top",
      IMAGE_API_BASE: "https://relay.example.com/v1",
      IMAGE_API_KEY: "test-secret",
    };
    const mkReq = (key) =>
      new Request("https://draw.lilyco42.top/api/v1/image/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({ prompt: "cyber cat", model_id: "nano-banana", aspect_ratio: "3:4", idempotency_key: key }),
      });

    const r1 = await handleRequest(mkReq("trial-1"), env);
    assert.equal(r1.status, 201);
    const d1 = await r1.json();
    assert.equal(d1.free_trial, true);
    assert.equal(d1.free_trials_remaining, 1);
    assert.equal(d1.job.points_cost, 0);

    const r2 = await handleRequest(mkReq("trial-2"), env);
    assert.equal(r2.status, 201);
    const d2 = await r2.json();
    assert.equal(d2.free_trial, true);
    assert.equal(d2.free_trials_remaining, 0);
    assert.equal(d2.job.points_cost, 0);

    const r3 = await handleRequest(mkReq("trial-3"), env);
    assert.equal(r3.status, 402);
    const d3 = await r3.json();
    assert.equal(d3.code, "E_POINTS");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("AI Pro membership grants daily free images, Pro chat access, and Cloud TTS", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const usageMap = new Map();
  const mockDb = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async all() {
              if (sql.includes("FROM ecosystem_orders")) {
                return {
                  results: [{ sku: "ai_pro_1m", tier: "pro", duration_days: 30, created_at: nowSec - 60 }],
                };
              }
              return { results: [] };
            },
            async first() {
              if (sql.includes("FROM ai_usage_daily")) {
                return usageMap.get(`${args[0]}:${args[1]}`) ?? null;
              }
              if (sql.includes("COUNT(*) AS cnt FROM image_jobs")) {
                return { cnt: 99 };
              }
              return null;
            },
            async run() {
              if (sql.includes("INSERT INTO ai_usage_daily")) {
                const k = `${args[0]}:${args[1]}`;
                const prev = usageMap.get(k) || { flash_calls: 0, pro_calls: 0, image_free_calls: 0, tts_calls: 0 };
                usageMap.set(k, {
                  flash_calls: prev.flash_calls + args[2],
                  pro_calls: prev.pro_calls + args[3],
                  image_free_calls: prev.image_free_calls + args[4],
                  tts_calls: prev.tts_calls + args[5],
                });
              }
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/chat/completions")) {
      return new Response(
        JSON.stringify({
          model: "gemini-3.1-pro-preview",
          choices: [{ message: { role: "assistant", content: "PRO_OK" } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (u.includes("/audio/speech")) {
      return new Response(new Uint8Array([0x49, 0x44, 0x33]), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    }
    if (u.includes("/images/generations")) {
      return new Response(
        JSON.stringify({ data: [{ b64_json: "iVBORw0KGgo=", content_type: "image/png" }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({ ok: true, user: { id: 77, username: "prouser", email: "p@b.c", points: 0 } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const env = {
      DB: mockDb,
      ACCOUNT_API_BASE: "https://lilyco42.top",
      IMAGE_API_BASE: "https://relay.example.com/v1",
      IMAGE_API_KEY: "test-secret",
    };

    const meRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/ai/me", { headers: { Authorization: "Bearer tok" } }),
      env,
    );
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.ai_membership.tier, "pro");
    assert.equal(meJson.ai_membership.daily_limits.image_free, 10);
    assert.equal(meJson.ai_membership.daily_limits.pro, 50);

    const chatRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({ model: "gemini-3.1-pro-preview", messages: [{ role: "user", content: "hi" }] }),
      }),
      env,
    );
    assert.equal(chatRes.status, 200);
    const chatJson = await chatRes.json();
    assert.equal(chatJson.reply, "PRO_OK");
    assert.equal(chatJson.ai_membership.daily_used.pro, 1);

    const ttsRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({ text: "你好 Lilyco", voice: "alloy" }),
      }),
      env,
    );
    assert.equal(ttsRes.status, 200);
    assert.equal(ttsRes.headers.get("Content-Type"), "audio/mpeg");

    // Member free daily image works even with 0 points and 99 prior completed jobs!
    const imgRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/image/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({ prompt: "mountain sunset", model_id: "nano-banana", aspect_ratio: "16:9" }),
      }),
      env,
    );
    assert.equal(imgRes.status, 201);
    const imgJson = await imgRes.json();
    assert.equal(imgJson.member_free, true);
    assert.equal(imgJson.job.points_cost, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("AI Member API key lifecycle + OpenAI /v1/models, /v1/chat/completions, revoke & /api/v1/ai/translate", async () => {
  const keys = [];
  const mockDb = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async all() {
              if (sql.includes("FROM ai_api_keys")) {
                return { results: keys.filter((k) => k.user_id === args[0] && k.revoked_at === 0) };
              }
              return { results: [] };
            },
            async first() {
              if (sql.includes("FROM ai_api_keys") && sql.includes("key_hash = ?1")) {
                return keys.find((k) => k.key_hash === args[0] && k.revoked_at === 0) ?? null;
              }
              return null;
            },
            async run() {
              if (sql.includes("INSERT INTO ai_api_keys")) {
                keys.push({
                  id: args[0],
                  user_id: args[1],
                  username: args[2],
                  label: args[3],
                  key_prefix: args[4],
                  key_hash: args[5],
                  revoked_at: 0,
                  last_used_at: 0,
                  req_count: 0,
                  created_at: args[6],
                });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE ai_api_keys SET revoked_at")) {
                const hit = keys.find((k) => k.id === args[1] && k.user_id === args[2] && k.revoked_at === 0);
                if (hit) {
                  hit.revoked_at = args[0];
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 0 } };
              }
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/chat/completions")) {
      return new Response(
        JSON.stringify({
          id: "chatcmpl-test",
          object: "chat.completion",
          model: "gemini-3-flash-preview",
          choices: [{ index: 0, message: { role: "assistant", content: "OPENAI_KEY_OK" }, finish_reason: "stop" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (u.includes("/translate")) {
      return new Response(
        JSON.stringify({
          ok: true,
          provider: "google-cloud-translate-v2",
          target: "zh-CN",
          chars: 5,
          translations: [{ text: "进击的巨人", detected_source: "ja" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({ ok: true, user: { id: 55, username: "keyuser", email: "k@b.c", points: 100 } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const env = {
      DB: mockDb,
      ACCOUNT_API_BASE: "https://lilyco42.top",
      IMAGE_API_BASE: "https://relay.example.com/v1",
      IMAGE_API_KEY: "relay-secret",
    };

    const createRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/ai/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer session-tok" },
        body: JSON.stringify({ label: "Cursor" }),
      }),
      env,
    );
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.key.api_key.startsWith("sk-lilyco-"));

    const modelsRes = await handleRequest(
      new Request("https://draw.lilyco42.top/v1/models", {
        headers: { Authorization: `Bearer ${created.key.api_key}` },
      }),
      env,
    );
    assert.equal(modelsRes.status, 200);

    const chatRes = await handleRequest(
      new Request("https://draw.lilyco42.top/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${created.key.api_key}` },
        body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "user", content: "hi" }] }),
      }),
      env,
    );
    assert.equal(chatRes.status, 200);
    const chatJson = await chatRes.json();
    assert.equal(chatJson.choices[0].message.content, "OPENAI_KEY_OK");

    // Revoke key -> immediate 401
    const delRes = await handleRequest(
      new Request(`https://draw.lilyco42.top/api/v1/ai/keys/${created.key.id}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer session-tok" },
      }),
      env,
    );
    assert.equal(delRes.status, 200);
    const afterRevoke = await handleRequest(
      new Request("https://draw.lilyco42.top/v1/models", {
        headers: { Authorization: `Bearer ${created.key.api_key}` },
      }),
      env,
    );
    assert.equal(afterRevoke.status, 401);

    // Moji ecosystem origin translate endpoint
    const trRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/ai/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://moji.lilyco42.top" },
        body: JSON.stringify({ texts: ["進撃の巨人"], target: "zh-CN" }),
      }),
      env,
    );
    assert.equal(trRes.status, 200);
    assert.equal(trRes.headers.get("Access-Control-Allow-Origin"), "https://moji.lilyco42.top");
    const trJson = await trRes.json();
    assert.equal(trJson.translations[0].text, "进击的巨人");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("OpenAI /v1/images/generations via API key and /api/v1/ai/vision-translate work cleanly", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const { createHash } = await import("node:crypto");
  const rawKey = "sk-lilyco-0123456789abcdef0123456789abcdef01234567";
  const keyHash = createHash("sha256").update(rawKey).digest("hex");

  const mockDb = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async all() {
              if (sql.includes("FROM ecosystem_orders")) {
                return { results: [{ sku: "ai_go_1m", tier: "go", duration_days: 30, created_at: nowSec - 60 }] };
              }
              return { results: [] };
            },
            async first() {
              if (sql.includes("FROM ai_api_keys") && args[0] === keyHash) {
                return { id: "key_1", user_id: 66, username: "apiuser", label: "SDK" };
              }
              return null;
            },
            async run() {
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/images/generations")) {
      return new Response(
        JSON.stringify({ data: [{ b64_json: "iVBORw0KGgo=", content_type: "image/png" }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (u.includes("/chat/completions")) {
      return new Response(
        JSON.stringify({
          model: "gemini-3-flash-preview",
          choices: [
            {
              message: {
                role: "assistant",
                content: JSON.stringify({
                  summary: "主角宣誓踏上旅程",
                  bubbles: [{ speaker: "主角", original: "行くぞ！", translated: "出发吧！" }],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({ ok: true, user: { id: 66, username: "apiuser", email: "a@b.c", points: 0 } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const env = {
      DB: mockDb,
      ACCOUNT_API_BASE: "https://lilyco42.top",
      IMAGE_API_BASE: "https://relay.example.com/v1",
      IMAGE_API_KEY: "relay-secret",
    };

    const imgRes = await handleRequest(
      new Request("https://draw.lilyco42.top/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${rawKey}` },
        body: JSON.stringify({ model: "nano-banana", prompt: "neon cat", size: "1024x1024" }),
      }),
      env,
    );
    assert.equal(imgRes.status, 200);
    const imgJson = await imgRes.json();
    assert.equal(imgJson.data[0].b64_json, "iVBORw0KGgo=");

    const visRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/ai/vision-translate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer session-tok",
          Origin: "https://moji.lilyco42.top",
        },
        body: JSON.stringify({ image_data_url: "data:image/png;base64,iVBORw0KGgo=", target: "zh-CN" }),
      }),
      env,
    );
    assert.equal(visRes.status, 200);
    const visJson = await visRes.json();
    assert.equal(visJson.bubbles[0].translated, "出发吧！");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /api/v1/image/reverse-prompt and dual-image character_swap generation work cleanly", async () => {
  let capturedImageBody = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/chat/completions")) {
      return new Response(
        JSON.stringify({
          model: "gemini-3-flash-preview",
          choices: [
            {
              message: {
                role: "assistant",
                content: JSON.stringify({
                  prompt_zh: "海边黄昏少女长发飘动，暖金色逆光胶片摄影",
                  prompt_en: "girl by seaside pier at sunset, golden rim light, film photography",
                  negative_prompt: "lowres, blurry, watermark",
                  recommended_model: "nano-banana",
                  aspect_ratio: "3:4",
                  reusable_style_prompt: "golden hour seaside film photography, warm rim light, soft bokeh, kodak portra",
                  style_dna: {
                    art_style: "日系胶片写实人像",
                    brushwork_medium: "35mm 胶片颗粒与柔和焦外",
                    color_palette: "暖金橙与深海蓝互补",
                    lighting: "黄昏低角度逆光发丝高光",
                    composition_camera: "三分法中景微仰拍",
                    subject_breakdown: "黑长发少女扶发托海鸥",
                  },
                  study_notes: ["逆光勾勒发丝轮廓增强立体感", "海面暖色反光与暗部礁石拉开景深"],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (u.includes("/images/generations")) {
      capturedImageBody = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({ data: [{ b64_json: "iVBORw0KGgo=", content_type: "image/png" }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({ ok: true, user: { id: 77, username: "artist", email: "a@b.c", points: 100 } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const env = {
      ACCOUNT_API_BASE: "https://lilyco42.top",
      IMAGE_API_BASE: "https://relay.example.com/v1",
      IMAGE_API_KEY: "relay-secret",
    };
    const img1 = "data:image/png;base64,iVBORw0KGgo=";
    const img2 = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

    const revRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/image/reverse-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({ image_data_url: img1, mode: "full" }),
      }),
      env,
    );
    assert.equal(revRes.status, 200);
    const revJson = await revRes.json();
    assert.equal(revJson.ok, true);
    assert.match(revJson.reusable_style_prompt, /golden hour/);
    assert.equal(revJson.style_dna.art_style, "日系胶片写实人像");
    assert.equal(revJson.study_notes.length, 2);

    const swapRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/image/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({
          prompt: "",
          model_id: "nano-banana",
          aspect_ratio: "3:4",
          reference_images: [img1, img2],
          reference_mode: "character_swap",
        }),
      }),
      env,
    );
    assert.equal(swapRes.status, 201);
    assert.equal(capturedImageBody.reference_mode, "character_swap");
    assert.equal(capturedImageBody.reference_images.length, 2);
    assert.equal(capturedImageBody.model, "gemini-nano-banana-3");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Daily expiring bonus claim + spend-before-wallet works for story turns & image generation", async () => {
  const bonusRows = new Map();
  const ledgerRows = [];
  const imageRows = [
    { id: "prev1", user_id: 88, status: "completed" },
    { id: "prev2", user_id: 88, status: "completed" },
  ];
  const db = {
    prepare(sql) {
      const exec = (args = []) => ({
        async first() {
          if (sql.includes("FROM ai_daily_bonus")) {
            return bonusRows.get(`${args[0]}:${args[1]}`) ?? null;
          }
          if (sql.includes("COUNT(*) AS cnt FROM image_jobs")) {
            return { cnt: imageRows.filter((r) => r.user_id === args[0] && r.status === "completed").length };
          }
          if (sql.includes("SUM(delta)")) {
            return { total: ledgerRows.filter((r) => r.user_id === args[0]).reduce((s, r) => s + r.delta, 0) };
          }
          return null;
        },
        async all() {
          return { results: [] };
        },
        async run() {
          if (sql.includes("INSERT OR IGNORE INTO ai_daily_bonus")) {
            const key = `${args[0]}:${args[1]}`;
            if (bonusRows.has(key)) return { meta: { changes: 0 } };
            bonusRows.set(key, { user_id: args[0], day_ymd: args[1], granted_points: args[2], spent_points: 0 });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE ai_daily_bonus") && sql.includes("spent_points = spent_points +")) {
            const key = `${args[0]}:${args[1]}`;
            const row = bonusRows.get(key);
            if (!row || row.granted_points - row.spent_points < args[2]) return { meta: { changes: 0 } };
            row.spent_points += args[2];
            return { meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO points_ledger")) {
            ledgerRows.push({ user_id: args[0], delta: args[1], reference: args[2] });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO image_jobs")) {
            imageRows.push({ id: args[0], user_id: args[1], status: "completed" });
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 1 } };
        },
      });
      return { bind: (...args) => exec(args), run: () => exec().run() };
    },
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/chat/completions")) {
      return new Response(
        JSON.stringify({
          model: "gemini-3.8-flash",
          choices: [
            {
              message: {
                content: JSON.stringify({
                  narrative: "雨滴敲打百叶窗，林汐压低声音把终端推向你。",
                  choices: ["查看签名", "关灯撤离", "追问真相"],
                  scene_prompt: "cyberpunk detective office rain midnight",
                  mood: "暗流涌动",
                  status_cue: "线索 +1",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (u.includes("/images/generations")) {
      return new Response(
        JSON.stringify({ data: [{ b64_json: "iVBORw0KGgo=", content_type: "image/png" }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({ ok: true, user: { id: 88, username: "storyfan", email: "s@b.c", points: 0 } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const env = {
      DB: db,
      ACCOUNT_API_BASE: "https://lilyco42.top",
      IMAGE_API_BASE: "https://relay.example.com/v1",
      IMAGE_API_KEY: "relay-secret",
    };

    // 1. Story catalog works publicly
    const cardsRes = await handleRequest(new Request("https://draw.lilyco42.top/api/v1/story/cards"), env);
    assert.equal(cardsRes.status, 200);
    const cardsJson = await cardsRes.json();
    assert.ok(cardsJson.cards.length >= 6);
    assert.ok(cardsJson.models.length >= 3);

    // 2. Story turn before claiming bonus with 0 wallet points returns 402 E_POINTS
    const blocked = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/story/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({ action: "推开门", model: "gemini-3.8-flash" }),
      }),
      env,
    );
    assert.equal(blocked.status, 402);
    const blockedJson = await blocked.json();
    assert.equal(blockedJson.code, "E_POINTS");
    assert.equal(blockedJson.daily_bonus.claimed, false);

    // 3. Claim daily expiring bonus (60-120 blind-box pts) idempotently
    const claim1 = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/ai/daily-bonus/claim", {
        method: "POST",
        headers: { Authorization: "Bearer tok" },
      }),
      env,
    );
    assert.equal(claim1.status, 200);
    const claim1Json = await claim1.json();
    assert.equal(claim1Json.newly_claimed, true);
    const granted = claim1Json.daily_bonus.remaining_points;
    assert.ok(granted >= 60 && granted <= 120, `expected 60..=120, got ${granted}`);

    const claim2 = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/ai/daily-bonus/claim", {
        method: "POST",
        headers: { Authorization: "Bearer tok" },
      }),
      env,
    );
    assert.equal(claim2.status, 200);
    const claim2Json = await claim2.json();
    assert.equal(claim2Json.newly_claimed, false);
    assert.equal(claim2Json.daily_bonus.remaining_points, granted);

    // 4. Story turn now spends 1 daily bonus pt and 0 wallet pts
    const turnRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/story/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({ action: "查看签名", model: "gemini-3.8-flash" }),
      }),
      env,
    );
    assert.equal(turnRes.status, 200);
    const turnJson = await turnRes.json();
    assert.equal(turnJson.bonus_used, 1);
    assert.equal(turnJson.wallet_cost, 0);
    assert.equal(turnJson.daily_bonus.remaining_points, granted - 1);
    assert.equal(turnJson.choices.length, 3);
    assert.equal(turnJson.scene_prompt, "cyberpunk detective office rain midnight");

    // 5. Image generation (nano-banana = 10 pts) spends 10 daily bonus pts and 0 wallet pts!
    const imgRes = await handleRequest(
      new Request("https://draw.lilyco42.top/api/v1/image/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
        body: JSON.stringify({ prompt: "cyberpunk detective rain", model_id: "nano-banana", aspect_ratio: "3:4" }),
      }),
      env,
    );
    assert.equal(imgRes.status, 201);
    const imgJson = await imgRes.json();
    assert.equal(imgJson.bonus_used, 10);
    assert.equal(imgJson.wallet_cost, 0);
    assert.equal(ledgerRows.length, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});
