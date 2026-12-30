// File-type validation by signature (magic bytes), so the generic
// document picker (accept="*/*") can be used to reach original files
// while non-images are still rejected with a clear message.

const HEIC_BRANDS = new Set([
  "heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs",
  "mif1", "mif2", "msf1", "avif", "avis",
]);

function ascii(bytes, start, length) {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

// Returns "jpeg" | "png" | "webp" | "heic" | "zip" | null
export function detectFileKind(bytes) {
  if (!bytes || bytes.length < 4) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
    bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a
  ) return "png";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return "webp";
  }
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp" && HEIC_BRANDS.has(ascii(bytes, 8, 4))) {
    return "heic";
  }
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)) {
    return "zip";
  }
  return null;
}

export function readBlobBuffer(blob) {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

export function inferFileKind(file) {
  const type = String(file?.type || "").toLowerCase();
  if (type === "image/jpeg" || type === "image/jpg" || type === "image/pjpeg") return "jpeg";
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  if (type === "image/heic" || type === "image/heif" || type === "image/avif") return "heic";
  const name = String(file?.name || "").toLowerCase();
  if (/\.(jpe?g|jfif|mpo)$/.test(name)) return "jpeg";
  if (/\.png$/.test(name)) return "png";
  if (/\.webp$/.test(name)) return "webp";
  if (/\.(heic|heif|avif)$/.test(name)) return "heic";
  return null;
}

export async function readFileKind(file) {
  try {
    const head = await readBlobBuffer(file.slice(0, 32));
    const bytes = new Uint8Array(head);
    const kind = detectFileKind(bytes);
    if (kind) return kind;
    // Android Photo Picker can hand WebView a File whose first slice is
    // empty/unreadable even though name and MIME identify a JPEG (for
    // example 11290.jpg). Do not call that unsupported: let the EXIF
    // parser try the original stream. A readable non-image signature
    // is still rejected.
    if (bytes.length < 4) return inferFileKind(file);
    return null;
  } catch {
    return inferFileKind(file);
  }
}

export const IMAGE_KINDS = ["jpeg", "png", "webp", "heic"];

// ---- Minimal local ZIP reader (advanced fallback) -------------------------
// Parses the central directory and extracts entries in the browser.
// Stored entries are copied as-is; deflated entries use the platform
// DecompressionStream when available. Nothing leaves the device.

function findEndOfCentralDirectory(view) {
  const min = Math.max(0, view.byteLength - 22 - 65536);
  for (let i = view.byteLength - 22; i >= min; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) return i;
  }
  return -1;
}

export function listZipEntries(buffer) {
  const view = new DataView(buffer);
  const eocd = findEndOfCentralDirectory(view);
  if (eocd < 0) throw new Error("Invalid ZIP archive");
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const decoder =
    typeof TextDecoder !== "undefined"
      ? new TextDecoder()
      : { decode: (bytes) => String.fromCharCode(...bytes) };
  const entries = [];
  for (let n = 0; n < count; n += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("Invalid ZIP archive");
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLength));
    entries.push({ name, method, compressedSize, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("ZIP decompression is not supported by this browser");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function extractZipImages(file, { maxFiles = 200, maxTotalBytes = 300 * 1024 * 1024 } = {}) {
  const buffer = await readBlobBuffer(file);
  const entries = listZipEntries(buffer).filter(
    (e) => !e.name.endsWith("/") && !e.name.split("/").pop().startsWith(".")
  );
  const images = [];
  const skipped = [];
  let total = 0;
  for (const entry of entries) {
    const view = new DataView(buffer);
    if (view.getUint32(entry.localOffset, true) !== 0x04034b50) {
      skipped.push(entry.name);
      continue;
    }
    const nameLength = view.getUint16(entry.localOffset + 26, true);
    const extraLength = view.getUint16(entry.localOffset + 28, true);
    const dataStart = entry.localOffset + 30 + nameLength + extraLength;
    const compressed = new Uint8Array(buffer, dataStart, entry.compressedSize);
    let data;
    if (entry.method === 0) data = compressed.slice();
    else if (entry.method === 8) data = await inflateRaw(compressed);
    else {
      skipped.push(entry.name);
      continue;
    }
    const kind = detectFileKind(data.slice(0, 32));
    if (!IMAGE_KINDS.includes(kind)) {
      skipped.push(entry.name);
      continue;
    }
    total += data.byteLength;
    if (images.length >= maxFiles || total > maxTotalBytes) {
      throw new Error("ZIP archive is too large");
    }
    const baseName = entry.name.split("/").pop();
    images.push(new File([data], baseName, { type: `image/${kind === "jpeg" ? "jpeg" : kind}` }));
  }
  return { images, skipped };
}
