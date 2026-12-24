// Upstream Vertex AI (Gemini 3 Flash/Pro, Gemini 2.5 Flash Image, Cloud TTS) & Cloudflare Workers AI adapters.

const STYLE_KEYWORDS = [
  { match: /二次元|动漫|番剧|立绘|萌|少女|少年/, model: "anima-local", tags: "anime key visual, cel shading, crisp lineart, expressive eyes" },
  { match: /赛博|霓虹|科幻|机甲|未来/, model: "nano-banana", tags: "cyberpunk neon glow, volumetric fog, wet reflections, cinematic lighting" },
  { match: /写实|照片|摄影|电影|人像|产品|棚拍/, model: "flux-pro", tags: "photorealistic, 85mm lens, natural rim lighting, film grain, ultra detailed" },
  { match: /海报|文字|封面|标题|Logo|排版/, model: "gpt-image-1", tags: "clean editorial typography, balanced grid layout, gallery print quality" },
  { match: /水彩|绘本|治愈|油画|国风|水墨/, model: "seedream-5-flash", tags: "painterly brushwork, rich atmospheric light, textured art paper" },
];

export function resolveVertexRelayConfig(env) {
  const apiKey = String(env?.LLM_API_KEY || env?.IMAGE_API_KEY || "").trim();
  const base = String(env?.LLM_API_BASE || env?.IMAGE_API_BASE || "").trim().replace(/\/+$/, "");
  return { apiKey, base };
}

export async function expandPromptWithAssist(idea, styleHint, env) {
  const trimmed = String(idea || "").trim();
  const hint = String(styleHint || "").trim();
  const combined = `${trimmed} ${hint}`.trim();

  const { apiKey, base } = resolveVertexRelayConfig(env);
  if (apiKey && base) {
    try {
      const resp = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.LLM_MODEL || "gemini-3-flash-preview",
          response_format: { type: "json_object" },
          max_tokens: 600,
          messages: [
            {
              role: "system",
              content:
                'You are an AI image prompt director. Return strict JSON: {"prompt":"detailed English prompt","negative_prompt":"...","recommended_model":"nano-banana|seedream-5-flash|flux-pro|gpt-image-1|anima-local","aspect_ratio":"1:1|3:4|4:3|16:9|9:16","summary":"short Chinese explanation"}',
            },
            { role: "user", content: combined },
          ],
        }),
        signal: AbortSignal.timeout(18000),
      });
      if (resp.ok) {
        const data = await resp.json();
        const raw = data?.choices?.[0]?.message?.content;
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed?.prompt) {
          return {
            prompt: String(parsed.prompt).slice(0, 1800),
            negative_prompt: String(parsed.negative_prompt || "lowres, blurry, watermark, extra fingers").slice(0, 400),
            recommended_model: String(parsed.recommended_model || "nano-banana"),
            aspect_ratio: String(parsed.aspect_ratio || "3:4"),
            summary: String(parsed.summary || "已通过 Google Gemini 3 Flash 优化画面构图与光影参数"),
            source: "gemini-3-flash",
          };
        }
      }
    } catch {
      /* fall through to Workers AI / deterministic enhancer */
    }
  }

  if (env.AI && typeof env.AI.run === "function") {
    try {
      const aiRes = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
        messages: [
          {
            role: "system",
            content:
              'You are an AI image prompt director. Reply with raw JSON only: {"prompt":"detailed English prompt","negative_prompt":"...","recommended_model":"nano-banana|seedream-5-flash|flux-pro|gpt-image-1|anima-local","aspect_ratio":"1:1|3:4|4:3|16:9|9:16","summary":"short Chinese explanation"}',
          },
          { role: "user", content: combined },
        ],
        max_tokens: 400,
      });
      const raw = String(aiRes?.response ?? "").trim();
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
      if (parsed?.prompt) {
        return {
          prompt: String(parsed.prompt).slice(0, 1800),
          negative_prompt: String(parsed.negative_prompt || "lowres, blurry, watermark, extra fingers").slice(0, 400),
          recommended_model: String(parsed.recommended_model || "nano-banana"),
          aspect_ratio: String(parsed.aspect_ratio || "3:4"),
          summary: String(parsed.summary || "已通过 Workers AI 优化提示词与参数"),
          source: "workers-ai",
        };
      }
    } catch {
      /* fall through to deterministic enhancer */
    }
  }

  let matched = STYLE_KEYWORDS.find((s) => s.match.test(combined));
  if (!matched) matched = STYLE_KEYWORDS[1];
  const aspect = /壁纸|横屏|风景|宽屏/.test(combined)
    ? "16:9"
    : /手机|竖屏|壁纸/.test(combined)
      ? "9:16"
      : /头像|图标|方图/.test(combined)
        ? "1:1"
        : "3:4";

  return {
    prompt: `${trimmed}${hint ? `, ${hint}` : ""}, ${matched.tags}, masterpiece, high detail, balanced composition`,
    negative_prompt: "lowres, blurry, distorted anatomy, extra fingers, watermark, signature, artifacts",
    recommended_model: matched.model,
    aspect_ratio: aspect,
    summary: `已匹配「${matched.model}」与 ${aspect} 构图，自动补全光影、质感与负向排除词。`,
    source: "builtin",
  };
}

export async function chatCompletionUpstream({ model, messages, stream = false, maxTokens = 2048, env }) {
  const { apiKey, base } = resolveVertexRelayConfig(env);
  if (apiKey && base) {
    const resp = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model, messages, stream, max_tokens: maxTokens }),
      signal: AbortSignal.timeout(85_000),
    });
    if (resp.ok) return resp;
    const errText = await resp.text().catch(() => "");
    throw new Error(`Vertex AI 对话返回 HTTP ${resp.status}${errText ? `: ${errText.slice(0, 140)}` : ""}`);
  }

  if (env.AI && typeof env.AI.run === "function") {
    const aiRes = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
      messages,
      max_tokens: Math.min(1024, maxTokens),
    });
    const content = String(aiRes?.response ?? "");
    return new Response(
      JSON.stringify({
        id: `chatcmpl-cf-${crypto.randomUUID().slice(0, 12)}`,
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: "workers-ai-fallback",
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
      }),
      { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } },
    );
  }

  throw new Error("AI 对话上游尚未配置");
}

export async function synthesizeSpeechUpstream({ input, voice = "alloy", speed = 1.0, env }) {
  const { apiKey, base } = resolveVertexRelayConfig(env);
  if (!apiKey || !base) {
    throw new Error("Cloud TTS 语音网关尚未配置");
  }
  const resp = await fetch(`${base}/audio/speech`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ input, voice, speed }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`Cloud TTS 返回 HTTP ${resp.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
  }
  return resp;
}

export async function embeddingsUpstream({ input, env }) {
  const { apiKey, base } = resolveVertexRelayConfig(env);
  if (!apiKey || !base) {
    throw new Error("Vertex Embeddings 网关尚未配置");
  }
  const resp = await fetch(`${base}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ input }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`Vertex Embeddings 返回 HTTP ${resp.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
  }
  return resp;
}

export async function translateUpstream({ texts, target = "zh-CN", source = "", env }) {
  const { apiKey, base } = resolveVertexRelayConfig(env);
  if (!apiKey || !base) {
    throw new Error("Cloud Translate 网关尚未配置");
  }
  const payload = { q: texts, target };
  if (source) payload.source = source;
  const resp = await fetch(`${base}/translate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`Cloud Translate 返回 HTTP ${resp.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
  }
  return resp.json();
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildPreviewDataUrl({ modelName, prompt, aspectRatio, width, height }) {
  const w = Math.min(960, width);
  const h = Math.round((w * height) / width);
  const snippet = escapeXml(prompt.slice(0, 90) + (prompt.length > 90 ? "…" : ""));
  const title = escapeXml(modelName);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="50%" stop-color="#1e1b4b"/>
      <stop offset="100%" stop-color="#064e3b"/>
    </linearGradient>
    <radialGradient id="glow" cx="35%" cy="30%" r="60%">
      <stop offset="0%" stop-color="#34d399" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#34d399" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <rect width="100%" height="100%" fill="url(#glow)"/>
  <rect x="28" y="28" width="${w - 56}" height="${h - 56}" rx="20" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.5"/>
  <text x="52" y="84" fill="#34d399" font-family="ui-monospace, monospace" font-size="16" font-weight="600">LILYCO AI IMAGE · PREVIEW MODE (${escapeXml(aspectRatio)})</text>
  <text x="52" y="132" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="30" font-weight="700">${title}</text>
  <foreignObject x="52" y="160" width="${w - 104}" height="${Math.max(120, h - 220)}">
    <div xmlns="http://www.w3.org/1999/xhtml" style="color:#cbd5e1;font-family:system-ui,sans-serif;font-size:18px;line-height:1.6;">
      ${snippet}
    </div>
  </foreignObject>
  <text x="52" y="${h - 52}" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="13">Bind IMAGE_API_KEY secret in Wrangler to switch to live upstream rendering.</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function bytesToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

const WORKERS_AI_MODEL_MAP = {
  "nano-banana": "@cf/black-forest-labs/flux-1-schnell",
  "seedream-5-flash": "@cf/black-forest-labs/flux-1-schnell",
  "flux-pro": "@cf/black-forest-labs/flux-1-schnell",
  "gpt-image-1": "@cf/black-forest-labs/flux-1-schnell",
  "anima-local": "@cf/bytedance/stable-diffusion-xl-lightning",
};

async function runWorkersAiFallback(model, prompt, aspect, env) {
  const cfModel = WORKERS_AI_MODEL_MAP[model.id] || "@cf/black-forest-labs/flux-1-schnell";
  const input = cfModel.includes("flux-1-schnell")
    ? { prompt, steps: 4 }
    : { prompt, width: Math.min(1024, aspect.width), height: Math.min(1024, aspect.height) };
  const out = await env.AI.run(cfModel, input);
  if (out && typeof out === "object" && typeof out.image === "string" && out.image.length > 0) {
    return { mode: "live", b64_json: out.image, content_type: "image/jpeg" };
  }
  if (out instanceof ReadableStream) {
    const buf = new Uint8Array(await new Response(out).arrayBuffer());
    return { mode: "live", b64_json: bytesToBase64(buf), content_type: "image/png" };
  }
  if (out instanceof Uint8Array || out instanceof ArrayBuffer) {
    const bytes = out instanceof Uint8Array ? out : new Uint8Array(out);
    return { mode: "live", b64_json: bytesToBase64(bytes), content_type: "image/png" };
  }
  throw new Error("Cloudflare Workers AI 未返回有效图像数据");
}

export async function reversePromptFromImage({ imageDataUrl, mode = "full", env }) {
  const { apiKey, base } = resolveVertexRelayConfig(env);
  const focusNote =
    mode === "style"
      ? "Prioritize dissecting the visual art style, brushwork, rendering medium, color grading, and lighting into a reusable style-only prompt with the original character removed."
      : mode === "swap"
        ? "Identify the exact art style, scene, pose, and lighting to preserve, plus clearly describe the replaceable subject slot so the user can swap characters seamlessly."
        : "Provide both a faithful full recreation prompt (Chinese and English) and a deep art-study breakdown with a reusable style-only prompt.";

  if (apiKey && base) {
    const resp = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.LLM_MODEL || "gemini-3-flash-preview",
        response_format: { type: "json_object" },
        max_tokens: 1800,
        messages: [
          {
            role: "system",
            content:
              'You are a master art director and AI prompt reverse-engineer. Analyze the uploaded artwork/photo carefully and return STRICT JSON only with keys: {"prompt_zh":"完整精准的中文画面描述提示词（含主体、动作、服饰、场景、光影、画风、镜头）","prompt_en":"detailed faithful English prompt ready for image generation","negative_prompt":"tailored negative prompt","recommended_model":"nano-banana|seedream-5-flash|flux-pro|gpt-image-1|anima-local","aspect_ratio":"1:1|3:4|4:3|16:9|9:16","reusable_style_prompt":"ONLY the art style, medium, brushwork, lighting, color palette, and rendering texture with the original character/subject removed, so it can be applied to any new character","style_dna":{"art_style":"画风类型（如日系厚涂/新海诚光影/胶片写实等）","brushwork_medium":"笔触与媒介质感","color_palette":"主色调与配色规律","lighting":"布光方向、对比度与氛围","composition_camera":"构图法则、景别与机位焦段","subject_breakdown":"原图人物/主体特征与姿态拆解"},"study_notes":["原画学习要点1","原画学习要点2","原画学习要点3"]}. Write style_dna values and study_notes in concise, insightful Chinese.',
          },
          {
            role: "user",
            content: [
              { type: "text", text: `${focusNote}\nOutput strict JSON only.` },
              { type: "image_url", image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(35_000),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`反推提示词上游返回 HTTP ${resp.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
    }

    const data = await resp.json();
    const raw = String(data?.choices?.[0]?.message?.content || "").trim();
    let parsed = null;
    try {
      const m = raw.match(/\{[\s\S]*\}/);
      parsed = m ? JSON.parse(m[0]) : JSON.parse(raw);
    } catch {
      parsed = null;
    }
    if (parsed && (parsed.prompt_en || parsed.prompt_zh)) {
      const dna = parsed.style_dna && typeof parsed.style_dna === "object" ? parsed.style_dna : {};
      return {
        prompt_zh: String(parsed.prompt_zh || parsed.prompt_en || "").slice(0, 1800),
        prompt_en: String(parsed.prompt_en || parsed.prompt_zh || "").slice(0, 1800),
        negative_prompt: String(parsed.negative_prompt || "lowres, blurry, extra fingers, watermark").slice(0, 500),
        recommended_model: String(parsed.recommended_model || "nano-banana"),
        aspect_ratio: String(parsed.aspect_ratio || "3:4"),
        reusable_style_prompt: String(parsed.reusable_style_prompt || "").slice(0, 1200),
        style_dna: {
          art_style: String(dna.art_style || ""),
          brushwork_medium: String(dna.brushwork_medium || ""),
          color_palette: String(dna.color_palette || ""),
          lighting: String(dna.lighting || ""),
          composition_camera: String(dna.composition_camera || ""),
          subject_breakdown: String(dna.subject_breakdown || ""),
        },
        study_notes: Array.isArray(parsed.study_notes)
          ? parsed.study_notes.slice(0, 5).map((s) => String(s || "")).filter(Boolean)
          : [],
        source: data?.model || "gemini-3-flash-preview",
      };
    }
  }

  return {
    prompt_zh: "精致插画作品，自然柔和光线，细腻色彩层次与清晰构图，高细节质感",
    prompt_en: "refined illustration, natural cinematic lighting, cohesive color palette, crisp composition, ultra detailed",
    negative_prompt: "lowres, blurry, extra fingers, distorted anatomy, watermark",
    recommended_model: "nano-banana",
    aspect_ratio: "3:4",
    reusable_style_prompt:
      "refined painterly brushwork, soft atmospheric lighting, harmonious color grading, clean linework, rich surface texture",
    style_dna: {
      art_style: "插画 / 艺术视觉（预览兜底）",
      brushwork_medium: "细腻笔触与柔和过渡",
      color_palette: "冷暖对比平衡",
      lighting: "自然方向光与边缘轮廓光",
      composition_camera: "三分法主体构图",
      subject_breakdown: "主体清晰、层次分明",
    },
    study_notes: [
      "主体与背景明暗分层清晰，视觉重心集中",
      "可复制「纯粹画风咒语」并切换主体描述，实现同画风二创",
      "上传图 2 人物参考图并选择「替换人物」即可保留本图画风换角色",
    ],
    source: "builtin-fallback",
  };
}

export async function generateImageUpstream({
  model,
  prompt,
  negativePrompt = "",
  referenceImage = "",
  referenceImages = [],
  referenceMode = "img2img",
  aspect,
  env,
}) {
  if (!env.IMAGE_API_KEY) {
    if (env.AI && typeof env.AI.run === "function") {
      return runWorkersAiFallback(model, prompt, aspect, env);
    }
    return {
      mode: "preview",
      image_url: buildPreviewDataUrl({
        modelName: model.name,
        prompt,
        aspectRatio: aspect.key,
        width: aspect.width,
        height: aspect.height,
      }),
    };
  }

  const normalizedRefs = Array.isArray(referenceImages) && referenceImages.length > 0
    ? referenceImages.filter(Boolean).slice(0, 3)
    : referenceImage
      ? [referenceImage]
      : [];

  const base = String(env.IMAGE_API_BASE || "https://api.openai.com/v1").replace(/\/+$/, "");
  const payload = JSON.stringify({
    model: model.upstream_model,
    prompt,
    negative_prompt: negativePrompt || undefined,
    reference_image: normalizedRefs[0] || undefined,
    reference_images: normalizedRefs.length > 0 ? normalizedRefs : undefined,
    reference_mode: normalizedRefs.length > 0 ? referenceMode : undefined,
    aspect_ratio: aspect.key,
    n: 1,
    size: aspect.size,
    response_format: "b64_json",
  });

  let lastStatus = 0;
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const resp = await fetch(`${base}/images/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.IMAGE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: payload,
      signal: AbortSignal.timeout(45000),
    });
    if (resp.ok) {
      const data = await resp.json();
      const item = data?.data?.[0];
      if (item?.b64_json) {
        return { mode: "live", b64_json: item.b64_json, content_type: item.content_type || "image/png" };
      }
      if (item?.url) {
        return { mode: "live", image_url: String(item.url) };
      }
      throw new Error("上游未返回有效图片数据");
    }
    lastStatus = resp.status;
    lastErr = await resp.text().catch(() => "");
    if ((lastStatus === 429 || lastStatus >= 500) && attempt === 0) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    break;
  }

  if ((lastStatus === 429 || lastStatus >= 500) && env.AI && typeof env.AI.run === "function") {
    return runWorkersAiFallback(model, prompt, aspect, env);
  }
  throw new Error(`上游生图服务返回 HTTP ${lastStatus}${lastErr ? `: ${lastErr.slice(0, 120)}` : ""}`);
}
