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
      address: "",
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

import { buildFallbackPlaceSearchUrl, derivePlaceSearchBias } from "./placeSearch";

const FARA = { name: "Fara in Sabina", lat: 42.21, lng: 12.72 };
const viaDelCorso = [
  { name: "Via del Corso", detail: "Bologna, Emilia-Romagna, Italia", locality: "Bologna", lat: 44.4949, lng: 11.3426, kind: "street" },
  { name: "Via del Corso", detail: "Firenze, Toscana, Italia", locality: "Firenze", lat: 43.7731, lng: 11.2558, kind: "street" },
  { name: "Via del Corso", detail: "Roma, Lazio, Italia", locality: "Roma", lat: 41.9028, lng: 12.4964, kind: "street" },
];

test("Via del Corso from home in Fara in Sabina ranks Roma first", () => {
  const biasPoints = derivePlaceSearchBias({ home: FARA });
  const results = rankPlaceResults(viaDelCorso, "Via del Corso", "it", { biasPoints });
  expect(results[0]).toMatchObject({ name: "Via del Corso", locality: "Roma" });
  expect(results[0].detail).toContain("Lazio");
});

test("explicit far city beats home bias", () => {
  const biasPoints = derivePlaceSearchBias({ home: FARA });
  const results = rankPlaceResults(viaDelCorso, "Via del Corso Bologna", "it", { biasPoints });
  expect(results[0].locality).toBe("Bologna");
});

test("Roma and Rome rank Italian capital before Rome abroad with Fara bias", () => {
  const biasPoints = derivePlaceSearchBias({ home: FARA });
  const candidates = [
    { name: "Rome", detail: "Georgia, Stati Uniti d'America", locality: "Rome", lat: 34.257, lng: -85.164, kind: "locality", importance: 0.45 },
    { name: "Roma", detail: "Lazio, Italia", locality: "Roma", lat: 41.9028, lng: 12.4964, kind: "locality", importance: 0.9 },
  ];
  expect(rankPlaceResults(candidates, "Roma", "it", { biasPoints })[0].name).toBe("Roma");
  expect(rankPlaceResults(candidates, "Rome", "it", { biasPoints })[0].name).toBe("Roma");
});

test("trip abroad drops distant home bias", () => {
  const biasPoints = derivePlaceSearchBias({
    home: FARA,
    photos: [{ id: "p1", gps: { lat: 48.85661, lng: 2.35222 }, dateTaken: "2026-12-30T10:00:00Z" }],
    photo: { id: "p2", dateTaken: "2026-12-30T11:00:00Z" },
  });
  expect(biasPoints.some((point) => point.source === "home")).toBe(false);
  expect(biasPoints[0]).toMatchObject({ lat: 48.86, lng: 2.35 });
  const results = rankPlaceResults([
    { name: "Rue de la Paix", detail: "Roma, Lazio, Italia", locality: "Roma", lat: 41.9, lng: 12.5, kind: "street" },
    { name: "Rue de la Paix", detail: "Parigi, Francia", locality: "Parigi", lat: 48.869, lng: 2.331, kind: "street" },
  ], "Rue de la Paix", "it", { biasPoints });
  expect(results[0].locality).toBe("Parigi");
});

test("search URLs carry only coarse bias and Nominatim preference is not bounded", () => {
  const biasPoints = derivePlaceSearchBias({ photo: { gps: { lat: 42.213456, lng: 12.723456 } } });
  const photon = buildPlaceSearchUrl("Via del Corso", "it", { biasPoints });
  const nominatim = buildFallbackPlaceSearchUrl("Via del Corso", "it", { biasPoints });
  expect(photon).toContain("lat=42.21");
  expect(photon).toContain("lon=12.72");
  expect(photon).not.toContain("42.213456");
  expect(nominatim).toContain("viewbox=");
  expect(nominatim).toContain("bounded=0");
});

test.each([
  ["Trinità dei Monti", "Trinità dei Monti"],
  ["Scalinata di Trinità dei Monti", "Trinità dei Monti"],
  ["Piazza Colonna", "Piazza Colonna"],
  ["Altare della Patria", "Vittoriano"],
  ["Colosseo", "Colosseo"],
])("precise monument %s ranks exact place first with Roma/Fara bias", (query, expected) => {
  const biasPoints = derivePlaceSearchBias({ home: FARA });
  const candidates = [
    { name: "Roma", detail: "Lazio, Italia", locality: "Roma", lat: 41.9028, lng: 12.4964, kind: "locality", importance: 0.9 },
    { name: `Via ${query}`, detail: "Bologna, Emilia-Romagna, Italia", locality: "Bologna", lat: 44.49, lng: 11.34, kind: "street" },
    { name: "Piazza di Spagna", detail: "Roma, Lazio, Italia", locality: "Roma", lat: 41.9057, lng: 12.4823, kind: "place", importance: 0.7 },
    { name: expected, detail: "Roma, Lazio, Italia", locality: "Roma", lat: 41.906, lng: 12.483, kind: "place", importance: 0.8 },
  ];
  expect(rankPlaceResults(candidates, query, "it", { biasPoints })[0].name).toBe(expected);
});

test("monument parse keeps street address, city, region and country", () => {
  const results = parseFallbackPlaceResults([{
    lat: "41.9060", lon: "12.4830", name: "Trinità dei Monti", class: "tourism", type: "attraction", importance: 0.8,
    address: { road: "Piazza della Trinità dei Monti", house_number: "3", city: "Roma", state: "Lazio", country: "Italia" },
  }], "Trinità dei Monti", "it", { biasPoints: derivePlaceSearchBias({ home: FARA }) });
  expect(results[0]).toMatchObject({ name: "Trinità dei Monti", locality: "Roma", address: "Piazza della Trinità dei Monti 3" });
  expect(results[0].detail).toContain("Roma");
  expect(results[0].detail).toContain("Lazio");
  expect(results[0].detail).toContain("Italia");
});

test.each([
  ["Via del Corso 123 Roma", "Via del Corso 123", "Roma"],
  ["10 Downing Street London", "10 Downing Street", "London"],
  ["221B Baker Street London", "221B Baker Street", "London"],
  ["1600 Amphitheatre Parkway Mountain View", "1600 Amphitheatre Parkway", "Mountain View"],
  ["Champs-Élysées Paris", "Avenue des Champs-Élysées", "Paris"],
  ["Shibuya Crossing Tokyo", "Shibuya Crossing", "Tokyo"],
  ["Times Square New York", "Times Square", "New York"],
])("global address/place %s ranks exact result first", (query, expected, city) => {
  const results = rankPlaceResults([
    { name: city, detail: "Elsewhere", locality: city, lat: 0, lng: 0, kind: "locality", importance: 0.9 },
    { name: expected.replace(/\d+[A-Z]? ?/, ""), detail: "Other Town, Other Country", locality: "Other Town", lat: 1, lng: 1, kind: "street" },
    { name: expected, detail: `${city}, Country`, locality: city, lat: 2, lng: 2, kind: query.includes("Square") || query.includes("Crossing") || query.includes("Champs") ? "place" : "street", importance: 0.6 },
  ], query, "it", { biasPoints: derivePlaceSearchBias({ home: FARA }) });
  expect(results[0].name).toBe(expected);
});

test("Piazza Colonna Roma importance beats nearer same-named squares", () => {
  const results = rankPlaceResults([
    { name: "Piazza Colonna", detail: "Tivoli, Lazio, Italia", locality: "Tivoli", lat: 41.97, lng: 12.80, kind: "place", importance: 0.053 },
    { name: "Piazza Colonna", detail: "Orte, Lazio, Italia", locality: "Orte", lat: 42.46, lng: 12.39, kind: "place", importance: 0.067 },
    { name: "Piazza Colonna", detail: "Roma, Lazio, Italia", locality: "Roma", lat: 41.9009, lng: 12.4798, kind: "place", importance: 0.441 },
  ], "Piazza Colonna", "it", { biasPoints: derivePlaceSearchBias({ home: FARA }) });
  expect(results[0].locality).toBe("Roma");
});

test("detail label has no Roma Capitale fragment", () => {
  const results = parseFallbackPlaceResults([{
    lat: "41.9028", lon: "12.4964", name: "Roma", class: "boundary", type: "administrative", importance: 0.9,
    address: { city: "Roma", county: "Roma Capitale", state: "Lazio", country: "Italia" },
  }], "Roma");
  expect(results[0].detail).toBe("Lazio, Italia");
});

test("house-number search also asks street in named city as fallback", async () => {
  const calls = [];
  const fetchImpl = async (url) => { calls.push(decodeURIComponent(url)); return { ok: true, json: async () => (url.includes("photon") ? { features: [] } : []) }; };
  await searchPlaces("Via del Corso 123 Roma", "it", fetchImpl);
  expect(calls.some((url) => url.replace(/\+/g, " ").includes("q=Via del Corso Roma"))).toBe(true);
});
