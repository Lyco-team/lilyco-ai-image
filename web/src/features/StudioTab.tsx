import { useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Crown,
  Download,
  Gift,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Palette,
  ScanSearch,
  ShoppingBag,
  Sparkles,
  UserCheck,
  UserRoundPen,
  Wallet,
  Wand2,
} from "lucide-react";
import { t, tf, type MessageKey, type ResolvedLocale } from "../i18n";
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

const COMMERCIAL_SCENARIOS: {
  id: string;
  badgeKey: MessageKey;
  titleKey: MessageKey;
  descKey: MessageKey;
  modelId: string;
  aspectRatio: string;
  prompt: string;
  negativePrompt: string;
  icon: typeof ShoppingBag;
}[] = [
  {
    id: "ecom-studio",
    badgeKey: "scEcomBadge",
    titleKey: "scEcomTitle",
    descKey: "scEcomDesc",
    modelId: "nano-banana",
    aspectRatio: "4:3",
    prompt:
      "Preserve the exact product shape, logo, and label from the reference photo; place it on a warm travertine stone pedestal with soft golden-hour sunlight, subtle water caustics, minimalist luxury editorial e-commerce photography, Hasselblad medium format, ultra sharp commercial finish",
    negativePrompt: "distorted logo, unreadable text, cluttered background, lowres, watermark",
    icon: ShoppingBag,
  },
  {
    id: "ip-headshot",
    badgeKey: "scHeadshotBadge",
    titleKey: "scHeadshotTitle",
    descKey: "scHeadshotDesc",
    modelId: "nano-banana",
    aspectRatio: "1:1",
    prompt:
      "Preserve facial identity from the reference photo; clean modern editorial studio headshot, soft natural rim lighting, dark minimalist architectural studio background, 85mm f/1.8 shallow depth of field, authentic skin texture, high-trust founder portrait",
    negativePrompt: "plastic skin, distorted face, extra fingers, watermark, text, blurry",
    icon: UserCheck,
  },
  {
    id: "poster-cover",
    badgeKey: "scPosterBadge",
    titleKey: "scPosterTitle",
    descKey: "scPosterDesc",
    modelId: "gpt-image-1",
    aspectRatio: "3:4",
    prompt:
      "Modern Swiss editorial promotional poster design with bold clean typography, frosted emerald glass geometric accent on deep obsidian textured paper, dramatic studio spotlight, high-contrast layout ready for social media cover",
    negativePrompt: "misspelled text, messy layout, lowres, watermark",
    icon: Sparkles,
  },
];

interface StudioTabProps {
  locale: ResolvedLocale;
  models: ImageModel[];
  aspectRatios: Record<string, AspectRatioOption>;
  draft: StudioDraft;
  profile: AccountProfile | null;
  run: StudioRunState;
  actions: StudioActions;
}

export function StudioTab({ locale, models, aspectRatios, draft, profile, run, actions }: StudioTabProps) {
  const isEn = locale === "en";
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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <Gift className="h-4 w-4 shrink-0 text-[var(--lyco-sys-accent)]" />
          {!profile ? (
            <span className="text-[var(--lyco-sys-on-surface)]">
              <strong>{tf(locale, "studioGuestLead", { count: freeLimit })}</strong>
              <span className="hidden text-[var(--lyco-sys-on-surface-variant)] sm:inline">{t(locale, "studioGuestSub")}</span>
            </span>
          ) : memberFreeLeft > 0 && mem ? (
            <span className="text-[var(--lyco-sys-on-surface)]">
              <Crown className="mr-1 inline h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
              <strong>
                {tf(locale, "studioMemberLead", {
                  tier: isEn ? mem.label_en || mem.label : mem.label,
                  left: memberFreeLeft,
                  limit: mem.daily_limits.image_free,
                })}
              </strong>
              <span className="text-[var(--lyco-sys-on-surface-variant)]">
                {tf(locale, "studioMemberSub", {
                  discount: isEn ? Math.round(memberDiscount * 100) : Math.round(memberDiscount * 10),
                })}
              </span>
            </span>
          ) : freeLeft > 0 ? (
            <span className="text-[var(--lyco-sys-on-surface)]">
              <strong>{tf(locale, "studioTrialLead", { left: freeLeft, limit: freeLimit })}</strong>
              <span className="text-[var(--lyco-sys-on-surface-variant)]">{t(locale, "studioTrialSub")}</span>
            </span>
          ) : (
            <span className="text-[var(--lyco-sys-on-surface)]">
              <strong>{t(locale, "studioBalanceLead")}</strong>
              <span className="text-[var(--lyco-sys-on-surface-variant)]">
                {tf(locale, "studioBalanceSub", { points: profile.points.toLocaleString(locale) })}
              </span>
            </span>
          )}
        </div>
        {!profile ? (
          <Button variant="primary" onClick={actions.onOpenLogin} className="min-h-9 px-3.5 text-xs">
            {t(locale, "studioLoginGiftBtn")}
          </Button>
        ) : (
          <a
            href="https://lilyco42.top/#/wallet"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3.5 text-xs font-semibold text-[var(--lyco-sys-on-surface)] transition hover:bg-[var(--lyco-sys-surface-container-high)]"
          >
            <Wallet className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
            {t(locale, "studioTopupBtn")}
          </a>
        )}
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-2.5 sm:overflow-visible sm:pb-0 lg:grid-cols-4">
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
              className="flex min-h-11 min-w-[190px] shrink-0 flex-col gap-1 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-2.5 text-left transition hover:border-[var(--lyco-sys-accent)] hover:bg-[var(--lyco-sys-surface-container-low)] sm:min-w-0 sm:p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--lyco-sys-on-surface)]">
                  <Icon className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                  {t(locale, sc.titleKey)}
                </span>
                <Badge tone="emerald">{t(locale, sc.badgeKey)}</Badge>
              </div>
              <p className="hidden text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)] sm:block">
                {t(locale, sc.descKey)}
              </p>
            </button>
          );
        })}
        <button
          type="button"
          onClick={actions.onOpenChat}
          className="flex min-h-11 min-w-[190px] shrink-0 flex-col gap-1 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-2.5 text-left transition hover:border-[var(--lyco-sys-accent)] hover:bg-[var(--lyco-sys-surface-container-low)] sm:min-w-0 sm:p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--lyco-sys-on-surface)]">
              <KeyRound className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
              {t(locale, "scMangaTitle")}
            </span>
            <Badge tone="indigo">{t(locale, "scMangaBadge")}</Badge>
          </div>
          <p className="hidden text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)] sm:block">
            {t(locale, "scMangaDesc")}
          </p>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lyco-sys-accent)]/35 bg-[var(--lyco-sys-accent-container)]/50 px-3 py-2 text-xs sm:px-4 sm:py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[var(--lyco-sys-on-surface)]">
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--lyco-sys-accent)]" />
          <span>
            <strong>{t(locale, "promoX20Lead")}</strong>
            {t(locale, "promoX20Desc")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyPromoCode}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] px-2.5 text-xs font-semibold text-[var(--lyco-sys-on-surface)]"
          >
            {copiedCode ? <Check className="h-3 w-3 text-[var(--lyco-sys-accent)]" /> : <Copy className="h-3 w-3" />}
            {copiedCode ? t(locale, "promoCopiedX20") : t(locale, "promoCopyX20")}
          </button>
          <a
            href="https://lilyco42.top/#/memberships"
            className="inline-flex min-h-8 items-center rounded-full bg-[var(--lyco-sys-primary)] px-3 text-xs font-semibold text-[var(--lyco-sys-on-primary)]"
          >
            {t(locale, "promoSubscribeNow")}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col gap-4 p-4 sm:gap-5 sm:p-6 lg:col-span-7">
          <div className="order-4 flex flex-wrap items-center justify-between gap-2 sm:order-1">
            <div>
              <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
                {t(locale, "studioModelTitle")}
              </h2>
              <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
                {t(locale, "studioModelSub")}
              </p>
            </div>
            <Button variant="secondary" onClick={actions.onOpenAssist} className="min-h-10 px-3.5 text-xs">
              <Wand2 className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
              {t(locale, "studioAssistBtn")}
            </Button>
          </div>

          <div className="no-scrollbar order-5 flex gap-2 overflow-x-auto pb-1 sm:order-2 sm:grid sm:grid-cols-2 sm:gap-2.5 sm:overflow-visible sm:pb-0">
            {models.map((m) => {
              const selected = m.id === draft.modelId;
              const modelName = isEn ? m.name_en || m.name : m.name;
              const modelBadge = isEn ? m.badge_en || m.badge : m.badge;
              const modelTagline = isEn ? m.tagline_en || m.tagline : m.tagline;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => actions.onUpdateDraft({ modelId: m.id })}
                  className={`flex min-h-11 min-w-[210px] shrink-0 flex-col gap-1.5 rounded-2xl border p-3 text-left transition sm:min-w-0 sm:p-3.5 ${
                    selected
                      ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)]"
                      : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] hover:border-[var(--lyco-sys-outline)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-[var(--lyco-sys-on-surface)]">{modelName}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={m.allow_bonus_points ? "emerald" : "indigo"}>{modelBadge}</Badge>
                      <Badge tone="amber">
                        {m.points_cost} {t(locale, "studioPtsUnit")}
                      </Badge>
                    </div>
                  </div>
                  <p className="hidden text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)] sm:block">
                    {modelTagline}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="order-1 space-y-2 sm:order-3">
            <label
              htmlFor="studio-prompt"
              className="block text-sm font-medium text-[var(--lyco-sys-on-surface)]"
            >
              {t(locale, "studioPromptLabel")}
            </label>
            <textarea
              id="studio-prompt"
              rows={4}
              value={draft.prompt}
              onChange={(e) => actions.onUpdateDraft({ prompt: e.target.value })}
              placeholder={t(locale, "studioPromptPlaceholder")}
              className="w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-3 text-base text-[var(--lyco-sys-on-surface)] transition placeholder:text-[var(--lyco-sys-on-surface-variant)] sm:text-sm"
            />
          </div>

          <div className="order-2 space-y-2 sm:order-4">
            <label
              htmlFor="studio-neg"
              className="block text-xs font-medium text-[var(--lyco-sys-on-surface-variant)]"
            >
              {t(locale, "studioNegLabel")}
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

          <div className="order-8 sm:order-5">
          <ReferenceWorkbench
            locale={locale}
            referenceImage={draft.referenceImage || ""}
            subjectImage={draft.subjectImage || ""}
            referenceMode={draft.referenceMode}
            profile={profile}
            aspectKeys={Object.keys(aspectRatios)}
            onChange={(patch) => actions.onUpdateDraft(patch)}
            onOpenLogin={actions.onOpenLogin}
            reverseTrigger={reverseTrigger}
          />
          </div>

          <div className="order-3 space-y-2 sm:order-6">
            <span className="block text-xs font-medium text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "studioAspectLabel")}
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
                    {isEn ? cfg.label_en || key : cfg.label}
                  </button>
                );
              })}
            </div>
          </div>

          {run.error && (
            <div
              role="alert"
              className="order-6 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--lyco-sys-error-bg)] px-3.5 py-2.5 text-sm text-[var(--lyco-sys-error-fg)] sm:order-7"
            >
              <span>{run.error}</span>
              {(run.error.includes("积分不足") || run.error.toLowerCase().includes("insufficient")) && (
                <a
                  href="https://lilyco42.top/#/wallet"
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-[var(--lyco-sys-primary)] px-3 text-xs font-semibold text-[var(--lyco-sys-on-primary)]"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  {t(locale, "studioTopupNow")}
                </a>
              )}
            </div>
          )}

          <Button
            onClick={actions.onGenerate}
            disabled={run.busy || !canSubmit}
            className="order-7 w-full min-h-12 text-base sm:order-8"
          >
            {run.busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t(locale, "studioGenerating")}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {memberFreeLeft > 0
                  ? tf(locale, "studioGenMemberFree", { left: memberFreeLeft })
                  : isFreeNext
                    ? tf(locale, "studioGenTrialFree", { left: freeLeft })
                    : activeModel
                      ? tf(locale, "studioGenCost", { cost: effectiveCost })
                      : t(locale, "studioGenPlain")}
              </>
            )}
          </Button>
        </Card>

        <Card className="flex flex-col justify-between p-4 sm:p-6 lg:col-span-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
                {t(locale, "studioPreviewTitle")}
              </h2>
              {run.latestJob && (
                <Badge tone={run.latestJob.mode === "live" ? "emerald" : "amber"}>
                  {run.latestJob.mode === "live" ? t(locale, "studioModeLive") : t(locale, "studioModePreview")}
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
                    {t(locale, "studioDownloadOriginal")}
                  </a>
                  <button
                    type="button"
                    disabled={previewBusy}
                    onClick={() => void sendPreviewToSlot(1, false)}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:border-[var(--lyco-sys-accent)]"
                  >
                    <Palette className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                    {t(locale, "studioSetAsStyle")}
                  </button>
                  <button
                    type="button"
                    disabled={previewBusy}
                    onClick={() => void sendPreviewToSlot(2, false)}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:border-[var(--lyco-sys-accent)]"
                  >
                    <UserRoundPen className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                    {t(locale, "studioSetAsSubject")}
                  </button>
                  <button
                    type="button"
                    disabled={previewBusy}
                    onClick={() => void sendPreviewToSlot(1, true)}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:border-[var(--lyco-sys-accent)]"
                  >
                    <ScanSearch className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
                    {t(locale, "studioReverseThis")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--lyco-sys-outline)] bg-[var(--lyco-sys-surface-container-low)] p-4 text-center sm:min-h-[320px] sm:gap-3 sm:p-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-accent)]">
                  <ImageIcon className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[var(--lyco-sys-on-surface)]">
                    {t(locale, "studioEmptyTitle")}
                  </p>
                  <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
                    {t(locale, "studioEmptyDesc")}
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
