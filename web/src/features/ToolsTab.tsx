import { useState, type ChangeEvent } from "react";
import { Download, Sliders, Upload } from "lucide-react";
import { t, tf, type ResolvedLocale } from "../i18n";
import { Badge, Button, Card } from "../components/ui/Primitives";

type OutputFormat = "image/webp" | "image/jpeg" | "image/png";

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ToolsTab({ locale }: { locale: ResolvedLocale }) {
  const [srcName, setSrcName] = useState("");
  const [srcSize, setSrcSize] = useState(0);
  const [srcUrl, setSrcUrl] = useState("");
  const [format, setFormat] = useState<OutputFormat>("image/webp");
  const [quality, setQuality] = useState(85);
  const [outUrl, setOutUrl] = useState("");
  const [outSize, setOutSize] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSrcName(file.name);
    setSrcSize(file.size);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSrcUrl(reader.result);
        setOutUrl("");
        setOutSize(0);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleConvert() {
    if (!srcUrl) return;
    setError(null);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setError(t(locale, "toolsErrCanvas"));
        return;
      }
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            setError(t(locale, "toolsErrExport"));
            return;
          }
          setOutSize(blob.size);
          setOutUrl(URL.createObjectURL(blob));
        },
        format,
        quality / 100,
      );
    };
    img.onerror = () => setError(t(locale, "toolsErrLoad"));
    img.src = srcUrl;
  }

  const ext = format === "image/webp" ? "webp" : format === "image/jpeg" ? "jpg" : "png";
  const savedPct = srcSize > 0 && outSize > 0 ? Math.round((1 - outSize / srcSize) * 100) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-accent)]">
            <Sliders className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
              {t(locale, "toolsTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "toolsSub")}
            </p>
          </div>
        </div>

        <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--lyco-sys-outline)] bg-[var(--lyco-sys-surface-container-low)] p-5 text-center transition hover:border-[var(--lyco-sys-accent)]">
          <Upload className="h-5 w-5 text-[var(--lyco-sys-accent)]" />
          <span className="text-sm font-medium text-[var(--lyco-sys-on-surface)]">
            {srcName ? `${srcName} (${formatKb(srcSize)})` : t(locale, "toolsSelectPrompt")}
          </span>
          <input type="file" accept="image/*" onChange={handleFile} className="sr-only" />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="tool-format" className="block text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "toolsFormatLabel")}
            </label>
            <select
              id="tool-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as OutputFormat)}
              className="min-h-11 w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] px-3 text-base text-[var(--lyco-sys-on-surface)] sm:text-sm"
            >
              <option value="image/webp">{t(locale, "toolsFmtWebp")}</option>
              <option value="image/jpeg">{t(locale, "toolsFmtJpeg")}</option>
              <option value="image/png">{t(locale, "toolsFmtPng")}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tool-quality" className="block text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {tf(locale, "toolsQualityLabel", { quality })}
            </label>
            <input
              id="tool-quality"
              type="range"
              min={30}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="h-11 w-full accent-[var(--lyco-sys-accent)]"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-[var(--lyco-sys-error-bg)] px-3 py-2 text-sm text-[var(--lyco-sys-error-fg)]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={handleConvert} disabled={!srcUrl}>
            {t(locale, "toolsConvertBtn")}
          </Button>
          {outUrl && (
            <>
              <Badge tone="emerald">
                {savedPct >= 0
                  ? tf(locale, "toolsOutSaved", { size: formatKb(outSize), pct: savedPct })
                  : tf(locale, "toolsOutGrown", { size: formatKb(outSize), pct: Math.abs(savedPct) })}
              </Badge>
              <a
                href={outUrl}
                download={`lilyco-compressed.${ext}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-4 text-sm font-medium text-[var(--lyco-sys-on-surface)] hover:bg-[var(--lyco-sys-surface-container-high)]"
              >
                <Download className="h-4 w-4" />
                {tf(locale, "toolsDownloadBtn", { ext })}
              </a>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
