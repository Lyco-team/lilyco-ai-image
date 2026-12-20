import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Images,
  LayoutGrid,
  Sliders,
  Sparkles,
  Wallet,
  Wand2,
} from "lucide-react";
import { imageApi } from "./api";
import type { AssistResult, CatalogResponse, ImageJob, InspirationTemplate } from "./types";
import { StudioTab } from "./features/StudioTab";
import { AssistTab } from "./features/AssistTab";
import { TemplatesTab } from "./features/TemplatesTab";
import { GalleryTab } from "./features/GalleryTab";
import { ToolsTab } from "./features/ToolsTab";

type TabId = "studio" | "assist" | "templates" | "gallery" | "tools";

const TABS: { id: TabId; label: string; icon: typeof Sparkles }[] = [
  { id: "studio", label: "绘图工作台", icon: Sparkles },
  { id: "assist", label: "AI 帮画", icon: Wand2 },
  { id: "templates", label: "灵感模板", icon: LayoutGrid },
  { id: "gallery", label: "作品画廊", icon: Images },
  { id: "tools", label: "图片工具箱", icon: Sliders },
];

export default function App() {
  const [tab, setTab] = useState<TabId>("studio");
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [modelId, setModelId] = useState("nano-banana");
  const [aspectRatio, setAspectRatio] = useState("3:4");
  const [prompt, setPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("lowres, blurry, extra fingers, watermark");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<ImageJob[]>([]);
  const [latestJob, setLatestJob] = useState<ImageJob | null>(null);

  useEffect(() => {
    let active = true;
    void imageApi.catalog().then((c) => {
      if (active) setCatalog(c);
    });
    void imageApi.listJobs().then((list) => {
      if (active) setJobs(list);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleGenerate() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const job = await imageApi.generate({
        prompt: prompt.trim(),
        negative_prompt: negativePrompt.trim(),
        model_id: modelId,
        aspect_ratio: aspectRatio,
        idempotency_key: crypto.randomUUID(),
      });
      setLatestJob(job);
      setJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  }

  function handleApplyAssist(res: AssistResult) {
    setPrompt(res.prompt);
    setNegativePrompt(res.negative_prompt);
    if (catalog?.models.some((m) => m.id === res.recommended_model)) {
      setModelId(res.recommended_model);
    }
    if (catalog?.aspect_ratios[res.aspect_ratio]) {
      setAspectRatio(res.aspect_ratio);
    }
    setTab("studio");
  }

  function handleUseTemplate(tpl: InspirationTemplate) {
    setPrompt(tpl.prompt);
    setNegativePrompt(tpl.negative_prompt);
    setModelId(tpl.model_id);
    setAspectRatio(tpl.aspect_ratio);
    setTab("studio");
  }

  function handleReuseJob(job: ImageJob) {
    setPrompt(job.prompt);
    setNegativePrompt(job.negative_prompt);
    setModelId(job.model_id);
    setAspectRatio(job.aspect_ratio);
    setTab("studio");
  }

  async function handleDeleteJob(id: string) {
    try {
      await imageApi.deleteJob(id);
      setJobs((prev) => prev.filter((j) => j.id !== id));
      if (latestJob?.id === id) setLatestJob(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    }
  }

  return (
    <div className="min-h-screen bg-[#0e1015] text-[#ececec]">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0e1015]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <a
              href="https://lilyco42.top/"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.1] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Lilyco
            </a>
            <div className="min-w-0">
              <h1 className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-white sm:text-base">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Lilyco AI Image</span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://lilyco42.top/#/wallet"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Wallet className="h-3.5 w-3.5" />
              积分钱包
            </a>
            <a
              href="https://lilyco42.top/account/"
              className="inline-flex min-h-10 items-center rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white transition hover:bg-white/[0.12]"
            >
              Lilyco 账号
            </a>
          </div>
        </div>

        <nav
          aria-label="主功能导航"
          className="mx-auto flex max-w-6xl flex-wrap items-center gap-1.5 border-t border-white/[0.05] px-4 py-2"
        >
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setTab(id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-400 text-[#071c15]"
                    : "text-slate-300 hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {id === "gallery" && jobs.length > 0 && (
                  <span className="rounded-full bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">
                    {jobs.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {tab === "studio" && catalog && (
          <StudioTab
            models={catalog.models}
            aspectRatios={catalog.aspect_ratios}
            modelId={modelId}
            aspectRatio={aspectRatio}
            prompt={prompt}
            negativePrompt={negativePrompt}
            busy={busy}
            error={error}
            latestJob={latestJob}
            onModelChange={setModelId}
            onAspectChange={setAspectRatio}
            onPromptChange={setPrompt}
            onNegativeChange={setNegativePrompt}
            onGenerate={() => void handleGenerate()}
            onOpenAssist={() => setTab("assist")}
          />
        )}
        {tab === "assist" && <AssistTab onApplyToStudio={handleApplyAssist} />}
        {tab === "templates" && catalog && (
          <TemplatesTab templates={catalog.templates} onUseTemplate={handleUseTemplate} />
        )}
        {tab === "gallery" && (
          <GalleryTab
            jobs={jobs}
            onDelete={(id) => void handleDeleteJob(id)}
            onReusePrompt={handleReuseJob}
          />
        )}
        {tab === "tools" && <ToolsTab />}
      </main>
    </div>
  );
}
