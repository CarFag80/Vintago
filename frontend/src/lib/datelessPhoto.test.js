import { buildManualPhotoDate, isDatelessPhoto } from "./datelessPhoto";
import { aggregateJourney } from "./aggregation";

test("manual date uses midday when the hour is unknown", () => {
  const result = buildManualPhotoDate("2026-06-15", "", new Date("2026-12-18T12:00:00Z"));
  expect(result).toMatchObject({
    dayKey: "2026-06-15",
    dateSource: "manual",
    manualDayKey: "2026-06-15",
    manualTimeKnown: false,
  });
  expect(new Date(result.dateTaken).getHours()).toBe(12);
});

test("manual date rejects impossible and future dates", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  expect(buildManualPhotoDate("2026-02-31", "", now)).toBeNull();
  expect(buildManualPhotoDate("2027-01-01", "", now)).toBeNull();
  expect(buildManualPhotoDate("15/06/2026", "", now)).toBeNull();
});

test("dateless detection and manual date aggregation", () => {
  const undated = { id: "vatican", dateTaken: null, dayKey: "unknown", gps: { lat: 41.9022, lng: 12.4539 }, linkedStopIds: ["area"] };
  expect(isDatelessPhoto(undated)).toBe(true);
  expect(aggregateJourney({ photos: [undated] }).inbox.photoIds).toEqual(["vatican"]);

  const dated = { ...undated, ...buildManualPhotoDate("2026-06-15", "10:30", new Date("2026-12-18T12:00:00Z")) };
  const result = aggregateJourney({ photos: [dated] });
  expect(isDatelessPhoto(dated)).toBe(false);
  expect(result.inbox.photoIds).toEqual([]);
  expect(result.trips[0].photoIds).toEqual(["vatican"]);
});

import { movePhotoToTrip } from "./aggregation";

test("dateless Vatican photo assigned to an existing trip persists after reload shape", () => {
  const dated = { id: "a", dateTaken: "2026-06-15T10:00:00.000Z", dayKey: "2026-06-15", gps: { lat: 41.9, lng: 12.45 }, linkedStopIds: [] };
  const vatican = { id: "v", dateTaken: null, dayKey: "unknown", gps: { lat: 41.9022, lng: 12.4539 }, linkedStopIds: ["area"] };
  const before = aggregateJourney({ photos: [dated, vatican] });
  expect(before.inbox.photoIds).toEqual(["v"]);
  const corrections = movePhotoToTrip({ mergePairs: [], splitAt: [], movePhoto: {} }, "v", before.trips[0].key);
  const reloaded = JSON.parse(JSON.stringify(corrections));
  const after = aggregateJourney({ photos: [dated, vatican], corrections: reloaded });
  expect(after.inbox.photoIds).toEqual([]);
  expect(after.trips[0].photoIds).toContain("v");
});

test("unknown dayKey always offers manual date entry, even with a parseable stored date", () => {
  expect(isDatelessPhoto({ id: "x", dateTaken: "2026-06-15T10:00:00.000Z", dayKey: "unknown" })).toBe(true);
  expect(isDatelessPhoto({ id: "x", dateTaken: "2026-06-15T10:00:00.000Z", dayKey: null })).toBe(true);
  expect(isDatelessPhoto({ id: "x", dateTaken: "not-a-date", dayKey: "2026-06-15" })).toBe(true);
});

test("manual date recalculates trip and enables the 3-hour place propagation window", async () => {
  const { nearbyUnplacedPhotos } = await import("./placePropagation");
  const undated = { id: "u", dateTaken: null, dayKey: "unknown", gps: null, linkedStopIds: [] };
  const nearby = { id: "n", dateTaken: "2026-06-15T12:00:00", dayKey: "2026-06-15", gps: null, linkedStopIds: [] };
  const far = { id: "f", dateTaken: "2026-06-15T20:00:00", dayKey: "2026-06-15", gps: null, linkedStopIds: [] };
  // Without a date there is no propagation window at all.
  expect(nearbyUnplacedPhotos([undated, nearby], undated, ["u"], 3, { name: "Roma" })).toEqual([]);
  const dated = { ...undated, ...buildManualPhotoDate("2026-06-15", "10:30", new Date("2026-12-18T12:00:00Z")) };
  const result = aggregateJourney({ photos: [dated, nearby, far] });
  expect(result.inbox.photoIds).toEqual([]);
  expect(result.trips[0].photoIds).toContain("u");
  expect(nearbyUnplacedPhotos([dated, nearby, far], dated, ["u"], 3, { name: "Roma" }).map((p) => p.id)).toEqual(["n"]);
});
