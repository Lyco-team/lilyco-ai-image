import { useState } from "react";
import { ArrowRight, Loader2, Sparkles, Wand2 } from "lucide-react";
import { imageApi } from "../api";
import type { AssistResult } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

const STYLE_CHIPS = [
  "二次元厚涂",
  "赛博朋克霓虹",
  "电影级摄影写实",
  "吉卜力水彩绘本",
  "极简商业海报",
  "复古 16-bit 像素",
];

interface AssistTabProps {
  onApplyToStudio: (result: AssistResult) => void;
}

export function AssistTab({ onApplyToStudio }: AssistTabProps) {
  const [idea, setIdea] = useState("");
  const [styleHint, setStyleHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssistResult | null>(null);

  async function handleExpand() {
    if (!idea.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const data = await imageApi.assist(idea, styleHint);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "扩写失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-accent)]">
            <Wand2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
              AI 帮画 · 大白话秒变专业 Prompt
            </h2>
            <p className="mt-0.5 text-xs text-[var(--lyco-sys-on-surface-variant)]">
              只需用中文说出想法，系统自动匹配最合适的模型、画面比例与光影细节。
            </p>
          </div>
        </div>

        <textarea
          rows={3}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder="例如：帮我画一张 16:9 的海边日落少女壁纸，暖色调水彩风格，远处有灯塔…"
          aria-label="描述你想画的内容"
          className="w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-3 text-base text-[var(--lyco-sys-on-surface)] placeholder:text-[var(--lyco-sys-on-surface-variant)] sm:text-sm"
        />

        <div className="space-y-2">
          <span className="block text-xs text-[var(--lyco-sys-on-surface-variant)]">
            叠加画风标签（可选）
          </span>
          <div className="flex flex-wrap gap-2">
            {STYLE_CHIPS.map((chip) => {
              const active = styleHint === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setStyleHint(active ? "" : chip)}
                  className={`min-h-10 rounded-full border px-3.5 text-xs font-medium transition ${
                    active
                      ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]"
                      : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] text-[var(--lyco-sys-on-surface-variant)] hover:border-[var(--lyco-sys-outline)] hover:text-[var(--lyco-sys-on-surface)]"
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-[var(--lyco-sys-error-bg)] px-3 py-2 text-sm text-[var(--lyco-sys-error-fg)]">
            {error}
          </p>
        )}

        <Button onClick={() => void handleExpand()} disabled={busy || !idea.trim()} className="w-full sm:w-auto">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {busy ? "正在分析构图…" : "智能生成提示词与参数"}
        </Button>
      </Card>

      {result && (
        <Card className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--lyco-sys-on-surface)]">
              已为你整理好绘图方案
            </h3>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="emerald">推荐模型：{result.recommended_model}</Badge>
              <Badge tone="indigo">比例：{result.aspect_ratio}</Badge>
            </div>
          </div>
          <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">{result.summary}</p>
          <div className="rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-3 font-mono text-xs leading-relaxed text-[var(--lyco-sys-on-surface)]">
            {result.prompt}
          </div>
          <div className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
            负向词：<span className="font-mono text-[var(--lyco-sys-on-surface)]">{result.negative_prompt}</span>
          </div>
          <Button onClick={() => onApplyToStudio(result)}>
            一键填入工作台去生成
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      )}
    </div>
  );
}
