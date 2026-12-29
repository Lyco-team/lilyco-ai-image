import type {
  AccountProfile,
  AiApiKeyItem,
  AiMembershipSummary,
  AssistResult,
  CatalogResponse,
  ChatMessage,
  DailyBonusState,
  ImageJob,
  ReferenceMode,
  ReversePromptResult,
  StoryCard,
  StoryModelOption,
  StoryTurnResult,
} from "./types";

export class PointsShortfallError extends Error {
  readonly code = "E_POINTS";
  readonly shortfallPoints: number;
  readonly dailyBonus?: DailyBonusState;
  constructor(message: string, shortfallPoints = 10, dailyBonus?: DailyBonusState) {
    super(message);
    this.name = "PointsShortfallError";
    this.shortfallPoints = shortfallPoints;
    this.dailyBonus = dailyBonus;
  }
}

const WALLET_API_ORIGIN = "https://lilyco42.top";

const FALLBACK_CATALOG: CatalogResponse = {
  models: [
    {
      id: "nano-banana",
      name: "Nano Banana 3",
      name_en: "Nano Banana 3",
      provider: "gemini",
      upstream_model: "gemini-nano-banana-3",
      points_cost: 10,
      allow_bonus_points: true,
      badge: "Google 最新 · ¥1/张",
      badge_en: "Google Latest · 10 pts",
      tagline: "Google Vertex AI Nano Banana 3 原生直出，支持透明通道、风格复制、人物替换与精准空间控制",
      tagline_en:
        "Google Vertex AI Nano Banana 3 native output with alpha transparency, style copy, character swap & spatial control",
      supports_img2img: true,
      max_batch: 4,
    },
    {
      id: "seedream-5-flash",
      name: "Seedream 5 Flash",
      name_en: "Seedream 5 Flash",
      provider: "gemini",
      upstream_model: "seedream-5-flash",
      points_cost: 10,
      allow_bonus_points: true,
      badge: "中文美学 · ¥1/张",
      badge_en: "Illustration · 10 pts",
      tagline: "中文提示词原生理解，插画与商业质感兼备、构图稳定",
      tagline_en: "Refined illustration & commercial aesthetic lighting with stable composition",
      supports_img2img: true,
      max_batch: 4,
    },
    {
      id: "flux-pro",
      name: "Nano Banana Pro · 写实",
      name_en: "Nano Banana Pro · Photo",
      provider: "gemini",
      upstream_model: "gemini-3-pro-image",
      points_cost: 15,
      allow_bonus_points: false,
      badge: "Pro 旗舰",
      badge_en: "Pro Flagship",
      tagline: "Google Gemini 3 Pro Image 旗舰引擎，哈苏中画幅级写实人像与棚拍商业质感",
      tagline_en:
        "Google Gemini 3 Pro Image flagship engine for Hasselblad-grade photoreal portraits & commercial studio shoots",
      supports_img2img: true,
      max_batch: 2,
    },
    {
      id: "gpt-image-1",
      name: "GPT Image / 精准排版",
      name_en: "GPT Image / Typography",
      provider: "gemini",
      upstream_model: "gemini-3-pro-image",
      points_cost: 20,
      allow_bonus_points: false,
      badge: "精准文字",
      badge_en: "Crisp Text",
      tagline: "强指令遵循与画面内中英文海报排版能力，支持参考图重绘",
      tagline_en: "Strict instruction adherence and sharp bilingual poster typography with reference-image editing",
      supports_img2img: true,
      max_batch: 2,
    },
    {
      id: "anima-local",
      name: "Anima 二次元",
      name_en: "Anima Anime",
      provider: "gemini",
      upstream_model: "anima-v2",
      points_cost: 5,
      allow_bonus_points: true,
      badge: "¥0.5/张 · 超值",
      badge_en: "Best Value · 5 pts",
      tagline: "低门槛二次元插画模型，支持学习原画与换角立绘",
      tagline_en: "Budget-friendly anime illustration model supporting art study and character-swap portraits",
      supports_img2img: true,
      max_batch: 4,
    },
  ],
  aspect_ratios: {
    "1:1": { size: "1024x1024", width: 1024, height: 1024, label: "1:1 头像/方图", label_en: "1:1 Square / Avatar" },
    "3:4": { size: "1024x1365", width: 1024, height: 1365, label: "3:4 立绘/竖版", label_en: "3:4 Portrait" },
    "4:3": { size: "1365x1024", width: 1365, height: 1024, label: "4:3 插画/横版", label_en: "4:3 Landscape" },
    "16:9": { size: "1536x864", width: 1536, height: 864, label: "16:9 壁纸/封面", label_en: "16:9 Widescreen" },
    "9:16": { size: "864x1536", width: 864, height: 1536, label: "9:16 手机壁纸", label_en: "9:16 Mobile Story" },
  },
  templates: [
    {
      id: "cyber-rain",
      title: "赛博雨夜少女",
      title_en: "Cyberpunk Rainy Night Girl",
      category: "二次元",
      category_en: "Anime",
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
      title_en: "Minimalist Studio Product Shot",
      category: "商业设计",
      category_en: "Commercial",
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
      title_en: "Coastal Train Watercolor",
      category: "治愈插画",
      category_en: "Illustration",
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
      title_en: "Swiss Editorial Exhibition Poster",
      category: "文字排版",
      category_en: "Typography",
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
      title_en: "Isometric 3D Glass App Icon",
      category: "UI 图标",
      category_en: "UI Icon",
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
      title_en: "Late-Night Pixel Art Cafe",
      category: "像素艺术",
      category_en: "Pixel Art",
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
        daily_bonus?: DailyBonusState;
      };
      if (!data.ok || !data.user) return null;
      return {
        user: data.user,
        points: Number(data.points ?? 0),
        free_trial_limit: Number(data.free_trial_limit ?? 2),
        free_trials_remaining: Number(data.free_trials_remaining ?? 0),
        ai_membership: data.ai_membership,
        daily_bonus: data.daily_bonus,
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
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      job?: ImageJob;
      code?: string;
      shortfall_points?: number;
      daily_bonus?: DailyBonusState;
      message?: string;
    };
    if (resp.status === 402 && data.code === "E_POINTS") {
      throw new PointsShortfallError(
        data.message ?? "积分不足，请先领取今日体验点或充值积分",
        Number(data.shortfall_points ?? 10),
        data.daily_bonus,
      );
    }
    if (!resp.ok || !data.ok || !data.job) {
      throw new Error(data.message ?? `生成失败（HTTP ${resp.status}）`);
    }
    return data.job;
  },

  async claimDailyBonus(): Promise<{ newly_claimed: boolean; daily_bonus: DailyBonusState; wallet_points: number }> {
    const resp = await fetch("/api/v1/ai/daily-bonus/claim", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      newly_claimed?: boolean;
      daily_bonus?: DailyBonusState;
      wallet_points?: number;
      message?: string;
    };
    if (!resp.ok || !data.ok || !data.daily_bonus) {
      throw new Error(data.message ?? "领取每日体验点失败");
    }
    return {
      newly_claimed: Boolean(data.newly_claimed),
      daily_bonus: data.daily_bonus,
      wallet_points: Number(data.wallet_points ?? 0),
    };
  },

  async storyCatalog(): Promise<{ cards: StoryCard[]; models: StoryModelOption[] }> {
    const resp = await fetch("/api/v1/story/cards", { headers: { Accept: "application/json" } });
    if (!resp.ok) return { cards: [], models: [] };
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      cards?: StoryCard[];
      models?: StoryModelOption[];
    };
    return {
      cards: Array.isArray(data.cards) ? data.cards : [],
      models: Array.isArray(data.models) ? data.models : [],
    };
  },

  async storyTurn(payload: {
    model: string;
    card: Pick<StoryCard, "name" | "world" | "persona" | "scenario" | "style">;
    history: { role: "user" | "assistant"; content: string }[];
    action: string;
    locale: string;
  }): Promise<StoryTurnResult> {
    const resp = await fetch("/api/v1/story/turn", {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as StoryTurnResult & {
      ok?: boolean;
      code?: string;
      shortfall_points?: number;
      message?: string;
    };
    if (resp.status === 402 && data.code === "E_POINTS") {
      throw new PointsShortfallError(
        data.message ?? "体验点与积分不足，立即充值继续剧情",
        Number(data.shortfall_points ?? 5),
        data.daily_bonus,
      );
    }
    if (!resp.ok || !data.ok) {
      throw new Error(data.message ?? `剧情推进失败（HTTP ${resp.status}）`);
    }
    return data;
  },

  async createWechatTopup(amountFen: number, planName: string): Promise<{
    order_no: string;
    code_url: string;
    amount_fen: number;
    points_credit: number;
  }> {
    const ref = `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const resp = await fetch(`${WALLET_API_ORIGIN}/wallet-api/api/payments/wechat/intents`, {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify({ amount_fen: amountFen, reference: ref, plan_name: planName }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      order_no?: string;
      code_url?: string;
      amount_fen?: number;
      points_credit?: number;
      message?: string;
    };
    if (!resp.ok || !data.ok || !data.code_url || !data.order_no) {
      throw new Error(data.message ?? "微信收款码生成失败，请稍后重试");
    }
    return {
      order_no: data.order_no,
      code_url: data.code_url,
      amount_fen: Number(data.amount_fen ?? amountFen),
      points_credit: Number(data.points_credit ?? Math.round(amountFen / 10)),
    };
  },

  async checkWechatTopup(orderNo: string): Promise<{ status: string }> {
    const resp = await fetch(
      `${WALLET_API_ORIGIN}/wallet-api/api/payments/wechat/orders/${encodeURIComponent(orderNo)}/check`,
      {
        method: "POST",
        headers: authHeaders(),
        credentials: "include",
        body: JSON.stringify({ order_no: orderNo }),
      },
    );
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; status?: string };
    return { status: String(data.status || "pending") };
  },

  async createAlipayTopup(amountCny: number, planName: string): Promise<{
    order_no: string;
    payment_url: string;
    points_credit: number;
  }> {
    const ref = `draw_ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const resp = await fetch(`${WALLET_API_ORIGIN}/wallet-api/api/payments/alipay/intents`, {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
      body: JSON.stringify({
        amount_cny: amountCny,
        reference: ref,
        plan_name: planName,
        return_url: window.location.href,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      order_no?: string;
      payment_url?: string;
      points_credit?: number;
      message?: string;
    };
    if (!resp.ok || !data.ok || !data.payment_url || !data.order_no) {
      throw new Error(data.message ?? "支付宝收银台创建失败，请稍后重试");
    }
    return {
      order_no: data.order_no,
      payment_url: data.payment_url,
      points_credit: Number(data.points_credit ?? Math.round(amountCny * 10)),
    };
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
