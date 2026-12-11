// Pure helpers for context-assisted place recognition. Keeping this logic
// free of React/network/model code makes the scoring rules unit-testable.

export const DINO_GROUP_WINDOW_MS = 15 * 60 * 1000;

export function groupPhotosAround(photo, photos, windowMs = DINO_GROUP_WINDOW_MS) {
  if (!photo) return [];
  const center = photo.dateTaken ? new Date(photo.dateTaken).getTime() : NaN;
  if (!Number.isFinite(center)) return [photo];
  const group = (photos || []).filter((candidate) => {
    if (!candidate.dateTaken) return candidate.id === photo.id;
    const time = new Date(candidate.dateTaken).getTime();
    return Number.isFinite(time) && Math.abs(time - center) <= windowMs;
  });
  return group.length ? group : [photo];
}

// About 1 km at Italian latitudes. Candidate services never need the
// exact position of a photo or of a confirmed stop.
export function roundSearchCenter(center) {
  if (!center) return null;
  const lat = Number(center.lat);
  const lng = Number(center.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat: Math.round(lat * 100) / 100,
    lng: Math.round(lng * 100) / 100,
  };
}

export function haversineKm(a, b) {
  if (!a || !b) return null;
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function normalizeVector(values) {
  const vector = Array.from(values || [], Number);
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (!norm || !Number.isFinite(norm)) return vector.map(() => 0);
  return vector.map((value) => value / norm);
}

export function cosineSimilarity(a, b) {
  if (!a?.length || !b?.length || a.length !== b.length) return -1;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return -1;
  return dot / Math.sqrt(normA * normB);
}

// A place can look very different inside and outside, so each user photo
// is compared with its best reference; the group score is their mean.
export function scoreCandidate(photoEmbeddings, referenceEmbeddings) {
  if (!photoEmbeddings?.length || !referenceEmbeddings?.length) return -1;
  const bestPerPhoto = photoEmbeddings.map((photoEmbedding) =>
    Math.max(...referenceEmbeddings.map((reference) => cosineSimilarity(photoEmbedding, reference)))
  );
  return bestPerPhoto.reduce((sum, score) => sum + score, 0) / bestPerPhoto.length;
}

export function confidenceLabel(score, margin) {
  if (score >= 0.55 && margin >= 0.12) return "very_similar";
  if (score >= 0.38 && margin >= 0.06) return "possible";
  return "uncertain";
}

export function rankCandidates(candidates) {
  const sorted = [...(candidates || [])].sort((a, b) => b.score - a.score);
  return sorted.map((candidate, index) => {
    const margin =
      index === 0 && sorted[1] ? candidate.score - sorted[1].score : null;
    return {
      ...candidate,
      rank: index + 1,
      margin,
      confidence: confidenceLabel(candidate.score, margin ?? 0),
    };
  });
}

function referenceKey(reference) {
  const raw = typeof reference === "string" ? reference : reference?.url || "";
  try {
    const url = new URL(raw);
    const file = decodeURIComponent(url.pathname.split("/").pop() || raw)
      .replace(/^\d+px-/, "")
      .toLowerCase();
    return file || raw.toLowerCase();
  } catch {
    return String(raw).toLowerCase();
  }
}

export function dedupeReferences(references) {
  const seen = new Set();
  return (references || []).filter((reference) => {
    const url = typeof reference === "string" ? reference : reference?.url;
    if (!url) return false;
    const key = referenceKey(reference);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const REFERENCE_BUCKETS = [
  /intern|interior|inside|navata|nave|altar|absid|apse|soffitto|ceiling/i,
  /facciata|facade|front|esterno|exterior|portale|portal|ingresso|entrance/i,
  /veduta|view|panoram|aerial|borgo|abbazia|church|chiesa|cathedral|cattedrale/i,
];

export function selectDiverseReferences(references, limit = 4) {
  const usable = dedupeReferences(references).filter((reference) => {
    const title = typeof reference === "string" ? reference : `${reference.title || ""} ${reference.url || ""}`;
    if (/\.(svg|pdf|tiff?)($|\?)/i.test(title)) return false;
    if (/map|mappa|plan|pianta|logo|stemma|coat.of.arms|diagram/i.test(title)) return false;
    const width = typeof reference === "object" ? Number(reference.width) : NaN;
    return !Number.isFinite(width) || width >= 320;
  });
  const selected = [];
  REFERENCE_BUCKETS.forEach((pattern) => {
    const match = usable.find(
      (reference) =>
        !selected.includes(reference) &&
        pattern.test(typeof reference === "string" ? reference : `${reference.title || ""} ${reference.url || ""}`)
    );
    if (match && selected.length < limit) selected.push(match);
  });
  usable.forEach((reference) => {
    if (selected.length < limit && !selected.includes(reference)) selected.push(reference);
  });
  return selected.slice(0, limit);
}

export function contextSearchCenter(photo, group, stops) {
  const groupGps = (group || []).find((item) => item.id !== photo?.id && item.gps)?.gps;
  if (groupGps) return roundSearchCenter(groupGps);
  const photoTime = photo?.dateTaken ? new Date(photo.dateTaken).getTime() : NaN;
  const nearbyStop = (stops || [])
    .filter((stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lng))
    .map((stop) => ({
      stop,
      delta: Number.isFinite(photoTime) && stop.date
        ? Math.abs(new Date(stop.date).getTime() - photoTime)
        : Number.POSITIVE_INFINITY,
    }))
    .sort((a, b) => a.delta - b.delta)[0];
  return nearbyStop ? roundSearchCenter(nearbyStop.stop) : null;
}
