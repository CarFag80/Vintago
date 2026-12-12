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
        geometry: { coordinates: [12.71, 42.2] },
        properties: { name: "Coltodino", city: "Fara in Sabina", country: "Italia" },
      },
      { geometry: { coordinates: ["x", "y"] }, properties: { name: "Broken" } },
    ],
  };
  expect(parsePlaceResults(payload)).toEqual([
    { name: "Coltodino", detail: "Fara in Sabina, Italia", locality: "Coltodino", lat: 42.2, lng: 12.71 },
  ]);
});

test("searchPlaces sends only the query text", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return { ok: true, json: async () => ({ features: [] }) };
  };
  await searchPlaces("Chiesa", "it", fetchImpl);
  expect(calls).toHaveLength(2);
  expect(calls.every((url) => url.includes("q=Chiesa"))).toBe(true);
});

test("Italian search does not send an unsupported language", () => {
  expect(buildPlaceSearchUrl("Coltodino", "it")).not.toContain("lang=it");
  expect(buildPlaceSearchUrl("Coltodino", "en")).toContain("lang=en");
});

test("parses a street result with locality context", () => {
  const results = parsePlaceResults({ features: [{ geometry: { coordinates: [12.7, 42.2] }, properties: { street: "Via Farense", district: "Coltodino", city: "Fara in Sabina", county: "Rieti", state: "Lazio", country: "Italia" } }] });
  expect(results[0]).toMatchObject({ name: "Via Farense", locality: "Coltodino" });
  expect(results[0].detail).toContain("Fara in Sabina");
});
