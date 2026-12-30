import { useEffect, useState } from "react";
import { Clock, Gift, Loader2, Sparkles, Wallet } from "lucide-react";
import type { ResolvedLocale } from "../i18n";
import type { AccountProfile } from "../types";

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const r = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${r}`;
}

interface DailyBonusBannerProps {
  locale: ResolvedLocale;
  profile: AccountProfile | null;
  claiming: boolean;
  onClaim: () => void;
  onOpenLogin: () => void;
  onOpenTopup: () => void;
}

export function DailyBonusBanner({
  locale,
  profile,
  claiming,
  onClaim,
  onOpenLogin,
  onOpenTopup,
}: DailyBonusBannerProps) {
  const isEn = locale === "en";
  const bonus = profile?.daily_bonus;
  const [leftSec, setLeftSec] = useState<number>(bonus?.seconds_until_reset ?? 0);

  useEffect(() => {
    if (!bonus) return;
    const tick = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      setLeftSec(Math.max(0, bonus.reset_at - nowSec));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [bonus?.reset_at]);

  if (!profile) {
    return (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-gradient-to-r from-[var(--lyco-sys-accent-container)]/70 via-[var(--lyco-sys-surface-card)] to-[var(--lyco-sys-surface-container)] px-3 py-2.5 sm:mb-4 sm:gap-3 sm:px-4 sm:py-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--lyco-sys-primary)] text-[var(--lyco-sys-on-primary)]">
            <Gift className="h-4 w-4" />
          </span>
          <div>
            <p className="font-semibold text-[var(--lyco-sys-on-surface)]">
              {isEn
                ? "Claim 60–120 Free Daily Bonus Points Every Day (Resets at 24:00 Beijing Time)"
                : "每日登录抽领 60–120 当日有效体验点 · 免费畅玩 AI 交互小说 & Nano Banana 3 生图"}
            </p>
            <p className="hidden text-xs text-[var(--lyco-sys-on-surface-variant)] sm:block">
              {isEn
                ? "Daily bonus points are spent first before your permanent wallet balance."
                : "当日有效 · 24:00 清零 · 优先扣除当日体验点，不扣永久充值积分"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenLogin}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--lyco-sys-primary)] px-4 text-xs font-semibold text-[var(--lyco-sys-on-primary)] transition hover:opacity-90"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {isEn ? "Sign in to Claim 60–120 pts" : "登录领 60–120 体验点"}
        </button>
      </div>
    );
  }

  if (!bonus) return null;

  if (!bonus.claimed) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/15 via-[var(--lyco-sys-surface-card)] to-indigo-500/10 px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white">
            <Gift className="h-4 w-4" />
          </span>
          <div>
            <p className="font-semibold text-[var(--lyco-sys-on-surface)]">
              {isEn
                ? `Today's ${bonus.grant_min ?? 60}–${bonus.grant_max ?? 120} Daily Bonus Points are ready!`
                : `今日 ${bonus.grant_min ?? 60}–${bonus.grant_max ?? 120} 点「当日有效体验点」待抽取！`}
            </p>
            <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {isEn
                ? "Use for AI Interactive Fiction (1 pt/turn) & Nano Banana 3 images. Expires at 24:00 UTC+8."
                : "随机盲盒掉落 · 可用于 AI 交互小说（1点/轮）与 Nano Banana 3 / Anima 生图，24:00 清零"}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={claiming}
          onClick={onClaim}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-amber-500 px-4 text-xs font-semibold text-white transition hover:bg-amber-600 disabled:opacity-60"
        >
          {claiming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Gift className="h-3.5 w-3.5" />}
          {isEn
            ? `Roll ${bonus.grant_min ?? 60}–${bonus.grant_max ?? 120} pts Now`
            : `立即抽领 ${bonus.grant_min ?? 60}–${bonus.grant_max ?? 120} 点`}
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] px-4 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--lyco-sys-on-surface)]">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          {isEn ? "Today's Bonus:" : "今日体验点："}
          <span className="font-mono text-sm text-[var(--lyco-sys-accent)]">
            {bonus.remaining_points}
          </span>
          <span className="text-[var(--lyco-sys-on-surface-variant)]">/ {bonus.granted_points}</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--lyco-sys-surface-container)] px-2.5 py-0.5 text-xs text-[var(--lyco-sys-on-surface-variant)]">
          <Clock className="h-3 w-3" />
          {isEn ? `Resets in ${formatCountdown(leftSec)}` : `24:00 清零倒计时 ${formatCountdown(leftSec)}`}
        </span>
        <span className="hidden text-[var(--lyco-sys-on-surface-variant)] md:inline">
          {isEn
            ? `Permanent wallet: ${profile.points} pts`
            : `永久钱包：${profile.points} 积分（体验点用完后自动衔接）`}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenTopup}
          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--lyco-sys-accent-container)] px-3 text-xs font-semibold text-[var(--lyco-sys-on-accent-container)] transition hover:opacity-90"
        >
          <Wallet className="h-3 w-3" />
          {isEn ? "Quick Top-up (¥5+)" : "微信/支付宝 5 元快充"}
        </button>
        <a
          href="https://lilyco42.top/#/memberships?sku=ai_trial_7d"
          target="_blank"
          rel="noreferrer"
          className="hidden min-h-8 items-center rounded-full border border-[var(--lyco-sys-outline-variant)] px-3 text-xs font-medium text-[var(--lyco-sys-on-surface-variant)] transition hover:text-[var(--lyco-sys-on-surface)] sm:inline-flex"
        >
          {isEn ? "¥4.9 7-Day AI Pass ↗" : "¥4.9 7天AI卡 ↗"}
        </a>
      </div>
    </div>
  );
}
