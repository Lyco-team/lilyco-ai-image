// Client-side parser for SillyTavern / Chub AI Character Cards (.png tEXt chara/ccv3 & .json V1/V2/V3).
import type { StoryCard } from "../types";

interface RawCharaData {
  name?: string;
  description?: string;
  personality?: string;
  scenario?: string;
  first_mes?: string;
  mes_example?: string;
  system_prompt?: string;
  creator_notes?: string;
  tags?: string[];
  data?: RawCharaData;
}

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64.replace(/\s+/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8").decode(bytes);
}

function extractPngTextChunks(buf: ArrayBuffer): Record<string, string> {
  const bytes = new Uint8Array(buf);
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== sig[i]) {
      throw new Error("不是有效的 PNG 图片文件");
    }
  }
  const view = new DataView(buf);
  const out: Record<string, string> = {};
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd > bytes.length) break;
    if (type === "tEXt") {
      const chunk = bytes.slice(dataStart, dataEnd);
      const nul = chunk.indexOf(0);
      if (nul > 0) {
        const key = new TextDecoder("latin1").decode(chunk.slice(0, nul));
        const val = new TextDecoder("latin1").decode(chunk.slice(nul + 1));
        out[key.toLowerCase()] = val;
      }
    } else if (type === "iTXt") {
      const chunk = bytes.slice(dataStart, dataEnd);
      const nul1 = chunk.indexOf(0);
      if (nul1 > 0 && nul1 + 3 < chunk.length) {
        const key = new TextDecoder("latin1").decode(chunk.slice(0, nul1));
        const compressionFlag = chunk[nul1 + 1];
        if (compressionFlag === 0) {
          let p = nul1 + 3;
          const nul2 = chunk.indexOf(0, p);
          if (nul2 >= 0) {
            const nul3 = chunk.indexOf(0, nul2 + 1);
            if (nul3 >= 0) {
              const val = new TextDecoder("utf-8").decode(chunk.slice(nul3 + 1));
              out[key.toLowerCase()] = val;
            }
          }
        }
      }
    }
    if (type === "IEND") break;
    offset = dataEnd + 4;
  }
  return out;
}

function normalizeToStoryCard(raw: RawCharaData, avatarDataUrl?: string): StoryCard {
  const d = raw.data && typeof raw.data === "object" ? raw.data : raw;
  const name = String(d.name || "导入角色卡").trim().slice(0, 60);
  const desc = String(d.description || "").trim();
  const personality = String(d.personality || "").trim();
  const scenario = String(d.scenario || "").trim();
  const firstMes = String(d.first_mes || "").trim();
  const style = String(d.system_prompt || "").trim();
  const tags = Array.isArray(d.tags)
    ? d.tags.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 4)
    : ["角色卡导入"];

  return {
    id: `imported-${Date.now().toString(36)}`,
    name,
    category: "导入角色卡",
    tags: tags.length ? tags : ["角色卡导入"],
    accent: "from-fuchsia-500/30 via-violet-500/20 to-indigo-500/30",
    tagline: (scenario || desc || `已导入 ${name} 的 V2 角色卡设定`).slice(0, 110),
    world: scenario.slice(0, 1200) || "按导入角色卡设定展开的自由互动世界。",
    persona: [desc, personality].filter(Boolean).join("\n\n").slice(0, 1500) || name,
    scenario: scenario.slice(0, 1200),
    opening:
      firstMes.replaceAll("{{char}}", name).replaceAll("{{user}}", "你") ||
      `${name} 抬起眼帘看向你，似乎正等待你的下一句话。`,
    opening_choices: [
      `走近 ${name}，先开口打招呼试探态度`,
      "环顾四周环境，寻找隐藏的线索或细节",
      "保持距离，安静观察对方的下一步动作",
    ],
    opening_scene_prompt: `anime visual novel character portrait of ${name}, expressive lighting, atmospheric background, high detail`,
    style: style.slice(0, 300) || "忠实还原导入角色卡性格与语气，沉浸式第二人称互动小说",
    avatar_data_url: avatarDataUrl,
    imported: true,
  };
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

export async function parseCharacterCardFile(file: File): Promise<StoryCard> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".json") || file.type === "application/json") {
    const text = await file.text();
    const parsed = JSON.parse(text) as RawCharaData;
    return normalizeToStoryCard(parsed);
  }
  if (lower.endsWith(".png") || file.type === "image/png") {
    const buf = await file.arrayBuffer();
    const chunks = extractPngTextChunks(buf);
    const encoded = chunks.ccv3 || chunks.chara;
    if (!encoded) {
      throw new Error("这张 PNG 图片中没有检测到 SillyTavern / Chub 角色卡元数据（chara / ccv3）");
    }
    const jsonText = decodeBase64Utf8(encoded);
    const parsed = JSON.parse(jsonText) as RawCharaData;
    const avatarDataUrl = file.size <= 1_500_000 ? await readAsDataUrl(file) : undefined;
    return normalizeToStoryCard(parsed, avatarDataUrl);
  }
  throw new Error("请上传 SillyTavern / Chub 角色卡的 .png 或 .json 文件");
}
