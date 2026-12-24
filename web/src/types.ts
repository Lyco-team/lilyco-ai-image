export interface ImageModel {
  id: string;
  name: string;
  name_en?: string;
  provider: string;
  upstream_model: string;
  points_cost: number;
  allow_bonus_points: boolean;
  badge: string;
  badge_en?: string;
  tagline: string;
  tagline_en?: string;
  supports_img2img: boolean;
  max_batch: number;
}

export interface AspectRatioOption {
  size: string;
  width: number;
  height: number;
  label: string;
  label_en?: string;
}

export interface InspirationTemplate {
  id: string;
  title: string;
  title_en?: string;
  category: string;
  category_en?: string;
  model_id: string;
  aspect_ratio: string;
  accent: string;
  prompt: string;
  negative_prompt: string;
}

export interface ImageJob {
  id: string;
  user_id: number;
  username: string;
  model_id: string;
  prompt: string;
  negative_prompt: string;
  aspect_ratio: string;
  points_cost: number;
  status: string;
  mode: "live" | "preview" | string;
  image_url: string;
  created_at: number;
}

export type ReferenceMode = "img2img" | "style_transfer" | "character_swap" | "art_study";

export interface StyleDna {
  art_style: string;
  brushwork_medium: string;
  color_palette: string;
  lighting: string;
  composition_camera: string;
  subject_breakdown: string;
}

export interface ReversePromptResult {
  mode: string;
  prompt_zh: string;
  prompt_en: string;
  negative_prompt: string;
  recommended_model: string;
  aspect_ratio: string;
  reusable_style_prompt: string;
  style_dna: StyleDna;
  study_notes: string[];
  source: string;
  cached?: boolean;
}

export interface AssistResult {
  prompt: string;
  negative_prompt: string;
  recommended_model: string;
  aspect_ratio: string;
  summary: string;
  source: string;
}

export interface CatalogResponse {
  models: ImageModel[];
  aspect_ratios: Record<string, AspectRatioOption>;
  templates: InspirationTemplate[];
}

export interface AiMembershipSummary {
  tier: "free" | "go" | "pro" | "max" | string;
  label: string;
  label_en: string;
  active: boolean;
  expire_at: number;
  image_discount: number;
  tts_max_chars: number;
  daily_limits: { flash: number; pro: number; image_free: number; tts: number };
  daily_used: { flash: number; pro: number; image_free: number; tts: number };
  daily_remaining: { flash: number; pro: number; image_free: number; tts: number };
}

export interface AiApiKeyItem {
  id: string;
  label: string;
  key_prefix: string;
  last_used_at: number;
  req_count: number;
  created_at: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  model?: string;
}

export interface AccountProfile {
  user: {
    id: number;
    username: string;
    email: string;
  };
  points: number;
  free_trial_limit?: number;
  free_trials_remaining?: number;
  ai_membership?: AiMembershipSummary;
}
