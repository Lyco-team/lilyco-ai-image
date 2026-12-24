import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const tomlPath = new URL("../config/i18n.toml", import.meta.url);
const outPath = new URL("../web/src/i18n.generated.ts", import.meta.url);
const checkOnly = process.argv.includes("--check");

function parseI18nToml(raw) {
  const sections = {};
  let current = null;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const sec = /^\[([A-Za-z0-9_-]+)\]$/.exec(trimmed);
    if (sec) {
      current = sec[1];
      sections[current] = sections[current] || {};
      continue;
    }
    if (!current) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const valRaw = trimmed.slice(eq + 1).trim();
    assert.ok(valRaw.startsWith('"') && valRaw.endsWith('"'), `Invalid string for ${current}.${key}`);
    sections[current][key] = JSON.parse(valRaw);
  }
  return sections;
}

const parsed = parseI18nToml(readFileSync(tomlPath, "utf8"));
const zh = parsed["zh-CN"];
const en = parsed.en;
assert.ok(zh && en, "config/i18n.toml must define both [zh-CN] and [en]");

const zhKeys = Object.keys(zh).sort();
const enKeys = Object.keys(en).sort();
assert.deepEqual(enKeys, zhKeys, "Key mismatch between [zh-CN] and [en] in config/i18n.toml");

const CJK_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;
const ALLOWED_EN_CJK_KEYS = new Set(["langButton"]);
for (const key of enKeys) {
  if (ALLOWED_EN_CJK_KEYS.has(key)) continue;
  assert.ok(!CJK_RE.test(en[key]), `English i18n key "${key}" contains CJK characters: ${en[key]}`);
}

const generated = `// AUTO-GENERATED from config/i18n.toml by scripts/sync-i18n.mjs — DO NOT EDIT DIRECTLY.
export const MESSAGES = ${JSON.stringify({ "zh-CN": zh, en }, null, 2)} as const;

export type MessageKey = keyof (typeof MESSAGES)["zh-CN"];
`;

if (checkOnly) {
  const existing = readFileSync(outPath, "utf8");
  assert.equal(existing, generated, "web/src/i18n.generated.ts is out of sync with config/i18n.toml — run node scripts/sync-i18n.mjs");
  console.log(`i18n parity & zero-CJK-in-EN OK: ${zhKeys.length} keys verified`);
} else {
  writeFileSync(outPath, generated, "utf8");
  console.log(`Generated web/src/i18n.generated.ts (${zhKeys.length} bilingual keys verified)`);
}
