import { ASPECT_RATIOS, MODELS } from "./catalog.mjs";

export function openapiDocument(origin = "https://draw.lilyco42.top") {
  const modelIds = MODELS.map((m) => m.id);
  const aspectKeys = Object.keys(ASPECT_RATIOS);
  return {
    openapi: "3.1.0",
    info: {
      title: "Lilyco AI Image & Multi-Model API",
      version: "2.0.0",
      description:
        "Unified AI image generation (Nano Banana 3 / GPT Image), reverse prompt & style DNA, Vertex AI Gemini chat/TTS/translation, and OpenAI-compatible /v1 gateway for draw.lilyco42.top. Shares authentication and points ledger with lilyco42.top.\n\n" +
        "- AI 绘图与抠图使用指南：https://lilyco42.top/guides/ai-studio/\n" +
        "- Lilyco 全功能引导中心：https://lilyco42.top/guides/\n" +
        "- Lilyco 主站 OpenAPI 3.1 文档：https://lilyco42.top/docs",
    },
    servers: [{ url: origin }],
    tags: [
      { name: "System & Health", description: "Service health, model catalogs, and machine-readable discovery" },
      { name: "Auth & Account", description: "Shared Lilyco SSO login, logout, session sync, and membership quotas" },
      { name: "AI Image Studio", description: "Nano Banana 3 / GPT Image generation, prompt assist, reverse prompt, jobs & R2 files" },
      { name: "AI Chat, TTS & Translation", description: "Vertex AI Gemini chat, WaveNet TTS, GCP Translation, and manga speech-bubble vision translation" },
      { name: "OpenAI-Compatible /v1", description: "Drop-in OpenAI SDK / Cursor / Cherry Studio compatible endpoints using sk-lilyco-* keys" },
      { name: "API Keys", description: "Issue, list, and revoke sk-lilyco-* Bearer keys" },
    ],
    components: {
      securitySchemes: {
        lilycoSessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "lilyco_session",
          description: "Shared .lilyco42.top HttpOnly session cookie (ls2.* or D1 session token).",
        },
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Lilyco session token passed as Authorization: Bearer <token>.",
        },
      },
      schemas: {
        GenerateRequest: {
          type: "object",
          required: ["prompt"],
          properties: {
            prompt: { type: "string", minLength: 1, maxLength: 2000 },
            negative_prompt: { type: "string", maxLength: 600 },
            reference_image: { type: "string", description: "Optional base64 data:image/* URL for native Img2Img editing" },
            reference_images: {
              type: "array",
              maxItems: 3,
              items: { type: "string" },
              description: "Up to 3 base64 data:image/* URLs (e.g. [baseStyleImage, replacementCharacterImage])",
            },
            reference_mode: {
              type: "string",
              enum: ["img2img", "style_transfer", "character_swap", "art_study"],
              default: "img2img",
            },
            model_id: { type: "string", enum: modelIds, default: "nano-banana" },
            aspect_ratio: { type: "string", enum: aspectKeys, default: "1:1" },
            idempotency_key: { type: "string", maxLength: 64 },
          },
        },
        ReversePromptRequest: {
          type: "object",
          required: ["image_data_url"],
          properties: {
            image_data_url: { type: "string", description: "Base64 data:image/* URL to analyze" },
            mode: { type: "string", enum: ["full", "style", "swap"], default: "full" },
          },
        },
        ChatRequest: {
          type: "object",
          required: ["messages"],
          properties: {
            model: { type: "string", enum: ["gemini-3-flash-preview", "gemini-3.1-pro-preview"], default: "gemini-3-flash-preview" },
            messages: { type: "array", items: { type: "object" } },
            stream: { type: "boolean", default: false },
          },
        },
        TtsRequest: {
          type: "object",
          required: ["text"],
          properties: {
            text: { type: "string", minLength: 1, maxLength: 2000 },
            voice: { type: "string", enum: ["alloy", "nova", "onyx", "echo", "shimmer"], default: "alloy" },
            speed: { type: "number", minimum: 0.5, maximum: 2.0, default: 1.0 },
          },
        },
        AssistRequest: {
          type: "object",
          required: ["idea"],
          properties: {
            idea: { type: "string", minLength: 1, maxLength: 1000 },
            style_hint: { type: "string", maxLength: 200 },
          },
        },
        LoginRequest: {
          type: "object",
          required: ["account", "password"],
          properties: {
            account: { type: "string" },
            password: { type: "string" },
          },
        },
      },
    },
    paths: {
      "/api/v1/health": {
        get: {
          tags: ["System & Health"],
          operationId: "getHealth",
          summary: "Check service health and upstream readiness",
          responses: { "200": { description: "Healthy service metadata" } },
        },
      },
      "/openapi.json": {
        get: {
          tags: ["System & Health"],
          operationId: "getOpenApiSpec",
          summary: "Fetch this OpenAPI 3.1.0 specification document",
          responses: { "200": { description: "OpenAPI 3.1.0 JSON" } },
        },
      },
      "/llms.txt": {
        get: {
          tags: ["System & Health"],
          operationId: "getLlmsTxt",
          summary: "LLM-friendly plain-text catalog of models and API usage",
          responses: { "200": { description: "Markdown text summary" } },
        },
      },
      "/api/v1/image/models": {
        get: {
          tags: ["System & Health"],
          operationId: "listModels",
          summary: "List available image models, aspect ratios, and inspiration templates",
          responses: { "200": { description: "Catalog payload" } },
        },
      },
      "/api/v1/ai/models": {
        get: {
          tags: ["System & Health"],
          operationId: "listAiModels",
          summary: "List available AI chat, vision, TTS, embedding, and image models with member quota rules",
          responses: { "200": { description: "AI model catalog" } },
        },
      },
      "/api/v1/image/me": {
        get: {
          tags: ["Auth & Account"],
          operationId: "getAccount",
          summary: "Get authenticated Lilyco account profile and points balance",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: {
            "200": { description: "Authenticated profile and points" },
            "401": { description: "Authentication required" },
          },
        },
      },
      "/api/v1/ai/me": {
        get: {
          tags: ["Auth & Account"],
          operationId: "getAiMembership",
          summary: "Get authenticated AI membership tier, daily remaining quotas, and points balance",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "AI membership & quota summary" }, "401": { description: "Authentication required" } },
        },
      },
      "/auth/sso/sync": {
        post: {
          tags: ["Auth & Account"],
          operationId: "syncSsoSession",
          summary: "Synchronize shared Lilyco SSO session state for draw.lilyco42.top",
          responses: { "200": { description: "Session synchronized" } },
        },
      },
      "/api/v1/ai/chat": {
        post: {
          tags: ["AI Chat, TTS & Translation"],
          operationId: "aiChat",
          summary: "Chat with Google Vertex AI Gemini 3 Flash or Gemini 3.1 Pro (member quota enforced)",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/ChatRequest" } } },
          },
          responses: { "200": { description: "Chat reply or SSE stream" }, "402": { description: "Daily quota exhausted" } },
        },
      },
      "/api/v1/ai/tts": {
        post: {
          tags: ["AI Chat, TTS & Translation"],
          operationId: "aiTts",
          summary: "Synthesize MP3 speech using Google Cloud WaveNet TTS",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/TtsRequest" } } },
          },
          responses: { "200": { description: "audio/mpeg binary stream" }, "402": { description: "Daily quota exhausted" } },
        },
      },
      "/api/v1/ai/keys": {
        get: {
          tags: ["API Keys"],
          operationId: "listAiApiKeys",
          summary: "List active OpenAI-compatible sk-lilyco-* API keys for the signed-in account",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "Active API keys and /v1 base_url" } },
        },
        post: {
          tags: ["API Keys"],
          operationId: "createAiApiKey",
          summary: "Issue a new SHA-256 hashed sk-lilyco-* OpenAI-compatible API key (plaintext shown once)",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "201": { description: "Created API key" } },
        },
      },
      "/api/v1/ai/keys/{id}": {
        delete: {
          tags: ["API Keys"],
          operationId: "revokeAiApiKey",
          summary: "Revoke an active sk-lilyco-* API key by key ID",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", pattern: "^key_[a-f0-9]+$" } }],
          responses: { "200": { description: "Key revoked" }, "404": { description: "Key not found" } },
        },
      },
      "/api/v1/ai/translate": {
        post: {
          tags: ["AI Chat, TTS & Translation"],
          operationId: "aiTranslate",
          summary: "Translate text arrays via Google Cloud Translation v2 with 24h Cloudflare edge cache",
          responses: { "200": { description: "Translated strings" } },
        },
      },
      "/api/v1/ai/vision-translate": {
        post: {
          tags: ["AI Chat, TTS & Translation"],
          operationId: "aiVisionTranslate",
          summary: "Extract and translate manga page speech bubbles using Vertex AI Gemini 3 Flash Vision",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "Structured speech bubble translations" } },
        },
      },
      "/v1/models": {
        get: {
          tags: ["OpenAI-Compatible /v1"],
          operationId: "openaiListModels",
          summary: "OpenAI-compatible models list (authenticated via sk-lilyco-* Bearer key)",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "OpenAI model list" } },
        },
      },
      "/v1/chat/completions": {
        post: {
          tags: ["OpenAI-Compatible /v1"],
          operationId: "openaiChatCompletions",
          summary: "OpenAI-compatible streaming/non-streaming chat completions backed by Vertex AI Gemini 3 Flash & 3.1 Pro",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "Chat completion or SSE chunk stream" } },
        },
      },
      "/v1/images/generations": {
        post: {
          tags: ["OpenAI-Compatible /v1"],
          operationId: "openaiImageGenerations",
          summary: "OpenAI-compatible image generation backed by Vertex AI Nano Banana (uses member free daily quota first)",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "Generated image URL/base64" } },
        },
      },
      "/v1/audio/speech": {
        post: {
          tags: ["OpenAI-Compatible /v1"],
          operationId: "openaiAudioSpeech",
          summary: "OpenAI-compatible MP3 TTS backed by Google Cloud WaveNet",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "audio/mpeg binary stream" } },
        },
      },
      "/v1/embeddings": {
        post: {
          tags: ["OpenAI-Compatible /v1"],
          operationId: "openaiEmbeddings",
          summary: "OpenAI-compatible vector embeddings backed by Vertex AI gemini-embedding-001",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "3072-d embedding vectors" } },
        },
      },
      "/v1/translate": {
        post: {
          tags: ["OpenAI-Compatible /v1"],
          operationId: "openaiKeyTranslate",
          summary: "API-key authenticated text translation endpoint backed by GCP Translation v2",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "Translated text results" } },
        },
      },
      "/api/v1/image/auth/login": {
        post: {
          tags: ["Auth & Account"],
          operationId: "loginAccount",
          summary: "Sign in with Lilyco account credentials and set shared session cookie",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/LoginRequest" } } },
          },
          responses: { "200": { description: "Signed in" }, "401": { description: "Invalid credentials" } },
        },
      },
      "/api/v1/image/auth/logout": {
        post: {
          tags: ["Auth & Account"],
          operationId: "logoutAccount",
          summary: "Sign out current Lilyco session",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "Signed out" } },
        },
      },
      "/api/v1/image/assist": {
        post: {
          tags: ["AI Image Studio"],
          operationId: "assistPrompt",
          summary: "Expand a brief idea into a structured prompt, negative prompt, model, and aspect ratio",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/AssistRequest" } } },
          },
          responses: { "200": { description: "Expanded prompt suggestion" } },
        },
      },
      "/api/v1/image/reverse-prompt": {
        post: {
          tags: ["AI Image Studio"],
          operationId: "reversePrompt",
          summary: "Reverse-engineer prompts, extract reusable style DNA, and generate art-study notes from an uploaded image via Gemini 3 Flash Vision",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/ReversePromptRequest" } } },
          },
          responses: { "200": { description: "Bilingual prompts, style DNA, and art-study takeaways" } },
        },
      },
      "/api/v1/image/generate": {
        post: {
          tags: ["AI Image Studio"],
          operationId: "generateImage",
          summary: "Generate an image with idempotency protection and points accounting",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/GenerateRequest" } } },
          },
          responses: {
            "201": { description: "Completed image job" },
            "401": { description: "Authentication required" },
            "402": { description: "Insufficient points balance" },
          },
        },
      },
      "/api/v1/image/jobs": {
        get: {
          tags: ["AI Image Studio"],
          operationId: "listImageJobs",
          summary: "List recent image generation jobs for the signed-in account",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "Array of image jobs" }, "401": { description: "Authentication required" } },
        },
      },
      "/api/v1/image/jobs/{id}": {
        delete: {
          tags: ["AI Image Studio"],
          operationId: "deleteImageJob",
          summary: "Delete a specific image job and its R2 object",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": { description: "Deleted" },
            "401": { description: "Authentication required" },
            "404": { description: "Job not found" },
          },
        },
      },
      "/api/v1/image/file/{key}": {
        get: {
          tags: ["AI Image Studio"],
          operationId: "getImageFile",
          summary: "Fetch a generated image binary directly from R2 storage",
          parameters: [{ name: "key", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": { description: "Image binary (PNG/JPEG/WebP)" },
            "404": { description: "Image object not found" },
          },
        },
      },
    },
  };
}

export function llmsTxt(origin = "https://draw.lilyco42.top") {
  const modelList = MODELS.map((m) => `- \`${m.id}\` (${m.name}, ${m.points_cost} pts): ${m.description}`).join("\n");
  return `# Lilyco AI Image (draw.lilyco42.top)

> AI image studio, prompt assistant, templates, gallery, and client-side image tools powered by Lilyco SSO.

## Discovery & Contract
- OpenAPI 3.1: ${origin}/openapi.json
- Health check: ${origin}/api/v1/health
- Model catalog: ${origin}/api/v1/image/models

## Authentication
- Shares \`.lilyco42.top\` HttpOnly cookie \`lilyco_session\` OR \`Authorization: Bearer <token>\`.
- Sign in via \`POST ${origin}/api/v1/image/auth/login\` or at https://lilyco42.top/account/.

## Core Endpoints
- \`GET ${origin}/api/v1/ai/me\`: Current account profile, AI membership tier, daily remaining quotas, and points balance.
- \`GET/POST ${origin}/api/v1/ai/keys\`: Manage OpenAI-compatible \`sk-lilyco-*\` API keys.
- \`POST ${origin}/v1/chat/completions\`, \`POST ${origin}/v1/images/generations\`, \`POST ${origin}/v1/audio/speech\`, \`POST ${origin}/v1/embeddings\`: Standard OpenAI API endpoints for Cursor / Cherry Studio / OpenAI SDK.
- \`POST ${origin}/api/v1/ai/translate\` & \`POST ${origin}/api/v1/ai/vision-translate\`: Edge-cached GCP Translation & Gemini 3 Flash manga bubble translation.
- \`POST ${origin}/api/v1/image/assist\`: Expand a short idea into an optimized prompt.
- \`POST ${origin}/api/v1/image/reverse-prompt\`: Reverse-engineer bilingual prompts, style DNA, and art-study takeaways from an image.
- \`POST ${origin}/api/v1/image/generate\`: Generate an image (supports multi-image \`reference_images\`, \`reference_mode\` for style transfer & character swap, and \`idempotency_key\`).
- \`GET ${origin}/api/v1/image/jobs\`: List user's generated images.
- \`DELETE ${origin}/api/v1/image/jobs/{id}\`: Delete an image job.

## Models
${modelList}
`;
}

export function docsHtml(origin = "https://draw.lilyco42.top") {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Lilyco AI 绘图与多模型 API 文档（OpenAPI 3.1）· Nano Banana 3 / GPT Image / OpenAI /v1</title>
  <meta name="description" content="draw.lilyco42.top 完整 OpenAPI 3.1 交互式接口文档，覆盖 Nano Banana 3 / GPT Image 文生图、反推提示词、Vertex AI Gemini 聊天与语音、漫画视觉翻译及 OpenAI 兼容 /v1 接口。">
  <link rel="canonical" href="${origin}/docs">
  <style>
    .ld-doc-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px;padding:10px 18px;border-bottom:1px solid rgba(128,128,128,.2);background:#141517;color:#e5e7eb;font:13px/1.4 system-ui,-apple-system,sans-serif}
    .ld-doc-bar a{color:#93c5fd;text-decoration:none}
    .ld-doc-bar a:hover{text-decoration:underline}
    .ld-doc-links{display:flex;flex-wrap:wrap;gap:14px;align-items:center}
  </style>
</head>
<body style="margin:0">
  <nav class="ld-doc-bar" aria-label="Lilyco AI 文档导航">
    <strong>✦ Lilyco AI Studio OpenAPI 3.1</strong>
    <div class="ld-doc-links">
      <a href="/">返回 AI 绘图工作台</a>
      <a href="https://lilyco42.top/guides/ai-studio/" target="_blank" rel="noreferrer">AI 绘图使用指南</a>
      <a href="https://lilyco42.top/guides/" target="_blank" rel="noreferrer">全功能引导中心</a>
      <a href="https://lilyco42.top/docs" target="_blank" rel="noreferrer">主站 OpenAPI</a>
      <a href="/openapi.json" target="_blank" rel="noreferrer">OpenAPI JSON ↗</a>
    </div>
  </nav>
  <noscript><a href="/openapi.json">查看 OpenAPI 3.1 JSON 规范</a></noscript>
  <script id="api-reference" data-url="/openapi.json" data-configuration='{"theme":"default","defaultHttpClient":{"targetKey":"shell","clientKey":"curl"}}'></script>
  <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
</body>
</html>`;
}
