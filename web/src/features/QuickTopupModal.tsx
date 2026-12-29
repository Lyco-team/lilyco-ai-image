import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Crown, ExternalLink, Loader2, RefreshCw, Sparkles, Wallet, X } from "lucide-react";
import { imageApi } from "../api";
import type { ResolvedLocale } from "../i18n";

interface QuickTopupModalProps {
  open: boolean;
  locale: ResolvedLocale;
  reason?: string | null;
  onClose: () => void;
  onPaid: () => void;
}

const PACKS = [
  { cny: 5, fen: 500, points: 50, tag: "体验快充", desc: "50 轮小说 / 5 张 Nano Banana 3" },
  { cny: 10, fen: 1000, points: 100, tag: "最受欢迎", desc: "100 轮小说 / 10 张图 · 永不过期", hot: true },
  { cny: 20, fen: 2000, points: 200, tag: "畅玩包", desc: "200 轮小说 / 50 轮 Gemini 4 旗舰" },
  { cny: 50, fen: 5000, points: 500, tag: "工作室", desc: "500 积分 · 全站生图/小说通用" },
];

export function QuickTopupModal({ open, locale, reason, onClose, onPaid }: QuickTopupModalProps) {
  const isEn = locale === "en";
  const [selectedFen, setSelectedFen] = useState(1000);
  const [method, setMethod] = useState<"wechat" | "alipay">("wechat");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wxOrder, setWxOrder] = useState<{
    order_no: string;
    code_url: string;
    points_credit: number;
    amount_fen: number;
  } | null>(null);
  const [paidDone, setPaidDone] = useState(false);

  useEffect(() => {
    if (!open) {
      setWxOrder(null);
      setError(null);
      setPaidDone(false);
      setBusy(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !wxOrder || paidDone) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const res = await imageApi.checkWechatTopup(wxOrder.order_no);
        if (!cancelled && res.status === "paid") {
          setPaidDone(true);
          onPaid();
          window.setTimeout(() => onClose(), 1200);
        }
      } catch {
        /* keep polling */
      }
    }, 3500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, wxOrder, paidDone, onClose, onPaid]);

  if (!open) return null;

  const selectedPack = PACKS.find((p) => p.fen === selectedFen) ?? PACKS[1];

  async function startCheckout() {
    setBusy(true);
    setError(null);
    setWxOrder(null);
    try {
      if (method === "wechat") {
        const res = await imageApi.createWechatTopup(
          selectedPack.fen,
          `AI 积分快充 ${selectedPack.points}分`,
        );
        setWxOrder(res);
      } else {
        const res = await imageApi.createAlipayTopup(
          selectedPack.cny,
          `AI 积分快充 ${selectedPack.points}分`,
        );
        window.open(res.payment_url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "发起支付失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? "Quick Top-up" : "快捷充值积分"}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--lyco-sys-on-surface)]">
              <Wallet className="h-4 w-4 text-[var(--lyco-sys-accent)]" />
              {isEn ? "Instant Points Top-up" : "一步快捷补点 · 当前进度不丢失"}
            </h2>
            <p className="mt-1 text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {reason ||
                (isEn
                  ? "Permanent Lilyco points (¥1 = 10 pts). Scan with WeChat or pay with Alipay; arrives in 5s."
                  : "1 元 = 10 永久积分（永不过期），微信扫码 / 支付宝 5 秒自动到账，直接继续当前创作。")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-surface-container-high)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {paidDone ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-500" />
            <p className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
              {isEn ? "Payment Confirmed! Points Credited." : "付款成功！积分已自动到账"}
            </p>
            <p className="text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {isEn ? "Returning to your session..." : "正在返回当前页面继续创作…"}
            </p>
          </div>
        ) : wxOrder ? (
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <QRCodeSVG value={wxOrder.code_url} size={196} level="M" />
            </div>
            <p className="text-sm font-semibold text-[var(--lyco-sys-on-surface)]">
              微信扫码支付 ¥{(wxOrder.amount_fen / 100).toFixed(2)} → 到账 {wxOrder.points_credit} 积分
            </p>
            <p className="flex items-center gap-1.5 text-xs text-[var(--lyco-sys-on-surface-variant)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--lyco-sys-accent)]" />
              每 3 秒自动核验到账状态（订单号 {wxOrder.order_no}）
            </p>
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await imageApi.checkWechatTopup(wxOrder.order_no);
                  if (res.status === "paid") {
                    setPaidDone(true);
                    onPaid();
                    window.setTimeout(() => onClose(), 1000);
                  } else {
                    setError("暂未检测到入账，若刚完成扫码请等待 3 秒后重试");
                  }
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--lyco-sys-primary)] px-4 text-xs font-semibold text-[var(--lyco-sys-on-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                我已扫码，立即核验
              </button>
              <button
                type="button"
                onClick={() => setWxOrder(null)}
                className="inline-flex min-h-9 items-center rounded-full border border-[var(--lyco-sys-outline-variant)] px-4 text-xs font-medium text-[var(--lyco-sys-on-surface-variant)]"
              >
                更换金额
              </button>
            </div>
            {error && <p className="text-xs text-rose-500">{error}</p>}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              {PACKS.map((p) => {
                const active = selectedFen === p.fen;
                return (
                  <button
                    key={p.fen}
                    type="button"
                    onClick={() => setSelectedFen(p.fen)}
                    className={`flex flex-col items-start rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-[var(--lyco-sys-accent)] bg-[var(--lyco-sys-accent-container)]/50 ring-1 ring-[var(--lyco-sys-accent)]"
                        : "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] hover:bg-[var(--lyco-sys-surface-container-high)]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-base font-bold text-[var(--lyco-sys-on-surface)]">
                        ¥{p.cny}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          p.hot
                            ? "bg-amber-500 text-white"
                            : "bg-[var(--lyco-sys-surface-card)] text-[var(--lyco-sys-on-surface-variant)]"
                        }`}
                      >
                        {p.tag}
                      </span>
                    </div>
                    <span className="mt-0.5 font-mono text-xs font-semibold text-[var(--lyco-sys-accent)]">
                      +{p.points} 积分
                    </span>
                    <span className="mt-1 text-[11px] leading-snug text-[var(--lyco-sys-on-surface-variant)]">
                      {p.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMethod("wechat")}
                className={`flex-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                  method === "wechat"
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "border-[var(--lyco-sys-outline-variant)] text-[var(--lyco-sys-on-surface-variant)]"
                }`}
              >
                微信扫码（站内弹出）
              </button>
              <button
                type="button"
                onClick={() => setMethod("alipay")}
                className={`flex-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                  method === "alipay"
                    ? "border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400"
                    : "border-[var(--lyco-sys-outline-variant)] text-[var(--lyco-sys-on-surface-variant)]"
                }`}
              >
                支付宝收银台
              </button>
            </div>

            {error && (
              <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-500">{error}</p>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void startCheckout()}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--lyco-sys-primary)] px-5 text-sm font-semibold text-[var(--lyco-sys-on-primary)] transition hover:opacity-90 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {method === "wechat"
                ? `微信扫码支付 ¥${selectedPack.cny}（立即到账 ${selectedPack.points} 积分）`
                : `支付宝支付 ¥${selectedPack.cny}（立即到账 ${selectedPack.points} 积分）`}
            </button>

            {method === "alipay" && (
              <button
                type="button"
                onClick={() => {
                  onPaid();
                  onClose();
                }}
                className="w-full text-center text-xs text-[var(--lyco-sys-accent)] underline underline-offset-4"
              >
                我已完成支付宝付款，刷新积分余额
              </button>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 shrink-0 text-amber-500" />
                <span className="text-[var(--lyco-sys-on-surface-variant)]">
                  高频玩家更划算：<strong className="text-[var(--lyco-sys-on-surface)]">AI 7 天体验卡 ¥4.9</strong>（每日 40 体验点 + 3 张免费生图 + 旗舰模型半价）
                </span>
              </div>
              <a
                href="https://lilyco42.top/#/memberships?sku=ai_trial_7d"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--lyco-sys-accent)] hover:underline"
              >
                立即开通 <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
