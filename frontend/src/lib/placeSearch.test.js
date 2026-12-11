import { buildPlaceSearchUrl, parsePlaceResults, searchPlaces } from "./placeSearch";

test("search URL contains only the typed name", () => {
  const url = buildPlaceSearchUrl("Coltodino", "it");
  expect(url).toContain("photon.komoot.io");
  expect(url).toContain("q=Coltodino");
  expect(url).not.toMatch(/lat|lng|42\.19|12\.71/);
});

test("parses Photon results into tappable places", () => {
  const payload = {
    features: [
      {
        geometry: { coordinates: [12.7144, 42.1968] },
        properties: { name: "Coltodino", city: "Fara in Sabina", country: "Italia" },
      },
      { geometry: { coordinates: ["x", "y"] }, properties: { name: "Broken" } },
    ],
  };
  expect(parsePlaceResults(payload)).toEqual([
    { name: "Coltodino", detail: "Fara in Sabina, Italia", lat: 42.1968, lng: 12.7144 },
  ]);
});

test("searchPlaces sends only the query text", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return { ok: true, json: async () => ({ features: [] }) };
  };
  await searchPlaces("Chiesa", "it", fetchImpl);
  expect(calls).toHaveLength(1);
  expect(calls[0]).toContain("q=Chiesa");
});
