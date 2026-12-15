/**
 * Client-side media upload optimization utilities.
 * - Compresses & downscales large raster images (> 320 KB or > 2048 px) to WebP/JPEG
 *   before upload so 8-20 MB camera/scanner photos upload 15-30x faster and render crisply.
 * - Preserves SVGs, animated GIFs, small images, non-image files, and JSDOM test environments untouched.
 * - Extracts real audio duration metadata client-side for oral-history audio uploads.
 */

const RASTER_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/bmp",
]);

const RASTER_IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp", "bmp"]);

export interface ImageOptimizeOptions {
  maxDimension?: number;
  quality?: number;
  minBytesToOptimize?: number;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(name: string): string {
  const parts = String(name || "").toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() || "") : "";
}

function isCompressibleRasterImage(file: File): boolean {
  if (!file || typeof file.size !== "number") return false;
  const mime = String(file.type || "").toLowerCase();
  const ext = getFileExtension(file.name);
  if (mime === "image/svg+xml" || mime === "image/gif" || ext === "svg" || ext === "gif") {
    return false;
  }
  return RASTER_IMAGE_TYPES.has(mime) || (!mime && RASTER_IMAGE_EXTS.has(ext));
}

function replaceExtension(filename: string, nextExt: string): string {
  const base = String(filename || "image").replace(/\.[^/.]+$/, "") || "image";
  return `${base}.${nextExt}`;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

async function decodeImageSource(
  file: File,
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void } | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // Fall back to HTMLImageElement below
    }
  }

  if (typeof Image === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return null;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    const timer = setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    }, 4000);

    img.onload = () => {
      clearTimeout(timer);
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
        return;
      }
      resolve({
        source: img,
        width,
        height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

export async function optimizeImageForUpload(
  file: File,
  options: ImageOptimizeOptions = {},
): Promise<File> {
  const maxDimension = options.maxDimension ?? 2048;
  const quality = options.quality ?? 0.86;
  const minBytesToOptimize = options.minBytesToOptimize ?? 320 * 1024;

  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    !isCompressibleRasterImage(file) ||
    file.size < minBytesToOptimize
  ) {
    return file;
  }

  const decoded = await decodeImageSource(file);
  if (!decoded) return file;

  try {
    const { source, width, height } = decoded;
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, targetW, targetH);

    // Prefer modern WebP (supports transparency & ~30% smaller than JPEG), fall back to JPEG
    let blob = await canvasToBlob(canvas, "image/webp", quality);
    let outMime = "image/webp";
    let outExt = "webp";

    if (!blob || blob.type !== "image/webp") {
      const keepPng = file.type === "image/png" && file.size < 1.2 * 1024 * 1024;
      outMime = keepPng ? "image/png" : "image/jpeg";
      outExt = keepPng ? "png" : "jpg";
      blob = await canvasToBlob(canvas, outMime, quality);
    }

    if (!blob || blob.size >= file.size * 0.96) {
      return file;
    }

    return new File([blob], replaceExtension(file.name, outExt), {
      type: outMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    decoded.cleanup();
  }
}

export async function optimizeFormDataImages(formData: FormData): Promise<FormData> {
  if (typeof FormData === "undefined" || !(formData instanceof FormData)) {
    return formData;
  }

  const entries: Array<[string, FormDataEntryValue]> = [];
  let hasCompressibleImage = false;

  formData.forEach((value, key) => {
    entries.push([key, value]);
    if (typeof File !== "undefined" && value instanceof File && isCompressibleRasterImage(value) && value.size >= 320 * 1024) {
      hasCompressibleImage = true;
    }
  });

  if (!hasCompressibleImage) {
    return formData;
  }

  const optimizedEntries = await Promise.all(
    entries.map(async ([key, value]): Promise<[string, FormDataEntryValue]> => {
      if (typeof File !== "undefined" && value instanceof File && isCompressibleRasterImage(value)) {
        const nextFile = await optimizeImageForUpload(value);
        return [key, nextFile];
      }
      return [key, value];
    }),
  );

  const nextFormData = new FormData();
  for (const [key, value] of optimizedEntries) {
    nextFormData.append(key, value);
  }
  return nextFormData;
}

export async function extractAudioDurationSeconds(file: File): Promise<number> {
  if (
    !file ||
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return 0;
  }

  return new Promise((resolve) => {
    let settled = false;
    const objectUrl = URL.createObjectURL(file);
    const audio = document.createElement("audio");
    audio.preload = "metadata";

    const finish = (seconds: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      audio.removeAttribute("src");
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
      resolve(Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0);
    };

    const timer = setTimeout(() => finish(0), 2500);
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = objectUrl;
  });
}
