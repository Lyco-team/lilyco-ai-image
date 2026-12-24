import { ASPECT_RATIOS, MODELS } from "./catalog.mjs";

export function openapiDocument(origin = "https://draw.lilyco42.top") {
  const modelIds = MODELS.map((m) => m.id);
  const aspectKeys = Object.keys(ASPECT_RATIOS);
  return {
    openapi: "3.1.0",
    info: {
      title: "Lilyco AI Image API",
      version: "1.0.0",
      description:
        "Unified AI image generation, prompt assistance, template gallery, and job history API for draw.lilyco42.top. Shares authentication and points ledger with lilyco42.top.",
    },
    servers: [{ url: origin }],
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
          operationId: "getHealth",
          summary: "Check service health and upstream readiness",
          responses: { "200": { description: "Healthy service metadata" } },
        },
      },
      "/api/v1/image/models": {
        get: {
          operationId: "listModels",
          summary: "List available image models, aspect ratios, and inspiration templates",
          responses: { "200": { description: "Catalog payload" } },
        },
      },
      "/api/v1/image/me": {
        get: {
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
          operationId: "getAiMembership",
          summary: "Get authenticated AI membership tier, daily remaining quotas, and points balance",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "AI membership & quota summary" }, "401": { description: "Authentication required" } },
        },
      },
      "/api/v1/ai/chat": {
        post: {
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
          operationId: "listAiApiKeys",
          summary: "List active OpenAI-compatible sk-lilyco-* API keys for the signed-in account",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "Active API keys and /v1 base_url" } },
        },
        post: {
          operationId: "createAiApiKey",
          summary: "Issue a new SHA-256 hashed sk-lilyco-* OpenAI-compatible API key (plaintext shown once)",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "201": { description: "Created API key" } },
        },
      },
      "/api/v1/ai/translate": {
        post: {
          operationId: "aiTranslate",
          summary: "Translate text arrays via Google Cloud Translation v2 with 24h Cloudflare edge cache",
          responses: { "200": { description: "Translated strings" } },
        },
      },
      "/api/v1/ai/vision-translate": {
        post: {
          operationId: "aiVisionTranslate",
          summary: "Extract and translate manga page speech bubbles using Vertex AI Gemini 3 Flash Vision",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "Structured speech bubble translations" } },
        },
      },
      "/v1/models": {
        get: {
          operationId: "openaiListModels",
          summary: "OpenAI-compatible models list (authenticated via sk-lilyco-* Bearer key)",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "OpenAI model list" } },
        },
      },
      "/v1/chat/completions": {
        post: {
          operationId: "openaiChatCompletions",
          summary: "OpenAI-compatible streaming/non-streaming chat completions backed by Vertex AI Gemini 3 Flash & 3.1 Pro",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "Chat completion or SSE chunk stream" } },
        },
      },
      "/v1/images/generations": {
        post: {
          operationId: "openaiImageGenerations",
          summary: "OpenAI-compatible image generation backed by Vertex AI Nano Banana (uses member free daily quota first)",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "Generated image URL/base64" } },
        },
      },
      "/v1/audio/speech": {
        post: {
          operationId: "openaiAudioSpeech",
          summary: "OpenAI-compatible MP3 TTS backed by Google Cloud WaveNet",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "audio/mpeg binary stream" } },
        },
      },
      "/v1/embeddings": {
        post: {
          operationId: "openaiEmbeddings",
          summary: "OpenAI-compatible vector embeddings backed by Vertex AI gemini-embedding-001",
          security: [{ bearerAuth: [] }],
          responses: { "200": { description: "3072-d embedding vectors" } },
        },
      },
      "/api/v1/image/auth/login": {
        post: {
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
          operationId: "logoutAccount",
          summary: "Sign out current Lilyco session",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "Signed out" } },
        },
      },
      "/api/v1/image/assist": {
        post: {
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
          operationId: "listImageJobs",
          summary: "List recent image generation jobs for the signed-in account",
          security: [{ lilycoSessionCookie: [] }, { bearerAuth: [] }],
          responses: { "200": { description: "Array of image jobs" }, "401": { description: "Authentication required" } },
        },
      },
      "/api/v1/image/jobs/{id}": {
        delete: {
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
