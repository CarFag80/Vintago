import fs from "fs";
import path from "path";
import {
  mapFitSignature,
  mapPointsForActiveTrip,
  photosForActiveTrip,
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
