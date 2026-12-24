// Canonical model & inspiration template catalog (mirrors config/models.toml).

export const FREE_TRIAL_LIMIT = 2;

export const MODELS = [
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
    name: "Nano Banana Pro · 写实",
    provider: "gemini",
    upstream_model: "gemini-3-pro-image",
    points_cost: 15,
    allow_bonus_points: false,
    badge: "Pro 旗舰",
    tagline: "Google Gemini 3 Pro Image 旗舰引擎，哈苏中画幅级写实人像与棚拍商业质感",
    supports_img2img: true,
    max_batch: 2,
  },
  {
    id: "gpt-image-1",
    name: "GPT Image / 精准排版",
    provider: "gemini",
    upstream_model: "gemini-3-pro-image",
    points_cost: 20,
    allow_bonus_points: false,
    badge: "精准文字",
    tagline: "强指令遵循与画面内中英文海报排版能力，支持参考图重绘",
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
    tagline: "低门槛二次元插画模型，支持学习原画与换角立绘",
    supports_img2img: true,
    max_batch: 4,
  },
];

export const MODEL_BY_ID = new Map(MODELS.map((m) => [m.id, m]));

export const ASPECT_RATIOS = {
  "1:1": { size: "1024x1024", width: 1024, height: 1024, label: "1:1 头像/方图" },
  "3:4": { size: "1024x1365", width: 1024, height: 1365, label: "3:4 立绘/竖版" },
  "4:3": { size: "1365x1024", width: 1365, height: 1024, label: "4:3 插画/横版" },
  "16:9": { size: "1536x864", width: 1536, height: 864, label: "16:9 壁纸/封面" },
  "9:16": { size: "864x1536", width: 864, height: 1536, label: "9:16 手机壁纸" },
};

export const TEMPLATES = [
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
];
