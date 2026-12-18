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
      municipality: "Fara in Sabina",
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
  expect(results[0]).toMatchObject({ name: "Via Farense", locality: "Coltodino", municipality: "Fara in Sabina", kind: "street" });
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

test.each([
  ["Roma", "Roma", "Lazio, Italia"],
  ["Rome", "Roma", "Lazio, Italia"],
  ["Milano", "Milano", "Lombardia, Italia"],
  ["Milan", "Milano", "Lombardia, Italia"],
  ["Firenze", "Firenze", "Toscana, Italia"],
  ["Florence", "Firenze", "Toscana, Italia"],
  ["Venezia", "Venezia", "Veneto, Italia"],
  ["Venice", "Venezia", "Veneto, Italia"],
  ["Londra", "Londra", "Inghilterra, Regno Unito"],
  ["London", "Londra", "Inghilterra, Regno Unito"],
  ["Parigi", "Parigi", "Francia"],
  ["Paris", "Parigi", "Francia"],
  ["Dubai", "Dubai", "Emirati Arabi Uniti"],
])("city alias query %s ranks %s first for an Italian user", (query, expected, detail) => {
  const results = rankPlaceResults(
    [
      { name: query, detail: "Texas, Stati Uniti d'America", locality: query, lat: 34, lng: -85, kind: "locality" },
      { name: expected, detail, locality: expected, lat: 41.9, lng: 12.5, kind: "locality" },
      { name: `Via ${query}`, detail: "Altrove, Italia", locality: "Altrove", lat: 42, lng: 13, kind: "street" },
    ],
    query,
    "it"
  );
  expect(results[0]).toMatchObject({ name: expected, kind: "locality" });
});

test("searchPlaces asks equivalent Roma/Rome forms and merges duplicates", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(decodeURIComponent(url));
    if (url.includes("photon")) {
      return { ok: true, json: async () => ({ features: [
        { geometry: { coordinates: [12.4964, 41.9028] }, properties: { name: "Roma", type: "city", country: "Italia" } },
        { geometry: { coordinates: [-85.164, 34.257] }, properties: { name: "Rome", type: "city", country: "United States" } },
      ] }) };
    }
    return { ok: true, json: async () => [
      { lat: "41.9028", lon: "12.4964", name: "Roma", class: "boundary", type: "administrative",
        address: { city: "Roma", state: "Lazio", country: "Italia" } },
    ] };
  };
  const results = await searchPlaces("Roma", "it", fetchImpl);
  expect(calls.some((url) => url.includes("q=Roma"))).toBe(true);
  expect(calls.some((url) => url.includes("q=rome"))).toBe(true);
  expect(results[0]).toMatchObject({ name: "Roma", kind: "locality" });
  expect(results[0].detail).toContain("Lazio");
  expect(results.filter((result) => result.name === "Roma")).toHaveLength(1);
});
