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
import { extractImageFromDataTransfer, readImageFileAsDataUrl } from "../lib/imageFile";
import type { AccountProfile, ReferenceMode, ReversePromptResult } from "../types";
import { Badge } from "../components/ui/Primitives";

const REF_MODES: {
  id: ReferenceMode;
  label: string;
  shortDesc: string;
  icon: typeof Wand2;
  showSlot2: boolean;
}[] = [
  {
    id: "img2img",
    label: "原图精修",
    shortDesc: "保留原图构图与主体，按提示词重绘细节或升级画质",
    icon: Wand2,
    showSlot2: false,
  },
  {
    id: "style_transfer",
    label: "复制风格 / 画风",
    shortDesc: "锁定图 1 的画风、笔触、色调与光影，套用到新提示词或图 2 主体",
    icon: Palette,
    showSlot2: true,
  },
  {
    id: "character_swap",
    label: "替换人物",
    shortDesc: "保留图 1 原画画风、场景、光影与姿势，将人物替换为图 2 角色或文字描述的新人物",
    icon: UserRoundPen,
    showSlot2: true,
  },
  {
    id: "art_study",
    label: "学习原画变体",
    shortDesc: "学习并继承图 1 的构图美学与光影语言，生成同系列全新画面",
    icon: BookOpen,
    showSlot2: false,
  },
];

interface ReferenceWorkbenchProps {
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
        setUploadErr(err instanceof Error ? err.message : "图片加载失败");
      }
    },
    [applyImageToSlot],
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
        setUploadErr(err instanceof Error ? err.message : "拖放图片失败");
      }
    },
    [applyImageToSlot],
  );

  // Global window drag-and-drop & Ctrl+V paste support across the whole Studio page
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
        setUploadErr(err instanceof Error ? err.message : "拖放图片失败");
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
              setUploadErr(err instanceof Error ? err.message : "粘贴图片失败");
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
  }, [applyImageToSlot, referenceImage, showSlot2, subjectImage]);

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
        setAnalysisErr(err instanceof Error ? err.message : "反推提示词失败，请重试");
      } finally {
        setAnalyzing(false);
      }
    },
    [analyzing, onOpenLogin, profile, referenceImage],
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
              松手即可载入参考图（自动支持反推提示词 · 学习原画 · 复制画风 · 替换人物）
            </p>
            <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
              支持 PNG / JPG / WebP / BMP，超大图将自动高清压缩
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[var(--lyco-sys-accent)]" />
          <span className="text-xs font-semibold text-[var(--lyco-sys-on-surface)]">
            参考图工坊 · 反推提示词 / 学习原画 / 复制画风 / 替换人物
          </span>
        </div>
        <span className="text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
          支持拖入任意位置 · Ctrl+V 粘贴 · 点击上传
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
              {m.label}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
        {activeModeCfg.shortDesc}
      </p>

      <div className={`grid grid-cols-1 gap-2.5 ${showSlot2 ? "sm:grid-cols-2" : ""}`}>
        {/* Slot 1: Base / Style / Artwork reference */}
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
                  alt="图 1 原画参考"
                  className="h-16 w-16 shrink-0 rounded-lg border border-[var(--lyco-sys-outline-variant)] object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Badge tone="emerald">
                      {referenceMode === "style_transfer"
                        ? "图 1 · 画风来源"
                        : referenceMode === "character_swap"
                          ? "图 1 · 原画底图"
                          : "图 1 · 原画参考"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
                    可继续拖新图覆盖，或点击下方按钮反推提示词与拆解原画
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onChange({ referenceImage: "" });
                    setAnalysis(null);
                  }}
                  aria-label="移除图 1"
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
                  {analyzing ? "Gemini 3 正在拆解…" : "反推提示词 + 学习原画"}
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
                  替换人物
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
                  复制画风
                </button>
              </div>
            </div>
          ) : (
            <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 px-2 py-2 text-center text-xs text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]">
              <Upload className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
              <span className="font-medium text-[var(--lyco-sys-on-surface)]">
                {referenceMode === "style_transfer"
                  ? "拖入 / 点击上传「画风参考图 1」"
                  : referenceMode === "character_swap"
                    ? "拖入 / 点击上传「原画 / 场景底图 1」"
                    : "拖入 / 点击 / Ctrl+V 粘贴参考图"}
              </span>
              <span className="text-[11px]">支持 PNG / JPG / WebP（超大自动压缩）</span>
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

        {/* Slot 2: Replacement Character / Content Subject */}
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
                  alt="图 2 人物参考"
                  className="h-16 w-16 shrink-0 rounded-lg border border-[var(--lyco-sys-outline-variant)] object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <Badge tone="indigo">
                    {referenceMode === "character_swap" ? "图 2 · 替换新人物" : "图 2 · 主体/内容图"}
                  </Badge>
                  <p className="text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
                    {referenceMode === "character_swap"
                      ? "将把图 1 人物替换为图 2 角色，完全保留图 1 画风与场景"
                      : "将把图 2 主体用图 1 的画风完全重绘"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ subjectImage: "" })}
                  aria-label="移除图 2"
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
                    ? "拖入 / 上传「替换人物图 2」（可选）"
                    : "拖入 / 上传「要重绘的主体图 2」（可选）"}
                </span>
                <span className="text-[11px]">
                  {referenceMode === "character_swap"
                    ? "不传图 2 也可直接用上方文字描述新人物"
                    : "不传图 2 则用文字描述画图 1 同款画风"}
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
          + 添加图 2（双图融合 / 替换人物 / 指定主体转画风）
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

      {/* Reverse Prompt & Art Study Result Drawer */}
      {analysis && (
        <div className="space-y-3 rounded-xl border border-[var(--lyco-sys-accent)]/40 bg-[var(--lyco-sys-surface-card)] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--lyco-sys-on-surface)]">
              <ScanSearch className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
              <span>原画 DNA 拆解 &amp; 反推提示词</span>
              {analysis.cached && <Badge tone="emerald">秒级命中缓存</Badge>}
            </div>
            <button
              type="button"
              onClick={() => void runReversePrompt("full")}
              disabled={analyzing}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]"
            >
              <RefreshCw className={`h-3 w-3 ${analyzing ? "animate-spin" : ""}`} />
              重新拆解
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              ["画风类型", analysis.style_dna.art_style],
              ["笔触材质", analysis.style_dna.brushwork_medium],
              ["色彩规律", analysis.style_dna.color_palette],
              ["光影氛围", analysis.style_dna.lighting],
              ["构图机位", analysis.style_dna.composition_camera],
              ["人物拆解", analysis.style_dna.subject_breakdown],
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
                原画学习要点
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
                <span className="text-[11px] font-semibold text-[var(--lyco-sys-on-surface)]">中文反推提示词</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText("zh", analysis.prompt_zh)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] px-2 py-0.5 text-[10px] text-[var(--lyco-sys-on-surface-variant)]"
                  >
                    {copiedField === "zh" ? <Check className="h-3 w-3 text-[var(--lyco-sys-accent)]" /> : <Copy className="h-3 w-3" />}
                    复制
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPrompt(analysis.prompt_zh)}
                    className="rounded-full bg-[var(--lyco-sys-primary)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--lyco-sys-on-primary)]"
                  >
                    填入输入框
                  </button>
                </div>
              </div>
              <p className="leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">{analysis.prompt_zh}</p>
            </div>

            <div className="rounded-lg border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-2.5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--lyco-sys-on-surface)]">English Prompt</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText("en", analysis.prompt_en)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] px-2 py-0.5 text-[10px] text-[var(--lyco-sys-on-surface-variant)]"
                  >
                    {copiedField === "en" ? <Check className="h-3 w-3 text-[var(--lyco-sys-accent)]" /> : <Copy className="h-3 w-3" />}
                    复制
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPrompt(analysis.prompt_en)}
                    className="rounded-full bg-[var(--lyco-sys-primary)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--lyco-sys-on-primary)]"
                  >
                    填入英文词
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
                    纯粹画风咒语（已剥离原人物，可直接换角色套用）
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      applyPrompt(
                        `[请在此替换你的新人物/新主体], ${analysis.reusable_style_prompt}`,
                        "style_transfer",
                      )
                    }
                    className="rounded-full bg-[var(--lyco-sys-primary)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--lyco-sys-on-primary)]"
                  >
                    套用画风并换主体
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
