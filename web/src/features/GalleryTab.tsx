import { useEffect, useState } from "react";
import { Copy, Download, ImageOff, Trash2, X } from "lucide-react";
import { t, type ResolvedLocale } from "../i18n";
import type { ImageJob } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

interface GalleryTabProps {
  locale: ResolvedLocale;
  jobs: ImageJob[];
  onDelete: (id: string) => void;
  onReusePrompt: (job: ImageJob) => void;
}

export function GalleryTab({ locale, jobs, onDelete, onReusePrompt }: GalleryTabProps) {
  const [preview, setPreview] = useState<ImageJob | null>(null);
  const [copiedId, setCopiedId] = useState("");

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  async function copyPrompt(job: ImageJob) {
    try {
      await navigator.clipboard.writeText(job.prompt);
      setCopiedId(job.id);
      window.setTimeout(() => setCopiedId(""), 1500);
    } catch {
      /* ignore clipboard error */
    }
  }

  if (jobs.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center gap-3 p-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)]">
          <ImageOff className="h-6 w-6" />
        </div>
        <h3 className="text-sm font-semibold text-[var(--lyco-sys-on-surface)]">{t(locale, "galEmptyTitle")}</h3>
        <p className="max-w-sm text-xs text-[var(--lyco-sys-on-surface-variant)]">
          {t(locale, "galEmptyDesc")}
        </p>
      </Card>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {jobs.map((job) => (
          <Card key={job.id} className="flex flex-col overflow-hidden">
            <button
              type="button"
              onClick={() => setPreview(job)}
              className="aspect-[4/3] w-full overflow-hidden bg-[var(--lyco-sys-surface-control)] text-left"
            >
              <img
                src={job.image_url}
                alt={job.prompt}
                className="h-full w-full object-cover transition duration-300 hover:scale-[1.02]"
              />
            </button>
            <div className="flex flex-1 flex-col justify-between gap-3 p-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="indigo">{job.model_id}</Badge>
                  <Badge tone="default">{job.aspect_ratio}</Badge>
                  {job.mode === "preview" && <Badge tone="amber">{t(locale, "galPreviewBadge")}</Badge>}
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
                  {job.prompt}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => onReusePrompt(job)}
                  className="min-h-10 flex-1 px-3 text-xs"
                >
                  {t(locale, "galReuseBtn")}
                </Button>
                <button
                  type="button"
                  onClick={() => void copyPrompt(job)}
                  aria-label={t(locale, "galCopyAria")}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-surface-container-high)] hover:text-[var(--lyco-sys-on-surface)]"
                >
                  <Copy className="h-4 w-4" />
                </button>
                <a
                  href={job.image_url}
                  download={`${job.id}.png`}
                  aria-label={t(locale, "galDownloadAria")}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-surface-container-high)] hover:text-[var(--lyco-sys-on-surface)]"
                >
                  <Download className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={() => onDelete(job.id)}
                  aria-label={t(locale, "galDeleteAria")}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full bg-[var(--lyco-sys-error-bg)] text-[var(--lyco-sys-error-fg)] hover:opacity-85"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {copiedId === job.id && (
                <span className="text-[11px] text-[var(--lyco-sys-success-fg)]">{t(locale, "galCopied")}</span>
              )}
            </div>
          </Card>
        ))}
      </div>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(locale, "galLightboxAria")}
          onClick={() => setPreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-4 shadow-2xl sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="indigo">{preview.model_id}</Badge>
                <Badge tone="default">{preview.aspect_ratio}</Badge>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label={t(locale, "galClosePreviewAria")}
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface)] hover:bg-[var(--lyco-sys-surface-container-high)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={preview.image_url}
              alt={preview.prompt}
              className="max-h-[65vh] w-full rounded-xl bg-[var(--lyco-sys-surface-control)] object-contain"
            />
            <p className="mt-3 text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
              {preview.prompt}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
