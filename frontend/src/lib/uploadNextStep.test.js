import { buildUploadSummary, summarizeUpload } from "./uploadNextStep";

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
    primary: { key: "view_trip", to: "/photos?photo=1&added=1" },
    secondary: { key: "view_map", to: "/map?photo=1" },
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
    primary: { key: "check_photos", to: "/photos?photo=1&added=1" },
  });
});

test("existing trip is updated, not presented as new", () => {
  const summary = summarizeUpload([{ id: "1", gps: { lat: 1, lng: 2 }, dayKey: "2026-01-01" }], {
    existingCount: 5,
  });
  expect(summary.isNewTrip).toBe(false);
});

describe("real upload destinations", () => {
  const photo = (id, dateTaken, extra = {}) => ({
    id,
    fileName: `${id}.jpg`,
    dateTaken,
    dayKey: dateTaken ? dateTaken.slice(0, 10) : "unknown",
    gps: null,
    linkedStopIds: [],
    ...extra,
  });
  const stateWith = (photos, extra = {}) => ({
    photos,
    stops: [],
    home: null,
    corrections: { mergePairs: [], splitAt: [], movePhoto: {} },
    titles: {},
    activeTripKey: "trip:paris",
    ...extra,
  });
  const paris = photo("paris", "2026-12-01T10:00:00.000Z", {
    gps: { lat: 48.8566, lng: 2.3522 }, placeName: "Parigi",
  });
  const rome = photo("rome", "2026-12-18T10:00:00.000Z", {
    gps: { lat: 41.9028, lng: 12.4964 }, placeName: "Roma",
  });

  test("same-day photo names and targets the corresponding trip, not the viewed one", () => {
    const summary = buildUploadSummary(
      [photo("new-rome", "2026-12-18T17:11:00.000Z")],
      stateWith([paris, rome])
    );
    expect(summary.primaryDestination).toMatchObject({
      kind: "trip", tripKey: "trip:rome", title: "Roma", isNewTrip: false,
      freshCount: 1, updatedCount: 0, withPlace: 0, withoutPlace: 1, needsAction: true,
      to: "/photos?photo=new-rome&added=1",
    });
    expect(summary).toMatchObject({ withPlace: 0, withoutPlace: 1 });
    expect(summary.primary.to).toBe("/photos?photo=new-rome&added=1");
  });

  test("older same-day photo still targets the trip after its key changes", () => {
    const summary = buildUploadSummary(
      [photo("earlier", "2026-12-18T09:00:00.000Z", { gps: { lat: 41.9, lng: 12.49 } })],
      stateWith([paris, rome])
    );
    expect(summary.primaryDestination).toMatchObject({
      kind: "trip", tripKey: "trip:earlier", isNewTrip: false,
      to: "/photos?photo=earlier&added=1", mapTo: "/map?photo=earlier",
    });
  });

  test("new trip, inbox and home destinations are explicit", () => {
    const newTrip = buildUploadSummary(
      [photo("naples", "2027-01-20T10:00:00.000Z", { gps: { lat: 40.85, lng: 14.27 }, placeName: "Napoli" })],
      stateWith([rome])
    );
    expect(newTrip.primaryDestination).toMatchObject({ kind: "trip", isNewTrip: true, title: "Napoli" });

    const inbox = buildUploadSummary([photo("undated", null)], stateWith([rome]));
    expect(inbox.primaryDestination).toMatchObject({ kind: "inbox", needsAction: true, withoutDate: 1 });

    const home = buildUploadSummary(
      [photo("home-photo", "2026-12-19T10:00:00.000Z", { gps: { lat: 42.2, lng: 12.71 } })],
      stateWith([rome], { home: { name: "Coltodino", lat: 42.2, lng: 12.71, radiusKm: 1 } })
    );
    expect(home.primaryDestination).toMatchObject({ kind: "home", needsAction: false });
  });

  test("multiple destinations are counted and action-needed inbox is primary", () => {
    const summary = buildUploadSummary([
      photo("rome-2", "2026-12-18T12:00:00.000Z", { gps: { lat: 41.9, lng: 12.49 } }),
      photo("paris-2", "2026-12-01T12:00:00.000Z", { gps: { lat: 48.85, lng: 2.35 } }),
      photo("undated", null),
    ], stateWith([paris, rome]));
    expect(summary.destinations.map((d) => [d.kind, d.title, d.count])).toEqual([
      ["inbox", null, 1],
      ["trip", "Parigi", 1],
      ["trip", "Roma", 1],
    ]);
    expect(summary.primaryDestination.kind).toBe("inbox");
    expect(summary.secondary.to).toMatch(/^\/map\?photo=/);
  });

  test("re-import is updated in its real trip and manual date prevails", () => {
    const existing = photo("manual", "2026-12-18T10:00:00.000Z", {
      dateSource: "manual", manualDateTaken: "2026-12-18T10:00:00.000Z",
      gps: { lat: 41.9, lng: 12.49 }, placeName: "Roma",
    });
    const summary = buildUploadSummary(
      [photo("manual", null)],
      stateWith([paris, existing])
    );
    expect(summary).toMatchObject({ added: 0, updated: 1, withoutDate: 0 });
    expect(summary.primaryDestination).toMatchObject({
      kind: "trip", title: "Roma", freshCount: 0, updatedCount: 1,
    });
  });
});
