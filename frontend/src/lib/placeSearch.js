// Place search by name. Privacy: only the text typed by the user is sent —
// never photo positions, file names or journey data.

export function buildPlaceSearchUrl(query, locale = "it") {
  // Photon does not accept lang=it (it returns HTTP 400). Italian place
  // names are still returned without a language parameter.
  const params = new URLSearchParams({ q: query.trim(), limit: "8" });
  if (["en", "de", "fr"].includes(locale)) params.set("lang", locale);
  return `https://photon.komoot.io/api/?${params.toString()}`;
}

export function buildFallbackPlaceSearchUrl(query, locale = "it") {
  const params = new URLSearchParams({
    q: query.trim(),
    format: "jsonv2",
    addressdetails: "1",
    limit: "8",
    "accept-language": locale === "it" ? "it" : "en",
  });
  return `https://nominatim.openstreetmap.org/search?${params.toString()}`;
}

const clean = (value) => String(value || "").trim();
const uniqueJoin = (values) => [...new Set(values.map(clean).filter(Boolean))].join(", ");

export function parsePlaceResults(payload) {
  const features = payload?.features || [];
  const seen = new Set();
  return features
    .map((f) => {
      const props = f.properties || {};
      const coords = f.geometry?.coordinates || [];
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const street = uniqueJoin([props.street, props.housenumber]).replace(", ", " ");
      const name = clean(props.name) || street || clean(props.city) || clean(props.locality);
      const locality = clean(props.district || props.locality || (street ? props.city : name) || props.city || props.county);
      const detail = uniqueJoin([
        props.district,
        props.locality,
        props.city,
        props.county,
        props.state,
        props.country,
      ]).replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(, )?`), "");
      const result = { name: name || detail, detail, locality: locality || name, lat, lng };
      const key = `${result.name}|${result.detail}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
      if (!result.name || seen.has(key)) return null;
      seen.add(key);
      return result;
    })
    .filter(Boolean);
}

export function parseFallbackPlaceResults(payload) {
  if (!Array.isArray(payload)) return [];
  const seen = new Set();
  return payload
    .map((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const address = item.address || {};
      const street = uniqueJoin([address.road, address.house_number]).replace(", ", " ");
      const locality = clean(
        address.village || address.town || address.city || address.municipality || address.county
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
      const result = { name: name || detail, detail, locality: locality || name, lat, lng };
      const key = `${result.name}|${result.detail}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
      if (!result.name || seen.has(key)) return null;
      seen.add(key);
      return result;
    })
    .filter(Boolean);
}

export async function searchPlaces(query, locale, fetchImpl = fetch) {
  const trimmed = (query || "").trim();
  if (trimmed.length < 2) return [];
  try {
    const response = await fetchImpl(buildPlaceSearchUrl(trimmed, locale));
    if (!response.ok) throw new Error(`Place search failed (${response.status})`);
    const results = parsePlaceResults(await response.json());
    if (results.length) return results;
  } catch {
    // Fall through to the second public map search below.
  }
  const fallback = await fetchImpl(buildFallbackPlaceSearchUrl(trimmed, locale));
  if (!fallback.ok) throw new Error(`Place search failed (${fallback.status})`);
  return parseFallbackPlaceResults(await fallback.json());
}
