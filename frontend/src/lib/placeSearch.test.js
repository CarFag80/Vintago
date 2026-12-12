import {
  buildPlaceSearchUrl,
  parseFallbackPlaceResults,
  parsePlaceResults,
  rankPlaceResults,
  searchPlaces,
} from "./placeSearch";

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
        properties: { name: "Coltodino", type: "village", city: "Fara in Sabina", country: "Italia" },
      },
      { geometry: { coordinates: ["x", "y"] }, properties: { name: "Broken" } },
    ],
  };
  expect(parsePlaceResults(payload, "Coltodino")).toEqual([
    {
      name: "Coltodino",
      detail: "Fara in Sabina, Italia",
      locality: "Coltodino",
      lat: 42.2,
      lng: 12.71,
      kind: "locality",
    },
  ]);
});

test("searchPlaces sends only the query text to both map searches", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return { ok: true, json: async () => (url.includes("photon") ? { features: [] } : []) };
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
  const results = parsePlaceResults(
    {
      features: [
        {
          geometry: { coordinates: [12.7, 42.2] },
          properties: {
            street: "Via Farense",
            type: "street",
            district: "Coltodino",
            city: "Fara in Sabina",
            county: "Rieti",
            state: "Lazio",
            country: "Italia",
          },
        },
      ],
    },
    "Via Farense Coltodino"
  );
  expect(results[0]).toMatchObject({ name: "Via Farense", locality: "Coltodino", kind: "street" });
  expect(results[0].detail).toContain("Fara in Sabina");
});

test("plain place query ranks the locality before streets", () => {
  const results = rankPlaceResults(
    [
      { name: "Via Passo Corese", detail: "Fara in Sabina", locality: "Fara in Sabina", lat: 1, lng: 1, kind: "street" },
      { name: "Passo Corese", detail: "Fara in Sabina, Lazio", locality: "Passo Corese", lat: 2, lng: 2, kind: "locality" },
      { name: "Strada Passo Corese", detail: "Montelibretti", locality: "Montelibretti", lat: 3, lng: 3, kind: "street" },
    ],
    "Passo Corese"
  );
  expect(results[0].name).toBe("Passo Corese");
});

test("street plus locality query ranks that street with its context first", () => {
  const results = rankPlaceResults(
    [
      { name: "Passo Corese", detail: "Fara in Sabina", locality: "Passo Corese", lat: 1, lng: 1, kind: "locality" },
      { name: "Via XXIV Maggio", detail: "Roma, Lazio", locality: "Roma", lat: 2, lng: 2, kind: "street" },
      {
        name: "Via XXIV Maggio",
        detail: "Passo Corese, Fara in Sabina, Lazio",
        locality: "Passo Corese",
        lat: 3,
        lng: 3,
        kind: "street",
      },
    ],
    "Via XXIV Maggio Passo Corese"
  );
  expect(results[0]).toMatchObject({ name: "Via XXIV Maggio", locality: "Passo Corese" });
});

test.each([
  ["Coltodino", "Coltodino"],
  ["Fara in Sabina", "Fara in Sabina"],
  ["Montepaone", "Montepaone"],
  ["Soverato", "Soverato"],
])("locality query %s ranks the place itself first", (query, expected) => {
  const results = parseFallbackPlaceResults(
    [
      {
        lat: "1",
        lon: "1",
        name: `Via ${expected}`,
        class: "highway",
        type: "residential",
        address: { road: `Via ${expected}`, town: "Altro paese", country: "Italia" },
      },
      {
        lat: "2",
        lon: "2",
        name: expected,
        class: "place",
        type: "village",
        address: { village: expected, county: "Provincia", state: "Regione", country: "Italia" },
      },
    ],
    query
  );
  expect(results[0].name).toBe(expected);
  expect(results[0].kind).toBe("locality");
});

test("searchPlaces merges sources so a village is not lost among streets", async () => {
  const fetchImpl = async (url) => {
    if (url.includes("photon")) {
      return {
        ok: true,
        json: async () => ({
          features: [
            {
              geometry: { coordinates: [12.68, 42.2] },
              properties: { street: "Via Ternana", type: "street", district: "Passo Corese", city: "Fara in Sabina" },
            },
          ],
        }),
      };
    }
    return {
      ok: true,
      json: async () => [
        {
          lat: "42.2",
          lon: "12.68",
          name: "Passo Corese",
          class: "place",
          type: "village",
          address: { village: "Passo Corese", town: "Fara in Sabina", state: "Lazio", country: "Italia" },
        },
      ],
    };
  };
  const results = await searchPlaces("Passo Corese", "it", fetchImpl);
  expect(results[0]).toMatchObject({ name: "Passo Corese", kind: "locality" });
  expect(results[0].detail).toContain("Fara in Sabina");
});
