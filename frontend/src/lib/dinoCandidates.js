import {
  dedupeReferences,
  haversineKm,
  roundSearchCenter,
  selectDiverseReferences,
} from "./dinoLogic";

// Candidate places and reference images come from open data. The only
// location sent to these services is the rounded search centre (about
// 1 km) or the locality name typed by the user; photos never leave the
// browser.

const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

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

export function parseWikidataCandidates(payload, center) {
  const bindings = payload?.results?.bindings || [];
  const byId = new Map();
  bindings.forEach((row) => {
    const id = row.place?.value?.split("/").pop();
    const coords = parseWikidataPoint(row.coord?.value);
    const name = row.placeLabel?.value;
    if (!id || !coords || !name || /^Q\d+$/.test(name)) return;
    const existing = byId.get(id) || {
      id,
      sourceRef: id,
      name,
      lat: coords.lat,
      lng: coords.lng,
      distanceKm: haversineKm(center, coords),
      sitelinks: Number(row.sitelinks?.value || 0),
      commonsCategory: row.commons?.value || null,
      references: [],
      sources: ["Wikidata"],
    };
    if (row.image?.value) {
      const fileName = decodeURIComponent(row.image.value.split("/").pop() || "");
      const url = commonsFileUrl(fileName);
      if (url) existing.references.push({ url, title: fileName, source: "Wikidata" });
    }
    if (row.commons?.value) existing.commonsCategory = row.commons.value;
    byId.set(id, existing);
  });
  return Array.from(byId.values());
}

async function fetchWikidataCandidates(center, radiusKm, locale, signal) {
  const lang = locale === "it" ? "it,en" : "en,it";
  const query = `
SELECT DISTINCT ?place ?placeLabel ?coord ?image ?commons ?sitelinks WHERE {
  SERVICE wikibase:around {
    ?place wdt:P625 ?coord.
    bd:serviceParam wikibase:center "Point(${center.lng} ${center.lat})"^^geo:wktLiteral.
    bd:serviceParam wikibase:radius "${radiusKm}".
  }
  VALUES ?type {
    wd:Q16970 wd:Q2977 wd:Q108325 wd:Q160742 wd:Q44613 wd:Q163687
    wd:Q33506 wd:Q23413 wd:Q839954 wd:Q570116 wd:Q4989906 wd:Q161750
  }
  ?place wdt:P31/wdt:P279* ?type.
  OPTIONAL { ?place wdt:P18 ?image. }
  OPTIONAL { ?place wdt:P373 ?commons. }
  FILTER(BOUND(?image) || BOUND(?commons))
  ?place wikibase:sitelinks ?sitelinks.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang}". }
}
ORDER BY DESC(?sitelinks)
LIMIT 90`;
  const url = `${WIKIDATA_SPARQL}?${new URLSearchParams({ query, format: "json" })}`;
  const response = await fetchWithTimeout(
    url,
    { headers: { Accept: "application/sparql-results+json" }, signal },
    30000
  );
  if (!response.ok) throw new Error(`Wikidata ${response.status}`);
  return parseWikidataCandidates(await response.json(), center);
}

export function parseOverpassCandidates(payload, center) {
  return (payload?.elements || [])
    .map((element) => {
      const tags = element.tags || {};
      const lat = Number(element.lat ?? element.center?.lat);
      const lng = Number(element.lon ?? element.center?.lon);
      const name = tags.name;
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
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
      return {
        id: tags.wikidata || `osm-${element.type}-${element.id}`,
        sourceRef: tags.wikidata || `osm-${element.type}-${element.id}`,
        name,
        lat,
        lng,
        distanceKm: haversineKm(center, { lat, lng }),
        sitelinks: tags.wikipedia ? 5 : 0,
        commonsCategory: tags.wikimedia_commons?.startsWith("Category:")
          ? tags.wikimedia_commons.replace(/^Category:/, "")
          : null,
        references,
        sources: ["OpenStreetMap"],
      };
    })
    .filter(Boolean);
}

async function fetchOverpassCandidates(center, radiusKm, signal) {
  const radiusMeters = Math.round(radiusKm * 1000);
  const query = `[out:json][timeout:25];
(
  nwr(around:${radiusMeters},${center.lat},${center.lng})["name"]["tourism"~"attraction|museum|gallery|viewpoint"];
  nwr(around:${radiusMeters},${center.lat},${center.lng})["name"]["historic"];
  nwr(around:${radiusMeters},${center.lat},${center.lng})["name"]["amenity"~"place_of_worship|monastery"];
  nwr(around:${radiusMeters},${center.lat},${center.lng})["name"]["building"~"church|cathedral|chapel|monastery"];
);
out center tags 80;`;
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
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function mergeCandidates(groups, limit = 12) {
  const merged = [];
  groups.flat().forEach((candidate) => {
    const existing = merged.find(
      (item) =>
        item.sourceRef === candidate.sourceRef ||
        (normalizedName(item.name) === normalizedName(candidate.name) &&
          haversineKm(item, candidate) < 0.35)
    );
    if (!existing) {
      merged.push({ ...candidate, references: dedupeReferences(candidate.references) });
      return;
    }
    existing.references = dedupeReferences([...existing.references, ...candidate.references]);
    existing.commonsCategory = existing.commonsCategory || candidate.commonsCategory;
    existing.sitelinks = Math.max(existing.sitelinks || 0, candidate.sitelinks || 0);
    existing.sources = Array.from(new Set([...existing.sources, ...candidate.sources]));
  });
  return merged
    .filter((candidate) => candidate.references.length || candidate.commonsCategory)
    .sort((a, b) => {
      // Nearby places first, with a small prominence bonus so a well
      // documented abbey is not crowded out by every minor chapel.
      const rank = (candidate) =>
        (candidate.distanceKm ?? 999) - Math.min(candidate.sitelinks || 0, 20) * 0.15;
      return rank(a) - rank(b);
    })
    .slice(0, limit);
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
    .filter((token) => token.length > 3 && !["della", "delle", "santa", "santo", "chiesa", "abbazia"].includes(token));
  if (!tokens.length) return [];
  return images.filter((image) =>
    tokens.some((token) => normalizedName(image.title).includes(token))
  );
}

export async function enrichCandidateReferences(candidates, signal, onProgress) {
  let done = 0;
  const enriched = [];
  for (const candidate of candidates) {
    let references = [...candidate.references];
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
    enriched.push({
      ...candidate,
      references: selectDiverseReferences(references, 4),
    });
    done += 1;
    onProgress?.(done, candidates.length);
  }
  return enriched.filter((candidate) => candidate.references.length > 0);
}

export async function findDinoCandidates({ center, radiusKm, locale, signal, onProgress }) {
  const rounded = roundSearchCenter(center);
  if (!rounded) throw new Error("Missing search centre");
  onProgress?.({ phase: "candidates" });
  const settled = await Promise.allSettled([
    fetchWikidataCandidates(rounded, radiusKm, locale, signal),
    fetchOverpassCandidates(rounded, radiusKm, signal),
  ]);
  if (signal?.aborted) throw abortError();
  const groups = settled
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value);
  if (!groups.length) {
    const reason = settled.find((result) => result.status === "rejected")?.reason;
    throw reason || new Error("Candidate search failed");
  }
  let candidates = mergeCandidates(groups, 12);
  candidates = await enrichWikidataReferences(candidates, signal);
  onProgress?.({ phase: "references", current: 0, total: candidates.length });
  candidates = await enrichCandidateReferences(candidates, signal, (current, total) =>
    onProgress?.({ phase: "references", current, total })
  );
  return candidates;
}
