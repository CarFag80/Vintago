import fs from "fs";
import path from "path";
import {
  hasVisibleRoute,
  mapFitSignature,
  mapPointsForActiveTrip,
  photosForActiveTrip,
  routePointsForActiveTrip,
  focusedPhotoMapData,
  stopsForActiveTrip,
} from "./activeTripMap";

const castellabatePhoto = {
  id: "castellabate",
  gps: { lat: 40.28, lng: 14.95 },
  placeName: "Castellabate",
  linkedStopIds: [],
};
const viaPhoto = {
  id: "via",
  gps: null,
  linkedStopIds: ["stop-via"],
};
const photos = [castellabatePhoto, viaPhoto];
const stops = [
  { id: "stop-via", name: "Via XXIV Maggio", lat: 42.12, lng: 12.68, photoIds: ["via"] },
];
const castellabateTrip = { key: "trip:castellabate", photoIds: ["castellabate"] };
const viaTrip = { key: "trip:via", photoIds: ["via"] };

test("switching viewed trip filters photos and side-panel stops to that trip", () => {
  expect(photosForActiveTrip(photos, castellabateTrip).map((p) => p.id)).toEqual(["castellabate"]);
  // The Via XXIV Maggio panel must not appear while viewing Castellabate.
  expect(stopsForActiveTrip(stops, photos, castellabateTrip)).toEqual([]);
  expect(stopsForActiveTrip(stops, photos, viaTrip).map((s) => s.name)).toEqual(["Via XXIV Maggio"]);
});

test("single-place trip frames exactly one pin", () => {
  const points = mapPointsForActiveTrip({
    photos: photosForActiveTrip(photos, castellabateTrip),
    stops: stopsForActiveTrip(stops, photos, castellabateTrip),
    routePoints: [{ lat: 40.28, lng: 14.95 }],
  });
  expect(points).toEqual([{ lat: 40.28, lng: 14.95 }]);
});

test("multi-place trip frames every route point once", () => {
  const points = mapPointsForActiveTrip({
    photos: [],
    stops: [],
    routePoints: [
      { lat: 40.28, lng: 14.95 },
      { lat: 40.45, lng: 15.0 },
      { lat: 40.28, lng: 14.95 },
    ],
  });
  expect(points).toHaveLength(2);
});

test("fit signature changes on trip switch and explicit request, not on re-render", () => {
  const points = [{ lat: 40.28, lng: 14.95 }];
  const first = mapFitSignature(castellabateTrip.key, points, 0);
  expect(mapFitSignature(castellabateTrip.key, [...points], 0)).toBe(first);
  expect(mapFitSignature(viaTrip.key, points, 0)).not.toBe(first);
  expect(mapFitSignature(castellabateTrip.key, points, 1)).not.toBe(first);
});

test("route legend applies only with at least two different places", () => {
  // Single pin (Farfa screenshot): no line, no legend, no hide control.
  expect(hasVisibleRoute([{ lat: 42.22, lng: 12.68 }])).toBe(false);
  // Repeated photos of the same place still make no line.
  expect(
    hasVisibleRoute([
      { lat: 42.22, lng: 12.68 },
      { lat: 42.22, lng: 12.68 },
    ])
  ).toBe(false);
  expect(
    hasVisibleRoute([
      { lat: 42.22, lng: 12.68 },
      { lat: 42.3, lng: 12.7 },
    ])
  ).toBe(true);
  expect(hasVisibleRoute([])).toBe(false);
  // Invalid coordinates never create a route.
  expect(hasVisibleRoute([{ lat: 999, lng: 0 }, { lat: 42.3, lng: 12.7 }])).toBe(false);
});

test("route points come from the trip, falling back to its stops in date order", () => {
  const trip = { routePoints: [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }] };
  expect(routePointsForActiveTrip(trip, [])).toHaveLength(2);
  const fromStops = routePointsForActiveTrip({ key: "t" }, [
    { id: "b", lat: 3, lng: 4, date: "2026-01-02" },
    { id: "a", lat: 1, lng: 2, date: "2026-01-01" },
    { id: "c", lat: null, lng: null, date: "2026-01-03" },
  ]);
  expect(fromStops.map((p) => p.id)).toEqual(["a", "b"]);
});

test("route legend is full width above the buttons, never squeezed beside them", () => {
  const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");
  const page = read("../pages/MapPage.jsx");
  expect(page).toContain('data-testid="map-route-controls"');
  expect(page).toContain("flex flex-col gap-3");
  expect(page).toContain('className="w-full text-sm leading-relaxed');
  expect(page).toContain("routeVisible &&");
  // The old side-by-side layout that wrapped the legend word by word.
  expect(page).not.toContain("min-w-0 flex-1 text-sm text-vintago-ink-soft");
  expect(page).not.toContain("flex shrink-0 flex-wrap gap-2");
});

test("map components are scoped to the active trip and frame with padding", () => {
  const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");
  const map = read("../components/JourneyMap.jsx");
  expect(map).toContain("photosForActiveTrip");
  expect(map).toContain("stopsForActiveTrip");
  expect(map).toContain("mapFitSignature");
  expect(map).toContain("flyToBounds");
  expect(map).toContain("padding");
  expect(read("../components/StopsList.jsx")).toContain("stopsForActiveTrip");
  expect(read("../components/ConfirmStopsList.jsx")).toContain("photosForActiveTrip");
  expect(read("../pages/MapPage.jsx")).toContain('t("trips.fit_trip")');
});


test("focused inbox Vatican photo shows only itself without a dated trip", () => {
  const photo = { id: "v", linkedStopIds: ["area"], gps: { lat: 41.9022, lng: 12.4539 } };
  const other = { id: "o", linkedStopIds: ["other"], gps: { lat: 42, lng: 13 } };
  const stops = [
    { id: "area", name: "Città del Vaticano", lat: 41.9022, lng: 12.4539, photoIds: ["v"] },
    { id: "other", name: "Altro", lat: 42, lng: 13, photoIds: ["o"] },
  ];
  const aggregation = { trips: [], inbox: { photoIds: ["v"] }, home: { photoIds: [] } };
  const result = focusedPhotoMapData({ photos: [photo, other], stops, aggregation, activeTrip: null, photoId: "v" });
  expect(result.bucket).toBe("inbox");
  expect(result.photos.map((p) => p.id)).toEqual(["v"]);
  expect(result.stops.map((s) => s.id)).toEqual(["area"]);
  expect(result.routePoints).toEqual([]);
  expect(result.point).toMatchObject({ lat: 41.9022, lng: 12.4539, photoId: "v" });
});

test("focused photo does not leak another active trip", () => {
  const vatican = { id: "v", linkedStopIds: ["area"], gps: { lat: 41.9022, lng: 12.4539 } };
  const other = { id: "o", linkedStopIds: ["other"], gps: { lat: 42, lng: 13 } };
  const stops = [
    { id: "area", name: "Città del Vaticano", lat: 41.9022, lng: 12.4539, photoIds: ["v"] },
    { id: "other", name: "Altro", lat: 42, lng: 13, photoIds: ["o"] },
  ];
  const aggregation = { trips: [{ key: "trip-1", photoIds: ["o"], stopIds: ["other"] }], inbox: { photoIds: ["v"] }, home: { photoIds: [] } };
  const result = focusedPhotoMapData({ photos: [vatican, other], stops, aggregation, activeTrip: aggregation.trips[0], photoId: "v" });
  expect(result.isActiveTrip).toBe(false);
  expect(result.photos).toEqual([vatican]);
  expect(result.stops.map((s) => s.id)).toEqual(["area"]);
});
