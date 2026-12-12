import { summarizeUpload } from "./uploadNextStep";

test("single photo with place creates a trip and leads to it", () => {
  const summary = summarizeUpload(
    [{ id: "1", gps: { lat: 1, lng: 2 }, dateTaken: "2026-01-01", dayKey: "2026-01-01" }],
    { existingCount: 0 }
  );
  expect(summary).toMatchObject({
    added: 1,
    withPlace: 1,
    withoutPlace: 0,
    withoutDate: 0,
    isNewTrip: true,
    primary: { key: "view_trip", to: "/photos" },
    secondary: { key: "view_map", to: "/map" },
  });
});

test("photos without place lead to checking them, not to the map", () => {
  const summary = summarizeUpload(
    [
      { id: "1", gps: null, dateTaken: "2026-01-01", dayKey: "2026-01-01" },
      { id: "2", gps: { lat: 1, lng: 2 }, dateTaken: null, dayKey: null },
    ],
    { existingCount: 3, updatedCount: 1 }
  );
  expect(summary).toMatchObject({
    added: 2,
    updated: 1,
    withPlace: 1,
    withoutPlace: 1,
    withoutDate: 1,
    isNewTrip: false,
    primary: { key: "check_photos", to: "/photos" },
  });
});

test("existing trip is updated, not presented as new", () => {
  const summary = summarizeUpload([{ id: "1", gps: { lat: 1, lng: 2 }, dayKey: "2026-01-01" }], {
    existingCount: 5,
  });
  expect(summary.isNewTrip).toBe(false);
});
