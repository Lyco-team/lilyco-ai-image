import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { MODELS } from "../worker/src/catalog.mjs";

const raw = readFileSync(new URL("../config/models.toml", import.meta.url), "utf8");
const blocks = raw.split(/^\[\[models\]\]\s*$/m).slice(1);
assert.ok(blocks.length > 0, "config/models.toml must declare at least one [[models]] entry");

const tomlModels = blocks.map((block) => {
  const entry = {};
  for (const line of block.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) entry[key] = val.slice(1, -1);
    else if (val === "true" || val === "false") entry[key] = val === "true";
    else entry[key] = Number(val);
  }
  return entry;
});

assert.equal(MODELS.length, tomlModels.length, "MODELS length must match config/models.toml");
for (let i = 0; i < tomlModels.length; i++) {
  const t = tomlModels[i];
  const m = MODELS[i];
  assert.equal(m.id, t.id, `model[${i}].id drift`);
  assert.equal(m.upstream_model, t.upstream_model, `model[${i}].upstream_model drift`);
  assert.equal(m.points_cost, t.points_cost, `model[${i}].points_cost drift`);
  assert.equal(m.allow_bonus_points, t.allow_bonus_points, `model[${i}].allow_bonus_points drift`);
  assert.ok(t.name_en && t.badge_en && t.tagline_en, `model[${i}] missing English fields in config/models.toml`);
  assert.equal(m.badge_en, t.badge_en, `model[${i}].badge_en drift`);
  assert.equal(m.tagline_en, t.tagline_en, `model[${i}].tagline_en drift`);
}

console.log(`Catalog parity OK: ${MODELS.length} models match config/models.toml`);
