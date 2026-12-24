import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 8080);
const GCP_PROJECT = process.env.GCP_PROJECT || "project-f29a64c9-3ee2-474a-bb1";
const VERTEX_IMAGE_MODEL = process.env.VERTEX_MODEL || "gemini-nano-banana-3";
const VERTEX_PRO_IMAGE_MODEL = process.env.VERTEX_PRO_IMAGE_MODEL || "gemini-3-pro-image";
const VERTEX_FLASH_MODEL = process.env.VERTEX_FLASH_MODEL || "gemini-3-flash-preview";
const VERTEX_PRO_MODEL = process.env.VERTEX_PRO_MODEL || "gemini-3.1-pro-preview";
const VERTEX_EMBED_MODEL = process.env.VERTEX_EMBED_MODEL || "gemini-embedding-001";
const RELAY_SECRET = String(process.env.RELAY_SECRET || "").trim();

const VALID_ASPECTS = new Set(["1:1", "3:4", "4:3", "16:9", "9:16"]);
const IMAGE_MODEL_MAP = {
  "nano-banana": VERTEX_IMAGE_MODEL,
  "nano-banana-3": "gemini-nano-banana-3",
  "gemini-nano-banana-3": "gemini-nano-banana-3",
  "nano-banana-2.1": "gemini-nano-banana-2.1",
  "gemini-nano-banana-2.1": "gemini-nano-banana-2.1",
  "nano-banana-2": "gemini-3.1-flash-image",
  "gemini-3.1-flash-image": "gemini-3.1-flash-image",
  "gemini-3.1-flash-lite-image": "gemini-3.1-flash-lite-image",
  "nano-banana-pro": VERTEX_PRO_IMAGE_MODEL,
  "gemini-3-pro-image": VERTEX_PRO_IMAGE_MODEL,
  "gemini-2.5-flash-image": "gemini-2.5-flash-image",
  "seedream-5-flash": VERTEX_IMAGE_MODEL,
  "flux-pro": VERTEX_PRO_IMAGE_MODEL,
  "flux-1.1-pro": VERTEX_PRO_IMAGE_MODEL,
  "gpt-image-1": VERTEX_PRO_IMAGE_MODEL,
  "anima-local": VERTEX_IMAGE_MODEL,
  "anima-v2": VERTEX_IMAGE_MODEL,
};

const STYLE_PREFIX = {
  "nano-banana": "",
  "gemini-nano-banana-3": "",
  "gemini-nano-banana-2.1": "",
  "gemini-3.1-flash-image": "",
  "gemini-3.1-flash-lite-image": "",
  "gemini-3-pro-image": "",
  "gemini-2.5-flash-image": "",
  "gemini-2.5-flash-image-preview": "",
  "seedream-5-flash": "Clean refined illustration and aesthetic lighting, natural harmony: ",
  "flux-pro": "Ultra-realistic commercial editorial photography, Hasselblad medium format, crisp depth of field, natural lighting: ",
  "flux-1.1-pro": "Ultra-realistic commercial editorial photography, Hasselblad medium format, crisp depth of field, natural lighting: ",
  "gpt-image-1": "Precision graphic design with sharp legible typography and clean balanced layout: ",
  "anima-local": "Masterpiece high-detail anime illustration, expressive eyes, clean lineart, vibrant cel shading: ",
  "anima-v2": "Masterpiece high-detail anime illustration, expressive eyes, clean lineart, vibrant cel shading: ",
};

const CHAT_MODEL_MAP = {
  "gemini-3-flash-preview": VERTEX_FLASH_MODEL,
  "gemini-3-flash": VERTEX_FLASH_MODEL,
  "gemini-3.8-flash": "gemini-3.8-flash",
  "gemini-flash-latest": "gemini-3.8-flash",
  "gemini-3.5-flash-lite": "gemini-3.5-flash-lite",
  "lilyco-fast": VERTEX_FLASH_MODEL,
  "gpt-4o-mini": VERTEX_FLASH_MODEL,
  flash: VERTEX_FLASH_MODEL,
  "gemini-4-hydrogen": "gemini-4-hydrogen",
  "gemini-3.1-pro-preview": VERTEX_PRO_MODEL,
  "gemini-3.1-pro": VERTEX_PRO_MODEL,
  "lilyco-pro": VERTEX_PRO_MODEL,
  "gpt-4o": "gemini-4-hydrogen",
  pro: VERTEX_PRO_MODEL,
};

const VOICE_MAP = {
  alloy: { languageCode: "cmn-CN", name: "cmn-CN-Wavenet-A" },
  nova: { languageCode: "cmn-CN", name: "cmn-CN-Wavenet-D" },
  onyx: { languageCode: "cmn-CN", name: "cmn-CN-Wavenet-B" },
  echo: { languageCode: "cmn-CN", name: "cmn-CN-Wavenet-C" },
  shimmer: { languageCode: "en-US", name: "en-US-Wavenet-F" },
  fable: { languageCode: "en-US", name: "en-US-Wavenet-D" },
};

let cachedToken = null;
let tokenExpiresAt = 0;

async function getAccessToken() {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60_000) {
    return cachedToken;
  }
  const resp = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(5000) },
  );
  if (!resp.ok) {
    throw new Error(`metadata token HTTP ${resp.status}`);
  }
  const data = await resp.json();
  cachedToken = data.access_token;
  tokenExpiresAt = now + Number(data.expires_in || 3000) * 1000;
  return cachedToken;
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ""), "utf8");
  const bb = Buffer.from(String(b || ""), "utf8");
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function requireBearer(req, res) {
  if (!RELAY_SECRET) {
    sendJson(res, 500, { error: "relay secret not configured" });
    return false;
  }
  const auth = String(req.headers.authorization || "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!timingSafeEqualStr(token, RELAY_SECRET)) {
    sendJson(res, 401, { error: "unauthorized" });
    return false;
  }
  return true;
}

function resolveAspectRatio(body) {
  if (body?.aspect_ratio && VALID_ASPECTS.has(String(body.aspect_ratio))) {
    return String(body.aspect_ratio);
  }
  const size = String(body?.size || "");
  if (size === "1024x1365") return "3:4";
  if (size === "1365x1024") return "4:3";
  if (size === "1536x864") return "16:9";
  if (size === "864x1536") return "9:16";
  return "1:1";
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store",
  });
  res.end(body);
}

async function readBody(req, maxBytes = 8 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("payload too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function parseDataUrl(dataUrl) {
  const m = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || "").trim());
  if (!m) return null;
  return {
    mimeType: m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase(),
    data: m[2].replace(/\s+/g, ""),
  };
}

function convertOpenAiMessagesToVertex(messages) {
  const systemTexts = [];
  const contents = [];
  for (const msg of Array.isArray(messages) ? messages : []) {
    const role = String(msg?.role || "user");
    const rawContent = msg?.content;
    if (role === "system" || role === "developer") {
      if (typeof rawContent === "string" && rawContent.trim()) {
        systemTexts.push(rawContent.trim());
      }
      continue;
    }
    const vRole = role === "assistant" ? "model" : "user";
    const parts = [];
    if (typeof rawContent === "string") {
      if (rawContent.trim()) parts.push({ text: rawContent });
    } else if (Array.isArray(rawContent)) {
      for (const item of rawContent) {
        if (item?.type === "text" && typeof item.text === "string" && item.text.trim()) {
          parts.push({ text: item.text });
        } else if (item?.type === "image_url" && item?.image_url?.url) {
          const parsed = parseDataUrl(item.image_url.url);
          if (parsed) parts.push({ inlineData: parsed });
        }
      }
    }
    if (parts.length > 0) {
      contents.push({ role: vRole, parts });
    }
  }
  return {
    systemInstruction: systemTexts.length ? { parts: [{ text: systemTexts.join("\n\n") }] } : undefined,
    contents,
  };
}

function extractTextFromCandidate(candidate) {
  const parts = candidate?.content?.parts || [];
  let text = "";
  for (const p of parts) {
    if (typeof p?.text === "string" && !p?.thought) {
      text += p.text;
    }
  }
  return text;
}

async function handleChatCompletions(req, res) {
  const body = await readBody(req);
  const requestedModel = String(body?.model || "gemini-3-flash-preview").trim();
  const vertexModel = CHAT_MODEL_MAP[requestedModel] || VERTEX_FLASH_MODEL;
  const { systemInstruction, contents } = convertOpenAiMessagesToVertex(body?.messages);
  if (!contents.length) {
    return sendJson(res, 400, { error: "messages must contain at least one non-empty user/assistant turn" });
  }

  const reqMax = Number(body?.max_tokens || body?.max_completion_tokens || 2048);
  const generationConfig = {
    // Gemini 3 / 3.1 count thinking tokens inside maxOutputTokens; ensure ample visible headroom.
    maxOutputTokens: Math.min(8192, Math.max(1024, reqMax)),
  };
  if (vertexModel.includes("flash")) {
    generationConfig.thinkingConfig = { thinkingLevel: "LOW" };
  }
  if (typeof body?.temperature === "number" && Number.isFinite(body.temperature)) {
    generationConfig.temperature = Math.min(2, Math.max(0, body.temperature));
  }
  if (body?.response_format?.type === "json_object") {
    generationConfig.responseMimeType = "application/json";
  }

  const payload = { contents, generationConfig };
  if (systemInstruction) payload.systemInstruction = systemInstruction;

  const accessToken = await getAccessToken();
  const wantStream = Boolean(body?.stream);
  const method = wantStream ? "streamGenerateContent?alt=sse" : "generateContent";
  const endpoint = `https://aiplatform.googleapis.com/v1/projects/${GCP_PROJECT}/locations/global/publishers/google/models/${vertexModel}:${method}`;

  const vResp = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(90_000),
  });

  if (!vResp.ok) {
    const errText = await vResp.text().catch(() => "");
    return sendJson(res, 502, { error: `Vertex Chat HTTP ${vResp.status}: ${errText.slice(0, 260)}` });
  }

  const id = `chatcmpl-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const created = Math.floor(Date.now() / 1000);

  if (!wantStream) {
    const vData = await vResp.json();
    const content = extractTextFromCandidate(vData?.candidates?.[0]);
    const usage = vData?.usageMetadata || {};
    return sendJson(res, 200, {
      id,
      object: "chat.completion",
      created,
      model: vertexModel,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: Number(usage.promptTokenCount || 0),
        completion_tokens: Number(usage.candidatesTokenCount || 0),
        total_tokens: Number(usage.totalTokenCount || 0),
      },
    });
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });

  const reader = vResp.body?.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  if (reader) {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const chunk = JSON.parse(jsonStr);
          const deltaText = extractTextFromCandidate(chunk?.candidates?.[0]);
          if (deltaText) {
            const out = {
              id,
              object: "chat.completion.chunk",
              created,
              model: vertexModel,
              choices: [{ index: 0, delta: { content: deltaText }, finish_reason: null }],
            };
            res.write(`data: ${JSON.stringify(out)}\n\n`);
          }
        } catch {
          /* ignore partial SSE line */
        }
      }
    }
  }
  const doneChunk = {
    id,
    object: "chat.completion.chunk",
    created,
    model: vertexModel,
    choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
  };
  res.write(`data: ${JSON.stringify(doneChunk)}\n\ndata: [DONE]\n\n`);
  res.end();
}

async function handleImageGenerations(req, res) {
  const body = await readBody(req, 16 * 1024 * 1024);
  const rawPrompt = String(body?.prompt || "").trim();
  if (!rawPrompt || rawPrompt.length > 2500) {
    return sendJson(res, 400, { error: "invalid prompt" });
  }
  const neg = String(body?.negative_prompt || "").trim();
  const refMode = String(body?.reference_mode || "img2img").trim();
  const preserveRefStyle = refMode === "style_transfer" || refMode === "character_swap";
  const prefix = preserveRefStyle ? "" : STYLE_PREFIX[String(body?.model || "")] || "";
  const fullPrompt = neg ? `${prefix}${rawPrompt}\n\nAvoid: ${neg}` : `${prefix}${rawPrompt}`;
  const aspectRatio = resolveAspectRatio(body);

  const rawRefs = [];
  if (Array.isArray(body?.reference_images) && body.reference_images.length > 0) {
    for (const item of body.reference_images.slice(0, 3)) {
      const dataUrl = typeof item === "string" ? item : item?.data_url || item?.url;
      if (dataUrl) rawRefs.push(String(dataUrl));
    }
  } else if (body?.reference_image) {
    rawRefs.push(String(body.reference_image));
  }

  const parsedRefs = [];
  for (const dataUrl of rawRefs) {
    const parsedRef = parseDataUrl(dataUrl);
    if (!parsedRef) {
      return sendJson(res, 400, { error: "reference_image must be a valid base64 data:image/* URL" });
    }
    parsedRefs.push(parsedRef);
  }

  const parts = [];
  let directive = "";
  if (parsedRefs.length === 1) {
    parts.push({ inlineData: parsedRefs[0] });
    if (refMode === "style_transfer") {
      directive =
        "STYLE TRANSFER & ART STUDY: Strictly replicate the exact visual art style, brushwork, line weight, color palette, shading technique, lighting atmosphere, and rendering texture of the reference image above. Render the new subject/scene described below in that exact copied style:\n";
    } else if (refMode === "character_swap") {
      directive =
        "CHARACTER REPLACEMENT: Keep the exact art style, brushwork, color palette, lighting, camera angle, background environment, and composition of the reference image above, but replace the person/character with the new character described below:\n";
    } else if (refMode === "art_study") {
      directive =
        "ART STUDY VARIATION: Learn and inherit the composition balance, color harmony, lighting language, and artistic technique of the reference artwork above, creating a refined new artwork guided by:\n";
    }
  } else if (parsedRefs.length >= 2) {
    if (refMode === "character_swap") {
      parts.push(
        { text: "IMAGE 1 (Base Artwork: defines the target art style, scene, lighting, camera framing, and pose):" },
        { inlineData: parsedRefs[0] },
        { text: "IMAGE 2 (Replacement Character: defines the new character's face, hairstyle, identity, and outfit):" },
        { inlineData: parsedRefs[1] },
      );
      directive =
        "MULTI-IMAGE CHARACTER SWAP: Seamlessly replace the person/character in IMAGE 1 with the character from IMAGE 2. Strictly preserve IMAGE 1's art style, brushwork, color grading, lighting, background scene, and pose, while faithfully rendering IMAGE 2's character identity in IMAGE 1's artistic style. Additional instructions:\n";
    } else if (refMode === "style_transfer") {
      parts.push(
        { text: "IMAGE 1 (Style Reference: defines the art style, brushwork, medium, texture, and color palette):" },
        { inlineData: parsedRefs[0] },
        { text: "IMAGE 2 (Subject/Content Reference: defines the person/object/composition to redraw):" },
        { inlineData: parsedRefs[1] },
      );
      directive =
        "MULTI-IMAGE STYLE TRANSFER: Redraw the subject and composition from IMAGE 2 completely in the exact visual art style, brushwork, rendering medium, texture, and color palette of IMAGE 1. Additional instructions:\n";
    } else {
      parsedRefs.forEach((ref, idx) => {
        parts.push({ text: `REFERENCE IMAGE ${idx + 1}:` }, { inlineData: ref });
      });
      directive =
        "MULTI-IMAGE SYNTHESIS: Combine visual elements from the reference images above cohesively according to the prompt:\n";
    }
  }
  parts.push({ text: `${directive}${fullPrompt}` });

  const accessToken = await getAccessToken();
  const reqImageModel = String(body?.model || "").trim();
  const primaryImageModel = IMAGE_MODEL_MAP[reqImageModel] || VERTEX_IMAGE_MODEL;
  const candidateModels =
    primaryImageModel !== VERTEX_IMAGE_MODEL ? [primaryImageModel, VERTEX_IMAGE_MODEL] : [primaryImageModel];

  let vResp = null;
  let lastErr = "";
  let usedModel = primaryImageModel;
  for (const targetImageModel of candidateModels) {
    usedModel = targetImageModel;
    const endpoint = `https://aiplatform.googleapis.com/v1/projects/${GCP_PROJECT}/locations/global/publishers/google/models/${targetImageModel}:generateContent`;
    vResp = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio },
        },
      }),
      signal: AbortSignal.timeout(55_000),
    });
    if (vResp.ok) break;
    lastErr = await vResp.text().catch(() => "");
    if (vResp.status < 500 && vResp.status !== 429 && vResp.status !== 404) break;
  }

  if (!vResp || !vResp.ok) {
    return sendJson(res, 502, {
      error: `Vertex Image (${usedModel}) HTTP ${vResp?.status || 502}: ${lastErr.slice(0, 240)}`,
    });
  }

  const vData = await vResp.json();
  const outParts = vData?.candidates?.[0]?.content?.parts || [];
  const imgPart = outParts.find((p) => p?.inlineData?.data);
  if (!imgPart) {
    const reason = vData?.candidates?.[0]?.finishReason || "NO_IMAGE";
    return sendJson(res, 422, { error: `生成被安全策略拦截或未返回图像 (${reason})` });
  }

  return sendJson(res, 200, {
    created: Math.floor(Date.now() / 1000),
    data: [
      {
        b64_json: imgPart.inlineData.data,
        content_type: imgPart.inlineData.mimeType || "image/png",
      },
    ],
  });
}

async function handleAudioSpeech(req, res) {
  const body = await readBody(req, 512 * 1024);
  const input = String(body?.input || "").trim();
  if (!input || input.length > 2000) {
    return sendJson(res, 400, { error: "input text must be 1..=2000 characters" });
  }
  const reqVoice = String(body?.voice || "alloy").trim();
  let voiceCfg = VOICE_MAP[reqVoice.toLowerCase()];
  if (!voiceCfg) {
    const langMatch = /^([a-z]{2,3}-[A-Z]{2})-[A-Za-z0-9-]+$/.exec(reqVoice);
    voiceCfg = langMatch
      ? { languageCode: langMatch[1], name: reqVoice }
      : { languageCode: "cmn-CN", name: "cmn-CN-Wavenet-A" };
  }
  const speakingRate = Math.min(2.0, Math.max(0.5, Number(body?.speed || 1.0)));

  const accessToken = await getAccessToken();
  const ttsResp = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "x-goog-user-project": GCP_PROJECT,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: { text: input },
      voice: voiceCfg,
      audioConfig: { audioEncoding: "MP3", speakingRate },
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!ttsResp.ok) {
    const errText = await ttsResp.text().catch(() => "");
    return sendJson(res, 502, { error: `Cloud TTS HTTP ${ttsResp.status}: ${errText.slice(0, 240)}` });
  }

  const data = await ttsResp.json();
  if (!data?.audioContent) {
    return sendJson(res, 502, { error: "Cloud TTS returned empty audioContent" });
  }
  const audioBuf = Buffer.from(data.audioContent, "base64");
  res.writeHead(200, {
    "Content-Type": "audio/mpeg",
    "Content-Length": String(audioBuf.length),
    "Cache-Control": "private, no-store",
  });
  res.end(audioBuf);
}

async function handleEmbeddings(req, res) {
  const body = await readBody(req, 2 * 1024 * 1024);
  const rawInput = body?.input;
  const texts = Array.isArray(rawInput)
    ? rawInput.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 32)
    : [String(rawInput || "").trim()].filter(Boolean);
  if (!texts.length) {
    return sendJson(res, 400, { error: "input text is required" });
  }

  const accessToken = await getAccessToken();
  const endpoint = `https://us-central1-aiplatform.googleapis.com/v1/projects/${GCP_PROJECT}/locations/us-central1/publishers/google/models/${VERTEX_EMBED_MODEL}:predict`;
  const vResp = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ instances: texts.map((content) => ({ content })) }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!vResp.ok) {
    const errText = await vResp.text().catch(() => "");
    return sendJson(res, 502, { error: `Vertex Embed HTTP ${vResp.status}: ${errText.slice(0, 240)}` });
  }

  const vData = await vResp.json();
  const preds = Array.isArray(vData?.predictions) ? vData.predictions : [];
  return sendJson(res, 200, {
    object: "list",
    model: VERTEX_EMBED_MODEL,
    data: preds.map((p, index) => ({
      object: "embedding",
      index,
      embedding: p?.embeddings?.values || [],
    })),
  });
}

async function handleTranslate(req, res) {
  const body = await readBody(req, 512 * 1024);
  const rawQ = body?.q ?? body?.text ?? body?.texts;
  const items = Array.isArray(rawQ)
    ? rawQ.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 20)
    : [String(rawQ || "").trim()].filter(Boolean);
  if (!items.length) {
    return sendJson(res, 400, { error: "q/text must contain at least one string" });
  }
  const totalChars = items.reduce((sum, s) => sum + s.length, 0);
  if (totalChars > 4000) {
    return sendJson(res, 400, { error: "total text length cannot exceed 4000 chars per request" });
  }
  const target = String(body?.target || "zh-CN").trim();
  if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(target)) {
    return sendJson(res, 400, { error: "invalid target language code" });
  }
  const payload = { q: items, target, format: "text" };
  if (body?.source && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(String(body.source).trim())) {
    payload.source = String(body.source).trim();
  }

  const accessToken = await getAccessToken();
  const tResp = await fetch("https://translation.googleapis.com/language/translate/v2", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "x-goog-user-project": GCP_PROJECT,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tResp.ok) {
    const errText = await tResp.text().catch(() => "");
    return sendJson(res, 502, { error: `Cloud Translate HTTP ${tResp.status}: ${errText.slice(0, 240)}` });
  }
  const data = await tResp.json();
  const translations = Array.isArray(data?.data?.translations) ? data.data.translations : [];
  return sendJson(res, 200, {
    ok: true,
    provider: "google-cloud-translate-v2",
    target,
    chars: totalChars,
    translations: translations.map((tr) => ({
      text: String(tr?.translatedText || ""),
      detected_source: String(tr?.detectedSourceLanguage || payload.source || ""),
    })),
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (req.method === "GET" && (url.pathname === "/health" || url.pathname === "/")) {
      return sendJson(res, 200, {
        ok: true,
        service: "lilyco-vertex-relay",
        models: {
          chat_fast: VERTEX_FLASH_MODEL,
          chat_pro: VERTEX_PRO_MODEL,
          image: VERTEX_IMAGE_MODEL,
          embedding: VERTEX_EMBED_MODEL,
          tts: "google-cloud-tts-wavenet",
          translate: "google-cloud-translate-v2",
        },
      });
    }

    if (url.pathname.startsWith("/v1/")) {
      if (!requireBearer(req, res)) return;
      if (req.method === "GET" && url.pathname === "/v1/models") {
        const now = Math.floor(Date.now() / 1000);
        return sendJson(res, 200, {
          object: "list",
          data: [
            { id: "gemini-4-hydrogen", object: "model", created: now, owned_by: "google-vertex" },
            { id: "gemini-3.8-flash", object: "model", created: now, owned_by: "google-vertex" },
            { id: VERTEX_FLASH_MODEL, object: "model", created: now, owned_by: "google-vertex" },
            { id: VERTEX_PRO_MODEL, object: "model", created: now, owned_by: "google-vertex" },
            { id: VERTEX_IMAGE_MODEL, object: "model", created: now, owned_by: "google-vertex" },
            { id: VERTEX_PRO_IMAGE_MODEL, object: "model", created: now, owned_by: "google-vertex" },
            { id: "gemini-nano-banana-2.1", object: "model", created: now, owned_by: "google-vertex" },
            { id: VERTEX_EMBED_MODEL, object: "model", created: now, owned_by: "google-vertex" },
            { id: "tts-1", object: "model", created: now, owned_by: "google-cloud-tts-free" },
          ],
        });
      }
      if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
        return await handleChatCompletions(req, res);
      }
      if (req.method === "POST" && url.pathname === "/v1/images/generations") {
        return await handleImageGenerations(req, res);
      }
      if (req.method === "POST" && url.pathname === "/v1/audio/speech") {
        return await handleAudioSpeech(req, res);
      }
      if (req.method === "POST" && url.pathname === "/v1/embeddings") {
        return await handleEmbeddings(req, res);
      }
      if (req.method === "POST" && url.pathname === "/v1/translate") {
        return await handleTranslate(req, res);
      }
    }

    return sendJson(res, 404, { error: "not found" });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : "internal error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `lilyco-vertex-relay listening on :${PORT} (project=${GCP_PROJECT}, flash=${VERTEX_FLASH_MODEL}, pro=${VERTEX_PRO_MODEL}, image=${VERTEX_IMAGE_MODEL})`,
  );
});
