import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-white/[0.08] bg-[#161922]/90 shadow-lg shadow-black/20 ${className}`}
    >
      {children}
    </section>
  );
}

type BadgeTone = "default" | "emerald" | "indigo" | "amber";

const BADGE_TONES: Record<BadgeTone, string> = {
  default: "border-white/10 bg-white/[0.06] text-slate-300",
  emerald: "border-emerald-400/30 bg-emerald-500/15 text-emerald-300",
  indigo: "border-indigo-400/30 bg-indigo-500/15 text-indigo-300",
  amber: "border-amber-400/30 bg-amber-500/15 text-amber-300",
};

export function Badge({
  children,
  tone = "default",
  className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-emerald-400 text-[#071c15] hover:bg-emerald-300 font-semibold shadow-sm shadow-emerald-500/20",
  secondary:
    "border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/[0.12] font-medium",
  ghost: "text-slate-300 hover:bg-white/[0.08] hover:text-white font-medium",
};

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${className}`}
      {...rest}
    />
  );
}
