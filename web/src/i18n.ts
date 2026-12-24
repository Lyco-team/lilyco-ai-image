import { MESSAGES, type MessageKey } from "./i18n.generated";

export type { MessageKey };
export type LanguagePref = "system" | "zh-CN" | "en";
export type ResolvedLocale = "zh-CN" | "en";

const LANG_KEY = "lyco.language";

export function readLanguagePref(): LanguagePref {
  try {
    for (const part of document.cookie.split(";")) {
      const [k, ...v] = part.trim().split("=");
      if (k === "lyco_lang" && v.length > 0) {
        const val = decodeURIComponent(v.join("="));
        if (val === "zh" || val === "zh-CN") return "zh-CN";
        if (val === "en") return "en";
      }
    }
    const raw = localStorage.getItem(LANG_KEY);
    if (raw === "zh-CN" || raw === "en") return raw;
  } catch {
    /* ignore */
  }
  return "system";
}

export function resolveLocale(pref: LanguagePref): ResolvedLocale {
  if (pref === "zh-CN" || pref === "en") return pref;
  return /^zh\b/i.test(navigator.language || "zh-CN") ? "zh-CN" : "en";
}

export function saveLanguagePref(pref: LanguagePref) {
  try {
    localStorage.setItem(LANG_KEY, pref);
    const host = location.hostname.toLowerCase();
    const domain = host === "lilyco42.top" || host.endsWith(".lilyco42.top") ? "; Domain=.lilyco42.top" : "";
    const secure = location.protocol === "https:" ? "; Secure" : "";
    const cookieVal = pref === "zh-CN" ? "zh" : pref === "en" ? "en" : "auto";
    document.cookie = `lyco_lang=${cookieVal}${domain}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  } catch {
    /* ignore */
  }
}

export function t(locale: ResolvedLocale, key: MessageKey): string {
  return MESSAGES[locale][key];
}

export function tf(
  locale: ResolvedLocale,
  key: MessageKey,
  vars: Record<string, string | number>,
): string {
  let out: string = MESSAGES[locale][key];
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{${k}}`, String(v));
  }
  return out;
}
