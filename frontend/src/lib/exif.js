import exifr from "exifr";

function deterministicId(file) {
  const seed = `${file.name}-${file.size}-${file.lastModified}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return `photo_${Math.abs(hash).toString(36)}_${file.size.toString(36)}`;
}

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const PREVIEW_MAX_SIDE = 800;
const PREVIEW_JPEG_QUALITY = 0.8;

// Decode the photo honouring EXIF orientation when the browser supports it.
async function decodeImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        // fall through to the <img> path
      }
    }
  }
  let url;
  try {
    url = URL.createObjectURL(file);
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    return img;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

// Downscaled JPEG preview: full-resolution dataURLs exhaust the
// localStorage quota after a handful of real photos.
async function createPreviewDataURL(file) {
  try {
    const image = await decodeImage(file);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error("Undecodable image");
    const scale = Math.min(1, PREVIEW_MAX_SIDE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (typeof image.close === "function") image.close();
    return {
      previewUrl: canvas.toDataURL("image/jpeg", PREVIEW_JPEG_QUALITY),
      imageWidth: width,
      imageHeight: height,
    };
  } catch {
    return { previewUrl: await fileToDataURL(file), imageWidth: null, imageHeight: null };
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

  const { previewUrl, imageWidth, imageHeight } = await createPreviewDataURL(file);

  return {
    id,
    fileName: file.name,
    fileSize: file.size,
    imageWidth,
    imageHeight,
    previewUrl,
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
