export type LanguagePref = "system" | "zh-CN" | "en";
export type ResolvedLocale = "zh-CN" | "en";

const LANG_KEY = "lyco.language";

const MESSAGES = {
  "zh-CN": {
    docTitle: "Lilyco AI 绘图工作台",
    skipToMain: "跳到主要内容",
    backHome: "Lilyco",
    brandTitle: "Lilyco AI Image",
    tabStudio: "绘图工作台",
    tabChat: "AI 对话 & 语音",
    tabAssist: "AI 帮画",
    tabTemplates: "灵感模板",
    tabGallery: "作品画廊",
    tabTools: "图片工具箱",
    navLabel: "主功能导航",
    walletPoints: "积分",
    walletLabel: "积分钱包",
    signIn: "登录 Lilyco 账号",
    signOut: "退出登录",
    toLight: "切换到浅色模式",
    toDark: "切换到深色模式",
    langLabel: "切换语言",
    langButton: "中 / EN",
    shortcutsBtn: "快捷键",
    shortcutsTitle: "键盘快捷键",
    shortcutsClose: "关闭快捷键弹窗",
    shortcutFocusPrompt: "聚焦提示词输入框",
    shortcutGenerate: "立即开始生成图片",
    shortcutTheme: "切换浅色 / 深色主题",
    shortcutLang: "切换中文 / English",
    shortcutTabs: "快速切换功能标签页",
    shortcutHelp: "打开 / 关闭此帮助",
    shortcutEsc: "关闭当前弹窗",
    announcedTab: "已切换到",
    announcedGenerating: "正在生成图片，请稍候…",
    announcedDone: "图片生成完成",
    announcedThemeLight: "已切换到浅色外观",
    announcedThemeDark: "已切换到深色外观",
    announcedLang: "界面语言已切换为简体中文",
    genFailed: "生成失败，请稍后重试",
    delFailed: "删除失败",
    loginTitle: "登录 Lilyco 统一账号",
    loginSub: "与 lilyco42.top 共享账号、积分钱包与作品记录",
    loginClose: "关闭登录弹窗",
    accountLabel: "用户名或邮箱",
    passwordLabel: "密码",
    loggingIn: "正在登录…",
    loginBtn: "登录",
    loginFailed: "登录失败",
    registerLink: "注册新账号 / 邮箱验证码 ↗",
    topupLink: "前往充值积分",
    apiDocs: "OpenAPI 3.1",
  },
  en: {
    docTitle: "Lilyco AI Image Studio",
    skipToMain: "Skip to main content",
    backHome: "Lilyco",
    brandTitle: "Lilyco AI Image",
    tabStudio: "Studio",
    tabChat: "AI Chat & TTS",
    tabAssist: "AI Assist",
    tabTemplates: "Templates",
    tabGallery: "Gallery",
    tabTools: "Tools",
    navLabel: "Primary navigation",
    walletPoints: "pts",
    walletLabel: "Points Wallet",
    signIn: "Sign in with Lilyco",
    signOut: "Sign out",
    toLight: "Switch to light mode",
    toDark: "Switch to dark mode",
    langLabel: "Switch language",
    langButton: "EN / 中",
    shortcutsBtn: "Shortcuts",
    shortcutsTitle: "Keyboard Shortcuts",
    shortcutsClose: "Close shortcuts dialog",
    shortcutFocusPrompt: "Focus prompt input",
    shortcutGenerate: "Generate image now",
    shortcutTheme: "Toggle light / dark theme",
    shortcutLang: "Switch Chinese / English",
    shortcutTabs: "Jump between workspace tabs",
    shortcutHelp: "Toggle this shortcuts dialog",
    shortcutEsc: "Close active modal",
    announcedTab: "Switched to",
    announcedGenerating: "Generating image…",
    announcedDone: "Image generation completed",
    announcedThemeLight: "Switched to light appearance",
    announcedThemeDark: "Switched to dark appearance",
    announcedLang: "Interface language switched to English",
    genFailed: "Generation failed, please try again",
    delFailed: "Delete failed",
    loginTitle: "Sign in with Lilyco Account",
    loginSub: "Shared account, points wallet, and gallery across lilyco42.top",
    loginClose: "Close sign-in dialog",
    accountLabel: "Username or email",
    passwordLabel: "Password",
    loggingIn: "Signing in…",
    loginBtn: "Sign in",
    loginFailed: "Sign in failed",
    registerLink: "Create account / Email OTP ↗",
    topupLink: "Top up points",
    apiDocs: "OpenAPI 3.1",
  },
} as const;

export type MessageKey = keyof (typeof MESSAGES)["zh-CN"];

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
