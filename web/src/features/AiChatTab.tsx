import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Crown,
  KeyRound,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { imageApi } from "../api";
import { t, tf, type MessageKey, type ResolvedLocale } from "../i18n";
import type { AccountProfile, AiApiKeyItem, ChatMessage } from "../types";
import { Badge, Button, Card } from "../components/ui/Primitives";

interface AiChatTabProps {
  locale: ResolvedLocale;
  profile: AccountProfile | null;
  onOpenLogin: () => void;
  onRefreshAccount: () => void;
}

const VOICES: { id: string; labelKey: MessageKey }[] = [
  { id: "alloy", labelKey: "chatVoiceAlloy" },
  { id: "nova", labelKey: "chatVoiceNova" },
  { id: "onyx", labelKey: "chatVoiceOnyx" },
  { id: "echo", labelKey: "chatVoiceEcho" },
  { id: "shimmer", labelKey: "chatVoiceShimmer" },
];

type ChatModelId =
  | "gemini-3-flash-preview"
  | "gemini-3.8-flash"
  | "gemini-4-hydrogen"
  | "gemini-3.1-pro-preview";

const CHAT_MODEL_BUTTONS: { id: ChatModelId; labelKey: MessageKey }[] = [
  { id: "gemini-3-flash-preview", labelKey: "chatModelFlash" },
  { id: "gemini-3.8-flash", labelKey: "chatModelFlash38" },
  { id: "gemini-4-hydrogen", labelKey: "chatModelHydrogen" },
  { id: "gemini-3.1-pro-preview", labelKey: "chatModelPro" },
];

export function AiChatTab({ locale, profile, onOpenLogin, onRefreshAccount }: AiChatTabProps) {
  const isEn = locale === "en";
  const [model, setModel] = useState<ChatModelId>("gemini-3-flash-preview");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState("alloy");
  const [ttsBusy, setTtsBusy] = useState(false);
  const [ttsUrl, setTtsUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [apiKeys, setApiKeys] = useState<AiApiKeyItem[]>([]);
  const [baseUrl, setBaseUrl] = useState("https://draw.lilyco42.top/v1");
  const [keyLabel, setKeyLabel] = useState("Cursor / Cherry Studio");
  const [newKeySecret, setNewKeySecret] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [mangaBusy, setMangaBusy] = useState(false);
  const [mangaResult, setMangaResult] = useState<{
    summary: string;
    bubbles: { speaker: string; original: string; translated: string }[];
  } | null>(null);

  async function handleMangaUpload(file: File | undefined) {
    if (!file || mangaBusy) return;
    if (!profile) {
      onOpenLogin();
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError(t(locale, "refErrInvalidFile"));
      return;
    }
    setMangaBusy(true);
    setError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result !== "string") return;
        const res = await imageApi.visionTranslate(reader.result, isEn ? "en" : "zh-CN");
        setMangaResult({ summary: res.summary, bubbles: res.bubbles });
        onRefreshAccount();
      } catch (err) {
        setError(err instanceof Error ? err.message : t(locale, "genFailed"));
      } finally {
        setMangaBusy(false);
      }
    };
    reader.readAsDataURL(file);
  }

  useEffect(() => {
    if (!profile) {
      setApiKeys([]);
      return;
    }
    void imageApi.listApiKeys().then((res) => {
      setBaseUrl(res.base_url);
      setApiKeys(res.keys);
    });
  }, [profile]);

  async function handleCreateKey() {
    if (!profile) {
      onOpenLogin();
      return;
    }
    setKeyBusy(true);
    setError(null);
    try {
      const created = await imageApi.createApiKey(keyLabel);
      setNewKeySecret(created.api_key);
      const res = await imageApi.listApiKeys();
      setApiKeys(res.keys);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, "genFailed"));
    } finally {
      setKeyBusy(false);
    }
  }

  async function handleRevokeKey(id: string) {
    try {
      await imageApi.revokeApiKey(id);
      setApiKeys((prev) => prev.filter((k) => k.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, "delFailed"));
    }
  }

  function handleCopy(text: string) {
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const mem = profile?.ai_membership;

  async function handleSend() {
    const text = input.trim();
    if (!text || busy) return;
    if (!profile) {
      onOpenLogin();
      return;
    }
    const nextHistory: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const res = await imageApi.chat(model, nextHistory.slice(-16));
      setMessages([...nextHistory, { role: "assistant", content: res.reply, model: res.model }]);
      onRefreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, "genFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function handleSpeak(text: string) {
    if (!text.trim() || ttsBusy) return;
    if (!profile) {
      onOpenLogin();
      return;
    }
    setTtsBusy(true);
    setError(null);
    try {
      const blob = await imageApi.tts(text.slice(0, mem?.tts_max_chars || 300), voice);
      if (ttsUrl) URL.revokeObjectURL(ttsUrl);
      const url = URL.createObjectURL(blob);
      setTtsUrl(url);
      onRefreshAccount();
      requestAnimationFrame(() => {
        void audioRef.current?.play().catch(() => {});
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, "genFailed"));
    } finally {
      setTtsBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <Crown className="h-4 w-4 shrink-0 text-[var(--lyco-sys-accent)]" />
          <strong>
            {mem ? (isEn ? mem.label_en || mem.label : mem.label) : t(locale, "chatDefaultTier")}
          </strong>
          {mem ? (
            <span className="text-[var(--lyco-sys-on-surface-variant)]">
              {tf(locale, "chatQuotaSummary", {
                flashLeft: mem.daily_remaining.flash,
                flashLimit: mem.daily_limits.flash,
                proLeft: mem.daily_remaining.pro,
                proLimit: mem.daily_limits.pro,
                ttsLeft: mem.daily_remaining.tts,
                ttsLimit: mem.daily_limits.tts,
                imgLeft: mem.daily_remaining.image_free,
                imgLimit: mem.daily_limits.image_free,
              })}
            </span>
          ) : (
            <span className="text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "chatGuestIntro")}
            </span>
          )}
        </div>
        <a
          href="https://lilyco42.top/#/memberships"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--lyco-sys-primary)] px-3.5 text-xs font-semibold text-[var(--lyco-sys-on-primary)] transition hover:opacity-90"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {mem?.active ? t(locale, "chatUpgradeActive") : t(locale, "chatUpgradeNew")}
        </a>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col gap-4 p-4 sm:p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {CHAT_MODEL_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  aria-pressed={model === btn.id}
                  onClick={() => setModel(btn.id)}
                  className={`min-h-10 rounded-full border px-3.5 text-xs font-semibold transition ${
                    model === btn.id
                      ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]"
                      : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] text-[var(--lyco-sys-on-surface-variant)]"
                  }`}
                >
                  {t(locale, btn.labelKey)}
                </button>
              ))}
            </div>
            {messages.length > 0 && (
              <Button variant="secondary" onClick={() => setMessages([])} className="min-h-9 px-3 text-xs">
                {t(locale, "chatClearBtn")}
              </Button>
            )}
          </div>

          <div className="min-h-[300px] max-h-[480px] space-y-3 overflow-y-auto rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-4">
            {messages.length === 0 ? (
              <div className="flex h-[240px] flex-col items-center justify-center gap-2 text-center text-sm text-[var(--lyco-sys-on-surface-variant)]">
                <MessageSquare className="h-7 w-7 text-[var(--lyco-sys-accent)]" />
                <p className="font-medium text-[var(--lyco-sys-on-surface)]">{t(locale, "chatEmptyTitle")}</p>
                <p className="max-w-md text-xs">{t(locale, "chatEmptyDesc")}</p>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col gap-1.5 rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "ml-auto max-w-[85%] bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]"
                      : "mr-auto max-w-[92%] border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] text-[var(--lyco-sys-on-surface)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] opacity-75">
                    <span>{m.role === "user" ? t(locale, "chatMe") : m.model || "Gemini"}</span>
                    {m.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => void handleSpeak(m.content)}
                        disabled={ttsBusy}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--lyco-sys-outline-variant)] px-2 py-0.5 text-[11px] hover:bg-[var(--lyco-sys-surface-container)]"
                      >
                        <Volume2 className="h-3 w-3" />
                        {t(locale, "chatSpeakBtn")}
                      </button>
                    )}
                  </div>
                  <div className="whitespace-pre-wrap break-words">{m.content}</div>
                </div>
              ))
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--lyco-sys-error-bg)] px-3.5 py-2.5 text-sm text-[var(--lyco-sys-error-fg)]"
            >
              <span>{error}</span>
              <a
                href="https://lilyco42.top/#/memberships"
                className="inline-flex min-h-9 items-center rounded-full bg-[var(--lyco-sys-primary)] px-3 text-xs font-semibold text-[var(--lyco-sys-on-primary)]"
              >
                {t(locale, "chatUpgradeBtn")}
              </a>
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={t(locale, "chatInputPlaceholder")}
              className="min-h-11 flex-1 rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-3 text-base text-[var(--lyco-sys-on-surface)] sm:text-sm"
            />
            <Button onClick={() => void handleSend()} disabled={busy || !input.trim()} className="min-h-11 px-5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t(locale, "chatSendBtn")}
            </Button>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-4">
          <Card className="space-y-3.5 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-base font-semibold text-[var(--lyco-sys-on-surface)]">
                <KeyRound className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
                {t(locale, "chatApiKeyTitle")}
              </h2>
              <Badge tone="indigo">{t(locale, "chatApiKeyBadge")}</Badge>
            </div>
            <p className="text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "chatApiKeyDesc")}
            </p>
            <div className="rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] px-3 py-2 font-mono text-[11px] text-[var(--lyco-sys-on-surface)]">
              Base URL: {baseUrl}
            </div>
            <details className="rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] px-3 py-2 text-xs">
              <summary className="cursor-pointer font-medium text-[var(--lyco-sys-on-surface)]">
                {t(locale, "chatQuickStartSummary")}
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-[var(--lyco-sys-surface-control)] p-2.5 font-mono text-[10.5px] leading-relaxed text-[var(--lyco-sys-on-surface)]">
{`curl ${baseUrl}/chat/completions \\
  -H "Authorization: Bearer ${newKeySecret || "sk-lilyco-YOUR_KEY"}" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"gemini-3.8-flash","messages":[{"role":"user","content":"Hello"}]}'`}
              </pre>
              <p className="mt-1.5 text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
                {t(locale, "chatQuickStartEndpoints")}
              </p>
            </details>
            <div className="flex gap-2">
              <input
                type="text"
                value={keyLabel}
                onChange={(e) => setKeyLabel(e.target.value)}
                placeholder={t(locale, "chatKeyLabelPlaceholder")}
                className="min-h-10 min-w-0 flex-1 rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] px-3 text-xs text-[var(--lyco-sys-on-surface)]"
              />
              <Button onClick={() => void handleCreateKey()} disabled={keyBusy} className="min-h-10 shrink-0 px-3 text-xs">
                {keyBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                {t(locale, "chatIssueKeyBtn")}
              </Button>
            </div>
            {newKeySecret && (
              <div className="space-y-1.5 rounded-xl border border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)] p-3 text-xs">
                <div className="font-semibold text-[var(--lyco-sys-on-accent-container)]">
                  {t(locale, "chatKeyOnceWarn")}
                </div>
                <div className="break-all font-mono text-[11px] text-[var(--lyco-sys-on-accent-container)]">
                  {newKeySecret}
                </div>
                <Button variant="secondary" onClick={() => handleCopy(newKeySecret)} className="min-h-8 px-2.5 text-xs">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? t(locale, "chatCopied") : t(locale, "chatCopyFullKey")}
                </Button>
              </div>
            )}
            {apiKeys.length > 0 && (
              <ul className="space-y-1.5">
                {apiKeys.map((k) => (
                  <li
                    key={k.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[var(--lyco-sys-on-surface)]">{k.label}</div>
                      <div className="font-mono text-[11px] text-[var(--lyco-sys-on-surface-variant)]">
                        {k.key_prefix} · {tf(locale, "chatReqCount", { count: k.req_count })}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={tf(locale, "chatRevokeAria", { label: k.label })}
                      onClick={() => void handleRevokeKey(k.id)}
                      className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-full text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-error-bg)] hover:text-[var(--lyco-sys-error-fg)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
                {t(locale, "chatTtsTitle")}
              </h2>
              <Badge tone="emerald">{t(locale, "chatTtsBadge")}</Badge>
            </div>
            <p className="text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "chatTtsDesc")}
            </p>
            <div className="space-y-2">
              <label htmlFor="tts-voice" className="block text-xs font-medium text-[var(--lyco-sys-on-surface-variant)]">
                {t(locale, "chatTtsVoiceLabel")}
              </label>
              <select
                id="tts-voice"
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] px-3 text-base text-[var(--lyco-sys-on-surface)] sm:text-sm"
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {t(locale, v.labelKey)}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="secondary"
              disabled={ttsBusy || !input.trim()}
              onClick={() => void handleSpeak(input)}
              className="min-h-11 w-full"
            >
              {ttsBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
              {t(locale, "chatTtsSynthBtn")}
            </Button>
            {ttsUrl && (
              <div className="space-y-2 rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container-low)] p-3">
                <audio ref={audioRef} src={ttsUrl} controls className="w-full" />
                <a
                  href={ttsUrl}
                  download="lilyco-wavenet.mp3"
                  className="block text-center text-xs font-semibold text-[var(--lyco-sys-accent)] underline underline-offset-4"
                >
                  {t(locale, "chatTtsDownload")}
                </a>
              </div>
            )}
          </Card>

          <Card className="space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-base font-semibold text-[var(--lyco-sys-on-surface)]">
                <BookOpen className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
                {t(locale, "chatMangaTitle")}
              </h2>
              <Badge tone="emerald">{t(locale, "chatMangaBadge")}</Badge>
            </div>
            <p className="text-xs leading-relaxed text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "chatMangaDesc")}
            </p>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--lyco-sys-outline)] bg-[var(--lyco-sys-surface-container-low)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface)] hover:border-[var(--lyco-sys-accent)]">
              {mangaBusy ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--lyco-sys-accent)]" />
              ) : (
                <Upload className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
              )}
              {mangaBusy ? t(locale, "chatMangaBusy") : t(locale, "chatMangaUpload")}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => void handleMangaUpload(e.target.files?.[0])}
              />
            </label>
            {mangaResult && (
              <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] p-3 text-xs">
                {mangaResult.summary && <p className="font-medium text-[var(--lyco-sys-accent)]">{mangaResult.summary}</p>}
                {mangaResult.bubbles.map((b, idx) => (
                  <div
                    key={idx}
                    className="border-t border-[var(--lyco-sys-outline-variant)] pt-1.5 first:border-t-0 first:pt-0"
                  >
                    <div className="font-medium text-[var(--lyco-sys-on-surface)]">
                      {idx + 1}. {b.speaker ? `[${b.speaker}] ` : ""}
                      {b.translated}
                    </div>
                    {b.original && <div className="text-[11px] text-[var(--lyco-sys-on-surface-variant)]">{b.original}</div>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
