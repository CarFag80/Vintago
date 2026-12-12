import {
  buildDinoNoResultActions,
  dedupeReferences,
  haversineKm,
  isSelectableWithoutReferences,
  normalizePlaceTypeHint,
  normalizeSearchScope,
  placeTypeMatches,
  resolveDinoRadius,
  roundSearchCenter,
  selectDiverseReferences,
} from "./dinoLogic";

// Candidate places and reference images come from open data (Wikidata /
// Wikimedia Commons + OpenStreetMap via Overpass). The only location sent
// to these services is the rounded search centre (about 1 km) or the area
// centre the caller geocoded from a name typed by the user; photos never
// leave the browser.
//
// Candidate shape (superset of the original API):
//   { id, sourceRef, name, lat, lng, distanceKm, sitelinks,
//     kind, categories, commonsCategory, references, sources,
//     hasReferences, matchBasis, selectable, requiresManualConfirmation }
// `matchBasis` is "visual" when reference photos exist to compare,
// "nearby_only" for a named place without references (typical for
// beaches) and "generic_fallback" for the caller-supplied locality.
// Nothing here associates a photo: the user always confirms manually.

const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

// Overpass around a whole region/country is slow and mostly noise; cap
// its radius and skip it entirely for country scope (Wikidata notable
// places only there — see limitations returned to the caller).
const OVERPASS_MAX_RADIUS_KM = 50;

// Wikidata classes per candidate kind. The SPARQL query walks
// P31/P279*, so broad classes also catch their subclasses (a named
// beach resort classed under "beach", a basilica under "church", ...).
export const WIKIDATA_TYPES_BY_KIND = {
  church: ["Q16970", "Q2977", "Q108325", "Q160742", "Q44613", "Q163687", "Q161750"],
  museum: ["Q33506"],
  historic: ["Q23413", "Q839954", "Q4989906", "Q16560", "Q12280", "Q39715"],
  cultural: ["Q570116", "Q41176", "Q27686", "Q11303", "Q831669"],
  beach: ["Q40080"],
  bay: ["Q39594"],
  lake: ["Q23397"],
  mountain: ["Q8502"],
  park: ["Q22698", "Q46169", "Q1107656"],
  nature: ["Q179049", "Q23442", "Q34038", "Q35509"],
  port: ["Q44782"],
  village: ["Q532"],
  theatre: ["Q24354"],
  square: ["Q174782"],
};

const KIND_BY_WIKIDATA_TYPE = Object.fromEntries(
  Object.entries(WIKIDATA_TYPES_BY_KIND).flatMap(([kind, qids]) =>
    qids.map((qid) => [qid, kind])
  )
);

const FAMILY_BY_KIND = {
  beach: "nature",
  bay: "nature",
  lake: "nature",
  mountain: "nature",
  park: "nature",
  viewpoint: "nature",
  nature: "nature",
  museum: "cultural",
  theatre: "cultural",
  church: "historic",
  square: "cultural",
  village: "historic",
  historic: "historic",
  cultural: "cultural",
};

function categoriesForKind(kind) {
  if (!kind) return [];
  const family = FAMILY_BY_KIND[kind];
  return family && family !== kind ? [kind, family] : [kind];
}

function annotateCandidate(candidate) {
  const references = candidate.references || [];
  return {
    ...candidate,
    kind: candidate.kind || null,
    categories: candidate.categories?.length
      ? candidate.categories
      : categoriesForKind(candidate.kind),
    references,
    hasReferences: references.length > 0,
    matchBasis:
      candidate.matchBasis === "generic_fallback"
        ? "generic_fallback"
        : references.length
          ? "visual"
          : "nearby_only",
    selectable: candidate.selectable !== false,
    requiresManualConfirmation: true,
  };
}

function abortError() {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = options.signal;
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) throw abortError();
    externalSignal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (externalSignal?.aborted) throw abortError();
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onAbort);
  }
}

export function parseWikidataPoint(value) {
  const match = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(value || "");
  if (!match) return null;
  return { lng: Number(match[1]), lat: Number(match[2]) };
}

export function commonsFileUrl(fileName, width = 384) {
  const clean = String(fileName || "").replace(/^File:/i, "").trim();
  if (!clean) return null;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(clean)}?width=${width}`;
}

function wikidataKindsForHint(placeType) {
  const hint = normalizePlaceTypeHint(placeType);
  if (!hint) return Object.keys(WIKIDATA_TYPES_BY_KIND);
  if (hint === "beach_nature" || hint === "nature") {
    return ["beach", "bay", "lake", "mountain", "park", "nature"];
  }
  if (hint === "historic") return ["historic", "church", "village", "square", "theatre"];
  if (hint === "cultural") return ["cultural", "museum", "theatre", "church", "square", "historic"];
  if (hint === "viewpoint") return ["park", "nature", "mountain"];
  if (hint === "locality") return ["village"];
  return WIKIDATA_TYPES_BY_KIND[hint] ? [hint] : Object.keys(WIKIDATA_TYPES_BY_KIND);
}

export function buildWikidataQuery({
  center,
  radiusKm,
  locale,
  placeType,
  notableOnly = false,
} = {}) {
  // Fall back through widely used label languages so a place documented
  // only in a non-Latin script is not dropped as a bare Q-id.
  const lang = locale === "it"
    ? "it,en,mul,fr,de,es,pt,ar,zh,ja,ko,ru,hi"
    : "en,it,mul,fr,de,es,pt,ar,zh,ja,ko,ru,hi";
  const types = wikidataKindsForHint(placeType)
    .flatMap((kind) => WIKIDATA_TYPES_BY_KIND[kind] || [])
    .map((qid) => `wd:${qid}`)
    .join(" ");
  // Local searches keep named places without any photo (beaches above
  // all) so they can be offered as nearby proposals. Country scope is
  // restricted to notable, documented places and says so to the user.
  const documentationFilter = notableOnly
    ? "FILTER(BOUND(?image) || BOUND(?commons))\n  FILTER(?sitelinks >= 8)"
    : "";
  return `
SELECT DISTINCT ?place ?placeLabel ?coord ?image ?commons ?sitelinks ?type WHERE {
  SERVICE wikibase:around {
    ?place wdt:P625 ?coord.
    bd:serviceParam wikibase:center "Point(${center.lng} ${center.lat})"^^geo:wktLiteral.
    bd:serviceParam wikibase:radius "${radiusKm}".
  }
  VALUES ?type { ${types} }
  ?place wdt:P31/wdt:P279* ?type.
  OPTIONAL { ?place wdt:P18 ?image. }
  OPTIONAL { ?place wdt:P373 ?commons. }
  ?place wikibase:sitelinks ?sitelinks.
  ${documentationFilter}
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang}". }
}
ORDER BY DESC(?sitelinks)
LIMIT ${notableOnly ? 60 : 120}`;
}

export function parseWikidataCandidates(payload, center) {
  const bindings = payload?.results?.bindings || [];
  const byId = new Map();
  bindings.forEach((row) => {
    const id = row.place?.value?.split("/").pop();
    const coords = parseWikidataPoint(row.coord?.value);
    const name = row.placeLabel?.value;
    if (!id || !coords || !name || /^Q\d+$/.test(name)) return;
    const typeQid = row.type?.value?.split("/").pop();
    const kind = KIND_BY_WIKIDATA_TYPE[typeQid] || null;
    const existing = byId.get(id) || {
      id,
      sourceRef: id,
      name,
      lat: coords.lat,
      lng: coords.lng,
      distanceKm: haversineKm(center, coords),
      sitelinks: Number(row.sitelinks?.value || 0),
      kind,
      categories: categoriesForKind(kind),
      commonsCategory: row.commons?.value || null,
      references: [],
      sources: ["Wikidata"],
    };
    if (kind && !existing.kind) existing.kind = kind;
    categoriesForKind(kind).forEach((category) => {
      if (!existing.categories.includes(category)) existing.categories.push(category);
    });
    existing.sitelinks = Math.max(existing.sitelinks || 0, Number(row.sitelinks?.value || 0));
    if (row.image?.value) {
      const fileName = decodeURIComponent(row.image.value.split("/").pop() || "");
      const url = commonsFileUrl(fileName);
      if (url) existing.references.push({ url, title: fileName, source: "Wikidata" });
    }
    if (row.commons?.value) existing.commonsCategory = row.commons.value;
    byId.set(id, existing);
  });
  return Array.from(byId.values()).map(annotateCandidate);
}

async function fetchWikidataCandidates(center, radiusKm, locale, signal, options = {}) {
  const query = buildWikidataQuery({ center, radiusKm, locale, ...options });
  const url = `${WIKIDATA_SPARQL}?${new URLSearchParams({ query, format: "json" })}`;
  const response = await fetchWithTimeout(
    url,
    { headers: { Accept: "application/sparql-results+json" }, signal },
    30000
  );
  if (!response.ok) throw new Error(`Wikidata ${response.status}`);
  return parseWikidataCandidates(await response.json(), center);
}

// OpenStreetMap tag selectors per kind. Named features only: an unnamed
// beach polygon cannot be proposed to the user by name.
const OVERPASS_SELECTORS_BY_KIND = {
  beach: [['natural', 'beach']],
  bay: [['natural', 'bay']],
  lake: [['natural', 'water'], ['water', 'lake|reservoir']],
  mountain: [['natural', 'peak']],
  park: [['leisure', 'park|garden|common'], ['boundary', 'national_park']],
  nature: [
    ['leisure', 'nature_reserve'],
    ['boundary', 'protected_area'],
    ['natural', 'cave_entrance|waterfall|wood'],
    ['waterway', 'waterfall'],
  ],
  viewpoint: [['tourism', 'viewpoint']],
  port: [['harbour', 'yes'], ['leisure', 'marina'], ['amenity', 'ferry_terminal']],
  village: [['place', 'village|hamlet|town']],
  theatre: [['amenity', 'theatre'], ['building', 'theatre']],
  museum: [['tourism', 'museum|gallery']],
  church: [
    ['amenity', 'place_of_worship'],
    ['building', 'church|cathedral|chapel|monastery'],
  ],
  square: [['place', 'square']],
  historic: [['historic', null], ['man_made', 'lighthouse']],
  cultural: [['tourism', 'attraction|theme_park|zoo|aquarium|hotel'], ['building', 'hotel']],
};

function overpassKindsForHint(placeType) {
  const hint = normalizePlaceTypeHint(placeType);
  if (!hint) return Object.keys(OVERPASS_SELECTORS_BY_KIND);
  if (hint === "beach_nature" || hint === "nature") {
    return ["beach", "bay", "lake", "mountain", "park", "viewpoint", "nature"];
  }
  if (hint === "historic") return ["historic", "church", "village", "square", "theatre"];
  if (hint === "cultural") return ["cultural", "museum", "theatre", "church", "square", "historic"];
  if (hint === "locality") return ["village"];
  return OVERPASS_SELECTORS_BY_KIND[hint] ? [hint] : Object.keys(OVERPASS_SELECTORS_BY_KIND);
}

export function buildOverpassQuery({ center, radiusKm, placeType } = {}) {
  const radiusMeters = Math.round(radiusKm * 1000);
  const selectors = overpassKindsForHint(placeType).flatMap(
    (kind) => OVERPASS_SELECTORS_BY_KIND[kind] || []
  );
  const seen = new Set();
  const lines = selectors
    .filter(([key, value]) => {
      const id = `${key}=${value}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map(([key, value]) => {
      const tag = value === null ? `["${key}"]` : `["${key}"~"^(${value})$"]`;
      return `  nwr(around:${radiusMeters},${center.lat},${center.lng})["name"]${tag};`;
    });
  return `[out:json][timeout:25];\n(\n${lines.join("\n")}\n);\nout center tags 160;`;
}

export function kindFromOsmTags(tags = {}) {
  if (tags.natural === "beach") return "beach";
  if (tags.natural === "bay") return "bay";
  if (tags.natural === "peak") return "mountain";
  if (tags.natural === "water" || ["lake", "reservoir"].includes(tags.water)) return "lake";
  if (["cave_entrance", "waterfall", "wood"].includes(tags.natural) || tags.waterway === "waterfall") {
    return "nature";
  }
  if (tags.tourism === "viewpoint") return "viewpoint";
  if (["museum", "gallery"].includes(tags.tourism)) return "museum";
  if (tags.amenity === "theatre" || tags.building === "theatre") return "theatre";
  if (
    tags.amenity === "place_of_worship" ||
    ["church", "cathedral", "chapel", "monastery"].includes(tags.building)
  ) {
    return "church";
  }
  if (tags.place === "square") return "square";
  if (["village", "hamlet", "town"].includes(tags.place)) return "village";
  if (tags.harbour === "yes" || tags.leisure === "marina" || tags.amenity === "ferry_terminal") {
    return "port";
  }
  if (["park", "garden", "common"].includes(tags.leisure) || tags.boundary === "national_park") {
    return "park";
  }
  if (tags.leisure === "nature_reserve" || tags.boundary === "protected_area") return "nature";
  if (tags.historic || tags.man_made === "lighthouse") return "historic";
  if (tags.tourism || ["hotel", "skyscraper", "tower"].includes(tags.building) || tags.man_made === "tower") return "cultural";
  return null;
}

export function parseOverpassCandidates(payload, center) {
  return (payload?.elements || [])
    .map((element) => {
      const tags = element.tags || {};
      const lat = Number(element.lat ?? element.center?.lat);
      const lng = Number(element.lon ?? element.center?.lon);
      const name = tags.name || tags["name:it"] || tags["name:en"] || tags.official_name;
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
      const references = [];
      if (tags.image) {
        const url = tags.image.startsWith("http")
          ? tags.image
          : commonsFileUrl(tags.image);
        if (url) references.push({ url, title: tags.image, source: "OpenStreetMap" });
      }
      if (tags.wikimedia_commons && !tags.wikimedia_commons.startsWith("Category:")) {
        const url = commonsFileUrl(tags.wikimedia_commons);
        if (url) references.push({ url, title: tags.wikimedia_commons, source: "OpenStreetMap" });
      }
      const kind = kindFromOsmTags(tags);
      return annotateCandidate({
        id: tags.wikidata || `osm-${element.type}-${element.id}`,
        sourceRef: tags.wikidata || `osm-${element.type}-${element.id}`,
        name,
        lat,
        lng,
        distanceKm: haversineKm(center, { lat, lng }),
        sitelinks: tags.wikipedia ? 5 : 0,
        kind,
        categories: categoriesForKind(kind),
        commonsCategory: tags.wikimedia_commons?.startsWith("Category:")
          ? tags.wikimedia_commons.replace(/^Category:/, "")
          : null,
        references,
        sources: ["OpenStreetMap"],
      });
    })
    .filter(Boolean);
}

async function fetchOverpassCandidates(center, radiusKm, signal, options = {}) {
  const query = buildOverpassQuery({ center, radiusKm, ...options });
  let lastError = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: new URLSearchParams({ data: query }),
          signal,
        },
        30000
      );
      if (!response.ok) throw new Error(`Overpass ${response.status}`);
      return parseOverpassCandidates(await response.json(), center);
    } catch (error) {
      if (error.name === "AbortError") throw error;
      lastError = error;
    }
  }
  throw lastError || new Error("Overpass unavailable");
}

function normalizedName(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function candidateRank(candidate, placeType) {
  // Nearby places first, with a small prominence bonus so a well
  // documented abbey is not crowded out by every minor chapel. A type
  // hint the user picked ("Spiaggia") outranks distance, and plain
  // settlements are pushed back unless a village was asked for, so the
  // comune does not crowd out the actual place in the photo.
  let rank = (candidate.distanceKm ?? 999) - Math.min(candidate.sitelinks || 0, 60) * 0.25;
  if (placeType && placeTypeMatches(candidate, placeType)) rank -= 1000;
  if (candidate.kind === "village" && normalizePlaceTypeHint(placeType) !== "village") {
    rank += 3;
  }
  return rank;
}

// Merges Wikidata + Overpass groups, deduplicating by id or by
// same-name-within-350 m. Backward compatible: mergeCandidates(groups, 12)
// still returns at most 12 visually comparable candidates, now followed
// by up to `nearbyLimit` named proposals without references (beaches and
// other natural/civic places) that the user can still select manually.
// Options: { limit, nearbyLimit, placeType, strictType,
//            includeNearbyProposals }.
export function mergeCandidates(groups, limitOrOptions = 12) {
  const options =
    typeof limitOrOptions === "number" ? { limit: limitOrOptions } : limitOrOptions || {};
  const {
    limit = 12,
    nearbyLimit = 8,
    placeType = null,
    includeNearbyProposals = true,
  } = options;
  const strictType = options.strictType ?? Boolean(normalizePlaceTypeHint(placeType));
  const merged = [];
  groups.flat().forEach((candidate) => {
    const existing = merged.find(
      (item) =>
        item.sourceRef === candidate.sourceRef ||
        (normalizedName(item.name) &&
          normalizedName(item.name) === normalizedName(candidate.name) &&
          haversineKm(item, candidate) < 0.35)
    );
    if (!existing) {
      merged.push(
        annotateCandidate({
          ...candidate,
          references: dedupeReferences(candidate.references),
        })
      );
      return;
    }
    existing.references = dedupeReferences([...existing.references, ...candidate.references]);
    existing.commonsCategory = existing.commonsCategory || candidate.commonsCategory;
    existing.sitelinks = Math.max(existing.sitelinks || 0, candidate.sitelinks || 0);
    existing.sources = Array.from(new Set([...existing.sources, ...candidate.sources]));
    // Prefer the more specific kind (an OSM natural=beach over a generic
    // Wikidata attraction) so type hints and no-reference rules apply.
    const specificity = (kind) =>
      !kind ? 0 : ["cultural", "historic", "nature"].includes(kind) ? 1 : 2;
    if (specificity(candidate.kind) > specificity(existing.kind)) {
      existing.kind = candidate.kind;
    }
    existing.categories = Array.from(
      new Set([...(existing.categories || []), ...(candidate.categories || [])])
    );
    if ((candidate.distanceKm ?? Infinity) < (existing.distanceKm ?? Infinity)) {
      existing.distanceKm = candidate.distanceKm;
    }
    Object.assign(existing, annotateCandidate(existing));
  });

  const eligible = merged.filter(
    (candidate) => !strictType || placeTypeMatches(candidate, placeType)
  );
  const sorted = [...eligible].sort(
    (a, b) => candidateRank(a, placeType) - candidateRank(b, placeType)
  );
  const visualPool = sorted
    .filter((candidate) => candidate.references.length || candidate.commonsCategory)
    .slice(0, limit);
  if (!includeNearbyProposals) return visualPool;
  const inVisualPool = new Set(visualPool);
  const nearby = sorted
    .filter(
      (candidate) =>
        !inVisualPool.has(candidate) &&
        !candidate.references.length &&
        !candidate.commonsCategory &&
        isSelectableWithoutReferences(candidate)
    )
    .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
    .slice(0, nearbyLimit);
  return [...visualPool, ...nearby];
}

// The generic locality (comune/frazione) the caller already knows from
// reverse geocoding or from the area the user picked. It is never a
// visual match: it is the honest fallback proposal when nothing specific
// is recognised, selectable only after manual confirmation.
export function normalizeGenericFallback(fallback, center) {
  if (!fallback?.name) return null;
  const lat = Number(fallback.lat ?? fallback.center?.lat);
  const lng = Number(fallback.lng ?? fallback.lon ?? fallback.center?.lng ?? fallback.center?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return annotateCandidate({
    id: fallback.id || fallback.sourceRef || `generic-${normalizedName(fallback.name).replace(/ /g, "-")}`,
    sourceRef: fallback.sourceRef || fallback.id || null,
    name: fallback.name,
    detail: fallback.detail || null,
    lat,
    lng,
    distanceKm: center ? haversineKm(center, { lat, lng }) : null,
    sitelinks: 0,
    kind: "locality",
    categories: ["locality"],
    commonsCategory: null,
    references: [],
    sources: [],
    source: "generic_fallback",
    matchBasis: "generic_fallback",
  });
}

async function enrichWikidataReferences(candidates, signal) {
  const ids = candidates
    .map((candidate) => candidate.sourceRef)
    .filter((id) => /^Q\d+$/.test(id || ""));
  if (!ids.length) return candidates;
  const params = new URLSearchParams({
    action: "wbgetentities",
    ids: ids.join("|"),
    props: "claims",
    format: "json",
    origin: "*",
  });
  try {
    const response = await fetchWithTimeout(`${WIKIDATA_API}?${params}`, { signal });
    if (!response.ok) return candidates;
    const payload = await response.json();
    candidates.forEach((candidate) => {
      const claims = payload.entities?.[candidate.sourceRef]?.claims || {};
      const image = claims.P18?.[0]?.mainsnak?.datavalue?.value;
      const category = claims.P373?.[0]?.mainsnak?.datavalue?.value;
      if (image) {
        const url = commonsFileUrl(image);
        if (url) candidate.references.push({ url, title: image, source: "Wikidata" });
      }
      if (category) candidate.commonsCategory = category;
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
  }
  return candidates;
}

export function parseCommonsImages(payload) {
  return Object.values(payload?.query?.pages || {})
    .map((page) => {
      const info = page.imageinfo?.[0];
      if (!info?.thumburl && !info?.url) return null;
      if (info.mime && !/^image\/(jpeg|png|webp)$/.test(info.mime)) return null;
      return {
        url: info.thumburl || info.url,
        title: String(page.title || "").replace(/^File:/, ""),
        width: info.thumbwidth || info.width,
        source: "Wikimedia Commons",
      };
    })
    .filter(Boolean);
}

async function commonsRequest(params, signal) {
  const search = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    prop: "imageinfo",
    iiprop: "url|size|mime",
    iiurlwidth: "384",
    ...params,
  });
  const response = await fetchWithTimeout(`${COMMONS_API}?${search}`, { signal });
  if (!response.ok) throw new Error(`Commons ${response.status}`);
  return parseCommonsImages(await response.json());
}

async function fetchCategoryReferences(category, signal) {
  return commonsRequest(
    {
      generator: "categorymembers",
      gcmtitle: `Category:${category.replace(/^Category:/, "")}`,
      gcmtype: "file",
      gcmlimit: "40",
    },
    signal
  );
}

const GEOSARCH_STOPWORDS = new Set([
  "della", "delle", "degli", "santa", "santo", "chiesa", "abbazia",
  "spiaggia", "beach", "baia", "bay", "lago", "lake", "monte", "parco",
  "park", "porto", "piazza", "square", "teatro", "theatre", "museo",
  "museum", "borgo", "village", "comune",
]);

async function fetchGeosearchReferences(candidate, signal) {
  const images = await commonsRequest(
    {
      generator: "geosearch",
      ggscoord: `${candidate.lat}|${candidate.lng}`,
      ggsradius: "1000",
      ggslimit: "30",
      ggsnamespace: "6",
    },
    signal
  );
  const tokens = normalizedName(candidate.name)
    .split(" ")
    .filter((token) => token.length > 3 && !GEOSARCH_STOPWORDS.has(token));
  if (!tokens.length) return [];
  return images.filter((image) =>
    tokens.some((token) => normalizedName(image.title).includes(token))
  );
}

// Adds Commons reference photos. By default only candidates that end up
// with references are returned (original behaviour); pass
// { keepWithoutReferences: true } to keep named proposals that stay
// unscored, and { maxEnrich } to bound Commons traffic on mobile.
export async function enrichCandidateReferences(candidates, signal, onProgress, options = {}) {
  const { keepWithoutReferences = false, maxEnrich = Infinity } = options;
  let done = 0;
  const enriched = [];
  for (const candidate of candidates) {
    let references = [...candidate.references];
    if (done < maxEnrich && candidate.matchBasis !== "generic_fallback") {
      try {
        if (candidate.commonsCategory) {
          references.push(...(await fetchCategoryReferences(candidate.commonsCategory, signal)));
        }
        if (selectDiverseReferences(references).length < 2) {
          references.push(...(await fetchGeosearchReferences(candidate, signal)));
        }
      } catch (error) {
        if (error.name === "AbortError") throw error;
        // One candidate without Commons must not sink the whole search.
      }
    }
    enriched.push(
      annotateCandidate({
        ...candidate,
        references: selectDiverseReferences(references, 4),
      })
    );
    done += 1;
    onProgress?.(done, candidates.length);
  }
  return keepWithoutReferences
    ? enriched
    : enriched.filter((candidate) => candidate.references.length > 0);
}

// Full candidate set for the UI:
//   { candidates,        // visually comparable (reference photos)
//     nearbyProposals,   // named, selectable, no visual score
//     genericFallback,   // caller-supplied locality, or null
//     center, radiusKm, scope, placeType,
//     limitations,       // codes, e.g. "country_scope_notable_only"
//     actions,           // useful next steps when nothing is recognised
//     sourceErrors,      // [{ source, message }]
//     requiresManualConfirmation: true }
//
// Options: { center, radiusKm, locale, signal, onProgress,
//            placeType | typeHint,       // "beach", "spiaggia", "nature", ...
//            scope, area,                // "Non so dove": country/region/city
//            genericFallback | fallbackPlace,
//            limit, nearbyLimit, strictType, includeNearbyProposals }
export async function findDinoCandidateSet(options = {}) {
  const {
    locale,
    signal,
    onProgress,
    area,
    limit = 12,
    nearbyLimit = 8,
    includeNearbyProposals = true,
  } = options;
  const placeType = normalizePlaceTypeHint(options.placeType || options.typeHint);
  const scope =
    normalizeSearchScope(options.scope, area) ||
    (options.center ? "nearby" : "city");
  const resolved = resolveDinoRadius(scope, options.radiusKm);
  const radiusKm = resolved.radiusKm;
  const limitations = [...resolved.limitations];
  if (placeType === "beach" || placeType === "beach_nature" || placeType === "nature") {
    limitations.push("natural_places_may_lack_references");
  }

  const fallbackInput = options.genericFallback || options.fallbackPlace || null;
  let center =
    roundSearchCenter(options.center) ||
    roundSearchCenter(area?.center) ||
    null;
  let genericFallback = normalizeGenericFallback(fallbackInput, center);
  if (!center && genericFallback) {
    // A caller-supplied comune is a legitimate search centre for the
    // "Non so dove" flow when no other centre was geocoded.
    center = roundSearchCenter(genericFallback);
    genericFallback = normalizeGenericFallback(fallbackInput, center);
  }

  const base = {
    candidates: [],
    nearbyProposals: [],
    genericFallback,
    center,
    radiusKm,
    scope,
    placeType,
    limitations,
    actions: [],
    sourceErrors: [],
    requiresManualConfirmation: true,
  };

  if (!center) {
    limitations.push("missing_search_centre");
    return {
      ...base,
      nearbyProposals: genericFallback ? [genericFallback] : [],
      actions: buildDinoNoResultActions({
        scope,
        radiusKm,
        hasCenter: false,
        hasGenericFallback: Boolean(genericFallback),
      }),
    };
  }

  onProgress?.({ phase: "candidates" });
  const overpassRadiusKm = Math.min(radiusKm, OVERPASS_MAX_RADIUS_KM);
  if (scope === "country") limitations.push("osm_skipped_large_area");
  else if (overpassRadiusKm < radiusKm) limitations.push("osm_radius_capped");

  const jobs = [
    {
      source: "Wikidata",
      run: () =>
        fetchWikidataCandidates(center, radiusKm, locale, signal, {
          placeType,
          notableOnly: resolved.notableOnly,
        }),
    },
  ];
  if (scope !== "country") {
    jobs.push({
      source: "OpenStreetMap",
      run: () =>
        fetchOverpassCandidates(center, overpassRadiusKm, signal, { placeType }),
    });
  }
  const settled = await Promise.allSettled(jobs.map((job) => job.run()));
  if (signal?.aborted) throw abortError();
  const groups = [];
  const sourceErrors = [];
  settled.forEach((result, index) => {
    if (result.status === "fulfilled") groups.push(result.value);
    else {
      sourceErrors.push({
        source: jobs[index].source,
        message: result.reason?.message || "Candidate search failed",
      });
    }
  });

  let pool = [];
  if (groups.length) {
    pool = mergeCandidates(groups, {
      // A few spares: candidates whose Commons category yields no usable
      // photo drop out during enrichment and should not waste the quota.
      limit: limit + 4,
      nearbyLimit,
      placeType,
      strictType: options.strictType,
      includeNearbyProposals,
    });
    pool = await enrichWikidataReferences(pool, signal);
    onProgress?.({ phase: "references", current: 0, total: pool.length });
    pool = await enrichCandidateReferences(
      pool,
      signal,
      (current, total) => onProgress?.({ phase: "references", current, total }),
      { keepWithoutReferences: true, maxEnrich: pool.length }
    );
  }

  const candidates = pool
    .filter((candidate) => candidate.references.length > 0)
    .slice(0, limit);
  const nearbyProposals = includeNearbyProposals
    ? pool
        .filter(
          (candidate) =>
            !candidate.references.length && isSelectableWithoutReferences(candidate)
        )
        .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
        .slice(0, nearbyLimit)
    : [];

  if (
    genericFallback &&
    ![...candidates, ...nearbyProposals].some(
      (candidate) =>
        normalizedName(candidate.name) === normalizedName(genericFallback.name)
    )
  ) {
    nearbyProposals.push(genericFallback);
  } else if (genericFallback) {
    // Already proposed by name; do not duplicate the fallback.
    genericFallback = null;
  }

  if (nearbyProposals.some((candidate) => candidate.matchBasis === "nearby_only")) {
    limitations.push("no_reference_visual_match_unavailable");
  }
  if (sourceErrors.length) limitations.push("candidate_sources_incomplete");

  const actions = candidates.length
    ? []
    : buildDinoNoResultActions({
        scope,
        radiusKm,
        hasCenter: true,
        hasGenericFallback: Boolean(genericFallback),
        hasNearbyProposals: nearbyProposals.length > 0,
        sourceFailed: sourceErrors.length > 0,
      });

  return {
    ...base,
    candidates,
    nearbyProposals,
    genericFallback,
    limitations: Array.from(new Set(limitations)),
    actions,
    sourceErrors,
  };
}

// Backward-compatible entry point: returns one array, visually comparable
// candidates first, then named nearby proposals without references
// (references: [], matchBasis: "nearby_only" / "generic_fallback").
// Existing callers that only score candidates with references keep
// working unchanged; pass { includeNearbyProposals: false } for the
// original references-only behaviour.
export async function findDinoCandidates(options = {}) {
  const set = await findDinoCandidateSet(options);
  if (!set.center) throw new Error("Missing search centre");
  const all = [...set.candidates, ...set.nearbyProposals];
  if (!all.length && set.sourceErrors.length && set.scope !== "country") {
    // Preserve the original failure signal when every source failed and
    // there is not even a fallback to propose.
    const failedEverywhere =
      set.sourceErrors.length >= 2 ||
      (set.limitations.includes("osm_skipped_large_area") && set.sourceErrors.length >= 1);
    if (failedEverywhere) throw new Error(set.sourceErrors[0].message);
  }
  if (!all.length && set.scope === "country" && set.sourceErrors.length) {
    throw new Error(set.sourceErrors[0].message);
  }
  return all;
}
