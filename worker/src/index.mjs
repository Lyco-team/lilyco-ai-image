import { extractSessionToken, handleSyncWebhook, resolveUser } from "./auth.mjs";
import { ASPECT_RATIOS, FREE_TRIAL_LIMIT, MODEL_BY_ID, MODELS, TEMPLATES } from "./catalog.mjs";
import {
  createUserApiKey,
  listUserApiKeys,
  resolveApiKeyUser,
  revokeUserApiKey,
} from "./keys.mjs";
import {
  AI_TIERS,
  buildQuotaSummary,
  incrementDailyAiUsage,
  readDailyAiUsage,
  resolveAiMembership,
} from "./membership.mjs";
import { llmsTxt, openapiDocument } from "./openapi.mjs";
import {
  chatCompletionUpstream,
  embeddingsUpstream,
  expandPromptWithAssist,
  generateImageUpstream,
  synthesizeSpeechUpstream,
  translateUpstream,
} from "./upstream.mjs";

const CHAT_MODELS = [
  {
    id: "gemini-3-flash-preview",
    name: "Gemini 3 Flash",
    tier_required: "free",
    counter: "flash_calls",
    tagline: "Google Vertex AI 极速多模态对话与代码助手",
  },
  {
    id: "gemini-3.1-pro-preview",
    name: "Gemini 3.1 Pro",
    tier_required: "go",
    counter: "pro_calls",
    tagline: "Google Vertex AI 旗舰深度推理与架构分析（AI 会员专享）",
  },
];

async function countCompletedJobs(env, userId) {
  if (!env.DB) return 0;
  try {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM image_jobs WHERE user_id = ?1 AND status = 'completed'",
    )
      .bind(userId)
      .first();
    return Math.max(0, Number(row?.cnt ?? 0));
  } catch {
    return 0;
  }
}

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

function ecosystemCorsHeaders(request, allowAny = false) {
  const origin = request.headers.get("Origin") || "";
  if (allowAny) {
    return {
      "Access-Control-Allow-Origin": origin || "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, x-api-key",
      "Access-Control-Max-Age": "86400",
    };
  }
  const allowed =
    /^https:\/\/([a-z0-9-]+\.)?lilyco42\.top$/i.test(origin) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
  if (!allowed) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    Vary: "Origin",
  };
}

function openaiError(message, status = 400, type = "invalid_request_error", code = "invalid_request", cors = {}) {
  return json({ error: { message, type, code } }, status, cors);
}

async function handleOpenAiV1(request, env, pathname) {
  const cors = ecosystemCorsHeaders(request, true);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const keyUser = await resolveApiKeyUser(request, env);
  if (!keyUser) {
    return openaiError(
      "Invalid or revoked Lilyco API key. Generate a key at https://draw.lilyco42.top/",
      401,
      "authentication_error",
      "invalid_api_key",
      cors,
    );
  }

  const ts = nowSec();
  if (pathname === "/v1/models" && request.method === "GET") {
    return json(
      {
        object: "list",
        data: [
          { id: "gemini-3-flash-preview", object: "model", created: ts, owned_by: "lilyco-vertex" },
          { id: "gemini-3.1-pro-preview", object: "model", created: ts, owned_by: "lilyco-vertex" },
          { id: "gpt-4o-mini", object: "model", created: ts, owned_by: "lilyco-vertex-alias" },
          { id: "gpt-4o", object: "model", created: ts, owned_by: "lilyco-vertex-alias" },
          { id: "gemini-embedding-001", object: "model", created: ts, owned_by: "lilyco-vertex" },
          { id: "tts-1", object: "model", created: ts, owned_by: "lilyco-cloud-tts" },
        ],
      },
      200,
      cors,
    );
  }

  const [membership, usage] = await Promise.all([
    resolveAiMembership(env, keyUser.id, ts),
    readDailyAiUsage(env, keyUser.id),
  ]);

  if (pathname === "/v1/chat/completions" && request.method === "POST") {
    const body = await readJson(request);
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    if (!messages.length || messages.length > 60) {
      return openaiError("messages must be a non-empty array", 400, "invalid_request_error", "invalid_messages", cors);
    }
    const reqModel = String(body?.model || "gemini-3-flash-preview").trim();
    const isPro = reqModel.includes("pro") || reqModel === "gpt-4o";
    const targetModel = isPro ? "gemini-3.1-pro-preview" : "gemini-3-flash-preview";
    const limit = isPro ? membership.pro_daily : membership.flash_daily;
    const used = isPro ? usage.pro_calls : usage.flash_calls;
    if (used >= limit) {
      return openaiError(
        `Daily quota reached for ${targetModel} (${used}/${limit}). Upgrade AI Membership at https://lilyco42.top/#/memberships`,
        429,
        "insufficient_quota",
        "quota_exceeded",
        cors,
      );
    }
    const stream = Boolean(body?.stream);
    const upstreamResp = await chatCompletionUpstream({
      model: targetModel,
      messages,
      stream,
      maxTokens: Math.min(8192, Math.max(256, Number(body?.max_tokens || body?.max_completion_tokens || 2048))),
      env,
    });
    await incrementDailyAiUsage(env, keyUser.id, isPro ? "pro_calls" : "flash_calls", ts);
    const headers = new Headers(cors);
    headers.set(
      "Content-Type",
      stream && upstreamResp.headers.get("Content-Type")?.includes("text/event-stream")
        ? "text/event-stream; charset=utf-8"
        : "application/json; charset=utf-8",
    );
    headers.set("Cache-Control", "no-cache, no-transform");
    return new Response(upstreamResp.body, { status: upstreamResp.status, headers });
  }

  if (pathname === "/v1/audio/speech" && request.method === "POST") {
    const body = await readJson(request);
    const input = String(body?.input || "").trim();
    if (!input || input.length > membership.tts_max_chars) {
      return openaiError(
        `input must be 1..=${membership.tts_max_chars} chars for your tier`,
        400,
        "invalid_request_error",
        "invalid_input",
        cors,
      );
    }
    if (usage.tts_calls >= membership.tts_daily) {
      return openaiError("Daily TTS quota exceeded", 429, "insufficient_quota", "quota_exceeded", cors);
    }
    const resp = await synthesizeSpeechUpstream({
      input,
      voice: String(body?.voice || "alloy"),
      speed: Number(body?.speed || 1.0),
      env,
    });
    await incrementDailyAiUsage(env, keyUser.id, "tts_calls", ts);
    return new Response(resp.body, { status: 200, headers: { "Content-Type": "audio/mpeg", ...cors } });
  }

  if (pathname === "/v1/embeddings" && request.method === "POST") {
    const body = await readJson(request);
    if (usage.flash_calls >= membership.flash_daily) {
      return openaiError("Daily API quota exceeded", 429, "insufficient_quota", "quota_exceeded", cors);
    }
    const resp = await embeddingsUpstream({ input: body?.input, env });
    await incrementDailyAiUsage(env, keyUser.id, "flash_calls", ts);
    return new Response(resp.body, {
      status: resp.status,
      headers: { "Content-Type": "application/json; charset=utf-8", ...cors },
    });
  }

  if (pathname === "/v1/translate" && request.method === "POST") {
    return handleTranslateRequest(request, env, cors);
  }

  return openaiError("Unknown /v1 endpoint", 404, "invalid_request_error", "not_found", cors);
}

async function handleTranslateRequest(request, env, corsHeaders = {}) {
  const body = await readJson(request);
  const raw = body?.texts ?? body?.q ?? body?.text;
  const texts = Array.isArray(raw)
    ? raw.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 20)
    : [String(raw || "").trim()].filter(Boolean);
  if (!texts.length) {
    return json({ ok: false, code: "E_TEXT", message: "请提供待翻译文本" }, 400, corsHeaders);
  }
  const totalChars = texts.reduce((sum, s) => sum + s.length, 0);
  if (totalChars > 3500) {
    return json({ ok: false, code: "E_LENGTH", message: "单次翻译最多 3500 字" }, 400, corsHeaders);
  }
  const target = String(body?.target || "zh-CN").trim();
  const source = String(body?.source || "").trim();

  // Edge cache repeated translations (e.g., popular Moji manga titles & synopses) for 24h -> 0 GCP chars!
  let cacheKeyReq = null;
  const edgeCache = typeof caches !== "undefined" && caches?.default ? caches.default : null;
  if (edgeCache) {
    const keyBuf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify({ target, source, texts })),
    );
    const keyHex = [...new Uint8Array(keyBuf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    cacheKeyReq = new Request(`https://translate-cache.lilyco42.internal/${keyHex}`);
    const hit = await edgeCache.match(cacheKeyReq);
    if (hit) {
      const hitData = await hit.json();
      return json({ ...hitData, cached: true }, 200, corsHeaders);
    }
  }

  const out = await translateUpstream({ texts, target, source, env });
  const result = {
    ok: true,
    provider: out.provider || "google-cloud-translate-v2",
    target: out.target || target,
    chars: out.chars || totalChars,
    translations: out.translations || [],
    cached: false,
  };
  if (edgeCache && cacheKeyReq) {
    await edgeCache
      .put(
        cacheKeyReq,
        new Response(JSON.stringify(result), {
          headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
        }),
      )
      .catch(() => {});
  }
  return json(result, 200, corsHeaders);
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function newJobId() {
  return `img_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

function accountFetch(env, path, init) {
  const base = String(env.ACCOUNT_API_BASE || "https://lilyco42.top").replace(/\/+$/, "");
  const req = new Request(`${base}${path}`, init);
  if (env.ACCOUNT && typeof env.ACCOUNT.fetch === "function") {
    return env.ACCOUNT.fetch(req);
  }
  return fetch(req);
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

async function handleAiChat(request, env) {
  const user = await resolveUser(request, env);
  if (!user) {
    return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录 Lilyco 账号后再使用 AI 对话" }, 401);
  }
  const body = await readJson(request);
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  if (!messages.length || messages.length > 40) {
    return json({ ok: false, code: "E_MESSAGES", message: "请提供 1–40 条对话消息" }, 400);
  }
  const reqModel = String(body?.model || "gemini-3-flash-preview").trim();
  const isPro = reqModel.includes("pro");
  const targetModel = isPro ? "gemini-3.1-pro-preview" : "gemini-3-flash-preview";

  const ts = nowSec();
  const membership = await resolveAiMembership(env, user.id, ts);
  const usage = await readDailyAiUsage(env, user.id);
  const limit = isPro ? membership.pro_daily : membership.flash_daily;
  const used = isPro ? usage.pro_calls : usage.flash_calls;

  if (used >= limit) {
    const tip = isPro && membership.rank === 0
      ? "Gemini 3.1 Pro 为 AI 会员专享，前往商城开通 AI Go / Pro 即可解锁每日 Pro 推理额度"
      : `今日 ${isPro ? "Gemini 3.1 Pro" : "Gemini 3 Flash"} 额度已用完（${used}/${limit}），升级 AI 会员可获最高 1000 次/日额度`;
    return json(
      {
        ok: false,
        code: "E_QUOTA",
        message: tip,
        upgrade_url: "https://lilyco42.top/#/memberships",
        ai_membership: buildQuotaSummary(membership, usage),
      },
      402,
    );
  }

  const stream = Boolean(body?.stream);
  const upstreamResp = await chatCompletionUpstream({
    model: targetModel,
    messages,
    stream,
    maxTokens: Math.min(4096, Math.max(256, Number(body?.max_tokens || 2048))),
    env,
  });

  await incrementDailyAiUsage(env, user.id, isPro ? "pro_calls" : "flash_calls", ts);

  if (stream && upstreamResp.headers.get("Content-Type")?.includes("text/event-stream")) {
    return new Response(upstreamResp.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const data = await upstreamResp.json();
  const nextUsage = {
    ...usage,
    flash_calls: usage.flash_calls + (isPro ? 0 : 1),
    pro_calls: usage.pro_calls + (isPro ? 1 : 0),
  };
  return json({
    ok: true,
    model: data?.model || targetModel,
    reply: data?.choices?.[0]?.message?.content || "",
    usage: data?.usage || null,
    ai_membership: buildQuotaSummary(membership, nextUsage),
  });
}

async function handleAiTts(request, env) {
  const user = await resolveUser(request, env);
  if (!user) {
    return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录 Lilyco 账号后再使用 AI 语音合成" }, 401);
  }
  const body = await readJson(request);
  const text = String(body?.text ?? body?.input ?? "").trim();
  if (!text) {
    return json({ ok: false, code: "E_TEXT", message: "请输入要合成语音的文本" }, 400);
  }
  const ts = nowSec();
  const membership = await resolveAiMembership(env, user.id, ts);
  const usage = await readDailyAiUsage(env, user.id);

  if (text.length > membership.tts_max_chars) {
    return json(
      {
        ok: false,
        code: "E_TEXT_LIMIT",
        message: `当前档位单次最多合成 ${membership.tts_max_chars} 字（AI 会员支持最高 2000 字）`,
        upgrade_url: "https://lilyco42.top/#/memberships",
      },
      400,
    );
  }
  if (usage.tts_calls >= membership.tts_daily) {
    return json(
      {
        ok: false,
        code: "E_QUOTA",
        message: `今日 AI 语音合成额度已用完（${usage.tts_calls}/${membership.tts_daily}），开通 AI 会员可享最高 500 次/日免费 WaveNet 语音`,
        upgrade_url: "https://lilyco42.top/#/memberships",
      },
      402,
    );
  }

  const voice = String(body?.voice || "alloy").trim();
  const speed = Number(body?.speed || 1.0);
  const resp = await synthesizeSpeechUpstream({ input: text, voice, speed, env });
  await incrementDailyAiUsage(env, user.id, "tts_calls", ts);

  return new Response(resp.body, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function handleGenerate(request, env) {
  const user = await resolveUser(request, env);
  if (!user) {
    return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录 Lilyco 账号后再生成图片" }, 401);
  }

  const body = await readJson(request);
  const prompt = String(body?.prompt ?? "").trim();
  const negativePrompt = String(body?.negative_prompt ?? "").trim().slice(0, 600);
  const referenceImage = String(body?.reference_image ?? "").trim();
  const modelId = String(body?.model_id ?? "nano-banana").trim();
  const aspectKey = String(body?.aspect_ratio ?? "1:1").trim();
  const idempotencyKey = String(body?.idempotency_key ?? "").trim().slice(0, 64);

  if (!prompt || prompt.length > 2000) {
    return json({ ok: false, code: "E_PROMPT", message: "提示词不能为空且不能超过 2000 字符" }, 400);
  }
  if (referenceImage && (!referenceImage.startsWith("data:image/") || referenceImage.length > 6 * 1024 * 1024)) {
    return json({ ok: false, code: "E_REF_IMAGE", message: "参考图须为 4MB 以内的 PNG/JPEG/WebP 图片" }, 400);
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

  const ts = nowSec();
  const [completedCount, membership, usage] = await Promise.all([
    countCompletedJobs(env, user.id),
    resolveAiMembership(env, user.id, ts),
    readDailyAiUsage(env, user.id),
  ]);
  const hasLiveBackend = Boolean(env.IMAGE_API_KEY || env.AI);
  const memberFreeAvailable = hasLiveBackend && membership.image_free_daily > usage.image_free_calls;
  const isFreeTrial = Boolean(!memberFreeAvailable && env.DB && hasLiveBackend && completedCount < FREE_TRIAL_LIMIT);
  const discountedCost = Math.max(1, Math.round(model.points_cost * membership.image_discount));
  const effectivePointsCost = memberFreeAvailable || isFreeTrial ? 0 : discountedCost;

  if (hasLiveBackend && env.DB && effectivePointsCost > 0 && user.points < effectivePointsCost) {
    return json(
      {
        ok: false,
        code: "E_POINTS",
        message: `积分不足（需要 ${effectivePointsCost} 积分，当前 ${user.points} 积分），可前往充值积分或开通 AI 会员享每日免费生图与最高 5 折积分`,
      },
      402,
    );
  }

  const result = await generateImageUpstream({
    model,
    prompt,
    negativePrompt,
    referenceImage,
    aspect: { key: aspectKey, ...aspectCfg },
    env,
  });

  const jobId = newJobId();
  let imageUrl = result.image_url || "";
  let r2Key = "";

  if (result.b64_json) {
    const contentType = result.content_type || "image/png";
    const ext = contentType === "image/jpeg" ? "jpg" : "png";
    if (env.IMAGES) {
      r2Key = `jobs/${user.id}/${jobId}.${ext}`;
      await env.IMAGES.put(r2Key, decodeBase64(result.b64_json), {
        httpMetadata: { contentType },
      });
      imageUrl = `/api/v1/image/file/${encodeURIComponent(r2Key)}`;
    } else {
      imageUrl = `data:${contentType};base64,${result.b64_json}`;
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
    points_cost: result.mode === "live" ? effectivePointsCost : 0,
    status: "completed",
    mode: result.mode,
    image_url: imageUrl,
    r2_key: r2Key,
    is_public: 0,
    created_at: createdAt,
  };

  if (env.DB) {
    const stmts = [
      env.DB.prepare(
        `INSERT INTO image_jobs
         (id, user_id, username, idempotency_key, model_id, prompt, negative_prompt, aspect_ratio,
          points_cost, status, mode, image_url, r2_key, is_public, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`,
      ).bind(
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
      ),
    ];
    if (job.points_cost > 0) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO points_ledger(user_id, delta, kind, reference, reason, created_at)
           VALUES (?1, ?2, 'ai_image', ?3, ?4, ?5)`,
        ).bind(user.id, -job.points_cost, `ai_image:${job.id}`, `AI 绘图 · ${model.name}`, createdAt),
      );
    }
    for (const stmt of stmts) await stmt.run();
    if (memberFreeAvailable && result.mode === "live") {
      await incrementDailyAiUsage(env, user.id, "image_free_calls", createdAt);
    }
  }

  return json(
    {
      ok: true,
      job,
      free_trial: isFreeTrial,
      member_free: memberFreeAvailable,
      free_trials_remaining: Math.max(0, FREE_TRIAL_LIMIT - (completedCount + 1)),
    },
    201,
  );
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

async function handleMe(request, env) {
  const user = await resolveUser(request, env);
  if (!user) {
    return json({ ok: false, user: null, points: 0, free_trials_remaining: FREE_TRIAL_LIMIT }, 401);
  }
  const ts = nowSec();
  const [completedCount, membership, usage] = await Promise.all([
    countCompletedJobs(env, user.id),
    resolveAiMembership(env, user.id, ts),
    readDailyAiUsage(env, user.id),
  ]);
  return json({
    ok: true,
    user: { id: user.id, username: user.username, email: user.email },
    points: user.points,
    free_trial_limit: FREE_TRIAL_LIMIT,
    free_trials_remaining: Math.max(0, FREE_TRIAL_LIMIT - completedCount),
    ai_membership: buildQuotaSummary(membership, usage),
  });
}

export async function handleRequest(request, env = {}) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname.startsWith("/v1/")) {
    try {
      return await handleOpenAiV1(request, env, pathname);
    } catch (err) {
      return openaiError(
        err instanceof Error ? err.message : "upstream error",
        502,
        "api_error",
        "upstream_error",
        ecosystemCorsHeaders(request, true),
      );
    }
  }

  if (pathname === "/api/v1/ai/translate") {
    const cors = ecosystemCorsHeaders(request, false);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method === "POST") {
      const origin = request.headers.get("Origin") || "";
      const isEcoOrigin = /^https:\/\/([a-z0-9-]+\.)?lilyco42\.top$/i.test(origin);
      const user = isEcoOrigin ? null : await resolveUser(request, env);
      if (!isEcoOrigin && !user) {
        return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录 Lilyco 账号或从 Moji/主站调用翻译" }, 401, cors);
      }
      try {
        return await handleTranslateRequest(request, env, cors);
      } catch (err) {
        return json(
          { ok: false, code: "E_UPSTREAM", message: err instanceof Error ? err.message : "翻译服务暂不可用" },
          502,
          cors,
        );
      }
    }
  }

  if (pathname === "/api/v1/ai/keys" && request.method === "GET") {
    const user = await resolveUser(request, env);
    if (!user) return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录" }, 401);
    const keys = await listUserApiKeys(env, user.id);
    return json({ ok: true, base_url: `${url.origin}/v1`, keys });
  }

  if (pathname === "/api/v1/ai/keys" && request.method === "POST") {
    const user = await resolveUser(request, env);
    if (!user) return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录" }, 401);
    const body = await readJson(request);
    try {
      const created = await createUserApiKey(env, user, body?.label);
      return json({ ok: true, base_url: `${url.origin}/v1`, key: created }, 201);
    } catch (err) {
      return json({ ok: false, code: "E_KEY_LIMIT", message: err instanceof Error ? err.message : "创建失败" }, 400);
    }
  }

  const keyDelMatch = pathname.match(/^\/api\/v1\/ai\/keys\/(key_[a-f0-9]+)$/);
  if (keyDelMatch && request.method === "DELETE") {
    const user = await resolveUser(request, env);
    if (!user) return json({ ok: false, code: "E_UNAUTHORIZED", message: "请先登录" }, 401);
    const revoked = await revokeUserApiKey(env, user.id, keyDelMatch[1]);
    return json({ ok: true, revoked });
  }

  if (pathname === "/auth/sso/sync" && request.method === "POST") {
    return handleSyncWebhook(request, env);
  }

  if (pathname === "/openapi.json" && request.method === "GET") {
    return json(openapiDocument(url.origin), 200, { "Cache-Control": "public, max-age=300" });
  }

  if (pathname === "/llms.txt" && request.method === "GET") {
    return new Response(llmsTxt(url.origin), {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (pathname === "/api/v1/health" && request.method === "GET") {
    return json({
      ok: true,
      service: "lilyco-ai-image",
      upstream_configured: Boolean(env.IMAGE_API_KEY),
      workers_ai_configured: Boolean(env.AI),
      llm_assist_configured: Boolean(env.LLM_API_KEY || env.IMAGE_API_KEY || env.AI),
      chat_models: CHAT_MODELS.map((m) => m.id),
      tts_enabled: Boolean(env.IMAGE_API_KEY),
      img2img_enabled: Boolean(env.IMAGE_API_KEY),
      models_count: MODELS.length,
    });
  }

  if ((pathname === "/api/v1/image/me" || pathname === "/api/v1/ai/me") && request.method === "GET") {
    return handleMe(request, env);
  }

  if (pathname === "/api/v1/ai/models" && request.method === "GET") {
    return json({
      ok: true,
      chat_models: CHAT_MODELS,
      image_models: MODELS,
      tiers: AI_TIERS,
      tts_voices: [
        { id: "alloy", label: "中文女声 · 温柔自然 (WaveNet-A)" },
        { id: "nova", label: "中文女声 · 知性播报 (WaveNet-D)" },
        { id: "onyx", label: "中文男声 · 沉稳磁性 (WaveNet-B)" },
        { id: "echo", label: "中文男声 · 清晰朗读 (WaveNet-C)" },
        { id: "shimmer", label: "English Female (WaveNet-F)" },
      ],
    });
  }

  if (pathname === "/api/v1/ai/chat" && request.method === "POST") {
    try {
      return await handleAiChat(request, env);
    } catch (err) {
      return json(
        { ok: false, code: "E_UPSTREAM", message: err instanceof Error ? err.message : "AI 对话失败，请稍后重试" },
        502,
      );
    }
  }

  if (pathname === "/api/v1/ai/tts" && request.method === "POST") {
    try {
      return await handleAiTts(request, env);
    } catch (err) {
      return json(
        { ok: false, code: "E_UPSTREAM", message: err instanceof Error ? err.message : "语音合成失败，请稍后重试" },
        502,
      );
    }
  }

  if (pathname === "/api/v1/image/auth/login" && request.method === "POST") {
    const body = await readJson(request);
    const resp = await accountFetch(env, "/api/v1/auth/password/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ account: body?.account ?? "", password: body?.password ?? "" }),
    });
    const text = await resp.text();
    const outHeaders = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
    });
    const cookies =
      typeof resp.headers.getSetCookie === "function"
        ? resp.headers.getSetCookie()
        : resp.headers.get("Set-Cookie")
          ? [resp.headers.get("Set-Cookie")]
          : [];
    for (const c of cookies) outHeaders.append("Set-Cookie", c);
    return new Response(text, { status: resp.status, headers: outHeaders });
  }

  if (pathname === "/api/v1/image/auth/logout" && request.method === "POST") {
    const tok = extractSessionToken(request);
    if (tok) {
      await accountFetch(env, "/api/v1/account/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${tok}` },
      }).catch(() => {});
    }
    const outHeaders = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    outHeaders.append("Set-Cookie", "lilyco_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
    outHeaders.append(
      "Set-Cookie",
      "lilyco_session=; Domain=.lilyco42.top; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
    );
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: outHeaders });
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
