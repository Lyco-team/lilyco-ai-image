import { useEffect, useState } from "react";
import { Copy, Download, ImageOff, Trash2, X } from "lucide-react";
import type { ImageJob } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

interface GalleryTabProps {
  jobs: ImageJob[];
  onDelete: (id: string) => void;
  onReusePrompt: (job: ImageJob) => void;
}

export function GalleryTab({ jobs, onDelete, onReusePrompt }: GalleryTabProps) {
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
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.06] text-slate-400">
          <ImageOff className="h-6 w-6" />
        </div>
        <h3 className="text-sm font-semibold text-white">暂无个人作品</h3>
        <p className="max-w-sm text-xs text-slate-400">
          在「绘图工作台」生成的图片会自动保存在这里，支持查看大图、复刻提示词与原图下载。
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
              className="aspect-[4/3] w-full overflow-hidden bg-black/40 text-left"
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
                  {job.mode === "preview" && <Badge tone="amber">预览</Badge>}
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">{job.prompt}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => onReusePrompt(job)}
                  className="min-h-10 flex-1 px-3 text-xs"
                >
                  复刻参数
                </Button>
                <button
                  type="button"
                  onClick={() => void copyPrompt(job)}
                  aria-label="复制提示词"
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 hover:bg-white/[0.12]"
                >
                  <Copy className="h-4 w-4" />
                </button>
                <a
                  href={job.image_url}
                  download={`${job.id}.png`}
                  aria-label="下载原图"
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 hover:bg-white/[0.12]"
                >
                  <Download className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={() => onDelete(job.id)}
                  aria-label="删除作品"
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {copiedId === job.id && <span className="text-[11px] text-emerald-300">已复制提示词</span>}
            </div>
          </Card>
        ))}
      </div>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="作品大图预览"
          onClick={() => setPreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#141720] p-4 sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="indigo">{preview.model_id}</Badge>
                <Badge tone="default">{preview.aspect_ratio}</Badge>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="关闭预览"
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-slate-200 hover:bg-white/[0.15]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={preview.image_url}
              alt={preview.prompt}
              className="max-h-[65vh] w-full rounded-xl bg-black/40 object-contain"
            />
            <p className="mt-3 text-xs leading-relaxed text-slate-300">{preview.prompt}</p>
          </div>
        </div>
      )}
    </>
  );
}
