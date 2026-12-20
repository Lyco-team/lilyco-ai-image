import { resolveUser } from "./auth.mjs";
import { ASPECT_RATIOS, MODEL_BY_ID, MODELS, TEMPLATES } from "./catalog.mjs";
import { expandPromptWithAssist, generateImageUpstream } from "./upstream.mjs";

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function newJobId() {
  return `img_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function decodeBase64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function handleGenerate(request, env) {
  const user = await resolveUser(request, env);
  if (!user) {
    return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录 Lilyco 账号后再生成图片" }, 401);
  }

  const body = await readJson(request);
  const prompt = String(body?.prompt ?? "").trim();
  const negativePrompt = String(body?.negative_prompt ?? "").trim().slice(0, 600);
  const modelId = String(body?.model_id ?? "nano-banana").trim();
  const aspectKey = String(body?.aspect_ratio ?? "1:1").trim();
  const idempotencyKey = String(body?.idempotency_key ?? "").trim().slice(0, 64);

  if (!prompt || prompt.length > 2000) {
    return json({ ok: false, code: "E_PROMPT", message: "提示词不能为空且不能超过 2000 字符" }, 400);
  }
  const model = MODEL_BY_ID.get(modelId);
  if (!model) {
    return json({ ok: false, code: "E_MODEL", message: "未知模型 ID" }, 400);
  }
  const aspectCfg = ASPECT_RATIOS[aspectKey];
  if (!aspectCfg) {
    return json({ ok: false, code: "E_ASPECT", message: "不支持的画面比例" }, 400);
  }

  if (env.DB && idempotencyKey) {
    const existing = await env.DB.prepare(
      "SELECT * FROM image_jobs WHERE user_id = ?1 AND idempotency_key = ?2 LIMIT 1",
    )
      .bind(user.id, idempotencyKey)
      .first();
    if (existing) {
      return json({ ok: true, idempotent: true, job: existing });
    }
  }

  const result = await generateImageUpstream({
    model,
    prompt,
    aspect: { key: aspectKey, ...aspectCfg },
    env,
  });

  const jobId = newJobId();
  let imageUrl = result.image_url || "";
  let r2Key = "";

  if (result.b64_json) {
    if (env.IMAGES) {
      r2Key = `jobs/${user.id}/${jobId}.png`;
      await env.IMAGES.put(r2Key, decodeBase64(result.b64_json), {
        httpMetadata: { contentType: "image/png" },
      });
      imageUrl = `/api/v1/image/file/${encodeURIComponent(r2Key)}`;
    } else {
      imageUrl = `data:image/png;base64,${result.b64_json}`;
    }
  }

  const createdAt = nowSec();
  const job = {
    id: jobId,
    user_id: user.id,
    username: user.username,
    idempotency_key: idempotencyKey,
    model_id: model.id,
    prompt,
    negative_prompt: negativePrompt,
    aspect_ratio: aspectKey,
    points_cost: result.mode === "live" ? model.points_cost : 0,
    status: "completed",
    mode: result.mode,
    image_url: imageUrl,
    r2_key: r2Key,
    is_public: 0,
    created_at: createdAt,
  };

  if (env.DB) {
    await env.DB.prepare(
      `INSERT INTO image_jobs
       (id, user_id, username, idempotency_key, model_id, prompt, negative_prompt, aspect_ratio,
        points_cost, status, mode, image_url, r2_key, is_public, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`,
    )
      .bind(
        job.id,
        job.user_id,
        job.username,
        job.idempotency_key,
        job.model_id,
        job.prompt,
        job.negative_prompt,
        job.aspect_ratio,
        job.points_cost,
        job.status,
        job.mode,
        job.image_url,
        job.r2_key,
        job.is_public,
        job.created_at,
      )
      .run();
  }

  return json({ ok: true, job }, 201);
}

async function handleListJobs(request, env) {
  const user = await resolveUser(request, env);
  if (!user) return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录" }, 401);
  if (!env.DB) return json({ ok: true, jobs: [] });
  const { results } = await env.DB.prepare(
    "SELECT * FROM image_jobs WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 60",
  )
    .bind(user.id)
    .all();
  return json({ ok: true, jobs: results ?? [] });
}

async function handleDeleteJob(request, env, jobId) {
  const user = await resolveUser(request, env);
  if (!user) return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录" }, 401);
  if (!env.DB) return json({ ok: true, deleted: 0 });
  const existing = await env.DB.prepare(
    "SELECT id, r2_key FROM image_jobs WHERE id = ?1 AND user_id = ?2 LIMIT 1",
  )
    .bind(jobId, user.id)
    .first();
  if (!existing) return json({ ok: false, code: "E_NOT_FOUND", message: "作品不存在" }, 404);
  if (existing.r2_key && env.IMAGES) {
    await env.IMAGES.delete(existing.r2_key).catch(() => {});
  }
  await env.DB.prepare("DELETE FROM image_jobs WHERE id = ?1 AND user_id = ?2")
    .bind(jobId, user.id)
    .run();
  return json({ ok: true, deleted: 1 });
}

async function handleFile(env, encodedKey) {
  if (!env.IMAGES) return json({ ok: false, message: "R2 not bound" }, 404);
  const key = decodeURIComponent(encodedKey);
  if (!key.startsWith("jobs/") || key.includes("..")) {
    return json({ ok: false, message: "invalid key" }, 400);
  }
  const obj = await env.IMAGES.get(key);
  if (!obj) return json({ ok: false, message: "not found" }, 404);
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType || "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

export async function handleRequest(request, env = {}) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === "/api/v1/health" && request.method === "GET") {
    return json({
      ok: true,
      service: "lilyco-ai-image",
      upstream_configured: Boolean(env.IMAGE_API_KEY),
      llm_assist_configured: Boolean(env.LLM_API_KEY),
      models_count: MODELS.length,
    });
  }

  if (pathname === "/api/v1/image/models" && request.method === "GET") {
    return json({
      ok: true,
      models: MODELS,
      aspect_ratios: ASPECT_RATIOS,
      templates: TEMPLATES,
    });
  }

  if (pathname === "/api/v1/image/assist" && request.method === "POST") {
    const body = await readJson(request);
    const idea = String(body?.idea ?? "").trim();
    if (!idea || idea.length > 1000) {
      return json({ ok: false, code: "E_IDEA", message: "请用一句话描述你想画的内容（不超过 1000 字）" }, 400);
    }
    const result = await expandPromptWithAssist(idea, body?.style_hint, env);
    return json({ ok: true, ...result });
  }

  if (pathname === "/api/v1/image/generate" && request.method === "POST") {
    try {
      return await handleGenerate(request, env);
    } catch (err) {
      return json(
        { ok: false, code: "E_UPSTREAM", message: err instanceof Error ? err.message : "生成失败，请稍后重试" },
        502,
      );
    }
  }

  if (pathname === "/api/v1/image/jobs" && request.method === "GET") {
    return handleListJobs(request, env);
  }

  const deleteMatch = pathname.match(/^\/api\/v1\/image\/jobs\/([A-Za-z0-9_-]+)$/);
  if (deleteMatch && request.method === "DELETE") {
    return handleDeleteJob(request, env, deleteMatch[1]);
  }

  const fileMatch = pathname.match(/^\/api\/v1\/image\/file\/(.+)$/);
  if (fileMatch && request.method === "GET") {
    return handleFile(env, fileMatch[1]);
  }

  if (env.ASSETS) {
    return env.ASSETS.fetch(request);
  }

  return json({ ok: false, code: "E_NOT_FOUND", message: "not found" }, 404);
}

export default {
  fetch: handleRequest,
};
