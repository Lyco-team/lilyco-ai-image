import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Loader2,
  Palette,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Upload,
  UserRoundPen,
  Wand2,
  X,
} from "lucide-react";
import { imageApi } from "../api";
import { t, type MessageKey, type ResolvedLocale } from "../i18n";
import { extractImageFromDataTransfer, readImageFileAsDataUrl } from "../lib/imageFile";
import type { AccountProfile, ReferenceMode, ReversePromptResult } from "../types";
import { Badge } from "../components/ui/Primitives";

const REF_MODES: {
  id: ReferenceMode;
  labelKey: MessageKey;
  descKey: MessageKey;
  icon: typeof Wand2;
  showSlot2: boolean;
}[] = [
  { id: "img2img", labelKey: "refModeImg2Img", descKey: "refModeImg2ImgDesc", icon: Wand2, showSlot2: false },
  { id: "style_transfer", labelKey: "refModeStyle", descKey: "refModeStyleDesc", icon: Palette, showSlot2: true },
  { id: "character_swap", labelKey: "refModeSwap", descKey: "refModeSwapDesc", icon: UserRoundPen, showSlot2: true },
  { id: "art_study", labelKey: "refModeStudy", descKey: "refModeStudyDesc", icon: BookOpen, showSlot2: false },
];

interface ReferenceWorkbenchProps {
  locale: ResolvedLocale;
  referenceImage: string;
  subjectImage: string;
  referenceMode: ReferenceMode;
  profile: AccountProfile | null;
  aspectKeys: string[];
  onChange: (patch: {
    referenceImage?: string;
    subjectImage?: string;
    referenceMode?: ReferenceMode;
    prompt?: string;
    negativePrompt?: string;
    aspectRatio?: string;
  }) => void;
  onOpenLogin: () => void;
  reverseTrigger?: number;
}

export function ReferenceWorkbench({
  locale,
  referenceImage,
  subjectImage,
  referenceMode,
  profile,
  aspectKeys,
  onChange,
  onOpenLogin,
  reverseTrigger = 0,
}: ReferenceWorkbenchProps) {
  const [dragOverSlot, setDragOverSlot] = useState<null | 1 | 2 | "global">(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ReversePromptResult | null>(null);
  const [analysisErr, setAnalysisErr] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showSlot2Manual, setShowSlot2Manual] = useState(false);
  const dragDepthRef = useRef(0);

  const activeModeCfg = REF_MODES.find((m) => m.id === referenceMode) ?? REF_MODES[0];
  const showSlot2 = activeModeCfg.showSlot2 || showSlot2Manual || Boolean(subjectImage);

  const mapUploadError = useCallback(
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("下载气泡")) return t(locale, "refErrDownloadShelf");
      if (msg.includes("未检测到有效图片")) return t(locale, "refErrNoImage");
      if (msg.includes("PNG / JPG")) return t(locale, "refErrInvalidFile");
      return msg || t(locale, "refErrNoImage");
    },
    [locale],
  );

  const applyImageToSlot = useCallback(
    (slot: 1 | 2, dataUrl: string) => {
      setUploadErr(null);
      if (slot === 1) {
        onChange({ referenceImage: dataUrl });
        setAnalysis(null);
        setAnalysisErr(null);
      } else {
        onChange({ subjectImage: dataUrl });
      }
    },
    [onChange],
  );

  const handleFileInput = useCallback(
    async (slot: 1 | 2, file: File | undefined) => {
      if (!file) return;
      try {
        const dataUrl = await readImageFileAsDataUrl(file);
        applyImageToSlot(slot, dataUrl);
      } catch (err) {
        setUploadErr(mapUploadError(err));
      }
    },
    [applyImageToSlot, mapUploadError],
  );

  const handleDropOnSlot = useCallback(
    async (slot: 1 | 2, e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragDepthRef.current = 0;
      setDragOverSlot(null);
      try {
        const dataUrl = await extractImageFromDataTransfer(e.dataTransfer);
        applyImageToSlot(slot, dataUrl);
      } catch (err) {
        setUploadErr(mapUploadError(err));
      }
    },
    [applyImageToSlot, mapUploadError],
  );

  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer) return;
      const hasFiles = e.dataTransfer.types.includes("Files") || e.dataTransfer.types.includes("text/uri-list");
      if (!hasFiles) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragOverSlot((prev) => prev ?? "global");
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer) return;
      if (e.dataTransfer.types.includes("Files") || e.dataTransfer.types.includes("text/uri-list")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    };
    const onDragLeave = () => {
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDragOverSlot(null);
    };
    const onDrop = async (e: DragEvent) => {
      if (!e.dataTransfer) return;
      const hasCandidate = e.dataTransfer.files?.length > 0 || e.dataTransfer.types.includes("Files");
      if (!hasCandidate) {
        dragDepthRef.current = 0;
        setDragOverSlot(null);
        return;
      }
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragOverSlot(null);
      try {
        const dataUrl = await extractImageFromDataTransfer(e.dataTransfer);
        const targetSlot: 1 | 2 = referenceImage && showSlot2 && !subjectImage ? 2 : 1;
        applyImageToSlot(targetSlot, dataUrl);
      } catch (err) {
        setUploadErr(mapUploadError(err));
      }
    };
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            try {
              const dataUrl = await readImageFileAsDataUrl(file);
              const targetSlot: 1 | 2 = referenceImage && showSlot2 && !subjectImage ? 2 : 1;
              applyImageToSlot(targetSlot, dataUrl);
            } catch (err) {
              setUploadErr(mapUploadError(err));
            }
            return;
          }
        }
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("paste", onPaste);
    };
  }, [applyImageToSlot, mapUploadError, referenceImage, showSlot2, subjectImage]);

  const runReversePrompt = useCallback(
    async (mode: "full" | "style" | "swap" = "full") => {
      if (!referenceImage || analyzing) return;
      if (!profile) {
        onOpenLogin();
        return;
      }
      setAnalyzing(true);
      setAnalysisErr(null);
      try {
        const res = await imageApi.reversePrompt(referenceImage, mode);
        setAnalysis(res);
      } catch (err) {
        setAnalysisErr(err instanceof Error ? err.message : t(locale, "refErrReverseFailed"));
      } finally {
        setAnalyzing(false);
      }
    },
    [analyzing, locale, onOpenLogin, profile, referenceImage],
  );

  useEffect(() => {
    if (reverseTrigger > 0 && referenceImage) {
      void runReversePrompt("full");
    }
  }, [reverseTrigger, referenceImage, runReversePrompt]);

  function copyText(key: string, value: string) {
    void navigator.clipboard?.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1600);
  }

  function applyPrompt(text: string, modeOverride?: ReferenceMode) {
    const patch: Parameters<ReferenceWorkbenchProps["onChange"]>[0] = { prompt: text };
    if (analysis?.negative_prompt) patch.negativePrompt = analysis.negative_prompt;
    if (analysis?.aspect_ratio && aspectKeys.includes(analysis.aspect_ratio)) {
      patch.aspectRatio = analysis.aspect_ratio;
    }
    if (modeOverride) patch.referenceMode = modeOverride;
    onChange(patch);
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] p-3.5">
      {dragOverSlot === "global" && (
        <div className="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-surface)]/90 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 text-center">
            <Upload className="h-10 w-10 text-[var(--lyco-sys-accent)]" />
            <p className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
              {t(locale, "refGlobalDropTitle")}
            </p>
            <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "refGlobalDropSub")}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
          <span className="text-xs font-semibold text-[var(--lyco-sys-on-surface)]">
            {t(locale, "refHeaderTitle")}
          </span>
        </div>
        <span className="text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
          {t(locale, "refHeaderHint")}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {REF_MODES.map((m) => {
          const Icon = m.icon;
          const active = referenceMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ referenceMode: m.id })}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
                active
                  ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]"
                  : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] text-[var(--lyco-sys-on-surface-variant)] hover:border-[var(--lyco-sys-outline)] hover:text-[var(--lyco-sys-on-surface)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t(locale, m.labelKey)}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
        {t(locale, activeModeCfg.descKey)}
      </p>

      <div className={`grid grid-cols-1 gap-2.5 ${showSlot2 ? "sm:grid-cols-2" : ""}`}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOverSlot(1);
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            setDragOverSlot((prev) => (prev === 1 ? null : prev));
          }}
          onDrop={(e) => void handleDropOnSlot(1, e)}
          className={`rounded-xl border border-dashed p-2.5 transition ${
            dragOverSlot === 1
              ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)]/40"
              : "border-[var(--lyco-sys-outline)] bg-[var(--lyco-sys-surface-card)]"
          }`}
        >
          {referenceImage ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <img
                  src={referenceImage}
                  alt={t(locale, "refSlot1BadgeDefault")}
                  className="h-16 w-16 shrink-0 rounded-lg border border-[var(--lyco-sys-outline-variant)] object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Badge tone="emerald">
                      {referenceMode === "style_transfer"
                        ? t(locale, "refSlot1BadgeStyle")
                        : referenceMode === "character_swap"
                          ? t(locale, "refSlot1BadgeSwap")
                          : t(locale, "refSlot1BadgeDefault")}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
                    {t(locale, "refSlot1Hint")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onChange({ referenceImage: "" });
                    setAnalysis(null);
                  }}
                  aria-label={t(locale, "refRemoveSlot1")}
                  className="inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => void runReversePrompt("full")}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--lyco-sys-primary)] px-2.5 text-[11px] font-semibold text-[var(--lyco-sys-on-primary)] transition hover:opacity-90 disabled:opacity-50"
                >
                  {analyzing ? <Loader2 className="h-3 w-3 animate-spin" /> : <ScanSearch className="h-3 w-3" />}
                  {analyzing ? t(locale, "refReversingBtn") : t(locale, "refReverseBtn")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChange({ referenceMode: "character_swap" });
                    setShowSlot2Manual(true);
                  }}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-2.5 text-[11px] font-medium text-[var(--lyco-sys-on-surface)] hover:border-[var(--lyco-sys-accent)]"
                >
                  <UserRoundPen className="h-3 w-3 text-[var(--lyco-sys-accent)]" />
                  {t(locale, "refSwapQuickBtn")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChange({ referenceMode: "style_transfer" });
                    setShowSlot2Manual(true);
                  }}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-2.5 text-[11px] font-medium text-[var(--lyco-sys-on-surface)] hover:border-[var(--lyco-sys-accent)]"
                >
                  <Palette className="h-3 w-3 text-[var(--lyco-sys-accent)]" />
                  {t(locale, "refStyleQuickBtn")}
                </button>
              </div>
            </div>
          ) : (
            <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 px-2 py-2 text-center text-xs text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]">
              <Upload className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
              <span className="font-medium text-[var(--lyco-sys-on-surface)]">
                {referenceMode === "style_transfer"
                  ? t(locale, "refUploadSlot1Style")
                  : referenceMode === "character_swap"
                    ? t(locale, "refUploadSlot1Swap")
                    : t(locale, "refUploadSlot1Default")}
              </span>
              <span className="text-[11px]">{t(locale, "refUploadFormatHint")}</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  void handleFileInput(1, e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>

        {showSlot2 && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOverSlot(2);
            }}
            onDragLeave={(e) => {
              e.stopPropagation();
              setDragOverSlot((prev) => (prev === 2 ? null : prev));
            }}
            onDrop={(e) => void handleDropOnSlot(2, e)}
            className={`rounded-xl border border-dashed p-2.5 transition ${
              dragOverSlot === 2
                ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)]/40"
                : "border-[var(--lyco-sys-outline)] bg-[var(--lyco-sys-surface-card)]"
            }`}
          >
            {subjectImage ? (
              <div className="flex items-center gap-2.5">
                <img
                  src={subjectImage}
                  alt={t(locale, "refSlot2BadgeSwap")}
                  className="h-16 w-16 shrink-0 rounded-lg border border-[var(--lyco-sys-outline-variant)] object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <Badge tone="indigo">
                    {referenceMode === "character_swap"
                      ? t(locale, "refSlot2BadgeSwap")
                      : t(locale, "refSlot2BadgeStyle")}
                  </Badge>
                  <p className="text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
                    {referenceMode === "character_swap"
                      ? t(locale, "refSlot2DescSwap")
                      : t(locale, "refSlot2DescStyle")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ subjectImage: "" })}
                  aria-label={t(locale, "refRemoveSlot2")}
                  className="inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 px-2 py-2 text-center text-xs text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]">
                <UserRoundPen className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
                <span className="font-medium text-[var(--lyco-sys-on-surface)]">
                  {referenceMode === "character_swap"
                    ? t(locale, "refUploadSlot2Swap")
                    : t(locale, "refUploadSlot2Style")}
                </span>
                <span className="text-[11px]">
                  {referenceMode === "character_swap"
                    ? t(locale, "refUploadSlot2SubSwap")
                    : t(locale, "refUploadSlot2SubStyle")}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    void handleFileInput(2, e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
          </div>
        )}
      </div>

      {!showSlot2 && referenceImage && (
        <button
          type="button"
          onClick={() => setShowSlot2Manual(true)}
          className="text-[11px] font-medium text-[var(--lyco-sys-accent)] underline underline-offset-4 hover:opacity-80"
        >
          {t(locale, "refAddSlot2Btn")}
        </button>
      )}

      {(uploadErr || analysisErr) && (
        <div
          role="alert"
          className="rounded-xl bg-[var(--lyco-sys-error-bg)] px-3 py-2 text-xs text-[var(--lyco-sys-error-fg)]"
        >
          {uploadErr || analysisErr}
        </div>
      )}

      {analysis && (
        <div className="space-y-3 rounded-xl border border-[var(--lyco-sys-accent)]/40 bg-[var(--lyco-sys-surface-card)] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--lyco-sys-on-surface)]">
              <ScanSearch className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
              <span>{t(locale, "refDnaTitle")}</span>
              {analysis.cached && <Badge tone="emerald">{t(locale, "refCachedBadge")}</Badge>}
            </div>
            <button
              type="button"
              onClick={() => void runReversePrompt("full")}
              disabled={analyzing}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]"
            >
              <RefreshCw className={`h-3 w-3 ${analyzing ? "animate-spin" : ""}`} />
              {t(locale, "refReanalyzeBtn")}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              [t(locale, "refDnaArtStyle"), analysis.style_dna.art_style],
              [t(locale, "refDnaBrushwork"), analysis.style_dna.brushwork_medium],
              [t(locale, "refDnaPalette"), analysis.style_dna.color_palette],
              [t(locale, "refDnaLighting"), analysis.style_dna.lighting],
              [t(locale, "refDnaComposition"), analysis.style_dna.composition_camera],
              [t(locale, "refDnaSubject"), analysis.style_dna.subject_breakdown],
            ]
              .filter(([, v]) => Boolean(v))
              .map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-lg border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] px-2.5 py-1.5"
                >
                  <div className="text-[10px] font-semibold text-[var(--lyco-sys-accent)]">{k}</div>
                  <div className="mt-0.5 leading-relaxed text-[var(--lyco-sys-on-surface)]">{v}</div>
                </div>
              ))}
          </div>

          {analysis.study_notes.length > 0 && (
            <div className="rounded-lg border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] p-2.5">
              <div className="mb-1 text-[11px] font-semibold text-[var(--lyco-sys-on-surface)]">
                {t(locale, "refStudyNotesTitle")}
              </div>
              <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
                {analysis.study_notes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <div className="rounded-lg border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-2.5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--lyco-sys-on-surface)]">
                  {t(locale, "refPromptZhLabel")}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText("zh", analysis.prompt_zh)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] px-2 py-0.5 text-[10px] text-[var(--lyco-sys-on-surface-variant)]"
                  >
                    {copiedField === "zh" ? <Check className="h-3 w-3 text-[var(--lyco-sys-accent)]" /> : <Copy className="h-3 w-3" />}
                    {t(locale, "refCopyBtn")}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPrompt(analysis.prompt_zh)}
                    className="rounded-full bg-[var(--lyco-sys-primary)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--lyco-sys-on-primary)]"
                  >
                    {t(locale, "refFillPromptBtn")}
                  </button>
                </div>
              </div>
              <p className="leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">{analysis.prompt_zh}</p>
            </div>

            <div className="rounded-lg border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-2.5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--lyco-sys-on-surface)]">
                  {t(locale, "refPromptEnLabel")}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText("en", analysis.prompt_en)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] px-2 py-0.5 text-[10px] text-[var(--lyco-sys-on-surface-variant)]"
                  >
                    {copiedField === "en" ? <Check className="h-3 w-3 text-[var(--lyco-sys-accent)]" /> : <Copy className="h-3 w-3" />}
                    {t(locale, "refCopyBtn")}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPrompt(analysis.prompt_en)}
                    className="rounded-full bg-[var(--lyco-sys-primary)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--lyco-sys-on-primary)]"
                  >
                    {t(locale, "refFillEnBtn")}
                  </button>
                </div>
              </div>
              <p className="font-mono text-[11px] leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
                {analysis.prompt_en}
              </p>
            </div>

            {analysis.reusable_style_prompt && (
              <div className="rounded-lg border border-[var(--lyco-sys-accent)]/40 bg-[var(--lyco-sys-accent-container)]/35 p-2.5">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--lyco-sys-on-surface)]">
                    {t(locale, "refReusableStyleLabel")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      applyPrompt(
                        `${t(locale, "refReplaceSubjectPrefix")}, ${analysis.reusable_style_prompt}`,
                        "style_transfer",
                      )
                    }
                    className="rounded-full bg-[var(--lyco-sys-primary)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--lyco-sys-on-primary)]"
                  >
                    {t(locale, "refApplyStyleBtn")}
                  </button>
                </div>
                <p className="font-mono text-[11px] leading-relaxed text-[var(--lyco-sys-on-surface)]">
                  {analysis.reusable_style_prompt}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
