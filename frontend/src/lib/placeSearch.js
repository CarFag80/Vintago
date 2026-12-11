// Place search by name via Photon (OpenStreetMap data).
// Privacy: only the text typed by the user is sent — never photo
// coordinates, file names or journey data.

export function buildPlaceSearchUrl(query, locale = "it") {
  const lang = ["it", "en", "de", "fr"].includes(locale) ? locale : "en";
  const params = new URLSearchParams({ q: query.trim(), limit: "5", lang });
  return `https://photon.komoot.io/api/?${params.toString()}`;
}

export function parsePlaceResults(payload) {
  const features = payload?.features || [];
  return features
    .map((f) => {
      const props = f.properties || {};
      const coords = f.geometry?.coordinates || [];
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const name = props.name || props.city || props.street || "";
      const detail = [props.city, props.state, props.country]
        .filter((v, i, arr) => v && v !== name && arr.indexOf(v) === i)
        .join(", ");
      return { name: name || detail, detail, lat, lng };
    })
    .filter(Boolean);
}

export async function searchPlaces(query, locale, fetchImpl = fetch) {
  const trimmed = (query || "").trim();
  if (trimmed.length < 2) return [];
  const response = await fetchImpl(buildPlaceSearchUrl(trimmed, locale));
  if (!response.ok) throw new Error(`Place search failed (${response.status})`);
  return parsePlaceResults(await response.json());
}
