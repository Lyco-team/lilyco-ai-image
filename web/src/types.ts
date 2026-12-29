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

export interface DailyBonusState {
  day_ymd: string;
  claimed: boolean;
  grant_min?: number;
  grant_max?: number;
  grant_amount: number;
  granted_points: number;
  spent_points: number;
  remaining_points: number;
  reset_at: number;
  seconds_until_reset: number;
}

export interface StoryModelOption {
  id: string;
  name: string;
  points_cost: number;
  member_points_cost: number;
  badge: string;
  tagline: string;
}

export interface StoryCard {
  id: string;
  name: string;
  category: string;
  tags: string[];
  accent: string;
  tagline: string;
  world: string;
  persona: string;
  scenario: string;
  opening: string;
  opening_choices: string[];
  opening_scene_prompt: string;
  style: string;
  avatar_data_url?: string;
  imported?: boolean;
}

export interface StoryTurnResult {
  model: string;
  narrative: string;
  choices: string[];
  scene_prompt: string;
  mood: string;
  status_cue: string;
  turn_cost: number;
  bonus_used: number;
  wallet_cost: number;
  daily_bonus?: DailyBonusState;
  wallet_points?: number;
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
  daily_bonus?: DailyBonusState;
}
