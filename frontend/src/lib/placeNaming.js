// Pure place-naming helpers for Vintago.
//
// No network, no storage, no hardcoded place exceptions: every decision below
// is a general rule over the shape of a Nominatim reverse-geocode payload (or
// over a nearby-candidate record). Concrete places appear only in the tests.
//
// Main entry points:
//   normalizePlaceName(name)
//   roundNamingCoordinates(coords) / buildReverseGeocodeUrl(coords, opts)
//   placeLabelFromNominatim(payload, opts) -> { label, locality, municipality,
//                                               specificPlace, kind, confidence, reason }
//   formatPlaceLabelFromNominatim(payload, opts) -> string | null
//   genericNatureLabel(typeOrName, municipality)
//   classifyNearbyCandidate(candidate) / isTrivialCandidate(candidate)
//   rankNearbyCandidates(candidates, opts) -> annotated, best-first array
//   similarityLabel(score, margin, opts) -> { code, label }

const clean = (value) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";

const fold = (value) =>
  clean(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'");

// ---------------------------------------------------------------------------
// Name normalisation
// ---------------------------------------------------------------------------

// Masculine saint names ending in -a (linguistic, not place, exceptions), so
// "S. Luca" expands to "San Luca" rather than "Santa Luca".
const MASCULINE_A_NAMES = new Set([
  "andrea", "luca", "nicola", "mattia", "elia", "isaia", "geremia",
  "battista", "barnaba", "tommaso",
]);

function expandSaintAbbreviation(match, title, name) {
  const foldedTitle = fold(title).replace(/\.$/, "");
  if (foldedTitle === "sta" || foldedTitle === "s.ta") return `Santa ${name}`;
  if (foldedTitle === "sto" || foldedTitle === "s.to") return `Santo ${name}`;
  if (foldedTitle === "ss") return `Santi ${name}`;
  // Bare "S." / "S": choose the article form from the following name.
  const foldedName = fold(name);
  if (/^[aeiou]/.test(foldedName)) return `Sant'${name}`;
  if (/^(s[^aeiou]|z|gn|ps|x|y)/.test(foldedName)) return `Santo ${name}`;
  if (foldedName.endsWith("a") && !MASCULINE_A_NAMES.has(foldedName)) {
    return `Santa ${name}`;
  }
  return `San ${name}`;
}

/**
 * Normalise a single place name for display.
 * - collapses whitespace and fixes apostrophe spacing ("Sant' Angelo")
 * - expands saint abbreviations anywhere in the name:
 *   "S.Angelo" / "S. Angelo" -> "Sant'Angelo",
 *   "Paparo S.Angelo" -> "Paparo Sant'Angelo",
 *   "S. Giovanni" -> "San Giovanni", "S. Maria" -> "Santa Maria",
 *   "S. Stefano" -> "Santo Stefano", "Sta. Lucia" -> "Santa Lucia"
 * - drops a leading administrative prefix ("Frazione X", "Località X")
 * Returns null for empty / non-string input. Case is otherwise preserved.
 */
export function normalizePlaceName(value) {
  let name = clean(value).replace(/[’`]/g, "'");
  if (!name) return null;
  name = name
    .replace(/^(frazione|fraz\.?|localita'|località|loc\.?)\s+/i, "")
    .replace(/\s*'\s*/g, "'")
    .replace(/\bSant\s+(?=[A-ZÀ-Þ])/g, "Sant'")
    .replace(
      /\b(S\.?ta|Sta|S\.?to|Sto|SS|S)\.?\s*([A-ZÀ-Þ][\wÀ-ÿ'-]*)/g,
      (match, title, saint) => {
        // Only expand when an abbreviation dot was present, or the title is
        // a multi-letter abbreviation, so a stray initial is left alone.
        const hasDot = match.includes(".");
        if (!hasDot && fold(title) === "s") return match;
        return expandSaintAbbreviation(match, title, saint);
      }
    )
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[,\s]+|[,\s]+$/g, "");
  return name || null;
}

const sameName = (a, b) => {
  const left = normalizePlaceName(a);
  const right = normalizePlaceName(b);
  return Boolean(left && right && fold(left) === fold(right));
};

// Names that describe a kind of place without identifying one.
const GENERIC_NAMES = new Set([
  "spiaggia", "lido", "mare", "costa", "parco", "giardino", "bosco",
  "foresta", "lago", "fiume", "monte", "collina", "valle", "grotta",
  "cascata", "area naturale", "riserva naturale", "chiesa", "cappella",
  "teatro", "museo", "piazza", "largo", "castello", "torre", "monumento",
  "attrazione", "punto panoramico", "belvedere", "beach", "park", "church",
  "theatre", "theater", "museum", "square", "castle", "forest", "lake",
]);

export function isGenericPlaceName(value) {
  const name = normalizePlaceName(value);
  if (!name) return true;
  const folded = fold(name).replace(/^(la|il|lo|le|gli|l')\s+/, "");
  return GENERIC_NAMES.has(folded);
}

const ROAD_PREFIX =
  /^(via|viale|vicolo|corso|strada|lungomare|lungotevere|salita|discesa|traversa|contrada|via\s|sp\d|ss\d|sr\d)\b/i;
const SQUARE_PREFIX = /^(piazza|largo|piazzale|p\.zza)\b/i;

const isRoadName = (value) => {
  const name = normalizePlaceName(value);
  return Boolean(name && ROAD_PREFIX.test(name) && !SQUARE_PREFIX.test(name));
};

// ---------------------------------------------------------------------------
// Coordinates for naming queries (~1 m: 5 decimal places)
// ---------------------------------------------------------------------------

function readCoordinates(coords) {
  if (!coords) return null;
  const rawLat = Array.isArray(coords)
    ? coords[0]
    : coords.lat ?? coords.latitude;
  const rawLng = Array.isArray(coords)
    ? coords[1]
    : coords.lng ?? coords.lon ?? coords.longitude;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

const round5 = (value) => {
  const rounded = Math.round(value * 1e5) / 1e5;
  return rounded === 0 ? 0 : rounded; // avoid -0
};

/**
 * Round coordinates to 5 decimal places (~1 m) for place-naming queries:
 * precise enough to land on the right side of a locality boundary, without
 * sending the photo's full-precision GPS. Returns { lat, lng } or null.
 */
export function roundNamingCoordinates(coords) {
  const parsed = readCoordinates(coords);
  if (!parsed) return null;
  return { lat: round5(parsed.lat), lng: round5(parsed.lng) };
}

export function formatNamingCoordinates(coords) {
  const rounded = roundNamingCoordinates(coords);
  if (!rounded) return null;
  return `${rounded.lat.toFixed(5)}, ${rounded.lng.toFixed(5)}`;
}

/**
 * Build a Nominatim reverse-geocode URL carrying only the 5-decimal
 * coordinates. Pure string building; the caller performs the fetch.
 */
export function buildReverseGeocodeUrl(coords, options = {}) {
  const rounded = roundNamingCoordinates(coords);
  if (!rounded) return null;
  const endpoint =
    options.endpoint || "https://nominatim.openstreetmap.org/reverse";
  const params = new URLSearchParams({
    lat: rounded.lat.toFixed(5),
    lon: rounded.lng.toFixed(5),
    format: "jsonv2",
    addressdetails: "1",
    namedetails: "1",
    zoom: String(options.zoom ?? 18),
    layer: options.layer || "address,poi,natural,manmade",
    extratags: "1",
    "accept-language": options.language || "it",
  });
  return `${endpoint}?${params.toString()}`;
}

// ---------------------------------------------------------------------------
// Label from a Nominatim payload
// ---------------------------------------------------------------------------

// Italian regions + country, only used to trim display_name tails.
const DISPLAY_TAIL = new Set([
  "italia", "italy", "piemonte", "valle d'aosta", "lombardia", "trentino-alto adige",
  "veneto", "friuli-venezia giulia", "liguria", "emilia-romagna", "toscana",
  "umbria", "marche", "lazio", "abruzzo", "molise", "campania", "puglia",
  "basilicata", "calabria", "sicilia", "sardegna",
]);

const SPECIFIC_ADDRESS_FIELDS = [
  "square", "historic", "tourism", "amenity", "leisure", "natural",
  "building", "man_made", "railway", "pedestrian",
];
const SPECIFIC_CLASSES = new Set([
  "tourism", "historic", "leisure", "natural", "amenity", "building",
  "man_made", "railway", "aeroway", "waterway",
]);
const MEANINGFUL_AMENITY_TYPES = new Set([
  "theatre", "place_of_worship", "library", "townhall", "courthouse",
  "marketplace", "arts_centre", "concert_hall", "planetarium",
]);
const MEANINGFUL_BUILDING_TYPES = new Set([
  "church", "cathedral", "chapel", "abbey", "monastery", "basilica",
  "mosque", "synagogue", "temple", "theatre", "museum", "castle",
  "train_station", "stadium", "university", "public", "civic",
]);
const MEANINGFUL_LEISURE_TYPES = new Set([
  "park", "garden", "nature_reserve", "common", "stadium", "marina",
  "beach_resort", "water_park", "zoo",
]);
const MEANINGFUL_TOURISM_TYPES = new Set([
  "attraction", "museum", "gallery", "viewpoint", "artwork", "theme_park",
  "zoo", "aquarium", "castle", "ruins", "monument", "memorial",
]);

const NATURE_TYPES = new Set([
  "beach", "wood", "forest", "water", "lake", "peak", "cliff", "cave_entrance",
  "waterfall", "spring", "bay", "cape", "island", "nature_reserve", "park",
  "garden", "common", "heath", "scrub", "wetland", "glacier", "volcano",
]);
const GENERIC_NATURE_LABELS = {
  beach: "Spiaggia", wood: "Bosco", forest: "Bosco", park: "Parco",
  garden: "Giardino", nature_reserve: "Area naturale", lake: "Lago",
  water: "Lago", peak: "Monte", waterfall: "Cascata", cave_entrance: "Grotta",
  bay: "Baia", island: "Isola",
};
export function genericNatureLabel(typeOrName, municipality) {
  const comune = normalizePlaceName(municipality);
  if (!comune) return null;
  const key = fold(typeOrName).replace(/\s+/g, "_");
  const noun = GENERIC_NATURE_LABELS[key] ||
    (isGenericPlaceName(typeOrName)
      ? normalizePlaceName(typeOrName).replace(/^\w/, (c) => c.toUpperCase())
      : null) || "Area naturale";
  return `${noun} di ${comune}`;
}

function municipalityOf(address) {
  return normalizePlaceName(
    address.municipality || address.city || address.town || null
  );
}

function payloadDistanceMeters(payload, options = {}) {
  if (Number.isFinite(Number(options.distanceMeters))) {
    return Math.max(0, Number(options.distanceMeters));
  }
  const origin = readCoordinates(options.coordinates || options.center);
  const object = readCoordinates({ lat: payload?.lat, lng: payload?.lon });
  if (!origin || !object) return null;
  const rad = Math.PI / 180;
  const dLat = (object.lat - origin.lat) * rad;
  const dLng = (object.lng - origin.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(origin.lat * rad) * Math.cos(object.lat * rad) *
      Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function preciseCandidateIsMeaningful(candidate, payload) {
  const field = candidate.field;
  const type = fold(
    field === payload.class || field === "name" ? payload.type : candidate.type || payload.type
  );
  if (SQUARE_PREFIX.test(candidate.name)) return true;
  if (field === "square" || field === "historic" || field === "natural") return true;
  if (field === "tourism") return MEANINGFUL_TOURISM_TYPES.has(type) || classifyNearbyCandidate({ name: candidate.name, tags: { tourism: type } }) != null;
  if (field === "amenity") return MEANINGFUL_AMENITY_TYPES.has(type) || classifyNearbyCandidate({ name: candidate.name, tags: { amenity: type } }) != null;
  if (field === "building") return MEANINGFUL_BUILDING_TYPES.has(type) || classifyNearbyCandidate({ name: candidate.name, tags: { building: type } }) != null;
  if (field === "leisure") return MEANINGFUL_LEISURE_TYPES.has(type) || classifyNearbyCandidate({ name: candidate.name, tags: { leisure: type } }) != null;
  if (field === "man_made") return ["tower", "lighthouse", "bridge", "observatory", "windmill", "watermill", "obelisk"].includes(type);
  if (field === "railway") return ["station", "halt"].includes(type);
  if (field === "pedestrian") return SQUARE_PREFIX.test(candidate.name);
  if (field === "name" || SPECIFIC_CLASSES.has(field)) {
    return preciseCandidateIsMeaningful({ ...candidate, field: payload.class || field }, payload);
  }
  return classifyNearbyCandidate({ name: candidate.name, tags: { [field]: type } }) != null;
}

function specificPlaceOf(payload, address, options = {}) {
  const candidates = [];
  for (const field of SPECIFIC_ADDRESS_FIELDS) {
    if (address[field]) candidates.push({ name: address[field], field, type: payload.type });
  }
  const payloadName = payload.name || payload.namedetails?.name;
  if (
    payloadName &&
    (SPECIFIC_CLASSES.has(payload.class) ||
      payload.type === "square" ||
      SQUARE_PREFIX.test(clean(payloadName)))
  ) {
    candidates.unshift({ name: payloadName, field: payload.class || "name", type: payload.type });
  }
  const distanceMeters = payloadDistanceMeters(payload, options);
  for (const candidate of candidates) {
    const name = normalizePlaceName(candidate.name);
    if (!name || isGenericPlaceName(name) || isRoadName(name)) continue;
    if (/^(yes|residential|commercial|industrial|retail|public)$/i.test(name)) continue;
    const normalized = { ...candidate, name };
    if (!preciseCandidateIsMeaningful(normalized, payload)) continue;
    // A reverse result is the closest suitable OSM object, not proof
    // the photo was taken there. Only let a POI/monument replace the
    // city when the returned object is genuinely near the GPS point;
    // large green/natural areas get a wider, still bounded radius.
    const wideArea = ["natural", "leisure"].includes(candidate.field) ||
      ["park", "garden", "nature_reserve", "common"].includes(fold(payload.type));
    const maxDistance = options.maxPreciseDistanceMeters ?? (wideArea ? 450 : 220);
    if (distanceMeters != null && distanceMeters > maxDistance) continue;
    return {
      name,
      field: candidate.field,
      kind: SQUARE_PREFIX.test(name) ? "square" : candidate.field,
      distanceMeters: distanceMeters == null ? null : Math.round(distanceMeters),
      confidence: distanceMeters == null ? "medium" : distanceMeters <= 100 ? "high" : "medium",
    };
  }
  return null;
}

function roadPlaceOf(payload, address, comune, options = {}) {
  // Street-level naming is for an urban address (a city component),
  // not every road in a small comune where the frazione/comune is the
  // recognisable place. The returned road must also be near the GPS.
  if (!address.city || !comune) return null;
  const raw = address.road || (payload.class === "highway" ? payload.name : null);
  const name = normalizePlaceName(raw);
  if (!name || isGenericPlaceName(name)) return null;
  if (!isRoadName(name) && !SQUARE_PREFIX.test(name)) return null;
  const distanceMeters = payloadDistanceMeters(payload, options);
  const maxDistance = options.maxRoadDistanceMeters ?? 140;
  if (distanceMeters != null && distanceMeters > maxDistance) return null;
  return {
    name,
    kind: SQUARE_PREFIX.test(name) ? "square" : "road",
    distanceMeters: distanceMeters == null ? null : Math.round(distanceMeters),
    confidence: distanceMeters == null ? "medium" : distanceMeters <= 75 ? "high" : "medium",
  };
}

function quarterPlaceOf(address, comune) {
  if (!address.city || !comune) return null;
  const name = normalizePlaceName(
    address.quarter || address.neighbourhood || address.suburb || address.city_district
  );
  if (!name || sameName(name, comune) || isGenericPlaceName(name)) return null;
  return { name, kind: "quarter", distanceMeters: null, confidence: "medium" };
}

function isGenericNaturePayload(payload, address) {
  const type = fold(payload.type || "");
  const name = payload.name || address.natural || address.leisure || "";
  const natureTyped =
    payload.class === "natural" ||
    NATURE_TYPES.has(type) ||
    (payload.class === "leisure" && NATURE_TYPES.has(type));
  if (!natureTyped) return null;
  if (name && !isGenericPlaceName(name)) return null; // named: handled as specific
  return type || fold(name).replace(/\s+/g, "_") || "nature_reserve";
}

/**
 * Decide whether a hamlet/village component is *clearly* the locality of the
 * point, rather than merely the nearest small locality Nominatim attached to
 * an address inside the capoluogo. Clear when any of these holds:
 *  - the payload itself resolved to that locality (addresstype / class=place
 *    and the payload name matches it);
 *  - display_name starts with it (reverse geocode resolved to the locality);
 *  - caller evidence says so: options.localityEvidence = { name,
 *    insideBoundary } or { name, distanceMeters, isNearest?, marginMeters? }
 *    with distance within options.maxLocalityDistanceMeters (default 750);
 *  - it is the inhabited-locality component distinct from the comune, with
 *    no capoluogo component (village/town equal to an independently attested
 *    comune) competing with it. Nested components combine, smallest first.
 * When a capoluogo component is present alongside a hamlet and none of the
 * above holds, the hamlet is *not* trusted: the comune wins.
 */
function clearLocality(payload, address, comune, options) {
  // Inhabited-locality components, smallest first. A component equal to the
  // comune is the capoluogo itself, not a frazione; a village/town distinct
  // from the comune is a frazione containing any smaller hamlet/locality, so
  // the two combine ("<sub-locality> <frazione>, <Comune>").
  const components = [];
  for (const raw of [address.locality, address.hamlet, address.village, address.town]) {
    const name = normalizePlaceName(raw);
    if (!name || sameName(name, comune)) continue;
    if (components.some((seen) => sameName(seen, name))) continue;
    components.push(name);
  }
  if (
    !components.length &&
    address.suburb &&
    (payload.addresstype === "suburb" || payload.type === "suburb") &&
    sameName(payload.name, address.suburb) &&
    !sameName(address.suburb, comune)
  ) {
    components.push(normalizePlaceName(address.suburb));
  }
  if (!components.length) return null;
  const locality = components.slice(0, 2).join(" ");
  const matchesLocality = (value) =>
    sameName(value, locality) || components.some((part) => sameName(value, part));

  const payloadName = payload.name || payload.namedetails?.name;
  if (
    payloadName &&
    matchesLocality(payloadName) &&
    (["hamlet", "village", "suburb", "locality"].includes(payload.addresstype) ||
      payload.class === "place")
  ) {
    return { name: locality, reason: "payload_is_locality" };
  }

  const firstDisplay = clean(payload.display_name).split(",")[0];
  if (firstDisplay && matchesLocality(firstDisplay)) {
    return { name: locality, reason: "display_name_locality" };
  }

  const evidence = options.localityEvidence;
  if (evidence && matchesLocality(evidence.name)) {
    if (evidence.insideBoundary === true) {
      return { name: locality, reason: "inside_locality_boundary" };
    }
    const maxDistance = options.maxLocalityDistanceMeters ?? 750;
    const distance = Number(evidence.distanceMeters);
    if (
      Number.isFinite(distance) &&
      distance <= maxDistance &&
      evidence.isNearest !== false &&
      (evidence.marginMeters == null || Number(evidence.marginMeters) >= 0)
    ) {
      return { name: locality, reason: "near_locality_centre" };
    }
  }

  // A capoluogo component (village/town/city equal to the comune) alongside
  // a hamlet means the point may simply be in the capoluogo with the nearest
  // hamlet attached: not clear enough without the evidence above. Without
  // it, the locality component(s) are the inhabited place containing the
  // point, distinct from the comune.
  // Only counts when the comune is attested independently (municipality or
  // city): a lone town/village component is just how the comune itself is
  // expressed, not evidence the point is in the capoluogo.
  const comuneAttestedIndependently = Boolean(address.municipality || address.city);
  const hasCapoluogoComponent =
    comuneAttestedIndependently &&
    [address.town, address.village].some(
      (value) => value && comune && sameName(value, comune)
    );
  if (!hasCapoluogoComponent) {
    return { name: locality, reason: "only_locality_component" };
  }
  return null;
}

function labelResult({ label, locality = null, municipality = null,
  specificPlace = null, preciseName = null, preciseKind = null,
  distanceMeters = null, kind, confidence, reason }) {
  return {
    label, locality, municipality, specificPlace,
    preciseName: preciseName || specificPlace || locality || null,
    preciseKind: preciseKind || kind,
    distanceMeters, kind, confidence, reason,
  };
}

const joinLabel = (head, comune) =>
  head && comune && !sameName(head, comune) ? `${head}, ${comune}` : head || comune;

/**
 * Derive a GPS stop label ("Località, Comune") from a Nominatim payload.
 *
 * Priority, by general rule:
 *  1. generic beach/nature -> "Spiaggia di <Comune>" (comune, not hamlet);
 *  2. a nearby meaningful POI/monument/square -> "<Luogo>, <contesto>",
 *     with distance checked against options.coordinates when supplied;
 *  3. a clearly-attested frazione/locality -> "<Frazione>, <Comune>";
 *  4. an urban road, then quarter/neighbourhood, before the city;
 *  5. the comune/city alone only as fallback;
 *  5. display_name fallback when addressdetails are missing.
 *
 * Options: { localityEvidence, maxLocalityDistanceMeters, includeQuarter }.
 * Returns { label, locality, municipality, specificPlace, kind, confidence,
 * reason }; label is null when nothing usable is present.
 */
export function placeLabelFromNominatim(payload, options = {}) {
  if (!payload || typeof payload !== "object") {
    return labelResult({ label: null, kind: "unknown", confidence: "low", reason: "empty_payload" });
  }
  const address =
    payload.address && typeof payload.address === "object" ? payload.address : {};
  const comune =
    municipalityOf(address) ||
    normalizePlaceName(address.village) ||
    null;

  const locality = clearLocality(payload, address, comune, options);
  const specific = specificPlaceOf(payload, address, options);

  // 1. Generic beach / nature: anchor to the comune.
  const genericNature = isGenericNaturePayload(payload, address);
  if (genericNature && comune && !specific) {
    return labelResult({
      label: genericNatureLabel(genericNature, comune),
      locality: locality?.name || null,
      municipality: comune,
      preciseName: genericNatureLabel(genericNature, comune),
      preciseKind: "generic_nature",
      kind: "generic_nature",
      confidence: "medium",
      reason: "generic_nature_uses_municipality",
    });
  }

  // 2. A nearby, meaningful POI/monument/square is the precise place
  // everywhere, before the city. A genuine frazione remains the
  // locality context ("Abbazia..., Farfa"), while the stop title can
  // use preciseName. Distance/confidence were checked above, so a far
  // nearest POI cannot hijack the label.
  if (specific) {
    const context = locality?.name || comune;
    return labelResult({
      label: joinLabel(specific.name, context),
      locality: locality?.name || null,
      municipality: comune,
      specificPlace: specific.name,
      preciseName: specific.name,
      preciseKind: specific.kind,
      distanceMeters: specific.distanceMeters,
      kind: "specific_place",
      confidence: specific.confidence,
      reason: "precise_place_before_city",
    });
  }

  // 3. Clearly-attested frazione/locality.
  if (locality) {
    return labelResult({
      label: joinLabel(locality.name, comune),
      locality: locality.name,
      municipality: comune,
      preciseName: locality.name,
      preciseKind: "locality",
      kind: "locality",
      confidence: "high",
      reason: locality.reason,
    });
  }

  // 4. Urban street, then quarter/neighbourhood, before the city.
  const road = roadPlaceOf(payload, address, comune, options);
  if (road) {
    return labelResult({
      label: joinLabel(road.name, comune),
      municipality: comune,
      specificPlace: road.name,
      preciseName: road.name,
      preciseKind: road.kind,
      distanceMeters: road.distanceMeters,
      kind: road.kind,
      confidence: road.confidence,
      reason: "precise_road_before_city",
    });
  }
  const quarter = quarterPlaceOf(address, comune);
  if (quarter && options.includeQuarter !== false) {
    return labelResult({
      label: joinLabel(quarter.name, comune),
      locality: quarter.name,
      municipality: comune,
      preciseName: quarter.name,
      preciseKind: "quarter",
      kind: "quarter",
      confidence: quarter.confidence,
      reason: "quarter_before_city",
    });
  }

  // 5. Comune/city alone is only the fallback.
  if (comune) {
    return labelResult({
      label: comune,
      municipality: comune,
      preciseName: comune,
      preciseKind: "municipality",
      kind: "municipality",
      confidence: "medium",
      reason: "municipality_fallback",
    });
  }

  // 6. display_name fallback: drop roads, postcodes, region/country tails and
  // any intermediate quarter components; keep head + comune.
  const parts = clean(payload.display_name)
    .split(",")
    .map((part) => normalizePlaceName(part))
    .filter(Boolean)
    .filter((part) => !/^\d{4,5}$/.test(part))
    .filter((part) => !DISPLAY_TAIL.has(fold(part)));
  if (!parts.length) {
    return labelResult({ label: null, kind: "unknown", confidence: "low", reason: "no_usable_name" });
  }
  const fallbackComune = parts[parts.length - 1];
  const head = parts[0];
  if (parts.length === 1 || sameName(head, fallbackComune)) {
    return labelResult({
      label: fallbackComune,
      municipality: fallbackComune,
      kind: "municipality",
      confidence: "low",
      reason: "display_name_only",
    });
  }
  if (isRoadName(head) || isGenericPlaceName(head)) {
    // A road-first display name does not attest the next component as the
    // frazione; stay with the comune.
    return labelResult({
      label: fallbackComune,
      municipality: fallbackComune,
      kind: "municipality",
      confidence: "low",
      reason: "display_name_road_first",
    });
  }
  const kind = SQUARE_PREFIX.test(head) ? "specific_place" : "locality";
  return labelResult({
    label: joinLabel(head, fallbackComune),
    locality: kind === "locality" ? head : null,
    municipality: fallbackComune,
    specificPlace: kind === "specific_place" ? head : null,
    kind,
    confidence: "medium",
    reason: "display_name_head_and_municipality",
  });
}

export function formatPlaceLabelFromNominatim(payload, options = {}) {
  return placeLabelFromNominatim(payload, options).label;
}

// ---------------------------------------------------------------------------
// Nearby candidates (historic / natural / beach / theatre / museum / church /
// piazza), with trivial-place filtering and distance/type/reference ranking
// ---------------------------------------------------------------------------

const TRIVIAL_TAG_VALUES = new Set([
  "parking", "parking_space", "parking_entrance", "toilets", "bench",
  "waste_basket", "waste_disposal", "recycling", "bus_stop", "bus_station",
  "taxi", "fuel", "charging_station", "atm", "bank", "post_box",
  "vending_machine", "drinking_water", "fountain", "bicycle_parking",
  "motorcycle_parking", "shelter", "telephone", "post_office", "pharmacy",
  "hospital", "clinic", "doctors", "dentist", "school", "kindergarten",
  "university", "college", "office", "supermarket", "convenience", "bakery",
  "butcher", "clothes", "shoes", "hairdresser", "beauty", "car_repair",
  "car_wash", "restaurant", "cafe", "bar", "pub", "fast_food", "ice_cream",
  "hotel", "hostel", "guest_house", "apartment", "residential", "house",
  "apartments", "commercial", "industrial", "retail", "warehouse", "garage",
  "playground", "pitch", "sports_centre", "stadium", "swimming_pool",
  "police", "fire_station", "townhall", "courthouse", "library",
  "information", "guidepost", "map", "advertising", "street_lamp",
  "traffic_signals", "crossing", "stop", "residential_street",
]);
const TRIVIAL_KEYS = new Set(["shop", "office", "healthcare", "craft"]);

const CATEGORY_WEIGHTS = {
  historic: 30,
  museum: 28,
  theatre: 28,
  church: 26,
  piazza: 24,
  beach: 22,
  natural: 20,
};

const NAME_CATEGORY_PATTERNS = [
  ["theatre", /\b(teatro|theatre|theater|auditorium|anfiteatro)\b/],
  ["museum", /\b(museo|museum|pinacoteca|galleria)\b/],
  ["church", /\b(chiesa|abbazia|duomo|cattedrale|basilica|santuario|cappella|convento|monastero|church|cathedral|abbey)\b/],
  ["piazza", /^(piazza|largo|piazzale)\b/],
  ["beach", /\b(spiaggia|lido|beach)\b/],
  ["historic", /\b(castello|rocca|fortezza|forte|palazzo|villa|torre|mura|ruderi|rovine|necropoli|tempio|arco|ponte|castle|palace|tower|ruins)\b/],
  ["natural", /\b(parco|giardino|bosco|foresta|lago|cascata|grotta|monte|riserva|belvedere|park|garden|forest|lake|waterfall|cave)\b/],
];

function candidateTags(candidate) {
  const tags = { ...(candidate?.tags || {}) };
  // Accept flat records too: { class, type, category, kind, historic, ... }.
  for (const key of ["historic", "tourism", "amenity", "leisure", "natural",
    "building", "place", "shop", "office"]) {
    if (candidate?.[key] != null && tags[key] == null) tags[key] = candidate[key];
  }
  if (candidate?.class && candidate?.type && tags[candidate.class] == null) {
    tags[candidate.class] = candidate.type;
  }
  return tags;
}

function candidateName(candidate) {
  return normalizePlaceName(
    candidate?.name || candidate?.tags?.name || candidate?.title || null
  );
}

/**
 * Classify a nearby candidate into one of: historic, museum, theatre, church,
 * piazza, beach, natural — or null when it is none of those (including
 * trivial everyday places). Tag evidence wins over name keywords.
 */
export function classifyNearbyCandidate(candidate) {
  if (!candidate || typeof candidate !== "object") return null;
  const tags = candidateTags(candidate);
  const declared = fold(candidate.category || candidate.kind || "");
  if (CATEGORY_WEIGHTS[declared] != null) return declared;

  if (tags.tourism === "museum" || tags.tourism === "gallery") return "museum";
  if (tags.amenity === "theatre" || tags.building === "theatre") return "theatre";
  if (
    tags.amenity === "place_of_worship" ||
    ["church", "cathedral", "chapel", "abbey", "monastery", "basilica"].includes(tags.building) ||
    tags.historic === "church"
  ) {
    return "church";
  }
  if (tags.place === "square" || tags.type === "square") return "piazza";
  if (tags.natural === "beach" || tags.leisure === "beach_resort") return "beach";
  if (tags.historic && tags.historic !== "no") return "historic";
  if (
    (tags.natural && NATURE_TYPES.has(fold(tags.natural))) ||
    ["park", "garden", "nature_reserve", "common"].includes(tags.leisure) ||
    tags.tourism === "viewpoint"
  ) {
    return "natural";
  }
  if (tags.tourism === "attraction" || tags.tourism === "artwork") return "historic";

  const name = candidateName(candidate);
  if (!name) return null;
  const foldedName = fold(name);
  for (const [category, pattern] of NAME_CATEGORY_PATTERNS) {
    if (pattern.test(foldedName)) return category;
  }
  return null;
}

/** True for everyday/trivial places that should never be proposed as a stop. */
export function isTrivialCandidate(candidate) {
  if (!candidate || typeof candidate !== "object") return true;
  const name = candidateName(candidate);
  if (!name || isGenericPlaceName(name) || isRoadName(name)) return true;
  const tags = candidateTags(candidate);
  for (const [key, value] of Object.entries(tags)) {
    if (TRIVIAL_KEYS.has(key)) return true;
    if (typeof value === "string" && TRIVIAL_TAG_VALUES.has(fold(value))) {
      // A church/theatre/museum tag elsewhere still wins over e.g. building=yes
      // style noise, but an explicitly trivial amenity/shop does not.
      if (["amenity", "leisure", "tourism", "building", "shop"].includes(key)) {
        return true;
      }
    }
  }
  return classifyNearbyCandidate(candidate) == null;
}

function haversineMeters(a, b) {
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function candidateDistanceMeters(candidate, center) {
  const direct =
    candidate.distanceMeters ??
    (candidate.distanceKm != null ? Number(candidate.distanceKm) * 1000 : null) ??
    (candidate.distance != null ? Number(candidate.distance) : null);
  if (direct != null && Number.isFinite(Number(direct))) return Number(direct);
  const coords = readCoordinates(
    candidate.coords || candidate.coordinates || candidate
  );
  const origin = readCoordinates(center);
  if (coords && origin) return haversineMeters(origin, coords);
  return null;
}

function candidateReferenceCount(candidate) {
  if (Array.isArray(candidate.references)) return candidate.references.length;
  const count = Number(candidate.referenceCount ?? candidate.referencesCount);
  return Number.isFinite(count) ? Math.max(0, count) : 0;
}

/**
 * Filter and rank nearby candidates, best first. Trivial places, unnamed or
 * generic names, unsupported categories and (when distance is known)
 * candidates beyond options.maxDistanceMeters (default 5000) are dropped.
 * Score = category weight + reference evidence (up to 4 references, plus a
 * small sitelinks/wikidata bonus) - distance penalty (1 point per 50 m,
 * capped), so type/references break ties nearby while distance dominates
 * over kilometres. Input records are not mutated; each result is a copy
 * annotated with { name, category, distanceMeters, referenceCount,
 * rankScore, rank }.
 * Options: { center, limit, maxDistanceMeters, minReferences, categories }.
 */
export function rankNearbyCandidates(candidates, options = {}) {
  const maxDistance = options.maxDistanceMeters ?? 5000;
  const minReferences = options.minReferences ?? 0;
  const allowed = options.categories ? new Set(options.categories) : null;

  const ranked = (Array.isArray(candidates) ? candidates : [])
    .map((candidate) => {
      if (!candidate || typeof candidate !== "object") return null;
      if (isTrivialCandidate(candidate)) return null;
      const category = classifyNearbyCandidate(candidate);
      if (!category || (allowed && !allowed.has(category))) return null;
      const distanceMeters = candidateDistanceMeters(candidate, options.center);
      if (distanceMeters != null && distanceMeters > maxDistance) return null;
      const referenceCount = candidateReferenceCount(candidate);
      if (referenceCount < minReferences) return null;

      const sitelinks = Number(candidate.sitelinks) || 0;
      const evidenceBonus =
        Math.min(referenceCount, 4) * 6 +
        Math.min(Math.max(sitelinks, 0), 20) * 0.5 +
        (candidate.wikidata || candidate.wikipedia || candidate.tags?.wikidata ||
        candidate.tags?.wikipedia
          ? 4
          : 0);
      const distancePenalty =
        distanceMeters == null ? 15 : Math.min(60, distanceMeters / 50);
      const rankScore =
        CATEGORY_WEIGHTS[category] + evidenceBonus - distancePenalty;

      return {
        ...candidate,
        name: candidateName(candidate),
        category,
        distanceMeters:
          distanceMeters == null ? null : Math.round(distanceMeters),
        referenceCount,
        rankScore: Math.round(rankScore * 100) / 100,
      };
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        b.rankScore - a.rankScore ||
        (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity) ||
        a.name.localeCompare(b.name)
    );

  const limited =
    options.limit != null ? ranked.slice(0, Math.max(0, options.limit)) : ranked;
  return limited.map((candidate, index) => ({ ...candidate, rank: index + 1 }));
}

// ---------------------------------------------------------------------------
// Similarity label (prudent)
// ---------------------------------------------------------------------------

/**
 * Prudent wording for a visual-similarity result. A high score alone is not
 * enough: the margin over the runner-up must also be clear, and a single
 * reference image caps the label below "Molto simile".
 * similarityLabel(0.74, 0.57, { referenceCount: 3 })
 *   -> { code: "very_similar", label: "Molto simile" }
 * Codes: very_similar | similar | possible | uncertain | weak.
 */
export function similarityLabel(score, margin = 0, options = {}) {
  const value = Number(score);
  const gap = Number(margin) || 0;
  const references = options.referenceCount;
  if (!Number.isFinite(value)) {
    return { code: "uncertain", label: "Incerto, da verificare" };
  }
  if (value >= 0.6 && gap >= 0.15 && references !== 1) {
    return { code: "very_similar", label: "Molto simile" };
  }
  if (value >= 0.45 && gap >= 0.08) {
    return { code: "similar", label: "Simile" };
  }
  if (value >= 0.32 && gap >= 0.05) {
    return { code: "possible", label: "Possibile, da verificare" };
  }
  if (value >= 0.45) {
    // Looks alike but the runner-up is too close to call it.
    return { code: "possible", label: "Possibile, da verificare" };
  }
  if (value >= 0.2) {
    return { code: "uncertain", label: "Incerto, da verificare" };
  }
  return { code: "weak", label: "Poco simile" };
}
