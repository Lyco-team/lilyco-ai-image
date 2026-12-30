import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Globe,
  Images,
  Keyboard,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Moon,
  Sliders,
  Sparkles,
  Sun,
  User,
  Wallet,
  Wand2,
  X,
} from "lucide-react";
import { imageApi, PointsShortfallError } from "./api";
import {
  readLanguagePref,
  resolveLocale,
  saveLanguagePref,
  t,
  type LanguagePref,
  type MessageKey,
} from "./i18n";
import type { AccountProfile, AssistResult, CatalogResponse, ImageJob, InspirationTemplate } from "./types";
import { StudioTab, type StudioDraft } from "./features/StudioTab";
import { StoryTab } from "./features/StoryTab";
import { DailyBonusBanner } from "./features/DailyBonusBanner";
import { QuickTopupModal } from "./features/QuickTopupModal";
import { AiChatTab } from "./features/AiChatTab";
import { AssistTab } from "./features/AssistTab";
import { TemplatesTab } from "./features/TemplatesTab";
import { GalleryTab } from "./features/GalleryTab";
import { ToolsTab } from "./features/ToolsTab";
import { LoginModal } from "./features/LoginModal";

type TabId = "studio" | "story" | "chat" | "assist" | "templates" | "gallery" | "tools";
type ThemeMode = "light" | "dark";

const TABS: { id: TabId; labelKey?: MessageKey; fallbackLabel?: string; icon: typeof Sparkles }[] = [
  { id: "studio", labelKey: "tabStudio", icon: Sparkles },
  { id: "story", fallbackLabel: "AI 交互小说", icon: BookOpen },
  { id: "chat", labelKey: "tabChat", icon: MessageSquare },
  { id: "assist", labelKey: "tabAssist", icon: Wand2 },
  { id: "templates", labelKey: "tabTemplates", icon: LayoutGrid },
  { id: "gallery", labelKey: "tabGallery", icon: Images },
  { id: "tools", labelKey: "tabTools", icon: Sliders },
];

function readInitialTab(): TabId {
  try {
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q && ["studio", "story", "chat", "assist", "templates", "gallery", "tools"].includes(q)) {
      return q as TabId;
    }
  } catch {
    /* ignore */
  }
  return "studio";
}

function readCookie(name: string): string | null {
  try {
    for (const part of document.cookie.split(";")) {
      const [k, ...v] = part.trim().split("=");
      if (k === name && v.length > 0) return decodeURIComponent(v.join("="));
    }
  } catch {
    /* ignore */
  }
  return null;
}

function writeSharedCookie(name: string, value: string) {
  try {
    const host = location.hostname.toLowerCase();
    const domain = host === "lilyco42.top" || host.endsWith(".lilyco42.top") ? "; Domain=.lilyco42.top" : "";
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=${encodeURIComponent(value)}${domain}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  } catch {
    /* ignore */
  }
}

function readInitialTheme(): ThemeMode {
  const fromCookie = readCookie("lyco_mode");
  if (fromCookie === "light" || fromCookie === "dark") return fromCookie;
  try {
    const saved = localStorage.getItem("lyco.mode");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* ignore */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [langPref, setLangPref] = useState<LanguagePref>(readLanguagePref);
  const locale = resolveLocale(langPref);
  const [tab, setTab] = useState<TabId>(readInitialTab);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [claimingBonus, setClaimingBonus] = useState(false);
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupReason, setTopupReason] = useState<string | null>(null);
  const [draft, setDraft] = useState<StudioDraft>({
    modelId: "nano-banana",
    aspectRatio: "3:4",
    prompt: "",
    negativePrompt: "lowres, blurry, extra fingers, watermark",
    referenceImage: "",
    subjectImage: "",
    referenceMode: "img2img",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<ImageJob[]>([]);
  const [latestJob, setLatestJob] = useState<ImageJob | null>(null);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem("lyco.mode", theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t(locale, "docTitle");
  }, [locale]);

  const updateDraft = (patch: Partial<StudioDraft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  const refreshAccount = useCallback(async () => {
    const [me, list] = await Promise.all([imageApi.me(), imageApi.listJobs()]);
    setProfile(me);
    setJobs(list);
  }, []);

  useEffect(() => {
    let active = true;
    void imageApi.catalog().then((c) => {
      if (!active) return;
      setCatalog(c);
      try {
        const tplId = new URLSearchParams(window.location.search).get("template");
        if (tplId) {
          const matched = c.templates.find((item) => item.id === tplId)
            ?? (tplId === "pet-cursor" ? c.templates.find((item) => item.id === "pet-cursor-normal") : undefined);
          if (matched) {
            setDraft((prev) => ({
              ...prev,
              prompt: matched.prompt,
              negativePrompt: matched.negative_prompt,
              modelId: matched.model_id,
              aspectRatio: matched.aspect_ratio,
            }));
          }
        }
      } catch {
        /* ignore */
      }
    });
    void refreshAccount();
    const onResume = () => {
      if (document.visibilityState === "visible") void refreshAccount();
    };
    window.addEventListener("focus", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      active = false;
      window.removeEventListener("focus", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [refreshAccount]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      writeSharedCookie("lyco_mode", next);
      setAnnouncement(t(locale, next === "dark" ? "announcedThemeDark" : "announcedThemeLight"));
      return next;
    });
  }, [locale]);

  const toggleLanguage = useCallback(() => {
    const next: LanguagePref = locale === "zh-CN" ? "en" : "zh-CN";
    saveLanguagePref(next);
    setLangPref(next);
    setAnnouncement(t(next, "announcedLang"));
  }, [locale]);

  const selectTab = useCallback(
    (next: TabId) => {
      setTab(next);
      const found = TABS.find((item) => item.id === next);
      if (found) {
        const label = found.labelKey ? t(locale, found.labelKey) : (found.fallbackLabel ?? next);
        setAnnouncement(`${t(locale, "announcedTab")} ${label}`);
      }
    },
    [locale],
  );

  const handleClaimDailyBonus = useCallback(async () => {
    if (!profile) {
      setLoginOpen(true);
      return;
    }
    if (claimingBonus) return;
    setClaimingBonus(true);
    try {
      const res = await imageApi.claimDailyBonus();
      setProfile((prev) =>
        prev ? { ...prev, points: res.wallet_points, daily_bonus: res.daily_bonus } : prev,
      );
      setAnnouncement(
        res.newly_claimed
          ? `已领取今日 ${res.daily_bonus.granted_points} 体验点`
          : "今日体验点已领取",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "领取每日体验点失败");
    } finally {
      setClaimingBonus(false);
    }
  }, [claimingBonus, profile]);

  const openTopupModal = useCallback((reason?: string) => {
    setTopupReason(reason ?? null);
    setTopupOpen(true);
  }, []);

  const handleGenerate = useCallback(async () => {
    const refs = [draft.referenceImage, draft.subjectImage].filter((x): x is string => Boolean(x));
    const canAutoPrompt =
      refs.length >= 2 && (draft.referenceMode === "character_swap" || draft.referenceMode === "style_transfer");
    if ((!draft.prompt.trim() && !canAutoPrompt) || busy) return;
    if (!profile) {
      setLoginOpen(true);
      return;
    }
    setBusy(true);
    setError(null);
    setAnnouncement(t(locale, "announcedGenerating"));
    try {
      const job = await imageApi.generate({
        prompt: draft.prompt.trim(),
        negative_prompt: draft.negativePrompt.trim(),
        reference_image: refs[0] || undefined,
        reference_images: refs.length > 0 ? refs : undefined,
        reference_mode: refs.length > 0 ? draft.referenceMode : undefined,
        model_id: draft.modelId,
        aspect_ratio: draft.aspectRatio,
        idempotency_key: crypto.randomUUID(),
      });
      setLatestJob(job);
      setJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
      setAnnouncement(t(locale, "announcedDone"));
      void refreshAccount();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t(locale, "genFailed");
      setError(msg);
      setAnnouncement(msg);
      if (err instanceof PointsShortfallError) {
        openTopupModal(msg);
      }
    } finally {
      setBusy(false);
    }
  }, [busy, draft, locale, openTopupModal, profile, refreshAccount]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.key === "Escape" && shortcutsOpen) {
        e.preventDefault();
        setShortcutsOpen(false);
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === "k") {
        e.preventDefault();
        setTab("studio");
        requestAnimationFrame(() => {
          const input = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
            "main textarea, main input[type='search'], main input[type='text']",
          );
          input?.focus();
        });
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && e.key === "Enter" && tab === "studio") {
        e.preventDefault();
        void handleGenerate();
        return;
      }
      if (mod && e.shiftKey && !e.altKey && key === "d") {
        e.preventDefault();
        toggleTheme();
        return;
      }
      if (mod && e.shiftKey && !e.altKey && key === "l") {
        e.preventDefault();
        toggleLanguage();
        return;
      }
      if (!mod && e.altKey && !isEditable(e.target)) {
        const index = Number(e.key) - 1;
        if (index >= 0 && index < TABS.length) {
          e.preventDefault();
          selectTab(TABS[index].id);
        }
        return;
      }
      if (!mod && !e.altKey && e.key === "?" && !isEditable(e.target)) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleGenerate, selectTab, shortcutsOpen, tab, toggleLanguage, toggleTheme]);

  function handleApplyAssist(res: AssistResult) {
    updateDraft({
      prompt: res.prompt,
      negativePrompt: res.negative_prompt,
      ...(catalog?.models.some((m) => m.id === res.recommended_model)
        ? { modelId: res.recommended_model }
        : {}),
      ...(catalog?.aspect_ratios[res.aspect_ratio] ? { aspectRatio: res.aspect_ratio } : {}),
    });
    selectTab("studio");
  }

  function handleUseTemplate(tpl: InspirationTemplate) {
    updateDraft({
      prompt: tpl.prompt,
      negativePrompt: tpl.negative_prompt,
      modelId: tpl.model_id,
      aspectRatio: tpl.aspect_ratio,
    });
    selectTab("studio");
  }

  function handleReuseJob(job: ImageJob) {
    updateDraft({
      prompt: job.prompt,
      negativePrompt: job.negative_prompt,
      modelId: job.model_id,
      aspectRatio: job.aspect_ratio,
    });
    selectTab("studio");
  }

  async function handleDeleteJob(id: string) {
    try {
      await imageApi.deleteJob(id);
      setJobs((prev) => prev.filter((j) => j.id !== id));
      if (latestJob?.id === id) setLatestJob(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, "delFailed"));
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--lyco-sys-surface)] text-[var(--lyco-sys-on-surface)]">
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:border focus:border-[var(--lyco-sys-outline-variant)] focus:bg-[var(--lyco-sys-surface)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[var(--lyco-sys-accent)] focus:shadow-lg"
      >
        {t(locale, "skipToMain")}
      </a>

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <header className="z-30 border-b border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface)]/92 backdrop-blur-md md:sticky md:top-0">
        <div className="mx-auto flex max-w-6xl flex-nowrap items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3">
          <div className="flex items-center gap-3">
            <a
              href="https://lilyco42.top/"
              aria-label={t(locale, "backHome")}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3.5 text-xs font-medium text-[var(--lyco-sys-on-surface-variant)] transition hover:bg-[var(--lyco-sys-surface-container-high)] hover:text-[var(--lyco-sys-on-surface)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t(locale, "backHome")}</span>
            </a>
            <div className="min-w-0">
              <h1 className="flex items-center gap-1.5 text-sm font-semibold tracking-tight text-[var(--lyco-sys-on-surface)] sm:text-base">
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--lyco-sys-accent)]" />
                <span className="truncate">{t(locale, "brandTitle")}</span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label={t(locale, "shortcutsTitle")}
              title="?"
              className="hidden min-h-11 items-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface-variant)] transition hover:bg-[var(--lyco-sys-surface-container-high)] hover:text-[var(--lyco-sys-on-surface)] sm:inline-flex"
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t(locale, "shortcutsBtn")}</span>
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t(locale, "langLabel")}
              title="Ctrl+Shift+L"
              className="hidden min-h-11 items-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface-variant)] transition hover:bg-[var(--lyco-sys-surface-container-high)] hover:text-[var(--lyco-sys-on-surface)] sm:inline-flex"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{t(locale, "langButton")}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t(locale, "toLight") : t(locale, "toDark")}
              title="Ctrl+Shift+D"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)] transition hover:bg-[var(--lyco-sys-surface-container-high)] hover:text-[var(--lyco-sys-on-surface)]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => (profile ? openTopupModal() : setLoginOpen(true))}
              className={`${profile ? "inline-flex" : "hidden sm:inline-flex"} min-h-11 items-center gap-1.5 rounded-full bg-[var(--lyco-sys-accent-container)] px-3 text-xs font-semibold text-[var(--lyco-sys-on-accent-container)] transition hover:opacity-90 sm:px-3.5`}
            >
              <Wallet className="h-3.5 w-3.5 shrink-0" />
              {profile ? (
                <>
                  <span className="hidden sm:inline">
                    {`${profile.points.toLocaleString(locale)} ${t(locale, "walletPoints")}${
                      profile.daily_bonus?.remaining_points
                        ? ` + ${profile.daily_bonus.remaining_points}体验`
                        : ""
                    }`}
                  </span>
                  <span className="sm:hidden">{profile.points.toLocaleString(locale)}</span>
                </>
              ) : (
                t(locale, "walletLabel")
              )}
            </button>
            {profile ? (
              <div className="inline-flex items-center gap-1.5">
                <a
                  href="https://lilyco42.top/#/resources"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3.5 text-xs font-medium text-[var(--lyco-sys-on-surface)] transition hover:bg-[var(--lyco-sys-surface-container-high)]"
                >
                  <User className="h-3.5 w-3.5 shrink-0 text-[var(--lyco-sys-accent)]" />
                  <span className="hidden sm:inline">{profile.user.username}</span>
                </a>
                <button
                  type="button"
                  aria-label={t(locale, "signOut")}
                  onClick={() => void imageApi.logout().then(refreshAccount)}
                  className="hidden min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-surface-container-high)] hover:text-[var(--lyco-sys-on-surface)] sm:inline-flex"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                aria-label={t(locale, "signIn")}
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-[var(--lyco-sys-primary)] px-3 text-xs font-semibold text-[var(--lyco-sys-on-primary)] transition hover:opacity-90 sm:px-4"
              >
                <User className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t(locale, "signIn")}</span>
              </button>
            )}
          </div>
        </div>

        <nav
          aria-label={t(locale, "navLabel")}
          className="no-scrollbar mx-auto flex max-w-6xl flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-[var(--lyco-sys-outline-variant)] px-3 py-1.5 sm:flex-wrap sm:overflow-visible sm:px-4 sm:py-2"
        >
          {TABS.map(({ id, labelKey, fallbackLabel, icon: Icon }) => {
            const active = tab === id;
            const label =
              id === "story"
                ? locale === "en"
                  ? "AI Story"
                  : "AI 交互小说"
                : labelKey
                  ? t(locale, labelKey)
                  : (fallbackLabel ?? id);
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => selectTab(id)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition sm:px-4 ${
                  active
                    ? "bg-[var(--lyco-sys-primary)] text-[var(--lyco-sys-on-primary)]"
                    : "text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-surface-container)] hover:text-[var(--lyco-sys-on-surface)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {id === "story" && (
                  <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-white">
                    NEW
                  </span>
                )}
                {id === "gallery" && jobs.length > 0 && (
                  <span className="rounded-full bg-[var(--lyco-sys-surface-container-high)] px-1.5 py-0.5 font-mono text-xs text-[var(--lyco-sys-on-surface)]">
                    {jobs.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        className="mx-auto max-w-6xl px-4 py-6 outline-none pb-[max(2rem,env(safe-area-inset-bottom))]"
      >
        <DailyBonusBanner
          locale={locale}
          profile={profile}
          claiming={claimingBonus}
          onClaim={() => void handleClaimDailyBonus()}
          onOpenLogin={() => setLoginOpen(true)}
          onOpenTopup={() => openTopupModal()}
        />
        {tab === "studio" && catalog && (
          <StudioTab
            locale={locale}
            models={catalog.models}
            aspectRatios={catalog.aspect_ratios}
            draft={draft}
            profile={profile}
            run={{ busy, error, latestJob }}
            actions={{
              onUpdateDraft: updateDraft,
              onGenerate: () => void handleGenerate(),
              onOpenAssist: () => selectTab("assist"),
              onOpenChat: () => selectTab("chat"),
              onOpenLogin: () => setLoginOpen(true),
            }}
          />
        )}
        {tab === "story" && (
          <StoryTab
            locale={locale}
            profile={profile}
            onOpenLogin={() => setLoginOpen(true)}
            onOpenTopup={(reason) => openTopupModal(reason)}
            onClaimBonus={() => void handleClaimDailyBonus()}
            onRefreshAccount={() => void refreshAccount()}
          />
        )}
        {tab === "chat" && (
          <AiChatTab
            locale={locale}
            profile={profile}
            onOpenLogin={() => setLoginOpen(true)}
            onRefreshAccount={() => void refreshAccount()}
          />
        )}
        {tab === "assist" && <AssistTab locale={locale} onApplyToStudio={handleApplyAssist} />}
        {tab === "templates" && catalog && (
          <TemplatesTab locale={locale} templates={catalog.templates} onUseTemplate={handleUseTemplate} />
        )}
        {tab === "gallery" && (
          <GalleryTab
            locale={locale}
            jobs={jobs}
            onDelete={(id) => void handleDeleteJob(id)}
            onReusePrompt={handleReuseJob}
          />
        )}
        {tab === "tools" && <ToolsTab locale={locale} />}
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-[var(--lyco-sys-outline-variant)] px-4 py-4 text-xs text-[var(--lyco-sys-on-surface-variant)]">
        <span>Lilyco AI Image · draw.lilyco42.top</span>
        <div className="flex items-center gap-3">
          <a href="/openapi.json" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-[var(--lyco-sys-on-surface)]">
            {t(locale, "apiDocs")}
          </a>
          <a href="/llms.txt" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-[var(--lyco-sys-on-surface)]">
            llms.txt
          </a>
        </div>
      </footer>

      <LoginModal
        open={loginOpen}
        locale={locale}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => void refreshAccount()}
      />

      <QuickTopupModal
        open={topupOpen}
        locale={locale}
        reason={topupReason}
        onClose={() => setTopupOpen(false)}
        onPaid={() => void refreshAccount()}
      />

      {shortcutsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(locale, "shortcutsTitle")}
          onClick={() => setShortcutsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
                {t(locale, "shortcutsTitle")}
              </h2>
              <button
                type="button"
                autoFocus
                onClick={() => setShortcutsOpen(false)}
                aria-label={t(locale, "shortcutsClose")}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-surface-container-high)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="space-y-2.5 text-sm">
              {[
                ["Ctrl / ⌘ + K", t(locale, "shortcutFocusPrompt")],
                ["Ctrl / ⌘ + Enter", t(locale, "shortcutGenerate")],
                ["Ctrl / ⌘ + Shift + D", t(locale, "shortcutTheme")],
                ["Ctrl / ⌘ + Shift + L", t(locale, "shortcutLang")],
                ["Alt + 1 … 5", t(locale, "shortcutTabs")],
                ["?", t(locale, "shortcutHelp")],
                ["Esc", t(locale, "shortcutEsc")],
              ].map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--lyco-sys-on-surface-variant)]">{desc}</dt>
                  <dd className="shrink-0 rounded-lg border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-2 py-0.5 font-mono text-xs text-[var(--lyco-sys-on-surface)]">
                    {keys}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
