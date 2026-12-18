import fs from "fs";
import path from "path";
import { aggregateJourney, buildRoutePoints, buildVisits, haversineKm } from "./aggregation";
import { mergePhoto, dedupeStops } from "./journeyReducer";
import { parsePlaceResults, parseFallbackPlaceResults, rankPlaceResults } from "./placeSearch";
import { placeLabelFromNominatim } from "./placeNaming";
import { recognitionAreaProposal, resolveDinoSearchContext, groupPhotosAround } from "./dinoLogic";
import { buildWikidataQuery, kindFromOsmTags, mergeCandidates } from "./dinoCandidates";
import { photosForActiveTrip, stopsForActiveTrip, mapPointsForActiveTrip } from "./activeTripMap";
import { summarizeUpload } from "./uploadNextStep";
import { photoPlaceState } from "./photoPlaceActions";
import { visibleRecognitionResults } from "./recognitionResults";

const photo = (id, dateTaken, gps, extra = {}) => ({
  id, dateTaken, dayKey: dateTaken ? dateTaken.slice(0, 10) : "unknown",
  gps, linkedStopIds: [], status: gps ? "needs_confirmation" : "unknown_location", ...extra,
});

// Representative matrix, not hundreds of user photos: each row pins one
// universal rule that must hold in Italy and anywhere else.
describe("system audit matrix: dates, places, aggregation", () => {
  test("Italy hamlet, city square, beach and foreign city segment by date only", () => {
    const result = aggregateJourney({ photos: [
      photo("a", "2024-08-01T10:00:00Z", { lat: 42.2, lng: 12.7 }, { placeName: "Coltodino" }),
      photo("b", "2024-08-02T10:00:00Z", { lat: 41.9, lng: 12.5 }, { placeName: "Piazza Venezia, Roma" }),
      photo("c", "2024-09-01T10:00:00Z", { lat: 38.8, lng: 16.5 }, { placeName: "Spiaggia di Montepaone" }),
      photo("d", "2024-09-02T10:00:00Z", { lat: 25.14, lng: 55.18 }, { placeName: "Dubai" }),
    ]});
    expect(result.trips).toHaveLength(2);
    expect(result.trips[0].photoIds).toEqual(["a", "b"]);
    expect(result.trips[1].photoIds).toEqual(["c", "d"]);
  });

  test("undated and invalid-date photos go to inbox, never inherit a trip", () => {
    const result = aggregateJourney({ photos: [
      photo("dated", "2024-01-01T10:00:00Z", { lat: 42.2, lng: 12.7 }),
      photo("undated", null, { lat: 25.14, lng: 55.18 }),
      photo("invalid", "garbage", { lat: 48.85, lng: 2.35 }),
    ]});
    expect(result.inbox.photoIds.sort()).toEqual(["invalid", "undated"]);
    expect(result.trips[0].photoIds).toEqual(["dated"]);
  });

  test("duplicate ids count once; southern/western hemispheres work", () => {
    const p = photo("sydney", "2024-01-01T10:00:00Z", { lat: -33.86, lng: 151.21 });
    const result = aggregateJourney({ photos: [p, { ...p }] });
    expect(result.trips[0].photos).toHaveLength(1);
    expect(haversineKm({ lat: -33.86, lng: 151.21 }, { lat: -41.28, lng: 174.77 })).toBeGreaterThan(2000);
    expect(haversineKm({ lat: 40.71, lng: -74.0 }, { lat: 34.05, lng: -118.24 })).toBeGreaterThan(3900);
  });

  test("visit crossing antimeridian centres near 180, not 0", () => {
    const visits = buildVisits([
      photo("f1", "2024-01-01T10:00:00Z", { lat: -17.7, lng: 179.999 }),
      photo("f2", "2024-01-01T11:00:00Z", { lat: -17.7, lng: -179.999 }),
    ], []);
    expect(visits).toHaveLength(1);
    expect(Math.abs(visits[0].lng)).toBeGreaterThan(179);
    expect(buildRoutePoints([
      photo("f1", "2024-01-01T10:00:00Z", { lat: -17.7, lng: 179.999 }),
      photo("f2", "2024-01-01T11:00:00Z", { lat: -17.7, lng: -179.999 }),
    ], [])).toHaveLength(2);
  });

  test("home separation uses confirmed saved place, not only raw GPS", () => {
    const stop = { id: "home-stop", name: "Coltodino", lat: 42.2, lng: 12.7, confirmed: true, photoIds: ["h"] };
    const result = aggregateJourney({
      photos: [
        photo("away1", "2024-01-01T09:00:00Z", { lat: 42.1, lng: 12.6 }),
        photo("h", "2024-01-01T13:00:00Z", null, { linkedStopIds: ["home-stop"] }),
        photo("away2", "2024-01-01T18:00:00Z", { lat: 42.1, lng: 12.6 }),
      ],
      stops: [stop],
      home: { name: "Coltodino", lat: 42.2, lng: 12.7, radiusKm: 1 },
    });
    expect(result.home.photoIds).toEqual(["h"]);
    expect(result.trips).toHaveLength(2);
  });

  test("stripped copy does not erase date/place from original", () => {
    const merged = mergePhoto(
      { id: "p", dateTaken: "2017-08-15T19:23:00Z", dayKey: "2017-08-15", gps: { lat: 40.28, lng: 14.95 }, placeName: "Castellabate", linkedStopIds: [], previewUrl: "x", previewStatus: "ready" },
      { id: "p", dateTaken: null, dayKey: "unknown", gps: null, linkedStopIds: [], previewUrl: null, previewStatus: "unavailable" }
    );
    expect(merged.dateTaken).toContain("2017-08-15");
    expect(merged.dayKey).toBe("2017-08-15");
    expect(merged.gps).toEqual({ lat: 40.28, lng: 14.95 });
    expect(merged.placeName).toBe("Castellabate");
  });

  test("one photo one place after dedupe, invalid place is missing", () => {
    const { photos, stops } = dedupeStops(
      [{ id: "p", gps: null, linkedStopIds: ["s1", "s2"] }],
      [
        { id: "s1", name: "Dubai", lat: 25.14, lng: 55.18, confirmed: true, photoIds: ["p"] },
        { id: "s2", name: "Burj Al Arab", lat: 25.141, lng: 55.185, confirmed: true, source: "dino", photoIds: ["p"] },
      ]
    );
    expect(photos[0].linkedStopIds).toHaveLength(1);
    expect(stops).toHaveLength(1);
    expect(photoPlaceState({ id: "x", gps: { lat: 999, lng: 0 }, linkedStopIds: [] }, []).kind).toBe("missing");
  });
});

describe("system audit matrix: search and naming worldwide", () => {
  test("village before streets, street+locality, foreign street words", () => {
    const ranked = rankPlaceResults([
      { name: "Via Passo Corese", detail: "Fara in Sabina", locality: "Fara in Sabina", kind: "street", lat: 42.1, lng: 12.6 },
      { name: "Passo Corese", detail: "Fara in Sabina", locality: "Passo Corese", kind: "locality", lat: 42.12, lng: 12.68 },
    ], "Passo Corese");
    expect(ranked[0].name).toBe("Passo Corese");
    const paris = rankPlaceResults([
      { name: "Paris", detail: "France", locality: "Paris", kind: "locality", lat: 48.85, lng: 2.35 },
      { name: "Rue de Rivoli", detail: "Paris, France", locality: "Paris", kind: "street", lat: 48.86, lng: 2.33 },
    ], "Rue de Rivoli Paris");
    expect(paris[0].name).toBe("Rue de Rivoli");
  });

  test("invalid search coordinates are dropped; country/region are localities", () => {
    expect(parsePlaceResults({ features: [
      { properties: { name: "Nowhere", type: "city" }, geometry: { coordinates: [999, 999] } },
      { properties: { name: "Japan", type: "country", country: "Japan" }, geometry: { coordinates: [138.25, 36.2] } },
    ]}, "Japan").map((r) => r.name)).toEqual(["Japan"]);
    expect(parseFallbackPlaceResults([
      { name: "Lazio", type: "state", class: "boundary", lat: "42.2", lon: "12.7", address: { state: "Lazio", country: "Italia" } },
    ], "Lazio")[0].kind).toBe("locality");
  });

  test("generic beach anchors to municipality; square beats quarter", () => {
    expect(placeLabelFromNominatim({
      class: "natural", type: "beach", name: "",
      address: { hamlet: "Paparo Sant'Angelo", municipality: "Montepaone", county: "Catanzaro" },
      display_name: "Montepaone, Catanzaro, Calabria, Italia",
    }).label).toBe("Spiaggia di Montepaone");
    expect(placeLabelFromNominatim({
      class: "highway", type: "pedestrian", name: "Piazza Venezia",
      address: { square: "Piazza Venezia", suburb: "Trevi", city: "Roma" },
      display_name: "Piazza Venezia, Trevi, Roma, Italia",
    }).label).toContain("Piazza Venezia");
  });
});

describe("system audit matrix: recognition anywhere", () => {
  test("manual area wins over GPS/context; undated Dubai proposes Dubai not home", () => {
    const ctx = resolveDinoSearchContext({
      photo: photo("p", null, { lat: 42.2, lng: 12.7 }),
      group: [], stops: [],
      area: { name: "Dubai", center: { lat: 25.14, lng: 55.18 } },
      radiusKm: 15,
    });
    expect(ctx.center).toEqual({ lat: 25.14, lng: 55.18 });
    expect(ctx.source).toBe("area");
    const proposal = recognitionAreaProposal(
      { id: "d", dateTaken: null, gps: null, placeName: "Dubai", linkedStopIds: [] },
      [], [{ id: "talocci", name: "Talocci", lat: 42.2, lng: 12.7, date: "2024-01-01", photoIds: ["other"] }]
    );
    expect(proposal).toMatchObject({ name: "Dubai", center: null });
  });

  test("group is time-bounded; hotel/skyscraper candidates classify; labels fallback languages", () => {
    const group = groupPhotosAround(
      photo("a", "2024-01-01T10:00:00Z", null),
      [photo("a", "2024-01-01T10:00:00Z", null), photo("b", "2024-01-01T10:10:00Z", null), photo("c", "2024-01-01T12:00:00Z", null)]
    );
    expect(group.map((p) => p.id)).toEqual(["a", "b"]);
    expect(kindFromOsmTags({ building: "hotel", name: "Burj Al Arab" })).toBe("cultural");
    expect(buildWikidataQuery({ center: { lat: 35.68, lng: 139.69 }, radiusKm: 15, locale: "it" })).toContain("ja");
    const merged = mergeCandidates([[
      { id: "1", sourceRef: "Q1", name: "東京タワー", lat: 35.65, lng: 139.74, distanceKm: 1, references: [{ url: "x" }], sources: ["Wikidata"], kind: "cultural", categories: ["cultural"] },
    ]]);
    expect(merged[0].name).toBe("東京タワー");
  });

  test("no active trip leaks no photos/stops into map or summary", () => {
    const photos = [photo("p", null, { lat: 25.14, lng: 55.18 })];
    const stops = [{ id: "s", name: "Dubai", lat: 25.14, lng: 55.18, photoIds: ["p"] }];
    expect(photosForActiveTrip(photos, null)).toEqual([]);
    expect(stopsForActiveTrip(stops, photos, null)).toEqual([]);
    expect(mapPointsForActiveTrip({ photos: [{ gps: { lat: 999, lng: 0 } }], stops: [], routePoints: [] })).toEqual([]);
  });

  test("upload summary counts unknown date honestly", () => {
    expect(summarizeUpload([
      { id: "1", gps: { lat: 25.14, lng: 55.18 }, dateTaken: null, dayKey: "unknown" },
    ]).withoutDate).toBe(1);
  });

  test("UI has no misleading country scope or raw limitation codes", () => {
    const panel = fs.readFileSync(path.join(__dirname, "../components/DinoPanel.jsx"), "utf8");
    expect(panel).not.toContain("Città / City");
    expect(panel).not.toContain("limitations.join");
    expect(panel).toContain("usableGroup.map");
    const assigner = fs.readFileSync(path.join(__dirname, "../components/PlaceAssigner.jsx"), "utf8");
    expect(assigner).toContain('photo.dayKey !== "unknown"');
  });
});

describe("recognition results only when complete", () => {
  const results = Array.from({ length: 8 }, (_, i) => ({ name: `Place ${i}`, score: i / 10 }));
  const nearby = [{ name: "Nearby", distanceKm: 1 }];
  test("running shows no partial options in Italy or abroad", () => {
    expect(visibleRecognitionResults({ running: true, results, nearbyProposals: nearby }))
      .toEqual({ results: [], nearbyProposals: [], total: 0, hiddenCount: 0 });
  });
  test("completed shows best five first, rest behind show more", () => {
    const visible = visibleRecognitionResults({ running: false, results, nearbyProposals: nearby });
    expect(visible.results.map((r) => r.name)).toEqual(["Place 7", "Place 6", "Place 5", "Place 4", "Place 3"]);
    expect(visible.nearbyProposals).toEqual([]);
    expect(visible.hiddenCount).toBe(4);
    expect(visibleRecognitionResults({ results, nearbyProposals: nearby, expanded: true }).results).toHaveLength(8);
  });
  test("panel keeps nearby pending until done and clears on error", () => {
    const panel = fs.readFileSync(path.join(__dirname, "../components/DinoPanel.jsx"), "utf8");
    expect(panel).toContain("const pendingNearby");
    expect(panel).toContain("visibleRecognitionResults");
    const card = fs.readFileSync(path.join(__dirname, "../components/PlaceProposalCard.jsx"), "utf8");
    expect(card).toContain('t("trips.show_more"');
    expect(panel).toContain("buildPlaceProposal");
    expect(panel).toContain("SET_PLACE_PROPOSAL");
    expect(panel).not.toContain("dino.similarity");
    expect(panel).toMatch(/catch \(runError\) \{\s+setResults\(\[\]\);\s+setNearbyProposals\(\[\]\);/);
  });
});

describe("recognition radius step", () => {
  test("radius options are an aligned grid with centre wording and 5 km default", () => {
    const fs = require("fs");
    const path = require("path");
    const panel = fs.readFileSync(path.join(__dirname, "../components/DinoPanel.jsx"), "utf8");
    expect(panel).toContain('grid grid-cols-2 gap-2 sm:grid-cols-4');
    expect(panel).toContain('t("dino.radius_from_center", selectedArea.name)');
    expect(panel).toContain('t("dino.radius_explain", radiusKm, selectedArea.name)');
    expect(panel).toContain("setRadiusKm(5)");
    const translations = fs.readFileSync(path.join(__dirname, "../i18n/translations.js"), "utf8");
    expect(translations).toContain("Quanto lontano dal centro di ${name}?");
    expect(translations).toContain("entro ${radius} km dal centro di ${name}");
  });
});
