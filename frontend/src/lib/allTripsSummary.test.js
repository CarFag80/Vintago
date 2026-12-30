import fs from "fs";
import path from "path";
import { buildAllTripsSummary } from "./allTripsSummary";

const read = (relative) => fs.readFileSync(path.join(__dirname, "..", relative), "utf8");

function trip(key, title, startAt, endAt, photos, routePoints, visits = []) {
  return { key, title, startAt, endAt, photos, photoIds: photos.map((p) => p.id), routePoints, visits };
}

test("overview totals every trip together and excludes inbox/home", () => {
  const aggregation = {
    trips: [
      trip("trip:a", "Roma", "2026-12-27T10:00:00.000Z", "2026-12-27T12:00:00.000Z", [
        { id: "a", dayKey: "2026-12-27", gps: { lat: 41.9, lng: 12.48 }, linkedStopIds: ["corso"] },
        { id: "b", dayKey: "2026-12-27", gps: null, linkedStopIds: ["colonna"] },
      ], [
        { lat: 41.9009, lng: 12.4803, name: "Via del Corso", stopId: "corso", photoId: "a" },
        { lat: 41.9005, lng: 12.4799, name: "Piazza Colonna", stopId: "colonna", photoId: "b" },
      ], [{ confirmed: true }, { confirmed: true }]),
      trip("trip:c", "Fiumicino", "2025-08-15T10:00:00.000Z", "2025-08-15T11:00:00.000Z", [
        { id: "c", dayKey: "2025-08-15", gps: { lat: 41.77, lng: 12.25 }, linkedStopIds: ["fiumicino"] },
        { id: "d", dayKey: "2025-08-15", gps: null, linkedStopIds: ["corso"] },
      ], [
        // Same saved place revisited on another trip: one place overall,
        // but a stop in each trip's own count.
        { lat: 41.9009, lng: 12.4803, name: "Via del Corso", stopId: "corso", photoId: "c" },
        { lat: 41.77, lng: 12.25, name: "Fiumicino", stopId: null, photoId: "c" },
      ], [{ confirmed: true }]),
    ],
    inbox: { photos: [{ id: "x" }], photoIds: ["x"] },
    home: { photos: [{ id: "y" }, { id: "z" }], photoIds: ["y", "z"] },
  };
  const stops = [
    { id: "corso", name: "Via del Corso", lat: 41.9009, lng: 12.4803, photoIds: ["a", "d"], confirmed: true },
    { id: "colonna", name: "Piazza Colonna", lat: 41.9005, lng: 12.4799, photoIds: ["b"], confirmed: true },
    { id: "fiumicino", name: "Fiumicino", lat: 41.77, lng: 12.25, photoIds: ["c"], confirmed: true },
  ];
  const overview = buildAllTripsSummary(aggregation, stops);
  expect(overview.tripCount).toBe(2);
  expect(overview.photoCount).toBe(4);
  expect(overview.stopCount).toBe(4);
  expect(overview.placeCount).toBe(3);
  expect(overview.days).toBe(2);
  expect(overview.withPlace).toBe(4);
  expect(overview.startAt).toBe("2025-08-15T10:00:00.000Z");
  expect(overview.endAt).toBe("2026-12-27T12:00:00.000Z");
  expect(overview.points).toHaveLength(4);
  expect(overview.points.map((p) => p.tripKey)).toEqual(["trip:a", "trip:a", "trip:c", "trip:c"]);
  expect(overview.inboxCount).toBe(1);
  expect(overview.homeCount).toBe(2);
  expect(overview.trips.map((row) => [row.photoCount, row.stopCount, row.placeCount]))
    .toEqual([[2, 2, 2], [2, 2, 2]]);
});

test("overview with no trips is honestly empty", () => {
  const overview = buildAllTripsSummary({
    trips: [],
    inbox: { photos: [{ id: "x" }], photoIds: ["x"] },
    home: { photos: [], photoIds: [] },
  }, []);
  expect(overview).toMatchObject({
    tripCount: 0, photoCount: 0, stopCount: 0, placeCount: 0,
    startAt: null, endAt: null, points: [], trips: [], inboxCount: 1,
  });
});

test("Summary page is all-trips overview plus separate open-trip detail", () => {
  const page = read("pages/Summary.jsx");
  expect(page).toContain('data-testid="all-trips-overview"');
  expect(page).toContain('t("summary.all_title")');
  expect(page).toContain("<AllTripsMap overview={overview} />");
  expect(page).toContain('data-testid="all-trips-list"');
  expect(page).toContain("tripCoverPhoto(trip)");
  expect(page).toContain('dispatch({ type: "SET_CURRENT_CONTEXT", context: tripContext(trip) })');
  expect(page).toContain('to="/photos"');
  expect(page).toContain('data-testid="open-context-summary"');
  expect(page).toContain('t("summary.open_section")');
  expect(page).toContain('heightClassName="summary-map-frame"');
  expect(page).toContain("<TripBar />");
  // Overview comes before the open-trip detail.
  expect(page.indexOf("all-trips-overview")).toBeLessThan(page.indexOf("open-context-summary"));

  const map = read("components/AllTripsMap.jsx");
  expect(map).toContain('data-testid="all-trips-map"');
  expect(map).toContain("segment.length >= 2");
  expect(map).toContain('t("summary.open_trip")');
  expect(map).not.toContain("Trash2");
  expect(map).not.toContain("REMOVE_PHOTO");

  const css = read("index.css");
  expect(css).toContain(".all-trips-map-frame");
});
