import { Download, Image as ImageIcon, Loader2, Sparkles, Wand2 } from "lucide-react";
import type { AspectRatioOption, ImageJob, ImageModel } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

export interface StudioDraft {
  modelId: string;
  aspectRatio: string;
  prompt: string;
  negativePrompt: string;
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
}

interface StudioTabProps {
  models: ImageModel[];
  aspectRatios: Record<string, AspectRatioOption>;
  draft: StudioDraft;
  run: StudioRunState;
  actions: StudioActions;
}

export function StudioTab({ models, aspectRatios, draft, run, actions }: StudioTabProps) {
  const activeModel = models.find((m) => m.id === draft.modelId) ?? models[0];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="space-y-5 p-4 sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">模型选择</h2>
            <p className="text-xs text-slate-400">支持通用实付积分，Anima 二次元优先使用赠送积分</p>
          </div>
          <Button variant="secondary" onClick={actions.onOpenAssist} className="min-h-10 px-3 text-xs">
            <Wand2 className="h-3.5 w-3.5 text-emerald-300" />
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
                className={`flex min-h-11 flex-col gap-1.5 rounded-xl border p-3.5 text-left transition ${
                  selected
                    ? "border-emerald-400/70 bg-emerald-500/10 ring-1 ring-emerald-400/40"
                    : "border-white/[0.08] bg-black/25 hover:border-white/20"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-white">{m.name}</span>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={m.allow_bonus_points ? "emerald" : "indigo"}>{m.badge}</Badge>
                    <Badge tone="amber">{m.points_cost} 积分</Badge>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">{m.tagline}</p>
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <label htmlFor="studio-prompt" className="block text-sm font-medium text-slate-200">
            画面描述（Prompt）
          </label>
          <textarea
            id="studio-prompt"
            rows={4}
            value={draft.prompt}
            onChange={(e) => actions.onUpdateDraft({ prompt: e.target.value })}
            placeholder="描述主体、场景、光影、画风与镜头，例如：赛博雨夜里的白发少女，撑着透明雨伞，霓虹倒影，电影感体积光…"
            className="w-full rounded-xl border border-white/15 bg-black/35 p-3 text-base text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-400/70 sm:text-sm"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="studio-neg" className="block text-xs font-medium text-slate-400">
            负向排除词（可选）
          </label>
          <input
            id="studio-neg"
            type="text"
            value={draft.negativePrompt}
            onChange={(e) => actions.onUpdateDraft({ negativePrompt: e.target.value })}
            placeholder="lowres, blurry, extra fingers, watermark"
            className="min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-base text-slate-200 outline-none placeholder:text-slate-600 focus:border-emerald-400/60 sm:text-sm"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-400">画面比例</span>
          <div className="flex flex-wrap gap-2">
            {Object.entries(aspectRatios).map(([key, cfg]) => {
              const active = key === draft.aspectRatio;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => actions.onUpdateDraft({ aspectRatio: key })}
                  className={`min-h-11 rounded-xl border px-3 text-xs font-medium transition ${
                    active
                      ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-200"
                      : "border-white/10 bg-black/25 text-slate-300 hover:border-white/25"
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        </div>

        {run.error && (
          <div role="alert" className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-200">
            {run.error}
          </div>
        )}

        <Button
          onClick={actions.onGenerate}
          disabled={run.busy || !draft.prompt.trim()}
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
              开始生成{activeModel ? ` · ${activeModel.points_cost} 积分` : ""}
            </>
          )}
        </Button>
      </Card>

      <Card className="flex flex-col justify-between p-4 sm:p-6 lg:col-span-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">生成预览</h2>
            {run.latestJob && (
              <Badge tone={run.latestJob.mode === "live" ? "emerald" : "amber"}>
                {run.latestJob.mode === "live" ? "实图输出" : "预览模式"}
              </Badge>
            )}
          </div>

          {run.latestJob ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-white/10 bg-black/40">
                <img
                  src={run.latestJob.image_url}
                  alt={run.latestJob.prompt}
                  className="max-h-[460px] w-full object-contain"
                />
              </div>
              <p className="line-clamp-3 text-xs leading-relaxed text-slate-300">
                {run.latestJob.prompt}
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={run.latestJob.image_url}
                  download={`${run.latestJob.id}.png`}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-4 text-sm font-medium text-white transition hover:bg-white/[0.15]"
                >
                  <Download className="h-4 w-4" />
                  下载原图
                </a>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/15 bg-black/20 p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.06] text-emerald-300">
                <ImageIcon className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">输入提示词即可开始创作</p>
                <p className="text-xs text-slate-500">
                  生成记录会自动存入你的个人作品画廊，也可先去「灵感模板」一键做同款。
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
