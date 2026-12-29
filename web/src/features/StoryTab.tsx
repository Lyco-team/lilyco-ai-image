import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Download,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { imageApi, PointsShortfallError } from "../api";
import type { ResolvedLocale } from "../i18n";
import { parseCharacterCardFile } from "../lib/charaCard";
import type { AccountProfile, StoryCard, StoryModelOption } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

interface StoryEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  choices?: string[];
  scene_prompt?: string;
  mood?: string;
  status_cue?: string;
  image_url?: string;
  model?: string;
}

interface StoredStoryState {
  entries: StoryEntry[];
  updatedAt: number;
}

const CUSTOM_CARDS_KEY = "lyco.story.custom_cards.v1";
const SESSIONS_KEY = "lyco.story.sessions.v1";

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors */
  }
}

function buildInitialEntries(card: StoryCard): StoryEntry[] {
  return [
    {
      id: `open-${card.id}`,
      role: "assistant",
      content: card.opening,
      choices: card.opening_choices,
      scene_prompt: card.opening_scene_prompt,
      mood: "序幕开启",
      status_cue: card.category,
    },
  ];
}

interface StoryTabProps {
  locale: ResolvedLocale;
  profile: AccountProfile | null;
  onOpenLogin: () => void;
  onOpenTopup: (reason?: string) => void;
  onClaimBonus: () => void;
  onRefreshAccount: () => void;
}

export function StoryTab({
  locale,
  profile,
  onOpenLogin,
  onOpenTopup,
  onClaimBonus,
  onRefreshAccount,
}: StoryTabProps) {
  const isEn = locale === "en";
  const [builtinCards, setBuiltinCards] = useState<StoryCard[]>([]);
  const [models, setModels] = useState<StoryModelOption[]>([
    {
      id: "gemini-3.8-flash",
      name: "Gemini 3.8 Flash · 剧场极速",
      points_cost: 1,
      member_points_cost: 1,
      badge: "1 点/轮 · 每日免费 20 轮",
      tagline: "响应飞快、对话自然",
    },
    {
      id: "gemini-4-hydrogen",
      name: "Gemini 4 Hydrogen · 旗舰文笔",
      points_cost: 4,
      member_points_cost: 2,
      badge: "4 点/轮 · 会员半价",
      tagline: "顶级文学描写与伏笔把控",
    },
  ]);
  const [customCards, setCustomCards] = useState<StoryCard[]>(() =>
    loadJson<StoryCard[]>(CUSTOM_CARDS_KEY, []),
  );
  const [sessions, setSessions] = useState<Record<string, StoredStoryState>>(() =>
    loadJson<Record<string, StoredStoryState>>(SESSIONS_KEY, {}),
  );
  const [selectedCardId, setSelectedCardId] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("全部");
  const [modelId, setModelId] = useState<string>("gemini-3.8-flash");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [drawingEntryId, setDrawingEntryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [draftCard, setDraftCard] = useState({
    name: "",
    category: "原创剧本",
    world: "",
    persona: "",
    scenario: "",
    opening: "",
    style: "沉浸式第二人称轻小说，有画面感与对话张力",
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void imageApi.storyCatalog().then(({ cards, models: serverModels }) => {
      if (!active) return;
      if (cards.length) {
        setBuiltinCards(cards);
        setSelectedCardId((prev) => prev || cards[0].id);
      }
      if (serverModels.length) setModels(serverModels);
    });
    return () => {
      active = false;
    };
  }, []);

  const allCards = [...customCards, ...builtinCards];
  const activeCard = allCards.find((c) => c.id === selectedCardId) ?? allCards[0] ?? null;

  const currentEntries: StoryEntry[] = activeCard
    ? sessions[activeCard.id]?.entries?.length
      ? sessions[activeCard.id].entries
      : buildInitialEntries(activeCard)
    : [];

  const lastAssistant = [...currentEntries].reverse().find((e) => e.role === "assistant");
  const activeModel = models.find((m) => m.id === modelId) ?? models[0];
  const isMember = Boolean(profile?.ai_membership?.active);
  const turnCost = activeModel
    ? isMember
      ? activeModel.member_points_cost
      : activeModel.points_cost
    : 1;

  function persistEntries(cardId: string, nextEntries: StoryEntry[]) {
    setSessions((prev) => {
      const next = { ...prev, [cardId]: { entries: nextEntries, updatedAt: Date.now() } };
      saveJson(SESSIONS_KEY, next);
      return next;
    });
  }

  async function handleAction(rawAction: string) {
    if (!activeCard || busy) return;
    const action = rawAction.trim();
    if (!action) return;
    if (!profile) {
      onOpenLogin();
      return;
    }

    setBusy(true);
    setError(null);
    const userEntry: StoryEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      content: action,
    };
    const nextWithUser = [...currentEntries, userEntry];
    persistEntries(activeCard.id, nextWithUser);
    setInput("");
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));

    try {
      const history = currentEntries.slice(-14).map((e) => ({ role: e.role, content: e.content }));
      const res = await imageApi.storyTurn({
        model: modelId,
        card: {
          name: activeCard.name,
          world: activeCard.world,
          persona: activeCard.persona,
          scenario: activeCard.scenario,
          style: activeCard.style,
        },
        history,
        action,
        locale,
      });
      const assistantEntry: StoryEntry = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: res.narrative,
        choices: res.choices,
        scene_prompt: res.scene_prompt,
        mood: res.mood,
        status_cue: res.status_cue,
        model: res.model,
      };
      persistEntries(activeCard.id, [...nextWithUser, assistantEntry]);
      onRefreshAccount();
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    } catch (err) {
      // Roll back the optimistic user turn so they can retry seamlessly after claiming/topping up.
      persistEntries(activeCard.id, currentEntries);
      setInput(action);
      if (err instanceof PointsShortfallError) {
        if (err.dailyBonus && !err.dailyBonus.claimed) {
          setError(`今日免费 ${err.dailyBonus.grant_amount} 体验点还没领！点击上方「一键领取」即可免费续写。`);
          onClaimBonus();
        } else {
          onOpenTopup(err.message);
        }
      } else {
        setError(err instanceof Error ? err.message : "剧情生成失败，请稍后重试");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleIllustrate(entry: StoryEntry) {
    if (!activeCard || drawingEntryId) return;
    if (!profile) {
      onOpenLogin();
      return;
    }
    const prompt =
      entry.scene_prompt?.trim() ||
      `anime visual novel CG scene for ${activeCard.name}, ${entry.content.slice(0, 180)}, cinematic lighting, high detail`;
    setDrawingEntryId(entry.id);
    setError(null);
    try {
      const job = await imageApi.generate({
        prompt,
        negative_prompt: "lowres, blurry, extra fingers, watermark, text, distorted face",
        model_id: "anima-local",
        aspect_ratio: "16:9",
        idempotency_key: crypto.randomUUID(),
      });
      const updated = currentEntries.map((item) =>
        item.id === entry.id ? { ...item, image_url: job.image_url } : item,
      );
      persistEntries(activeCard.id, updated);
      onRefreshAccount();
    } catch (err) {
      if (err instanceof PointsShortfallError) {
        onOpenTopup(err.message);
      } else {
        setError(err instanceof Error ? err.message : "本幕插图生成失败");
      }
    } finally {
      setDrawingEntryId(null);
    }
  }

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setImportNotice(null);
    try {
      const card = await parseCharacterCardFile(file);
      const next = [card, ...customCards];
      setCustomCards(next);
      saveJson(CUSTOM_CARDS_KEY, next);
      setSelectedCardId(card.id);
      setImportNotice(`已成功导入角色卡「${card.name}」（兼容 SillyTavern / Chub V2）`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "角色卡解析失败");
    }
  }

  function handleSaveCustomCard() {
    const name = draftCard.name.trim();
    if (!name) {
      setError("请至少填写角色或剧本名称");
      return;
    }
    const card: StoryCard = {
      id: `custom-${Date.now().toString(36)}`,
      name,
      category: draftCard.category.trim() || "原创剧本",
      tags: ["自建角色"],
      accent: "from-indigo-500/30 via-sky-500/20 to-emerald-500/30",
      tagline: (draftCard.scenario || draftCard.world || "原创互动剧情").slice(0, 100),
      world: draftCard.world.trim(),
      persona: draftCard.persona.trim(),
      scenario: draftCard.scenario.trim(),
      opening:
        draftCard.opening.trim() ||
        `${name} 转过身望向你，空气中仿佛凝结着某种尚未说出口的秘密。「你终于来了。」`,
      opening_choices: [
        "顺着对方的话继续试探",
        "先观察周围环境和细节",
        "直接说出你此行的真正目的",
      ],
      opening_scene_prompt: `anime visual novel illustration featuring ${name}, atmospheric cinematic lighting, high detail`,
      style: draftCard.style.trim(),
      imported: true,
    };
    const next = [card, ...customCards];
    setCustomCards(next);
    saveJson(CUSTOM_CARDS_KEY, next);
    setSelectedCardId(card.id);
    setCreatorOpen(false);
    setDraftCard({
      name: "",
      category: "原创剧本",
      world: "",
      persona: "",
      scenario: "",
      opening: "",
      style: "沉浸式第二人称轻小说，有画面感与对话张力",
    });
  }

  function handleExportMarkdown() {
    if (!activeCard) return;
    const md = [
      `# ${activeCard.name}`,
      `> 分类：${activeCard.category} | 导自 Lilyco AI 交互小说剧场 (draw.lilyco42.top)`,
      "",
      ...currentEntries.map((e) =>
        e.role === "user" ? `**【你的抉择】** ${e.content}` : e.content,
      ),
    ].join("\n\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeCard.name.replace(/[^\w\u4e00-\u9fa5-]+/g, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const categories = ["全部", ...Array.from(new Set(allCards.map((c) => c.category)))];
  const filteredCards =
    categoryFilter === "全部" ? allCards : allCards.filter((c) => c.category === categoryFilter);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left column: Character Card Library */}
      <aside className="space-y-4 lg:col-span-4">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--lyco-sys-on-surface)]">
                <BookOpen className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
                {isEn ? "Character & Story Cards" : "剧本与角色卡库"}
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
                {isEn
                  ? "Built-in worlds + Chub / SillyTavern PNG/JSON import"
                  : "精选中文剧场 · 支持导入 Chub / SillyTavern 角色卡"}
              </p>
            </div>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.json,image/png,application/json"
              className="hidden"
              onChange={(e) => {
                void handleImportFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--lyco-sys-accent)]/60 bg-[var(--lyco-sys-accent-container)]/35 px-2.5 text-xs font-semibold text-[var(--lyco-sys-accent)] transition hover:bg-[var(--lyco-sys-accent-container)]/60"
            >
              <Upload className="h-3.5 w-3.5" />
              导入 PNG/JSON 卡
            </button>
            <button
              type="button"
              onClick={() => setCreatorOpen(true)}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-2.5 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:bg-[var(--lyco-sys-surface-container-high)]"
            >
              <Plus className="h-3.5 w-3.5" />
              自建角色剧本
            </button>
          </div>

          {importNotice && (
            <p className="mb-2.5 rounded-xl bg-emerald-500/12 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400">
              {importNotice}
            </p>
          )}

          <div className="mb-3 flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  categoryFilter === cat
                    ? "bg-[var(--lyco-sys-primary)] text-[var(--lyco-sys-on-primary)]"
                    : "bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {filteredCards.map((card) => {
              const active = activeCard?.id === card.id;
              const turnCount = Math.max(0, Math.floor(((sessions[card.id]?.entries?.length ?? 1) - 1) / 2));
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedCardId(card.id)}
                  className={`w-full rounded-2xl border p-3 text-left transition ${
                    active
                      ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)]/40 shadow-xs"
                      : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)]/60 hover:bg-[var(--lyco-sys-surface-container)]"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {card.avatar_data_url ? (
                      <img
                        src={card.avatar_data_url}
                        alt={card.name}
                        className="h-10 w-10 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${card.accent} text-sm font-bold text-[var(--lyco-sys-on-surface)]`}
                      >
                        {card.name.slice(0, 1)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-semibold text-[var(--lyco-sys-on-surface)]">
                          {card.name}
                        </span>
                        <Badge tone={active ? "indigo" : "default"}>{card.category}</Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[var(--lyco-sys-on-surface-variant)]">
                        {card.tagline}
                      </p>
                      {turnCount > 0 && (
                        <span className="mt-1 inline-block text-[10px] font-medium text-[var(--lyco-sys-accent)]">
                          已推进 {turnCount} 幕
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      </aside>

      {/* Right column: Interactive Story Reader & Controls */}
      <section className="space-y-4 lg:col-span-8">
        {activeCard && (
          <Card className="flex flex-col overflow-hidden">
            {/* Story Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)]/50 px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-[var(--lyco-sys-on-surface)]">
                  {activeCard.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {activeCard.tags.map((tag) => (
                    <Badge key={tag} tone="default">
                      {tag}
                    </Badge>
                  ))}
                  <Badge tone="amber">本轮消耗 {turnCost} 点（优先扣今日体验点）</Badge>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="选择剧情模型"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  className="min-h-9 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface)]"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}（{isMember ? m.member_points_cost : m.points_cost}点/轮）
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  title="导出本局小说 Markdown"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => persistEntries(activeCard.id, buildInitialEntries(activeCard))}
                  title="重开本剧本"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Story Stream */}
            <div className="max-h-[540px] space-y-4 overflow-y-auto px-5 py-5">
              {currentEntries.map((entry) =>
                entry.role === "user" ? (
                  <div key={entry.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[var(--lyco-sys-primary)] px-4 py-2.5 text-sm text-[var(--lyco-sys-on-primary)]">
                      {entry.content}
                    </div>
                  </div>
                ) : (
                  <article
                    key={entry.id}
                    className="space-y-3 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface)] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {entry.mood && <Badge tone="indigo">{entry.mood}</Badge>}
                        {entry.status_cue && <Badge tone="emerald">{entry.status_cue}</Badge>}
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(drawingEntryId)}
                        onClick={() => void handleIllustrate(entry)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-[11px] font-medium text-[var(--lyco-sys-on-surface)] transition hover:bg-[var(--lyco-sys-surface-container-high)] disabled:opacity-50"
                      >
                        {drawingEntryId === entry.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <ImageIcon className="h-3 w-3 text-[var(--lyco-sys-accent)]" />
                        )}
                        {entry.image_url ? "重绘本幕 CG" : "为本幕配图 (5点)"}
                      </button>
                    </div>

                    {entry.image_url && (
                      <div className="overflow-hidden rounded-xl border border-[var(--lyco-sys-outline-variant)]">
                        <img
                          src={entry.image_url}
                          alt={entry.mood || activeCard.name}
                          className="max-h-80 w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="space-y-3 text-sm leading-7 text-[var(--lyco-sys-on-surface)] sm:text-[15px]">
                      {entry.content.split(/\n{2,}/).map((para, idx) => (
                        <p key={idx} className="whitespace-pre-wrap">
                          {para}
                        </p>
                      ))}
                    </div>
                  </article>
                ),
              )}

              {busy && (
                <div className="flex items-center gap-2 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)]/60 px-4 py-3 text-xs text-[var(--lyco-sys-on-surface-variant)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--lyco-sys-accent)]" />
                  <span>正在推演下一幕剧情与分支选项…</span>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Choices & Custom Input */}
            <div className="space-y-3 border-t border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)]/40 p-4 sm:p-5">
              {error && (
                <div className="rounded-xl bg-rose-500/10 px-3.5 py-2 text-xs text-rose-500">
                  {error}
                </div>
              )}

              {lastAssistant?.choices && lastAssistant.choices.length > 0 && (
                <div className="space-y-1.5">
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-[var(--lyco-sys-on-surface-variant)]">
                    <Sparkles className="h-3 w-3 text-[var(--lyco-sys-accent)]" />
                    点击直接选择下一步分支，或在下方自由输入你的行动：
                  </span>
                  <div className="grid grid-cols-1 gap-2">
                    {lastAssistant.choices.map((choice, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAction(choice)}
                        className="flex items-center gap-2.5 rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] px-3.5 py-2.5 text-left text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:border-[var(--lyco-sys-accent)] hover:bg-[var(--lyco-sys-accent-container)]/35 disabled:opacity-50 sm:text-sm"
                      >
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--lyco-sys-accent-container)] font-mono text-[11px] font-bold text-[var(--lyco-sys-on-accent-container)]">
                          {idx + 1}
                        </span>
                        <span>{choice}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      void handleAction(input);
                    }
                  }}
                  placeholder="自由输入你的台词、动作或突发奇想…（Ctrl+Enter 发送）"
                  className="min-h-11 flex-1 resize-none rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] px-3.5 py-2.5 text-sm text-[var(--lyco-sys-on-surface)] outline-none focus:border-[var(--lyco-sys-accent)]"
                />
                <Button
                  disabled={busy || !input.trim()}
                  onClick={() => void handleAction(input)}
                  className="shrink-0"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  推进剧情
                </Button>
              </div>
            </div>
          </Card>
        )}
      </section>

      {/* Custom Character Modal */}
      {creatorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setCreatorOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-3 rounded-3xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-base font-semibold text-[var(--lyco-sys-on-surface)]">
                <Wand2 className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
                创建自定义角色 / 世界观剧本
              </h3>
              <button
                type="button"
                onClick={() => setCreatorOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                value={draftCard.name}
                onChange={(e) => setDraftCard((d) => ({ ...d, name: e.target.value }))}
                placeholder="角色/剧本名称（必填）"
                className="rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface)] px-3 py-2 text-sm"
              />
              <input
                value={draftCard.category}
                onChange={(e) => setDraftCard((d) => ({ ...d, category: e.target.value }))}
                placeholder="分类（如 校园/悬疑/奇幻）"
                className="rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface)] px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={draftCard.world}
              onChange={(e) => setDraftCard((d) => ({ ...d, world: e.target.value }))}
              placeholder="世界观背景（时代、地点、规则）"
              className="w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface)] px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={draftCard.persona}
              onChange={(e) => setDraftCard((d) => ({ ...d, persona: e.target.value }))}
              placeholder="核心角色性格、外貌、口癖与关系"
              className="w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface)] px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              value={draftCard.opening}
              onChange={(e) => setDraftCard((d) => ({ ...d, opening: e.target.value }))}
              placeholder="开场第一幕描写（留空则自动生成）"
              className="w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface)] px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setCreatorOpen(false)}>
                取消
              </Button>
              <Button onClick={handleSaveCustomCard}>保存并开始游玩</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
