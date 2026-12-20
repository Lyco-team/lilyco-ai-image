import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { imageApi } from "../api";
import { Button } from "../components/ui/Primitives";

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function LoginModal({ open, onClose, onSuccess }: LoginModalProps) {
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="登录 Lilyco 统一账号"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-white/15 bg-[#141720] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">登录 Lilyco 统一账号</h2>
            <p className="mt-0.5 text-xs text-slate-400">与 lilyco42.top 共享账号、积分钱包与作品记录</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭登录弹窗"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="sso-account" className="block text-xs text-slate-300">用户名或邮箱</label>
            <input
              id="sso-account"
              type="text"
              autoComplete="username"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              required
              className="min-h-11 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-base text-white outline-none focus:border-emerald-400/70 sm:text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sso-password" className="block text-xs text-slate-300">密码</label>
            <input
              id="sso-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="min-h-11 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-base text-white outline-none focus:border-emerald-400/70 sm:text-sm"
            />
          </div>
          {error && <p role="alert" className="text-xs text-amber-300">{error}</p>}
          <Button type="submit" disabled={busy || !account.trim() || !password} className="w-full">
            {busy ? "正在登录…" : "登录"}
          </Button>
          <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
            <a href="https://lilyco42.top/account/" className="text-emerald-300 underline">
              邮箱验证码登录 / 注册 ↗
            </a>
            <a href="https://lilyco42.top/#/wallet" className="hover:text-white">
              前往充值积分
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
