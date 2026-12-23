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
      className={`min-w-0 rounded-2xl border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-card)] shadow-xs ${className}`}
    >
      {children}
    </section>
  );
}

type BadgeTone = "default" | "emerald" | "indigo" | "amber";

const BADGE_TONES: Record<BadgeTone, string> = {
  default:
    "border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface-variant)]",
  emerald:
    "border-transparent bg-[var(--lyco-sys-success-bg)] text-[var(--lyco-sys-success-fg)]",
  indigo:
    "border-transparent bg-[var(--lyco-sys-accent-container)] text-[var(--lyco-sys-on-accent-container)]",
  amber:
    "border-transparent bg-[var(--lyco-sys-warn-bg)] text-[var(--lyco-sys-warn-fg)]",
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
    "bg-[var(--lyco-sys-primary)] text-[var(--lyco-sys-on-primary)] hover:opacity-90 font-semibold",
  secondary:
    "border border-[var(--lyco-sys-outline-variant)] bg-[var(--lyco-sys-surface-container)] text-[var(--lyco-sys-on-surface)] hover:bg-[var(--lyco-sys-surface-container-high)] font-medium",
  ghost:
    "text-[var(--lyco-sys-on-surface-variant)] hover:bg-[var(--lyco-sys-surface-container)] hover:text-[var(--lyco-sys-on-surface)] font-medium",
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
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${className}`}
      {...rest}
    />
  );
}
