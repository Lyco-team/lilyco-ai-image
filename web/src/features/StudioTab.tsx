import { useState } from "react";
import { BookOpen, Check, Copy, Crown, Download, Gift, Image as ImageIcon, KeyRound, Loader2, Palette, ScanSearch, ShoppingBag, Sparkles, UserCheck, UserRoundPen, Wallet, Wand2 } from "lucide-react";
import { urlToImageDataUrl } from "../lib/imageFile";
import type { AccountProfile, AspectRatioOption, ImageJob, ImageModel, ReferenceMode } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";
import { ReferenceWorkbench } from "./ReferenceWorkbench";

export interface StudioDraft {
  modelId: string;
  aspectRatio: string;
  prompt: string;
  negativePrompt: string;
  referenceImage?: string;
  subjectImage?: string;
  referenceMode: ReferenceMode;
}

export interface StudioRunState {
  busy: boolean;
  error: string | null;
  latestJob: ImageJob | null;
}

export interface StudioActions {
  onUpdateDraft: (patch: Partial<StudioDraft>) => void;
  onGenerate: () => void;
  onOpenAssist: () => void;
  onOpenChat: () => void;
  onOpenLogin: () => void;
}

const COMMERCIAL_SCENARIOS = [
  {
    id: "ecom-studio",
    badge: "省 ¥2000 棚拍",
    title: "电商商品场景大片",
    desc: "上传手机实拍白底/桌面图，一键出亚马逊/小红书商业棚拍主图",
    modelId: "nano-banana",
    aspectRatio: "4:3",
    prompt:
      "Preserve the exact product shape, logo, and label from the reference photo; place it on a warm travertine stone pedestal with soft golden-hour sunlight, subtle water caustics, minimalist luxury editorial e-commerce photography, Hasselblad medium format, ultra sharp commercial finish",
    negativePrompt: "distorted logo, unreadable text, cluttered background, lowres, watermark",
    icon: ShoppingBag,
  },
  {
    id: "ip-headshot",
    badge: "X / 职场爆款",
    title: "个人 IP / 职场精修头像",
    desc: "上传 1 张自拍，3 秒生成杂志级 LinkedIn / X 主页人像或赛博立绘",
    modelId: "nano-banana",
    aspectRatio: "1:1",
    prompt:
      "Preserve facial identity from the reference photo; clean modern editorial studio headshot, soft natural rim lighting, dark minimalist architectural studio background, 85mm f/1.8 shallow depth of field, authentic skin texture, high-trust founder portrait",
    negativePrompt: "plastic skin, distorted face, extra fingers, watermark, text, blurry",
    icon: UserCheck,
  },
  {
    id: "poster-cover",
    badge: "精准中英排版",
    title: "爆款封面 / 活动海报",
    desc: "小红书 / X Thread / B 站高点击率视觉封面与品牌卖点海报",
    modelId: "gpt-image-1",
    aspectRatio: "3:4",
    prompt:
      "Modern Swiss editorial promotional poster design with bold clean typography, frosted emerald glass geometric accent on deep obsidian textured paper, dramatic studio spotlight, high-contrast layout ready for social media cover",
    negativePrompt: "misspelled text, messy layout, lowres, watermark",
    icon: Sparkles,
  },
] as const;

interface StudioTabProps {
  models: ImageModel[];
  aspectRatios: Record<string, AspectRatioOption>;
  draft: StudioDraft;
  profile: AccountProfile | null;
  run: StudioRunState;
  actions: StudioActions;
}

export function StudioTab({ models, aspectRatios, draft, profile, run, actions }: StudioTabProps) {
  const activeModel = models.find((m) => m.id === draft.modelId) ?? models[0];
  const freeLeft = profile ? Number(profile.free_trials_remaining ?? 0) : 2;
  const freeLimit = profile ? Number(profile.free_trial_limit ?? 2) : 2;
  const mem = profile?.ai_membership;
  const memberFreeLeft = mem ? mem.daily_remaining.image_free : 0;
  const memberDiscount = mem ? mem.image_discount : 1.0;
  const effectiveCost = activeModel ? Math.max(1, Math.round(activeModel.points_cost * memberDiscount)) : 10;
  const isFreeNext = Boolean(profile && (memberFreeLeft > 0 || freeLeft > 0));
  const [copiedCode, setCopiedCode] = useState(false);
  const [reverseTrigger, setReverseTrigger] = useState(0);
  const [previewBusy, setPreviewBusy] = useState(false);

  const hasDualRefs = Boolean(draft.referenceImage && draft.subjectImage);
  const canSubmit =
    Boolean(draft.prompt.trim()) ||
    (hasDualRefs && (draft.referenceMode === "character_swap" || draft.referenceMode === "style_transfer"));

  function copyPromoCode() {
    void navigator.clipboard?.writeText("X20");
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  async function sendPreviewToSlot(slot: 1 | 2, triggerReverse = false) {
    if (!run.latestJob?.image_url || previewBusy) return;
    setPreviewBusy(true);
    try {
      const dataUrl = await urlToImageDataUrl(run.latestJob.image_url);
      if (slot === 1) {
        actions.onUpdateDraft({ referenceImage: dataUrl });
        if (triggerReverse) setReverseTrigger((n) => n + 1);
      } else {
        actions.onUpdateDraft({ subjectImage: dataUrl, referenceMode: "character_swap" });
      }
    } finally {
      setPreviewBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <Gift className="h-4 w-4 shrink-0 text-[var(--lyco-sys-accent)]" />
          {!profile ? (
            <span className="text-[var(--lyco-sys-on-surface)]">
              <strong>新账号免费送 {freeLimit} 张 Google Nano Banana 正版原图</strong>
              <span className="text-[var(--lyco-sys-on-surface-variant)]"> · 后续限时 ¥1/张（微信/支付宝按张充）</span>
            </span>
          ) : memberFreeLeft > 0 && mem ? (
            <span className="text-[var(--lyco-sys-on-surface)]">
              <Crown className="mr-1 inline h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
              <strong>{mem.label} · 今日免费生图剩余 {memberFreeLeft}/{mem.daily_limits.image_free} 张</strong>
              <span className="text-[var(--lyco-sys-on-surface-variant)]"> · 超额享 {Math.round(memberDiscount * 10)} 折积分</span>
            </span>
          ) : freeLeft > 0 ? (
            <span className="text-[var(--lyco-sys-on-surface)]">
              <strong>免费体验剩余 {freeLeft}/{freeLimit} 张</strong>
              <span className="text-[var(--lyco-sys-on-surface-variant)]"> · 本次 Google Nano Banana 实图直出 0 积分</span>
            </span>
          ) : (
            <span className="text-[var(--lyco-sys-on-surface)]">
              <strong>Google Nano Banana 限时 5 折 ¥1/张</strong>
              <span className="text-[var(--lyco-sys-on-surface-variant)]"> · 当前余额 {profile.points} 积分（10 积分 = ¥1）</span>
            </span>
          )}
        </div>
        {!profile ? (
          <Button variant="primary" onClick={actions.onOpenLogin} className="min-h-9 px-3.5 text-xs">
            登录领 2 张免费额度
          </Button>
        ) : (
          <a
            href="https://lilyco42.top/#/wallet"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3.5 text-xs font-semibold text-[var(--lyco-sys-on-surface)] transition hover:bg-[var(--lyco-sys-surface-container-high)]"
          >
            <Wallet className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
            微信 / 支付宝充值 ↗
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {COMMERCIAL_SCENARIOS.map((sc) => {
          const Icon = sc.icon;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() =>
                actions.onUpdateDraft({
                  modelId: sc.modelId,
                  aspectRatio: sc.aspectRatio,
                  prompt: sc.prompt,
                  negativePrompt: sc.negativePrompt,
                })
              }
              className="flex min-h-11 flex-col gap-1 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-3.5 text-left transition hover:border-[var(--lyco-sys-accent)] hover:bg-[var(--lyco-sys-surface-container-low)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--lyco-sys-on-surface)]">
                  <Icon className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                  {sc.title}
                </span>
                <Badge tone="emerald">{sc.badge}</Badge>
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">{sc.desc}</p>
            </button>
          );
        })}
        <button
          type="button"
          onClick={actions.onOpenChat}
          className="flex min-h-11 flex-col gap-1 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-3.5 text-left transition hover:border-[var(--lyco-sys-accent)] hover:bg-[var(--lyco-sys-surface-container-low)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--lyco-sys-on-surface)]">
              <KeyRound className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
              漫画译页 &amp; `/v1` API
            </span>
            <Badge tone="indigo">Gemini 3</Badge>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
            上传生肉漫画页 3 秒出气泡翻译，或签发 OpenAI 兼容 Key 接入 Cursor
          </p>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lyco-sys-accent)]/35 bg-[var(--lyco-sys-accent-container)]/50 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-[var(--lyco-sys-on-surface)]">
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--lyco-sys-accent)]" />
          <span>
            <strong>限时 8 折券码 X20</strong>：AI Go 月卡折后仅 <strong>¥15.9</strong>（含每日 3 张免费 Nano Banana + 80 次 Gemini 3 Flash + 10 次 3.1 Pro + 100 次语音）
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyPromoCode}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] px-2.5 text-[11px] font-semibold text-[var(--lyco-sys-on-surface)]"
          >
            {copiedCode ? <Check className="h-3 w-3 text-[var(--lyco-sys-accent)]" /> : <Copy className="h-3 w-3" />}
            {copiedCode ? "已复制 X20" : "复制 X20"}
          </button>
          <a
            href="https://lilyco42.top/#/memberships"
            className="inline-flex min-h-8 items-center rounded-full bg-[var(--lyco-sys-primary)] px-3 text-[11px] font-semibold text-[var(--lyco-sys-on-primary)]"
          >
            立即开通 ↗
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="space-y-5 p-4 sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">模型选择</h2>
            <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
              支持通用实付积分，Anima 二次元优先使用赠送积分
            </p>
          </div>
          <Button variant="secondary" onClick={actions.onOpenAssist} className="min-h-10 px-3.5 text-xs">
            <Wand2 className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
            不会写词？用 AI 帮画
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {models.map((m) => {
            const selected = m.id === draft.modelId;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={selected}
                onClick={() => actions.onUpdateDraft({ modelId: m.id })}
                className={`flex min-h-11 flex-col gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                  selected
                    ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)]"
                    : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] hover:border-[var(--lyco-sys-outline)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-[var(--lyco-sys-on-surface)]">{m.name}</span>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={m.allow_bonus_points ? "emerald" : "indigo"}>{m.badge}</Badge>
                    <Badge tone="amber">{m.points_cost} 积分</Badge>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
                  {m.tagline}
                </p>
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="studio-prompt"
            className="block text-sm font-medium text-[var(--lyco-sys-on-surface)]"
          >
            画面描述（Prompt）
          </label>
          <textarea
            id="studio-prompt"
            rows={4}
            value={draft.prompt}
            onChange={(e) => actions.onUpdateDraft({ prompt: e.target.value })}
            placeholder="描述主体、场景、光影、画风与镜头，例如：赛博雨夜里的白发少女，撑着透明雨伞，霓虹倒影，电影感体积光…"
            className="w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-3 text-base text-[var(--lyco-sys-on-surface)] transition placeholder:text-[var(--lyco-sys-on-surface-variant)] sm:text-sm"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="studio-neg"
            className="block text-xs font-medium text-[var(--lyco-sys-on-surface-variant)]"
          >
            负向排除词（可选）
          </label>
          <input
            id="studio-neg"
            type="text"
            value={draft.negativePrompt}
            onChange={(e) => actions.onUpdateDraft({ negativePrompt: e.target.value })}
            placeholder="lowres, blurry, extra fingers, watermark"
            className="min-h-11 w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] px-3 text-base text-[var(--lyco-sys-on-surface)] placeholder:text-[var(--lyco-sys-on-surface-variant)] sm:text-sm"
          />
        </div>

        <ReferenceWorkbench
          referenceImage={draft.referenceImage || ""}
          subjectImage={draft.subjectImage || ""}
          referenceMode={draft.referenceMode}
          profile={profile}
          aspectKeys={Object.keys(aspectRatios)}
          onChange={(patch) => actions.onUpdateDraft(patch)}
          onOpenLogin={actions.onOpenLogin}
          reverseTrigger={reverseTrigger}
        />

        <div className="space-y-2">
          <span className="block text-xs font-medium text-[var(--lyco-sys-on-surface-variant)]">
            画面比例
          </span>
          <div className="flex flex-wrap gap-2">
            {Object.entries(aspectRatios).map(([key, cfg]) => {
              const active = key === draft.aspectRatio;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => actions.onUpdateDraft({ aspectRatio: key })}
                  className={`min-h-10 rounded-full border px-3.5 text-xs font-medium transition ${
                    active
                      ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]"
                      : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] text-[var(--lyco-sys-on-surface-variant)] hover:border-[var(--lyco-sys-outline)] hover:text-[var(--lyco-sys-on-surface)]"
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        </div>

        {run.error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--lyco-sys-error-bg)] px-3.5 py-2.5 text-sm text-[var(--lyco-sys-error-fg)]"
          >
            <span>{run.error}</span>
            {run.error.includes("积分不足") && (
              <a
                href="https://lilyco42.top/#/wallet"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-[var(--lyco-sys-primary)] px-3 text-xs font-semibold text-[var(--lyco-sys-on-primary)]"
              >
                <Wallet className="h-3.5 w-3.5" />
                立即充值 ↗
              </a>
            )}
          </div>
        )}

        <Button
          onClick={actions.onGenerate}
          disabled={run.busy || !canSubmit}
          className="w-full min-h-12 text-base"
        >
          {run.busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              正在绘制中…
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              {memberFreeLeft > 0
                ? `AI 会员免费生成 · 今日剩余 ${memberFreeLeft} 张`
                : isFreeNext
                  ? `免费生成 · 剩余 ${freeLeft} 次体验`
                  : `开始生成${activeModel ? ` · ${effectiveCost} 积分` : ""}`}
            </>
          )}
        </Button>
      </Card>

      <Card className="flex flex-col justify-between p-4 sm:p-6 lg:col-span-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">生成预览</h2>
            {run.latestJob && (
              <Badge tone={run.latestJob.mode === "live" ? "emerald" : "amber"}>
                {run.latestJob.mode === "live" ? "实图输出" : "预览模式"}
              </Badge>
            )}
          </div>

          {run.latestJob ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)]">
                <img
                  src={run.latestJob.image_url}
                  alt={run.latestJob.prompt}
                  className="max-h-[460px] w-full object-contain"
                />
              </div>
              <p className="line-clamp-3 text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
                {run.latestJob.prompt}
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={run.latestJob.image_url}
                  download={`${run.latestJob.id}.png`}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3.5 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:bg-[var(--lyco-sys-surface-container-high)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  下载原图
                </a>
                <button
                  type="button"
                  disabled={previewBusy}
                  onClick={() => void sendPreviewToSlot(1, false)}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:border-[var(--lyco-sys-accent)]"
                >
                  <Palette className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                  设为原画/画风
                </button>
                <button
                  type="button"
                  disabled={previewBusy}
                  onClick={() => void sendPreviewToSlot(2, false)}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:border-[var(--lyco-sys-accent)]"
                >
                  <UserRoundPen className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                  设为新人物
                </button>
                <button
                  type="button"
                  disabled={previewBusy}
                  onClick={() => void sendPreviewToSlot(1, true)}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:border-[var(--lyco-sys-accent)]"
                >
                  <ScanSearch className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                  反推提示词
                </button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--lyco-sys-outline)] bg-[var(--lyco-sys-surface-container-low)] p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-accent)]">
                <ImageIcon className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-[var(--lyco-sys-on-surface)]">
                  输入提示词即可开始创作
                </p>
                <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
                  生成记录会自动存入你的个人作品画廊，也可先去「灵感模板」一键做同款。
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>
      </div>
    </div>
  );
}
