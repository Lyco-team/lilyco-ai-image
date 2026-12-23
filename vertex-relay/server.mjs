import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 8080);
const GCP_PROJECT = process.env.GCP_PROJECT || "project-f29a64c9-3ee2-474a-bb1";
const VERTEX_MODEL = process.env.VERTEX_MODEL || "gemini-2.5-flash-image";
const RELAY_SECRET = String(process.env.RELAY_SECRET || "").trim();

const VALID_ASPECTS = new Set(["1:1", "3:4", "4:3", "16:9", "9:16"]);
const STYLE_PREFIX = {
  "nano-banana": "",
  "gemini-2.5-flash-image": "",
  "gemini-2.5-flash-image-preview": "",
  "seedream-5-flash": "Clean refined illustration and aesthetic lighting, natural harmony: ",
  "flux-pro": "Ultra-realistic commercial editorial photography, Hasselblad medium format, crisp depth of field, natural lighting: ",
  "flux-1.1-pro": "Ultra-realistic commercial editorial photography, Hasselblad medium format, crisp depth of field, natural lighting: ",
  "gpt-image-1": "Precision graphic design with sharp legible typography and clean balanced layout: ",
  "anima-local": "Masterpiece high-detail anime illustration, expressive eyes, clean lineart, vibrant cel shading: ",
  "anima-v2": "Masterpiece high-detail anime illustration, expressive eyes, clean lineart, vibrant cel shading: ",
};

let cachedToken = null;
let tokenExpiresAt = 0;

async function getAccessToken() {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60_000) {
    return cachedToken;
  }
  const resp = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(5000) },
  );
  if (!resp.ok) {
    throw new Error(`metadata token HTTP ${resp.status}`);
  }
  const data = await resp.json();
  cachedToken = data.access_token;
  tokenExpiresAt = now + Number(data.expires_in || 3000) * 1000;
  return cachedToken;
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ""), "utf8");
  const bb = Buffer.from(String(b || ""), "utf8");
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function resolveAspectRatio(body) {
  if (body?.aspect_ratio && VALID_ASPECTS.has(String(body.aspect_ratio))) {
    return String(body.aspect_ratio);
  }
  const size = String(body?.size || "");
  if (size === "1024x1365") return "3:4";
  if (size === "1365x1024") return "4:3";
  if (size === "1536x864") return "16:9";
  if (size === "864x1536") return "9:16";
  return "1:1";
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store",
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 2 * 1024 * 1024) throw new Error("payload too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (req.method === "GET" && (url.pathname === "/health" || url.pathname === "/")) {
      return sendJson(res, 200, { ok: true, service: "lilyco-vertex-relay", model: VERTEX_MODEL });
    }

    if (req.method === "POST" && url.pathname === "/v1/images/generations") {
      if (!RELAY_SECRET) {
        return sendJson(res, 500, { error: "relay secret not configured" });
      }
      const auth = String(req.headers.authorization || "");
      const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
      if (!timingSafeEqualStr(token, RELAY_SECRET)) {
        return sendJson(res, 401, { error: "unauthorized" });
      }

      const body = await readBody(req);
      const rawPrompt = String(body?.prompt || "").trim();
      if (!rawPrompt || rawPrompt.length > 2500) {
        return sendJson(res, 400, { error: "invalid prompt" });
      }
      const neg = String(body?.negative_prompt || "").trim();
      const prefix = STYLE_PREFIX[String(body?.model || "")] || "";
      const fullPrompt = neg
        ? `${prefix}${rawPrompt}\n\nAvoid: ${neg}`
        : `${prefix}${rawPrompt}`;
      const aspectRatio = resolveAspectRatio(body);

      const accessToken = await getAccessToken();
      const endpoint = `https://aiplatform.googleapis.com/v1/projects/${GCP_PROJECT}/locations/global/publishers/google/models/${VERTEX_MODEL}:generateContent`;
      const vResp = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { aspectRatio },
          },
        }),
        signal: AbortSignal.timeout(40_000),
      });

      if (!vResp.ok) {
        const errText = await vResp.text().catch(() => "");
        return sendJson(res, 502, { error: `Vertex HTTP ${vResp.status}: ${errText.slice(0, 240)}` });
      }

      const vData = await vResp.json();
      const parts = vData?.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find((p) => p?.inlineData?.data);
      if (!imgPart) {
        const reason = vData?.candidates?.[0]?.finishReason || "NO_IMAGE";
        return sendJson(res, 422, { error: `生成被安全策略拦截或未返回图像 (${reason})` });
      }

      return sendJson(res, 200, {
        created: Math.floor(Date.now() / 1000),
        data: [
          {
            b64_json: imgPart.inlineData.data,
            content_type: imgPart.inlineData.mimeType || "image/png",
          },
        ],
      });
    }

    return sendJson(res, 404, { error: "not found" });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : "internal error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`lilyco-vertex-relay listening on :${PORT} (project=${GCP_PROJECT}, model=${VERTEX_MODEL})`);
});
