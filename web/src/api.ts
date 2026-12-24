import type {
  AccountProfile,
  AiApiKeyItem,
  AiMembershipSummary,
  AssistResult,
  CatalogResponse,
  ChatMessage,
  ImageJob,
  ReferenceMode,
  ReversePromptResult,
} from "./types";

const FALLBACK_CATALOG: CatalogResponse = {
  models: [
    {
      id: "nano-banana",
      name: "Nano Banana 3",
      provider: "gemini",
      upstream_model: "gemini-nano-banana-3",
      points_cost: 10,
      allow_bonus_points: true,
      badge: "Google 最新 · ¥1/张",
      tagline: "Google Vertex AI Nano Banana 3 原生直出，支持透明通道、风格复制、人物替换与精准空间控制",
      supports_img2img: true,
      max_batch: 4,
    },
    {
      id: "seedream-5-flash",
      name: "Seedream 5 Flash",
      provider: "gemini",
      upstream_model: "seedream-5-flash",
      points_cost: 10,
      allow_bonus_points: true,
      badge: "中文美学 · ¥1/张",
      tagline: "中文提示词原生理解，插画与商业质感兼备、构图稳定",
      supports_img2img: true,
      max_batch: 4,
    },
    {
      id: "flux-pro",
      name: "Flux 1.1 Pro",
      provider: "gemini",
      upstream_model: "flux-1.1-pro",
      points_cost: 15,
      allow_bonus_points: false,
      badge: "写实旗舰",
      tagline: "哈苏中画幅级商业摄影质感与精细细节，适合海报与写实人像",
      supports_img2img: false,
      max_batch: 2,
    },
    {
      id: "gpt-image-1",
      name: "GPT Image 1",
      provider: "gemini",
      upstream_model: "gpt-image-1",
      points_cost: 20,
      allow_bonus_points: false,
      badge: "精准文字",
      tagline: "强指令遵循与画面内中英文海报排版能力",
      supports_img2img: true,
      max_batch: 2,
    },
    {
      id: "anima-local",
      name: "Anima 二次元",
      provider: "gemini",
      upstream_model: "anima-v2",
      points_cost: 5,
      allow_bonus_points: true,
      badge: "¥0.5/张 · 超值",
      tagline: "低门槛二次元插画模型，轻松批量出立绘与头像",
      supports_img2img: false,
      max_batch: 4,
    },
  ],
  aspect_ratios: {
    "1:1": { size: "1024x1024", width: 1024, height: 1024, label: "1:1 头像/方图" },
    "3:4": { size: "1024x1365", width: 1024, height: 1365, label: "3:4 立绘/竖版" },
    "4:3": { size: "1365x1024", width: 1365, height: 1024, label: "4:3 插画/横版" },
    "16:9": { size: "1536x864", width: 1536, height: 864, label: "16:9 壁纸/封面" },
    "9:16": { size: "864x1536", width: 864, height: 1536, label: "9:16 手机壁纸" },
  },
  templates: [
    {
      id: "cyber-rain",
      title: "赛博雨夜少女",
      category: "二次元",
      model_id: "nano-banana",
      aspect_ratio: "3:4",
      accent: "from-cyan-500/30 via-indigo-500/20 to-fuchsia-500/30",
      prompt:
        "anime illustration of a silver-haired girl holding a transparent umbrella on a neon-lit cyberpunk rainy street at night, glowing cyan and magenta reflections on wet asphalt, cinematic volumetric lighting, ultra detailed, 8k",
      negative_prompt: "lowres, blurry, extra fingers, watermark, text",
    },
    {
      id: "editorial-product",
      title: "极简棚拍产品海报",
      category: "商业设计",
      model_id: "flux-pro",
      aspect_ratio: "4:3",
      accent: "from-amber-500/30 via-stone-500/20 to-emerald-500/30",
      prompt:
        "minimalist luxury studio product photography of a frosted glass perfume bottle resting on raw volcanic stone, warm golden hour rim lighting, soft caustics, architectural shadows, Hasselblad medium format, razor sharp focus",
      negative_prompt: "cluttered background, harsh flash, distorted reflections, logo",
    },
    {
      id: "ghibli-train",
      title: "海边列车水彩绘本",
      category: "治愈插画",
      model_id: "anima-local",
      aspect_ratio: "16:9",
      accent: "from-sky-500/30 via-teal-500/20 to-amber-400/30",
      prompt:
        "hand-painted watercolor anime scenery of a retro coastal train gliding across shallow sparkling turquoise ocean tracks, towering summer cumulus clouds, warm sunlight, nostalgic studio illustration style",
      negative_prompt: "3d render, photorealistic, dark, noisy, low quality",
    },
    {
      id: "poster-typography",
      title: "双语潮流展海报",
      category: "文字排版",
      model_id: "gpt-image-1",
      aspect_ratio: "3:4",
      accent: "from-rose-500/30 via-violet-500/20 to-indigo-500/30",
      prompt:
        "Swiss international style graphic design poster with bold typography reading 'LILYCO STUDIO 2026', geometric iridescent glass ribbon floating over deep matte charcoal paper texture, crisp layout, gallery print quality",
      negative_prompt: "misspelled text, cluttered, blurry letters",
    },
    {
      id: "isometric-icon",
      title: "等距 3D 磨砂图标",
      category: "UI 图标",
      model_id: "seedream-5-flash",
      aspect_ratio: "1:1",
      accent: "from-emerald-500/30 via-cyan-500/20 to-blue-500/30",
      prompt:
        "isometric 3D frosted glass app icon of a glowing prism camera with soft neon emerald and indigo internal refraction, centered on dark obsidian studio backdrop, octane render, smooth bevels",
      negative_prompt: "flat 2d, pixelated, watermark, text",
    },
    {
      id: "pixel-cafe",
      title: "深夜像素咖啡馆",
      category: "像素艺术",
      model_id: "anima-local",
      aspect_ratio: "16:9",
      accent: "from-purple-500/30 via-pink-500/20 to-amber-500/30",
      prompt:
        "cozy late-night retro pixel art corner cafe in Tokyo during gentle snowfall, warm amber glow from windows, steaming coffee cups, glowing vending machine outside, crisp 16-bit palette, lo-fi atmosphere",
      negative_prompt: "blurry, anti-aliased mess, 3d, realistic photo",
    },
  ],
};

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    const token = localStorage.getItem("lilyco42_wallet_session");
    if (token && !/\s/.test(token)) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    /* ignore storage restrictions */
  }
  return headers;
}

export const imageApi = {
  async me(): Promise<AccountProfile | null> {
    try {
      const resp = await fetch("/api/v1/image/me", {
        headers: authHeaders(),
        credentials: "include",
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        ok?: boolean;
        user?: AccountProfile["user"];
        points?: number;
        free_trial_limit?: number;
        free_trials_remaining?: number;
        ai_membership?: AiMembershipSummary;
      };
      if (!data.ok || !data.user) return null;
      return {
        user: data.user,
        points: Number(data.points ?? 0),
        free_trial_limit: Number(data.free_trial_limit ?? 2),
        free_trials_remaining: Number(data.free_trials_remaining ?? 0),
        ai_membership: data.ai_membership,
      };
    } catch {
      return null;
    }
  },

  async login(account: string, password: string): Promise<void> {
    const resp = await fetch("/api/v1/image/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ account, password }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; sub_token?: string; message?: string };
    if (!resp.ok || !data.ok) {
      throw new Error(data.message ?? "登录失败，请检查账号或密码");
    }
    if (data.sub_token) {
      try {
        localStorage.setItem("lilyco42_wallet_session", data.sub_token);
      } catch {
        /* ignore */
      }
    }
  },

  async logout(): Promise<void> {
    await fetch("/api/v1/image/auth/logout", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
    }).catch(() => {});
    try {
      localStorage.removeItem("lilyco42_wallet_session");
    } catch {
      /* ignore */
    }
  },

  async catalog(): Promise<CatalogResponse> {
    try {
      const resp = await fetch("/api/v1/image/models", { headers: { Accept: "application/json" } });
      if (!resp.ok) return FALLBACK_CATALOG;
      const data = (await resp.json()) as Partial<CatalogResponse> & { ok?: boolean };
      if (!data.ok || !Array.isArray(data.models)) return FALLBACK_CATALOG;
      return {
        models: data.models,
        aspect_ratios: data.aspect_ratios ?? FALLBACK_CATALOG.aspect_ratios,
        templates: data.templates ?? FALLBACK_CATALOG.templates,
      };
    } catch {
      return FALLBACK_CATALOG;
    }
  },

  async assist(idea: string, styleHint: string): Promise<AssistResult> {
    const resp = await fetch("/api/v1/image/assist", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ idea, style_hint: styleHint }),
    });
    const data = (await resp.json()) as AssistResult & { ok?: boolean; message?: string };
    if (!resp.ok || !data.ok) {
      throw new Error(data.message ?? "AI 帮画暂时不可用");
    }
    return data;
  },

  async reversePrompt(
    imageDataUrl: string,
    mode: "full" | "style" | "swap" = "full",
  ): Promise<ReversePromptResult> {
    const resp = await fetch("/api/v1/image/reverse-prompt", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify({ image_data_url: imageDataUrl, mode }),
    });
    const data = (await resp.json().catch(() => ({}))) as ReversePromptResult & {
      ok?: boolean;
      message?: string;
    };
    if (!resp.ok || !data.ok) {
      throw new Error(data.message ?? `反推提示词失败（HTTP ${resp.status}）`);
    }
    return data;
  },

  async generate(body: {
    prompt: string;
    negative_prompt: string;
    reference_image?: string;
    reference_images?: string[];
    reference_mode?: ReferenceMode;
    model_id: string;
    aspect_ratio: string;
    idempotency_key: string;
  }): Promise<ImageJob> {
    const resp = await fetch("/api/v1/image/generate", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify(body),
    });
    const data = (await resp.json()) as { ok?: boolean; job?: ImageJob; message?: string };
    if (!resp.ok || !data.ok || !data.job) {
      throw new Error(data.message ?? `生成失败（HTTP ${resp.status}）`);
    }
    return data.job;
  },

  async chat(
    model: string,
    messages: ChatMessage[],
  ): Promise<{ reply: string; model: string; ai_membership?: AiMembershipSummary }> {
    const resp = await fetch("/api/v1/ai/chat", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify({ model, messages, stream: false }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      reply?: string;
      model?: string;
      message?: string;
      ai_membership?: AiMembershipSummary;
    };
    if (!resp.ok || !data.ok) {
      throw new Error(data.message ?? `AI 对话失败（HTTP ${resp.status}）`);
    }
    return { reply: data.reply ?? "", model: data.model ?? model, ai_membership: data.ai_membership };
  },

  async tts(text: string, voice = "alloy"): Promise<Blob> {
    const resp = await fetch("/api/v1/ai/tts", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify({ text, voice }),
    });
    if (!resp.ok) {
      const data = (await resp.json().catch(() => ({}))) as { message?: string };
      throw new Error(data.message ?? `语音合成失败（HTTP ${resp.status}）`);
    }
    return resp.blob();
  },

  async listApiKeys(): Promise<{ base_url: string; keys: AiApiKeyItem[] }> {
    const resp = await fetch("/api/v1/ai/keys", {
      headers: authHeaders(),
      credentials: "include",
    });
    if (!resp.ok) return { base_url: `${location.origin}/v1`, keys: [] };
    const data = (await resp.json()) as { base_url?: string; keys?: AiApiKeyItem[] };
    return { base_url: data.base_url || `${location.origin}/v1`, keys: Array.isArray(data.keys) ? data.keys : [] };
  },

  async createApiKey(label: string): Promise<{ api_key: string; id: string; label: string; key_prefix: string }> {
    const resp = await fetch("/api/v1/ai/keys", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify({ label }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      key?: { api_key: string; id: string; label: string; key_prefix: string };
    };
    if (!resp.ok || !data.ok || !data.key) {
      throw new Error(data.message ?? "创建 API Key 失败");
    }
    return data.key;
  },

  async revokeApiKey(id: string): Promise<void> {
    const resp = await fetch(`/api/v1/ai/keys/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(),
      credentials: "include",
    });
    if (!resp.ok) throw new Error("吊销失败");
  },

  async visionTranslate(
    imageDataUrl: string,
    target = "zh-CN",
  ): Promise<{
    summary: string;
    bubbles: { speaker: string; original: string; translated: string }[];
    cached?: boolean;
  }> {
    const resp = await fetch("/api/v1/ai/vision-translate", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify({ image_data_url: imageDataUrl, target }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      summary?: string;
      bubbles?: { speaker: string; original: string; translated: string }[];
      cached?: boolean;
    };
    if (!resp.ok || !data.ok) {
      throw new Error(data.message ?? `漫画页翻译失败（HTTP ${resp.status}）`);
    }
    return {
      summary: data.summary ?? "",
      bubbles: Array.isArray(data.bubbles) ? data.bubbles : [],
      cached: data.cached,
    };
  },

  async listJobs(): Promise<ImageJob[]> {
    const resp = await fetch("/api/v1/image/jobs", {
      headers: authHeaders(),
      credentials: "include",
    });
    if (resp.status === 401) return [];
    const data = (await resp.json()) as { ok?: boolean; jobs?: ImageJob[] };
    return Array.isArray(data.jobs) ? data.jobs : [];
  },

  async deleteJob(id: string): Promise<void> {
    const resp = await fetch(`/api/v1/image/jobs/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(),
      credentials: "include",
    });
    if (!resp.ok) throw new Error("删除作品失败");
  },
};
