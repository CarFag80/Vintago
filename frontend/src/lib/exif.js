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
  try {
    exif = await exifr.parse(file, {
      tiff: true,
      ifd0: true,
      exif: true,
      gps: true,
      pick: ["DateTimeOriginal", "CreateDate", "ModifyDate", "Make", "Model", "latitude", "longitude"],
    });
  } catch (e) {
    exif = null;
  }

  const dateTakenRaw =
    exif?.DateTimeOriginal || exif?.CreateDate || exif?.ModifyDate || null;
  const dateTaken =
    dateTakenRaw instanceof Date
      ? dateTakenRaw.toISOString()
      : dateTakenRaw
      ? new Date(dateTakenRaw).toISOString()
      : null;

  const lat = safeNumber(exif?.latitude);
  const lng = safeNumber(exif?.longitude);
  const gps = lat != null && lng != null ? { lat, lng } : null;

  const cameraModel =
    [exif?.Make, exif?.Model].filter(Boolean).join(" ").trim() || null;

  const previewUrl = await fileToDataURL(file);

  return {
    id,
    fileName: file.name,
    previewUrl,
    dateTaken,
    dayKey: buildDayKey(dateTaken),
    gps,
    cameraModel,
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
