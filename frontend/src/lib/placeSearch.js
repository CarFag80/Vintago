// Place search by name. Privacy: only the text typed by the user is sent —
// never photo positions, file names or journey data.

export function buildPlaceSearchUrl(query, locale = "it") {
  // Photon does not accept lang=it (it returns HTTP 400). Italian place
  // names are still returned without a language parameter.
  const params = new URLSearchParams({ q: query.trim(), limit: "10" });
  if (["en", "de", "fr"].includes(locale)) params.set("lang", locale);
  return `https://photon.komoot.io/api/?${params.toString()}`;
}

export function buildFallbackPlaceSearchUrl(query, locale = "it") {
  const params = new URLSearchParams({
    q: query.trim(),
    format: "jsonv2",
    addressdetails: "1",
    limit: "10",
    "accept-language": locale === "it" ? "it" : "en",
  });
  return `https://nominatim.openstreetmap.org/search?${params.toString()}`;
}

const clean = (value) => String(value || "").trim();
const uniqueJoin = (values) => [...new Set(values.map(clean).filter(Boolean))].join(", ");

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
];
const CITY_ALIASES = new Map(
  CITY_ALIAS_GROUPS.flatMap((group) => group.map((name) => [name, group]))
);

export function placeSearchQueries(query) {
  const trimmed = clean(query);
  const aliases = CITY_ALIASES.get(normalizePlaceText(trimmed)) || [];
  return [...new Set([trimmed, ...aliases].filter(Boolean))];
}

function aliasNamesFor(value) {
  return CITY_ALIASES.get(normalizePlaceText(value)) || [];
}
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

function kindFromType(type, osmKey) {
  const value = clean(type).toLowerCase();
  if (LOCALITY_TYPES.has(value)) return "locality";
  if (STREET_TYPES.has(value) || osmKey === "highway") return "street";
  if (osmKey === "place" || osmKey === "boundary") return "locality";
  return "place";
}

export function rankPlaceResults(results, query, locale = "it") {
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
    if (aliases.length && aliases.includes(name)) value += 1000;
    else if (name === q) value += 1000;
    else if (name.startsWith(q)) value += 500;
    else if (q && name.includes(q)) value += 250;
    // Every extra query word found in the context helps, e.g.
    // "Via XXIV Maggio Passo Corese" -> street + Passo Corese detail.
    tokens.forEach((token) => {
      if (name.split(" ").includes(token)) value += 40;
      if (detail.split(" ").includes(token) || locality.split(" ").includes(token)) value += 35;
    });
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
      const detailScore = (detail) => {
        const parts = detail.split(",").filter(Boolean).length;
        return (parts >= 2 ? 100 : 0) - Math.abs(parts - 2) * 20 - detail.length / 100;
      };
      if (detailScore(result.detail) > detailScore(existing.detail)) existing.detail = result.detail;
    }
    if (existing && result.kind === "locality") existing.kind = "locality";
    if (existing && !existing.municipality && result.municipality) existing.municipality = result.municipality;
    if (existing && (!existing.locality || existing.locality === existing.name) && result.locality) existing.locality = result.locality;
  });
  return kept;
}

export function parsePlaceResults(payload, query = "", locale = "it") {
  const features = payload?.features || [];
  const results = features
    .map((f) => {
      const props = f.properties || {};
      const coords = f.geometry?.coordinates || [];
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
      const street = uniqueJoin([props.street, props.housenumber]).replace(", ", " ");
      const kind = kindFromType(props.type || props.osm_value, props.osm_key);
      const name = clean(props.name) || street || clean(props.city) || clean(props.locality);
      const locality = clean(props.district || props.locality || (street ? props.city : name) || props.city || props.county);
      const municipality = clean(props.city || props.county || locality || name);
      const detail = uniqueJoin([
        props.district,
        props.locality,
        props.city,
        props.county,
        props.state,
        props.country,
      ]).replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(, )?`), "");
      if (!name) return null;
      return { name, detail, locality: locality || name, municipality: municipality || locality || name, lat, lng, kind };
    })
    .filter(Boolean);
  return rankPlaceResults(dedupeResults(results), query, locale);
}

export function parseFallbackPlaceResults(payload, query = "", locale = "it") {
  if (!Array.isArray(payload)) return [];
  const results = payload
    .map((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
      const address = item.address || {};
      const street = uniqueJoin([address.road, address.house_number]).replace(", ", " ");
      const kind = kindFromType(item.type, item.class);
      const locality = clean(
        address.village || address.hamlet || address.suburb || address.town || address.city || address.municipality || address.county
      );
      const municipality = clean(
        address.city || address.town || address.municipality || address.county || locality
      );
      const name = clean(item.name) || street || locality;
      const detail = uniqueJoin([
        address.suburb,
        address.village,
        address.town,
        address.city,
        address.municipality,
        address.county,
        address.state,
        address.country,
      ]).replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(, )?`), "");
      if (!name) return null;
      return { name, detail, locality: locality || name, municipality: municipality || locality || name, lat, lng, kind };
    })
    .filter(Boolean);
  return rankPlaceResults(dedupeResults(results), query, locale);
}

export async function searchPlaces(query, locale, fetchImpl = fetch) {
  const trimmed = (query || "").trim();
  if (trimmed.length < 2) return [];
  // Ask both public map searches with only the typed text (plus the
  // equivalent city name in another language, e.g. Roma/Rome), then
  // merge and rank: one source may return only streets or foreign
  // same-named towns while the other returns the city itself.
  const queries = placeSearchQueries(trimmed);
  const attempts = await Promise.allSettled(
    queries.flatMap((variant) => [
      fetchImpl(buildPlaceSearchUrl(variant, locale)).then(async (response) => {
        if (!response.ok) throw new Error(`Place search failed (${response.status})`);
        return parsePlaceResults(await response.json(), trimmed, locale);
      }),
      fetchImpl(buildFallbackPlaceSearchUrl(variant, locale)).then(async (response) => {
        if (!response.ok) throw new Error(`Place search failed (${response.status})`);
        return parseFallbackPlaceResults(await response.json(), trimmed, locale);
      }),
    ])
  );
  const merged = attempts.flatMap((attempt) =>
    attempt.status === "fulfilled" ? attempt.value : []
  );
  if (!merged.length && attempts.every((attempt) => attempt.status === "rejected")) {
    throw attempts[0].reason;
  }
  return rankPlaceResults(dedupeResults(merged), trimmed, locale).slice(0, 10);
}
