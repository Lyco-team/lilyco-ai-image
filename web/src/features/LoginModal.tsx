import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { imageApi } from "../api";
import { Button } from "../components/ui/Primitives";
import { t, type ResolvedLocale } from "../i18n";

interface LoginModalProps {
  open: boolean;
  locale: ResolvedLocale;
  onClose: () => void;
  onSuccess: () => void;
}

export function LoginModal({ open, locale, onClose, onSuccess }: LoginModalProps) {
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prevFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!account.trim() || !password) return;
    setBusy(true);
    setError(null);
    try {
      await imageApi.login(account.trim(), password);
      setPassword("");
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, "loginFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(locale, "loginTitle")}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--lyco-sys-on-surface)]">
              {t(locale, "loginTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--lyco-sys-on-surface-variant)]">
              {t(locale, "loginSub")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(locale, "loginClose")}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-surface-container-high)] hover:text-[var(--lyco-sys-on-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div className="space-y-1.5">
            <label htmlFor="sso-account" className="block text-xs font-medium text-[var(--lyco-sys-on-surface)]">
              {t(locale, "accountLabel")}
            </label>
            <input
              ref={inputRef}
              id="sso-account"
              type="text"
              autoComplete="username"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              required
              className="min-h-11 w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] px-3.5 text-base text-[var(--lyco-sys-on-surface)] sm:text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sso-password" className="block text-xs font-medium text-[var(--lyco-sys-on-surface)]">
              {t(locale, "passwordLabel")}
            </label>
            <input
              id="sso-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="min-h-11 w-full rounded-xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-control)] px-3.5 text-base text-[var(--lyco-sys-on-surface)] sm:text-sm"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-[var(--lyco-sys-error-bg)] px-3 py-2 text-xs text-[var(--lyco-sys-error-fg)]">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy || !account.trim() || !password} className="w-full">
            {busy ? t(locale, "loggingIn") : t(locale, "loginBtn")}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <a
              href="https://lilyco42.top/account/?tab=register"
              className="font-medium text-[var(--lyco-sys-accent)] underline underline-offset-4"
            >
              {t(locale, "registerLink")}
            </a>
            <a
              href="https://lilyco42.top/#/wallet"
              className="text-[var(--lyco-sys-on-surface-variant)] hover:text-[var(--lyco-sys-on-surface)]"
            >
              {t(locale, "topupLink")}
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
