const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const MAX_PASSTHROUGH_BYTES = 2.6 * 1024 * 1024;
const MAX_DIMENSION = 1920;

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("无法读取图片数据"));
    };
    reader.onerror = () => reject(new Error("读取图片文件失败"));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片解码失败，请确认文件未损坏"));
    img.src = src;
  });
}

/**
 * Convert any dropped/pasted/selected image File into a clean data:image/* URL
 * under ~2.6MB (auto-scaling huge PNG/BMP/AVIF files so uploads never silently fail).
 */
export async function readImageFileAsDataUrl(file: File): Promise<string> {
  const isImage = file.type.startsWith("image/") || IMAGE_EXT_RE.test(file.name || "");
  if (!isImage) {
    throw new Error("请拖入或选择 PNG / JPG / WebP 图片文件");
  }
  const directTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
  const rawUrl = await fileToDataUrl(file);
  if (directTypes.has(file.type) && file.size <= MAX_PASSTHROUGH_BYTES) {
    return rawUrl;
  }

  const img = await loadImageElement(rawUrl);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 1024) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 1024) * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return rawUrl;
  ctx.drawImage(img, 0, 0, w, h);

  let out = canvas.toDataURL("image/jpeg", 0.9);
  if (out.length > 3.6 * 1024 * 1024) {
    out = canvas.toDataURL("image/jpeg", 0.8);
  }
  return out;
}

/**
 * Convert a same-origin or data: image URL (e.g. from generation preview) into a base64 data URL.
 */
export async function urlToImageDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:image/")) return url;
  const resp = await fetch(url, { credentials: "include" });
  if (!resp.ok) throw new Error("无法加载该预览图作为参考图");
  const blob = await resp.blob();
  const file = new File([blob], "reference.png", { type: blob.type || "image/png" });
  return readImageFileAsDataUrl(file);
}

/**
 * Extract an image data URL from a browser drag-and-drop DataTransfer or clipboard event.
 * Explains Chrome's download-shelf OS restriction clearly when Chrome only provides a file:// URI.
 */
export async function extractImageFromDataTransfer(dt: DataTransfer): Promise<string> {
  const files = Array.from(dt.files || []);
  const imgFile = files.find((f) => f.type.startsWith("image/") || IMAGE_EXT_RE.test(f.name || ""));
  if (imgFile) {
    return readImageFileAsDataUrl(imgFile);
  }

  if (dt.items) {
    for (const item of Array.from(dt.items)) {
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f && (f.type.startsWith("image/") || IMAGE_EXT_RE.test(f.name || ""))) {
          return readImageFileAsDataUrl(f);
        }
      }
    }
  }

  const uriList = (dt.getData("text/uri-list") || dt.getData("text/plain") || "").trim();
  const firstUri = uriList.split(/\r?\n/).find((line) => line && !line.startsWith("#")) || "";
  if (firstUri.startsWith("data:image/")) {
    return firstUri;
  }
  if (firstUri.startsWith(location.origin) || firstUri.startsWith("/api/v1/image/file/")) {
    return urlToImageDataUrl(firstUri);
  }
  if (firstUri.startsWith("file://") || dt.types.includes("DownloadURL")) {
    throw new Error("浏览器下载气泡直拖受系统沙箱限制，请点击虚线框选图，或从文件管理器拖入 / Ctrl+V 粘贴");
  }

  throw new Error("未检测到有效图片，请从文件管理器拖入图片、点击选图，或按 Ctrl+V 直接粘贴");
}
