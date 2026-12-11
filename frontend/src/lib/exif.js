import exifr from "exifr";
import { readFileKind } from "./photoFiles";

function deterministicId(file) {
  const seed = `${file.name}-${file.size}-${file.lastModified}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return `photo_${Math.abs(hash).toString(36)}_${file.size.toString(36)}`;
}

// Decode the photo honouring EXIF orientation when the browser supports it.
// The object URL must stay alive until after the canvas draw: revoking it
// as soon as <img> loads can produce a blank preview on Android WebViews.
async function decodeImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return { image: await createImageBitmap(file, { imageOrientation: "from-image" }), cleanup: null };
    } catch {
      try {
        return { image: await createImageBitmap(file), cleanup: null };
      } catch {
        // fall through to the <img> path
      }
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return { image: img, cleanup: () => URL.revokeObjectURL(url) };
}

// Downscaled JPEG preview: full-resolution dataURLs exhaust the
// localStorage quota after a handful of real photos. If this browser
// cannot decode the format (some HEIC/AVIF files), report that state
// explicitly instead of saving the original or a blank image.
async function createPreviewDataURL(file) {
  let cleanup = null;
  try {
    const decoded = await decodeImage(file);
    cleanup = decoded.cleanup;
    const image = decoded.image;
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error("Undecodable image");
    const scale = Math.min(1, PREVIEW_MAX_SIDE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (typeof image.close === "function") image.close();
    const previewUrl = canvas.toDataURL("image/jpeg", PREVIEW_JPEG_QUALITY);
    if (!previewUrl || previewUrl.length < 32) throw new Error("Empty preview");
    return {
      previewUrl,
      previewStatus: "ready",
      imageWidth: width,
      imageHeight: height,
    };
  } catch {
    return {
      previewUrl: null,
      previewStatus: "unavailable",
      imageWidth: null,
      imageHeight: null,
    };
  } finally {
    cleanup?.();
  }
}

// Invalid EXIF dates must land in "unknown date", never throw.
function toIsoDate(raw) {
  if (!raw) return null;
  const d = raw instanceof Date ? raw : new Date(raw);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

function buildDayKey(dateTaken) {
  if (!dateTaken) return "unknown";
  try {
    const d = new Date(dateTaken);
    if (isNaN(d.getTime())) return "unknown";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  } catch {
    return "unknown";
  }
}

function safeNumber(v) {
  if (v == null) return null;
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

export async function parsePhotoFile(file) {
  const id = deterministicId(file);
  let exif = null;
  let exifError = false;
  try {
    exif = await exifr.parse(file, {
      tiff: true,
      ifd0: true,
      exif: true,
      gps: true,
      xmp: true,
      pick: ["DateTimeOriginal", "CreateDate", "ModifyDate", "Make", "Model", "latitude", "longitude"],
    });
  } catch (e) {
    exif = null;
    exifError = true;
  }

  const dateTaken =
    [exif?.DateTimeOriginal, exif?.CreateDate, exif?.ModifyDate]
      .map(toIsoDate)
      .find(Boolean) || null;

  const lat = safeNumber(exif?.latitude);
  const lng = safeNumber(exif?.longitude);
  const gps = lat != null && lng != null && !(lat === 0 && lng === 0) ? { lat, lng } : null;

  const cameraModel =
    [exif?.Make, exif?.Model].filter(Boolean).join(" ").trim() || null;

  // Diagnosis shown when position is missing: distinguish a copy whose
  // GPS was removed (other EXIF survived) from a file with no EXIF at
  // all and from a read error.
  const hasExif = Boolean(exif && Object.keys(exif).length > 0);
  const exifStatus = gps
    ? "gps"
    : exifError
      ? "error"
      : hasExif
        ? "no_gps"
        : "no_exif";

  const [{ previewUrl, previewStatus, imageWidth, imageHeight }, fileKind] =
    await Promise.all([createPreviewDataURL(file), readFileKind(file)]);

  return {
    id,
    fileName: file.name,
    fileSize: file.size,
    imageWidth,
    imageHeight,
    previewUrl,
    previewStatus,
    fileKind,
    dateTaken,
    dayKey: buildDayKey(dateTaken),
    gps,
    cameraModel,
    exifStatus,
    status: gps ? "needs_confirmation" : "unknown_location",
    linkedStopIds: [],
  };
}

export async function parsePhotosBatch(files, onProgress) {
  const results = [];
  const errors = [];
  let i = 0;
  for (const file of files) {
    try {
      const data = await parsePhotoFile(file);
      results.push(data);
    } catch (e) {
      errors.push({ fileName: file.name, error: e?.message || "Failed to parse" });
    }
    i += 1;
    onProgress && onProgress(i);
  }
  return { results, errors };
}
