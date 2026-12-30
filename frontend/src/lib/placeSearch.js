// Place search by name. Privacy: the typed text plus, when available, a
// coarse area (coordinates rounded to ~1 km) from the photo/trip/home is
// sent so nearby results rank first. Exact photo GPS, file names and
// journey data never leave the device.

const validPoint = (point) => {
  const lat = Number(point?.lat);
  const lng = Number(point?.lng ?? point?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, weight: Number(point?.weight) || 1, source: point?.source || "context" };
};
export const coarsePoint = (point, weight = 1, source = "context") => {
  const valid = validPoint({ ...point, weight, source });
  if (!valid) return null;
  return { ...valid, lat: Math.round(valid.lat * 100) / 100, lng: Math.round(valid.lng * 100) / 100 };
};
export function distanceKm(a, b) {
  const from = validPoint(a); const to = validPoint(b);
  if (!from || !to) return Infinity;
  const rad = (x) => x * Math.PI / 180;
  const dLat = rad(to.lat - from.lat); const dLng = rad(to.lng - from.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
const medianPoint = (points, weight, source) => {
  const valid = points.map((point) => validPoint(point)).filter(Boolean);
  if (!valid.length) return null;
  const median = (values) => { const sorted=[...values].sort((a,b)=>a-b); return sorted[Math.floor(sorted.length/2)]; };
  return coarsePoint({ lat: median(valid.map(p=>p.lat)), lng: median(valid.map(p=>p.lng)) }, weight, source);
};
// Context priority: explicit point/photo GPS, stops and GPS photos from
// the same moment/day, the open trip, then home. Home is dropped when the
// trip context is far away, so a holiday abroad is not pulled back to
// Fara in Sabina (and vice versa).
export function derivePlaceSearchBias({ photo = null, photos = [], stops = [], home = null, point = null } = {}) {
  const points = [];
  const add = (candidate) => { if (candidate) points.push(candidate); };
  add(coarsePoint(point, 1.4, "point"));
  add(coarsePoint(photo?.gps, 1.4, "photo"));
  const photoTime = Date.parse(photo?.dateTaken || "");
  const nearPhotos = (photos || []).filter((candidate) => {
    if (!candidate?.gps || candidate.id === photo?.id) return false;
    const time = Date.parse(candidate.dateTaken || "");
    if (Number.isFinite(photoTime) && Number.isFinite(time)) return Math.abs(time - photoTime) <= 12 * 3600 * 1000;
    return candidate.dayKey && photo?.dayKey && candidate.dayKey === photo.dayKey;
  });
  add(medianPoint(nearPhotos.map((candidate) => candidate.gps), 1.25, "nearby-photos"));
  const relevantIds = new Set([photo?.id, ...nearPhotos.map((candidate) => candidate.id)].filter(Boolean));
  const relevantStops = (stops || []).filter((stop) => (stop.photoIds || []).some((id) => relevantIds.has(id)));
  add(medianPoint(relevantStops, 1.25, "nearby-stops"));
  if (!points.length) {
    add(medianPoint((photos || []).map((candidate) => candidate?.gps), 0.9, "trip-photos"));
    add(medianPoint(stops || [], 0.9, "trip-stops"));
  }
  const homePoint = coarsePoint(home, points.length ? 0.55 : 1, "home");
  if (homePoint && (!points.length || points.some((candidate) => distanceKm(candidate, homePoint) <= 300))) add(homePoint);
  return points;
}
const normalizeBias = (options = {}) => {
  const raw = options.biasPoints || options.bias || [];
  return (Array.isArray(raw) ? raw : [raw]).map((point) => coarsePoint(point, point?.weight, point?.source)).filter(Boolean);
};

export function buildPlaceSearchUrl(query, locale = "it", options = {}) {
  // Photon does not accept lang=it (it returns HTTP 400). Italian place
  // names are still returned without a language parameter.
  const params = new URLSearchParams({ q: query.trim(), limit: "10" });
  if (["en", "de", "fr"].includes(locale)) params.set("lang", locale);
  const bias = normalizeBias(options)[0];
  if (bias) {
    params.set("lat", String(bias.lat));
    params.set("lon", String(bias.lng));
    params.set("location_bias_scale", "0.35");
  }
  return `https://photon.komoot.io/api/?${params.toString()}`;
}

export function buildFallbackPlaceSearchUrl(query, locale = "it", options = {}) {
  const params = new URLSearchParams({
    q: query.trim(),
    format: "jsonv2",
    addressdetails: "1",
    limit: "10",
    "accept-language": locale === "it" ? "it" : "en",
  });
  const bias = normalizeBias(options)[0];
  if (bias) {
    // Prefer, do not restrict: bounded=0 keeps far-away explicit searches
    // possible while Roma beats a same-named street in the north.
    const span = bias.source === "home" ? 1.2 : 0.7;
    params.set("viewbox", [bias.lng - span, bias.lat + span, bias.lng + span, bias.lat - span].map((v) => v.toFixed(2)).join(","));
    params.set("bounded", "0");
  }
  return `https://nominatim.openstreetmap.org/search?${params.toString()}`;
}

const clean = (value) => String(value || "").trim();
const uniqueJoin = (values) => [...new Set(values.map(clean).filter(Boolean))].join(", ");
// Disambiguating label without fragments: "Roma · Lazio, Italia", never
// "Roma · Capitale" from stripping the name out of "Roma Capitale".
const cleanDetail = (values, name) => {
  const normalizedName = normalizePlaceText(name);
  const parts = [];
  values.map(clean).filter(Boolean).forEach((part) => {
    const normalized = normalizePlaceText(part);
    if (!normalized || normalized === normalizedName) return;
    if (normalizedName && normalized.startsWith(`${normalizedName} `) && part.split(" ").length <= 3) return;
    if (parts.some((existing) => normalizePlaceText(existing) === normalized)) return;
    parts.push(part);
  });
  return parts.join(", ");
};

export const normalizePlaceText = (value) =>
  clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const LOCALITY_TYPES = new Set([
  "city", "town", "village", "hamlet", "locality", "suburb", "district",
  "municipality", "borough", "quarter", "neighbourhood", "isolated_dwelling",
  "county", "state", "province", "region", "country", "island", "archipelago",
  "administrative",
]);

// Well-known city names differ by language. Searching only the typed form
// made "Roma" unreliable in some sources and "Rome" point first to small
// US towns; search the equivalent forms too and rank them as the same city.
const CITY_ALIAS_GROUPS = [
  ["roma", "rome"],
  ["milano", "milan"],
  ["firenze", "florence"],
  ["venezia", "venice"],
  ["londra", "london"],
  ["parigi", "paris"],
  ["napoli", "naples"],
  ["torino", "turin"],
  ["genova", "genoa"],
  ["vienna", "wien"],
  ["praga", "prague", "praha"],
  ["varsavia", "warsaw", "warszawa"],
  ["lisbona", "lisbon", "lisboa"],
  ["atene", "athens", "athina"],
  ["mosca", "moscow", "moskva"],
  ["pechino", "beijing"],
  ["tokio", "tokyo"],
  ["dubai", "دبي"],
  ["new york", "nuova york", "new york city", "nyc"],
  ["los angeles", "la"],
  ["san francisco", "sf"],
  ["citta del messico", "mexico city", "ciudad de mexico"],
  ["buenos aires"],
  ["rio de janeiro"],
  ["citta del capo", "cape town"],
  ["il cairo", "cairo", "al qahira"],
  ["istanbul", "costantinopoli"],
  ["seul", "seoul"],
  ["bangkok", "krung thep"],
  ["sydney", "sidney"],
];
const CITY_ALIASES = new Map(
  CITY_ALIAS_GROUPS.flatMap((group) => group.map((name) => [name, group]))
);

export function placeSearchQueries(query) {
  const trimmed = clean(query);
  const aliases = CITY_ALIASES.get(normalizePlaceText(trimmed)) || [];
  const variants = [trimmed, ...aliases];
  // Exact house numbers are often missing in OSM. Also search the street
  // in the named city so "Via del Corso 123 Roma" can fall back to Via
  // del Corso in Roma instead of an exact 123 in Bologna.
  const withoutHouseNumber = trimmed
    .replace(/^\d{1,6}[A-Za-z]?\s+/, "")
    .replace(/\s+\d{1,6}[A-Za-z]?(?=\s+\p{L})/u, "");
  if (withoutHouseNumber !== trimmed && withoutHouseNumber.split(" ").length >= 2) variants.push(withoutHouseNumber);
  return [...new Set(variants.filter(Boolean))];
}

function aliasNamesFor(value) {
  return CITY_ALIASES.get(normalizePlaceText(value)) || [];
}
// Precise monument names and their common equivalents. An exact monument
// must beat the city, a same-named street and nearby squares.
const MONUMENT_ALIAS_GROUPS = [
  ["trinita dei monti", "scalinata di trinita dei monti", "scalinata della trinita dei monti", "chiesa della trinita dei monti"],
  ["altare della patria", "vittoriano", "monumento a vittorio emanuele ii", "monumento nazionale a vittorio emanuele ii"],
  ["colosseo", "anfiteatro flavio"],
  ["piazza colonna", "colonna di marco aurelio"],
  ["piazza di spagna", "fontana della barcaccia"],
  ["basilica di san pietro", "san pietro in vaticano", "basilica di san pietro in vaticano"],
];
const MONUMENT_ALIASES = new Map(MONUMENT_ALIAS_GROUPS.flatMap((group) => group.map((name) => [name, group])));
const monumentAliasesFor = (value) => MONUMENT_ALIASES.get(normalizePlaceText(value)) || [];
const STREET_TYPES = new Set([
  "street", "house", "residential", "primary", "secondary", "tertiary",
  "unclassified", "living_street", "pedestrian", "path", "footway", "road",
]);
const STREET_WORDS = new Set([
  "via", "viale", "piazza", "corso", "strada", "largo", "lungomare",
  "vicoletto", "vicolo", "salita", "discesa", "contrada",
  "street", "road", "avenue", "square", "boulevard", "lane", "drive",
  "rue", "calle", "avenida", "plaza", "strasse", "straße", "platz",
  "straat", "laan", "rua", "avenida", "ulica", "prospekt", "caddesi",
  "sokak", "jalan", "dori", "ro",
]);

function kindFromType(type, osmKey, name = "") {
  const value = clean(type).toLowerCase();
  const normalizedName = normalizePlaceText(name);
  if (monumentAliasesFor(normalizedName).length) return "place";
  if (/^(piazza|square|plaza|platz|place|praca|torvet|torg)\b/.test(normalizedName)) return "place";
  if (["square", "pedestrian"].includes(value) && /^(piazza|square|plaza|platz|place)\b/.test(normalizedName)) return "place";
  if (LOCALITY_TYPES.has(value)) return "locality";
  if (STREET_TYPES.has(value) || osmKey === "highway") return "street";
  if (osmKey === "place" || osmKey === "boundary") return "locality";
  return "place";
}

export function rankPlaceResults(results, query, locale = "it", options = {}) {
  const biasPoints = normalizeBias(options);
  results = results.map((result) => {
    const address = normalizePlaceText(result.address) === normalizePlaceText(result.name) ? "" : result.address;
    const detailParts = clean(result.detail).split(",").map(clean).filter((part) => part && normalizePlaceText(part) !== normalizePlaceText(result.name));
    return { ...result, address, detail: [...new Set(detailParts)].join(", ") };
  });
  const q = normalizePlaceText(query);
  const tokens = q.split(" ").filter(Boolean);
  // A number alone is not an address ("Studio 54", "Route 66" as a place
  // name): treat as street only with a street word or house-number shape.
  const streetQuery = tokens.some((token) => STREET_WORDS.has(token)) ||
    /^\d{1,6}\s+\p{L}/u.test(q) || (/\p{L}\s+\d{1,6}$/u.test(q) && tokens.length > 2);
  const score = (result, index) => {
    const name = normalizePlaceText(result.name);
    const detail = normalizePlaceText(result.detail);
    const locality = normalizePlaceText(result.locality);
    let value = -index; // keep source order as a gentle tie-breaker
    const aliases = aliasNamesFor(q);
    const monumentAliases = monumentAliasesFor(q);
    if (monumentAliases.length && monumentAliases.includes(name) && result.kind !== "locality") value += 2200;
    else if (aliases.length && aliases.includes(name)) value += 1000;
    else if (name === q) value += result.kind === "place" ? 1900 : 1000;
    else if (name.startsWith(q)) value += 500;
    else if (q && name.includes(q)) value += 250;
    // Every extra query word found in the context helps, e.g.
    // "Via XXIV Maggio Passo Corese" -> street + Passo Corese detail.
    tokens.forEach((token) => {
      if (name.split(" ").includes(token)) value += 40;
      if (detail.split(" ").includes(token) || locality.split(" ").includes(token)) value += 35;
    });
    // An explicitly typed city/region ("Via del Corso Bologna") must beat
    // geographic bias towards home. Extra tokens found only in context
    // are that explicit signal.
    const contextTokens = tokens.filter((token) => token.length > 2 && !name.split(" ").includes(token) && !STREET_WORDS.has(token) && !aliases.includes(token) && !monumentAliases.join(" ").split(" ").includes(token));
    let explicitContextMatched = false;
    contextTokens.forEach((token) => {
      if (detail.split(" ").includes(token) || locality.split(" ").includes(token)) { value += 700; explicitContextMatched = true; }
    });
    if (contextTokens.length && !explicitContextMatched && name !== q) value -= 520;
    const municipality = normalizePlaceText(result.municipality);
    if (result.kind !== "locality" && CITY_ALIASES.has(municipality)) value += 170;
    const houseNumbers = tokens.filter((token) => /^\d{1,6}[a-z]?$/.test(token));
    if (houseNumbers.length) {
      const addressText = normalizePlaceText(`${result.name} ${result.address || ""}`);
      if (houseNumbers.every((number) => addressText.split(" ").includes(number))) value += 650;
    }
    if (Number.isFinite(result.importance)) {
      value += Math.max(0, Math.min(1, result.importance)) * (result.kind === "locality" ? 420 : result.kind === "place" ? 720 : 180);
    }
    if (biasPoints.length) {
      const nearest = Math.min(...biasPoints.map((point) => distanceKm(point, result) / Math.max(0.35, point.weight)));
      // Strong nearby preference, smoothly fading: from Fara in Sabina
      // Via del Corso in Roma (~45 km) clearly beats Florence/Bologna,
      // while a far explicit city can still win through context tokens.
      const exactSpecific = (monumentAliases.length && monumentAliases.includes(name)) || (name === q && result.kind === "place");
      const distanceScale = exactSpecific ? 0.35 : 1;
      value += distanceScale * 620 * Math.exp(-nearest / 180);
      if (nearest <= 80) value += distanceScale * 180;
      else if (nearest <= 200) value += distanceScale * 70;
    }
    // For an Italian user, Roma/Milano/Firenze in Italia must beat the
    // many same-named towns abroad; likewise the canonical capital for
    // Londra/Parigi. Detail carries the country from both sources.
    if (aliases.length && result.kind === "locality") {
      if (/(^| )italia($| )/.test(detail) || /(^| )italy($| )/.test(detail)) value += locale === "it" ? 450 : 150;
      if (/(regno unito|united kingdom|francia|france|emirati arabi uniti|united arab emirates)/.test(detail)) value += 300;
    }
    if (streetQuery) {
      if (result.kind === "street") value += 300;
      if (result.kind === "locality") value += 40;
    } else {
      // A plain place query ("Passo Corese") must show the town/village
      // itself before streets that merely contain the name.
      if (result.kind === "locality") value += 400;
      else if (result.kind === "place") value += 120;
      else if (result.kind === "street") value -= 200;
    }
    return value;
  };
  return results
    .map((result, index) => ({ result, score: score(result, index) }))
    .sort((a, b) => b.score - a.score)
    .map(({ result }) => result);
}

function dedupeResults(results) {
  const kept = [];
  results.forEach((result) => {
    const name = normalizePlaceText(result.name);
    const aliases = aliasNamesFor(name);
    const duplicate = kept.some((item) => {
      const itemName = normalizePlaceText(item.name);
      const tolerance = aliases.length && item.kind === "locality" && result.kind === "locality" ? 0.25 : 0.03;
      const samePlace =
        Math.abs(item.lat - result.lat) < tolerance && Math.abs(item.lng - result.lng) < tolerance;
      return samePlace && (itemName === name || (aliases.length && aliases.includes(itemName)));
    });
    if (!duplicate) {
      kept.push(result);
      return;
    }
    // Keep the richer context (region + country) when sources duplicate
    // the same city, e.g. Photon "Roma · Italia" vs Nominatim
    // "Roma · Lazio, Italia".
    const existing = kept.find((item) => {
      const tolerance = aliases.length && item.kind === "locality" && result.kind === "locality" ? 0.25 : 0.03;
      return Math.abs(item.lat - result.lat) < tolerance && Math.abs(item.lng - result.lng) < tolerance;
    });
    if (existing) {
      const detailScore = (candidate) => {
        const parts = candidate.detail.split(",").filter(Boolean).length;
        return Math.min(parts, 4) * 30 + (candidate.address ? 60 : 0) - candidate.detail.length / 100;
      };
      if (detailScore(result) > detailScore(existing)) existing.detail = result.detail;
    }
    if (existing && result.kind === "locality") existing.kind = "locality";
    if (existing && Number.isFinite(result.importance)) existing.importance = Math.max(existing.importance || 0, result.importance);
    if (existing && !existing.address && result.address) existing.address = result.address;
    if (existing && !existing.municipality && result.municipality) existing.municipality = result.municipality;
    if (existing && (!existing.locality || existing.locality === existing.name) && result.locality) existing.locality = result.locality;
  });
  return kept;
}

export function parsePlaceResults(payload, query = "", locale = "it", options = {}) {
  const features = payload?.features || [];
  const results = features
    .map((f) => {
      const props = f.properties || {};
      const coords = f.geometry?.coordinates || [];
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
      const street = uniqueJoin([props.street, props.housenumber]).replace(", ", " ");
      const name = clean(props.name) || street || clean(props.city) || clean(props.locality);
      const kind = kindFromType(props.type || props.osm_value, props.osm_key, name);
      const locality = clean(props.district || props.locality || (street ? props.city : name) || props.city || props.county);
      const municipality = clean(props.city || props.county || locality || name);
      const address = kind !== "locality" && street && normalizePlaceText(street) !== normalizePlaceText(name) ? street : "";
      const detail = cleanDetail([
        address,
        props.district,
        props.locality,
        props.city,
        locality !== name ? locality : "",
        municipality !== name ? municipality : "",
        props.county,
        props.state,
        props.country,
      ], name);
      if (!name) return null;
      return { name, detail, locality: locality || name, municipality: municipality || locality || name, lat, lng, kind, address, importance: Number.isFinite(Number(props.importance)) ? Number(props.importance) : undefined };
    })
    .filter(Boolean);
  return rankPlaceResults(dedupeResults(results), query, locale, options);
}

export function parseFallbackPlaceResults(payload, query = "", locale = "it", options = {}) {
  if (!Array.isArray(payload)) return [];
  const results = payload
    .map((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
      const address = item.address || {};
      const street = uniqueJoin([address.road, address.house_number]).replace(", ", " ");
      const kind = kindFromType(item.type, item.class || item.category, item.name || street);
      const locality = clean(
        address.village || address.hamlet || address.suburb || address.town || address.city || address.municipality || address.county
      );
      const municipality = clean(
        address.city || address.town || address.municipality || address.county || locality
      );
      const name = clean(item.name) || street || locality;
      const streetAddress = kind !== "locality" && street && normalizePlaceText(street) !== normalizePlaceText(name) ? street : "";
      const detail = cleanDetail([
        streetAddress,
        address.suburb,
        address.village,
        address.town,
        address.city,
        locality !== name ? locality : "",
        municipality !== name ? municipality : "",
        address.county,
        address.state,
        address.country,
      ], name);
      if (!name) return null;
      return { name, detail, locality: locality || name, municipality: municipality || locality || name, lat, lng, kind, address: streetAddress, importance: Number.isFinite(Number(item.importance)) ? Number(item.importance) : undefined };
    })
    .filter(Boolean);
  return rankPlaceResults(dedupeResults(results), query, locale, options);
}

export async function searchPlaces(query, locale, fetchImpl = fetch, options = {}) {
  if (fetchImpl && typeof fetchImpl === "object") { options = fetchImpl; fetchImpl = options.fetchImpl || fetch; }
  const trimmed = (query || "").trim();
  if (trimmed.length < 2) return [];
  // Ask both public map searches with the typed text (plus equivalent
  // city names, e.g. Roma/Rome) and a coarse geographic bias when the
  // photo/trip/home provides one, then merge and rank by match,
  // importance and distance.
  const queries = placeSearchQueries(trimmed);
  const attempts = await Promise.allSettled(
    queries.flatMap((variant) => [
      fetchImpl(buildPlaceSearchUrl(variant, locale, options)).then(async (response) => {
        if (!response.ok) throw new Error(`Place search failed (${response.status})`);
        return parsePlaceResults(await response.json(), trimmed, locale, options);
      }),
      fetchImpl(buildFallbackPlaceSearchUrl(variant, locale, options)).then(async (response) => {
        if (!response.ok) throw new Error(`Place search failed (${response.status})`);
        return parseFallbackPlaceResults(await response.json(), trimmed, locale, options);
      }),
    ])
  );
  const merged = attempts.flatMap((attempt) =>
    attempt.status === "fulfilled" ? attempt.value : []
  );
  if (!merged.length && attempts.every((attempt) => attempt.status === "rejected")) {
    throw attempts[0].reason;
  }
  return rankPlaceResults(dedupeResults(merged), trimmed, locale, options).slice(0, 10);
}
