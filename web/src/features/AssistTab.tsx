import { useState } from "react";
import { ArrowRight, Loader2, Sparkles, Wand2 } from "lucide-react";
import { imageApi } from "../api";
import { t, tf, type MessageKey, type ResolvedLocale } from "../i18n";
import type { AssistResult } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

const STYLE_CHIP_KEYS: MessageKey[] = [
  "assistChip1",
  "assistChip2",
  "assistChip3",
  "assistChip4",
  "assistChip5",
  "assistChip6",
];

interface AssistTabProps {
  locale: ResolvedLocale;
  onApplyToStudio: (result: AssistResult) => void;
}

export function AssistTab({ locale, onApplyToStudio }: AssistTabProps) {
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
      setError(err instanceof Error ? err.message : t(locale, "assistFailed"));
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
              {t(locale, "assistTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "assistSub")}
            </p>
          </div>
        </div>

        <textarea
          rows={3}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder={t(locale, "assistPlaceholder")}
          aria-label={t(locale, "assistAria")}
          className="w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-3 text-base text-[var(--lyco-sys-on-surface)] placeholder:text-[var(--lyco-sys-on-surface-variant)] sm:text-sm"
        />

        <div className="space-y-2">
          <span className="block text-xs text-[var(--lyco-sys-on-surface-variant)]">
            {t(locale, "assistStyleLabel")}
          </span>
          <div className="flex flex-wrap gap-2">
            {STYLE_CHIP_KEYS.map((key) => {
              const label = t(locale, key);
              const active = styleHint === label;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStyleHint(active ? "" : label)}
                  className={`min-h-10 rounded-full border px-3.5 text-xs font-medium transition ${
                    active
                      ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]"
                      : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] text-[var(--lyco-sys-on-surface-variant)] hover:border-[var(--lyco-sys-outline)] hover:text-[var(--lyco-sys-on-surface)]"
                  }`}
                >
                  {label}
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
          {busy ? t(locale, "assistBusy") : t(locale, "assistSubmit")}
        </Button>
      </Card>

      {result && (
        <Card className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--lyco-sys-on-surface)]">
              {t(locale, "assistResultTitle")}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="emerald">{tf(locale, "assistRecModel", { model: result.recommended_model })}</Badge>
              <Badge tone="indigo">{tf(locale, "assistRecAspect", { aspect: result.aspect_ratio })}</Badge>
            </div>
          </div>
          <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">{result.summary}</p>
          <div className="rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-3 font-mono text-xs leading-relaxed text-[var(--lyco-sys-on-surface)]">
            {result.prompt}
          </div>
          <div className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
            {t(locale, "assistNegPrefix")}
            <span className="font-mono text-[var(--lyco-sys-on-surface)]">{result.negative_prompt}</span>
          </div>
          <Button onClick={() => onApplyToStudio(result)}>
            {t(locale, "assistApplyBtn")}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      )}
    </div>
  );
}
