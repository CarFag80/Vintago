// Pure helpers for context-assisted place recognition. Keeping this logic
// free of React/network/model code makes the scoring rules unit-testable.
//
// Recognition is always a proposal: every ranked candidate carries
// `requiresManualConfirmation: true` and nothing here associates a photo
// with a place on its own. Candidates without reference images can still
// be shown as nearby named proposals (`matchBasis: "nearby_only"`), but
// they have no visual score and must never be presented as a DINO match.

import { isRealPlaceName } from "./placeProposal";

export const DINO_GROUP_WINDOW_MS = 15 * 60 * 1000;

// Canonical place kinds understood by the candidate search. The UI may
// pass Italian or English labels ("spiaggia", "punto panoramico", ...);
// normalizePlaceTypeHint() maps them onto these values.
export const DINO_PLACE_TYPES = [
  "beach",
  "bay",
  "lake",
  "mountain",
  "park",
  "viewpoint",
  "port",
  "village",
  "theatre",
  "museum",
  "church",
  "square",
  "historic",
  "cultural",
  "nature",
  "beach_nature",
  "locality",
  "street",
];

const PLACE_TYPE_ALIASES = {
  spiaggia: "beach",
  beach: "beach",
  baia: "bay",
  bay: "bay",
  lago: "lake",
  lake: "lake",
  montagna: "mountain",
  monte: "mountain",
  mountain: "mountain",
  peak: "mountain",
  parco: "park",
  park: "park",
  giardino: "park",
  garden: "park",
  panorama: "viewpoint",
  panoramico: "viewpoint",
  punto_panoramico: "viewpoint",
  viewpoint: "viewpoint",
  porto: "port",
  port: "port",
  harbour: "port",
  harbor: "port",
  marina: "port",
  borgo: "village",
  village: "village",
  paese: "village",
  hamlet: "village",
  teatro: "theatre",
  theatre: "theatre",
  theater: "theatre",
  museo: "museum",
  museum: "museum",
  galleria: "museum",
  gallery: "museum",
  chiesa: "church",
  church: "church",
  abbazia: "church",
  abbey: "church",
  cattedrale: "church",
  cathedral: "church",
  piazza: "square",
  square: "square",
  storico: "historic",
  historic: "historic",
  monumento: "historic",
  monument: "historic",
  culturale: "cultural",
  cultural: "cultural",
  natura: "nature",
  nature: "nature",
  naturale: "nature",
  spiaggia_natura: "beach_nature",
  beach_nature: "beach_nature",
  localita: "locality",
  locality: "locality",
  comune: "locality",
  via: "street",
  strada: "street",
  corso: "street",
  street: "street",
  scalinata: "historic",
  steps: "historic",
};

// Which concrete kinds belong to each broader family hint. A specific
// hint (e.g. "beach") matches only itself; "nature" and the combined
// "Spiaggia / natura" UI choice match the whole natural family.
export const DINO_PLACE_TYPE_FAMILIES = {
  nature: ["beach", "bay", "lake", "mountain", "park", "viewpoint", "nature"],
  beach_nature: ["beach", "bay", "lake", "mountain", "park", "viewpoint", "nature"],
  historic: ["historic", "church", "village", "square", "theatre", "street"],
  cultural: ["cultural", "museum", "theatre", "church", "square", "historic", "street"],
};

export function normalizePlaceTypeHint(value) {
  if (!value) return null;
  const key = String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (DINO_PLACE_TYPES.includes(key)) return key;
  return PLACE_TYPE_ALIASES[key] || null;
}

export function placeTypeMatches(candidate, placeType) {
  const hint = normalizePlaceTypeHint(placeType);
  if (!hint) return true;
  const kinds = [candidate?.kind, ...(candidate?.categories || [])].filter(Boolean);
  if (kinds.includes(hint)) return true;
  const family = DINO_PLACE_TYPE_FAMILIES[hint] || [hint];
  return kinds.some((kind) => family.includes(kind));
}

// Named places that stay useful as selectable proposals even when no
// reference photo exists to compare visually — above all beaches, which
// are often named in OpenStreetMap/Wikidata without any Commons image.
export const DINO_NO_REFERENCE_KINDS = [
  "beach",
  "bay",
  "lake",
  "mountain",
  "park",
  "viewpoint",
  "port",
  "village",
  "square",
  "nature",
  "locality",
  "street",
  "historic",
  "cultural",
  "church",
  "museum",
  "theatre",
];

export function isSelectableWithoutReferences(candidate) {
  if (!candidate?.name) return false;
  if (candidate.matchBasis === "generic_fallback") return true;
  const kinds = [candidate.kind, ...(candidate.categories || [])].filter(Boolean);
  return kinds.some((kind) => DINO_NO_REFERENCE_KINDS.includes(kind));
}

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
  const lng = Number(center.lng ?? center.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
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

// Search scopes for the "Non so dove" flow, from the most to the least
// precise. Wider scopes are honest about their limits: a whole country
// can only be searched among notable, well documented places, and even
// then the centre is approximate, so results need manual confirmation
// even more than usual.
export const DINO_SEARCH_SCOPES = {
  nearby: { defaultRadiusKm: 15, maxRadiusKm: 60, notableOnly: false },
  trip: { defaultRadiusKm: 15, maxRadiusKm: 60, notableOnly: false },
  city: { defaultRadiusKm: 15, maxRadiusKm: 60, notableOnly: false },
  region: { defaultRadiusKm: 30, maxRadiusKm: 80, notableOnly: false },
  country: { defaultRadiusKm: 80, maxRadiusKm: 150, notableOnly: true },
};

export function normalizeSearchScope(scope, area) {
  const raw = String(scope || area?.scope || "").toLowerCase();
  if (DINO_SEARCH_SCOPES[raw]) return raw;
  if (area?.city || area?.locality) return "city";
  if (area?.region) return "region";
  if (area?.country) return "country";
  return null;
}

export function resolveDinoRadius(scope, radiusKm) {
  const config = DINO_SEARCH_SCOPES[scope] || DINO_SEARCH_SCOPES.city;
  const requested = Number(radiusKm);
  const wanted = Number.isFinite(requested) && requested > 0
    ? requested
    : config.defaultRadiusKm;
  const effective = Math.min(wanted, config.maxRadiusKm);
  const limitations = [];
  if (effective < wanted) limitations.push("radius_capped_for_scope");
  if (scope === "country") limitations.push("country_scope_notable_only");
  if (scope === "region" || scope === "country") {
    limitations.push("large_area_low_precision");
  }
  return {
    radiusKm: effective,
    requestedRadiusKm: wanted,
    maxRadiusKm: config.maxRadiusKm,
    notableOnly: config.notableOnly,
    limitations,
  };
}

// Useful next steps when a search finds nothing (or only unscored nearby
// proposals). Codes only: the UI maps them to localized labels/actions.
export function buildDinoNoResultActions({
  scope = "city",
  radiusKm = 15,
  hasCenter = true,
  hasGenericFallback = false,
  hasNearbyProposals = false,
  sourceFailed = false,
} = {}) {
  const actions = [];
  if (!hasCenter) {
    actions.push({ code: "choose_area" }, { code: "specify_city" });
  }
  if (hasNearbyProposals) actions.push({ code: "use_nearby_proposal" });
  const config = DINO_SEARCH_SCOPES[scope] || DINO_SEARCH_SCOPES.city;
  if (hasCenter && radiusKm < config.maxRadiusKm) {
    actions.push({
      code: "widen_radius",
      suggestedRadiusKm: Math.min(config.maxRadiusKm, Math.max(radiusKm * 2, radiusKm + 10)),
    });
  }
  if (scope === "country" || scope === "region") {
    actions.push({ code: "choose_smaller_area" }, { code: "specify_city" });
  }
  actions.push({ code: "choose_place_type" }, { code: "manual_place_search" });
  if (hasGenericFallback) actions.push({ code: "use_generic_fallback" });
  if (sourceFailed) actions.push({ code: "retry_later" });
  const seen = new Set();
  return actions.filter((action) => {
    if (seen.has(action.code)) return false;
    seen.add(action.code);
    return true;
  });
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

export function confidenceLabel(score, margin, referenceCount = 99) {
  if (score >= 0.58 && margin >= 0.12 && referenceCount >= 2) return "very_similar";
  if (score >= 0.45 && margin >= 0.08) return "possible";
  return "uncertain";
}
export function isConfidentVisualCandidate(candidate) {
  return ["very_similar", "possible"].includes(candidate?.confidence);
}

function hasVisualScore(candidate) {
  return Number.isFinite(candidate?.score) && candidate.score > -1;
}

// Ranks visually scored candidates first. Unscored named proposals (no
// reference photos, or the generic locality fallback) follow, ordered by
// distance, with confidence "unscored" so the UI cannot mistake them for
// a visual match. Everything stays a proposal to confirm manually.
export function rankCandidates(candidates, options = {}) {
  const list = [...(candidates || [])];
  const scored = list
    .filter(hasVisualScore)
    .map((candidate) => {
      const gpsDistanceKm = options.photoGps ? haversineKm(options.photoGps, candidate) : null;
      const distancePenalty = gpsDistanceKm == null ? 0 : Math.min(0.18, gpsDistanceKm * 0.12);
      return { ...candidate, gpsDistanceKm, adjustedScore: candidate.score - distancePenalty };
    })
    .sort((a, b) => b.adjustedScore - a.adjustedScore);
  const unscored = list
    .filter((candidate) => !hasVisualScore(candidate))
    .sort((a, b) => {
      const fallbackRank = (candidate) =>
        candidate.matchBasis === "generic_fallback" ? 1 : 0;
      return (
        fallbackRank(a) - fallbackRank(b) ||
        (a.distanceKm ?? Number.POSITIVE_INFINITY) -
          (b.distanceKm ?? Number.POSITIVE_INFINITY)
      );
    });
  return [...scored, ...unscored].map((candidate, index) => {
    const visual = hasVisualScore(candidate);
    const margin =
      visual && index === 0 && scored[1] ? candidate.adjustedScore - scored[1].adjustedScore : null;
    return {
      ...candidate,
      score: visual ? candidate.score : null,
      rank: index + 1,
      margin,
      confidence: visual ? confidenceLabel(candidate.score, margin ?? 0, candidate.referenceCount ?? candidate.references?.length ?? 99) : "unscored",
      matchBasis:
        candidate.matchBasis ||
        (visual ? "visual" : "nearby_only"),
      selectable: candidate.selectable !== false,
      requiresManualConfirmation: true,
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
  /spiaggia|beach|baia|bay|lago|lake|panoram|viewpoint|porto|harbou?r|marina/i,
  /veduta|view|aerial|borgo|abbazia|church|chiesa|cathedral|cattedrale|piazza|square|teatro|theatre|museo|museum/i,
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

const DEFAULT_MAX_STOP_DELTA_MS = 7 * 24 * 60 * 60 * 1000;

// Centre for the candidate search, in order of precision:
// 1. the photo's own GPS ("Riconosci il luogo" on a geotagged photo);
// 2. GPS of another photo in the ±15 minute group (no-GPS photo);
// 3. the temporally nearest confirmed trip stop, within a week when
//    dates are known, so stops from another trip do not mislead.
// Always rounded to about 1 km before it leaves the browser.
export function contextSearchCenter(photo, group, stops, options = {}) {
  if (options.includePhotoGps !== false && photo?.gps) {
    const own = roundSearchCenter(photo.gps);
    if (own) return own;
  }
  const groupGps = (group || []).find((item) => item.id !== photo?.id && item.gps)?.gps;
  if (groupGps) return roundSearchCenter(groupGps);
  const photoTime = photo?.dateTaken ? new Date(photo.dateTaken).getTime() : NaN;
  const maxStopDeltaMs = options.maxStopDeltaMs ?? DEFAULT_MAX_STOP_DELTA_MS;
  if (!Number.isFinite(photoTime)) return null;
  const nearbyStop = (stops || [])
    .filter((stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lng))
    .map((stop) => {
      const stopTime = stop.date ? new Date(stop.date).getTime() : NaN;
      const delta =
        Number.isFinite(photoTime) && Number.isFinite(stopTime)
          ? Math.abs(stopTime - photoTime)
          : Number.POSITIVE_INFINITY;
      return { stop, delta };
    })
    .filter(({ delta }) => Number.isFinite(delta) && delta <= maxStopDeltaMs)
    .sort((a, b) => a.delta - b.delta)[0];
  return nearbyStop ? roundSearchCenter(nearbyStop.stop) : null;
}


export const DINO_RADIUS_OPTIONS_KM = [5, 15, 30, 60];

// Area proposed to the user before recognition. It is only a proposal:
// the panel must let the user confirm it or search another city/area in
// any country, then choose a radius. Home is never an input here, and an
// undated photo never inherits an unrelated stop (which could be near
// home) merely because that stop exists.
export function recognitionAreaProposal(photo, group, stops) {
  const linkedIds = new Set(photo?.linkedStopIds || []);
  const linkedStop = (stops || []).find((stop) =>
    linkedIds.has(stop.id) || (stop.photoIds || []).includes(photo?.id)
  );
  const rawPhotoName = String(photo?.placeName || photo?.placeMunicipality || "").trim();
  const photoName = isRealPlaceName(rawPhotoName) ? rawPhotoName : null;
  const photoLocality = isRealPlaceName(photo?.placeLocality) ? photo.placeLocality.trim() : null;
  const photoMunicipality = isRealPlaceName(photo?.placeMunicipality) ? photo.placeMunicipality.trim() : null;
  if (linkedStop) {
    const center = roundSearchCenter(linkedStop);
    const locality = isRealPlaceName(linkedStop.locality) ? linkedStop.locality.trim() : photoLocality || photoName;
    const municipality = isRealPlaceName(linkedStop.municipality) ? linkedStop.municipality.trim() : photoMunicipality || photoName;
    if (center) return { name: isRealPlaceName(linkedStop.name) ? linkedStop.name.trim() : photoName, locality, municipality, center, source: "linked_place" };
    if (isRealPlaceName(linkedStop.name)) return { name: linkedStop.name.trim(), locality, municipality, center: null, source: "linked_place" };
  }
  if (photo?.gps && roundSearchCenter(photo.gps)) {
    return { name: photoName, locality: photoLocality, municipality: photoMunicipality, center: roundSearchCenter(photo.gps), source: "photo_place" };
  }
  const groupPhoto = (group || []).find((item) => item.id !== photo?.id && item.gps);
  const groupGps = groupPhoto?.gps;
  if (groupGps && roundSearchCenter(groupGps)) {
    return {
      name: photoName,
      locality: photoLocality || (isRealPlaceName(groupPhoto.placeLocality) ? groupPhoto.placeLocality.trim() : null),
      municipality: photoMunicipality || (isRealPlaceName(groupPhoto.placeMunicipality) ? groupPhoto.placeMunicipality.trim() : null),
      center: roundSearchCenter(groupGps), source: "trip_context",
    };
  }
  const center = contextSearchCenter(photo, group, stops, { includePhotoGps: false });
  if (center) return { name: photoName, locality: photoLocality, municipality: photoMunicipality, center, source: "trip_context" };
  if (photoName) return { name: photoName, locality: photoLocality || photoName, municipality: photoMunicipality || photoName, center: null, source: "photo_place" };
  return null;
}

export function isRecognitionReady(area, radiusKm) {
  return Boolean(
    roundSearchCenter(area?.center) &&
    DINO_RADIUS_OPTIONS_KM.includes(Number(radiusKm))
  );
}

// Full "where do we search?" resolution for both flows:
// - photo with GPS or trip context: precise centre, small radius;
// - "Non so dove": caller-supplied area (country/region/city, with the
//   centre the caller geocoded) and an optional place-type hint.
// Returns limitation/action codes for the UI instead of pretending a
// country-wide search is as reliable as a GPS-centred one.
export function resolveDinoSearchContext({
  photo,
  group,
  stops,
  area,
  placeType,
  radiusKm,
} = {}) {
  const hint = normalizePlaceTypeHint(placeType);
  let center = null;
  let source = "none";
  let scope = normalizeSearchScope(null, area);

  // An area explicitly chosen by the user always wins over photo GPS or
  // trip context: that choice is how a wrong/generic position is corrected.
  if (area?.center && roundSearchCenter(area.center)) {
    center = roundSearchCenter(area.center);
    source = "area";
    scope = scope || "city";
  } else if (photo?.gps && roundSearchCenter(photo.gps)) {
    center = roundSearchCenter(photo.gps);
    source = "photo_gps";
    scope = scope || "nearby";
  } else {
    const groupGps = (group || []).find((item) => item.id !== photo?.id && item.gps)?.gps;
    if (groupGps && roundSearchCenter(groupGps)) {
      center = roundSearchCenter(groupGps);
      source = "group_gps";
      scope = scope || "trip";
    }
  }
  if (!center && area?.center && roundSearchCenter(area.center)) {
    center = roundSearchCenter(area.center);
    source = "area";
    scope = scope || "city";
  }
  if (!center) {
    const stopCenter = contextSearchCenter(photo, group, stops, {
      includePhotoGps: false,
    });
    if (stopCenter) {
      center = stopCenter;
      source = "trip_stop";
      scope = scope || "trip";
    }
  }
  scope = scope || "city";
  const resolved = resolveDinoRadius(scope, radiusKm);
  const limitations = [...resolved.limitations];
  if (!center) limitations.push("missing_search_centre");
  if (source === "trip_stop" || source === "group_gps") {
    limitations.push("trip_context_approximate");
  }
  if (hint === "beach" || hint === "beach_nature" || hint === "nature") {
    limitations.push("natural_places_may_lack_references");
  }
  return {
    center,
    source,
    scope,
    placeType: hint,
    radiusKm: resolved.radiusKm,
    notableOnly: resolved.notableOnly,
    limitations,
    actions: center
      ? []
      : buildDinoNoResultActions({ scope, radiusKm: resolved.radiusKm, hasCenter: false }),
    requiresManualConfirmation: true,
  };
}
