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
