import fs from "fs";
import path from "path";
import {
  contextForPhoto,
  contextPhotos,
  initialContext,
  migrateLegacyContext,
  resolveCurrentContext,
  specialContext,
  tripContext,
} from "./currentContext";

const trip = (key, photoIds, startAt = "2026-01-01T10:00:00.000Z") => ({
  key,
  photoIds,
  photos: photoIds.map((id) => ({ id })),
  startAt,
  endAt: startAt,
  title: key,
});
const agg = (trips, inbox = [], home = []) => ({
  trips,
  inbox: { photoIds: inbox, photos: inbox.map((id) => ({ id })) },
  home: { photoIds: home, photos: home.map((id) => ({ id })) },
});

test("legacy activeTripKey migrates to an explicit trip context", () => {
  expect(migrateLegacyContext("trip:a")).toMatchObject({ kind: "trip", key: "trip:a" });
  expect(migrateLegacyContext(null)).toBeNull();
});

test("initial context is the only special section when there is no trip", () => {
  expect(initialContext(agg([], ["x"]))).toEqual(specialContext("inbox"));
  expect(initialContext(agg([], [], ["h"]))).toEqual(specialContext("home"));
  expect(initialContext(agg([trip("trip:a", ["a"])]))).toMatchObject({ kind: "trip", key: "trip:a" });
  expect(initialContext(agg([]))).toBeNull();
});

test("changed trip key follows the greatest photo overlap, not the last trip", () => {
  const stored = tripContext(trip("trip:old", ["a", "b", "c"]));
  const result = resolveCurrentContext(stored, agg([
    trip("trip:new", ["a", "b", "c", "d"]),
    trip("trip:last", ["z"], "2026-02-01T10:00:00.000Z"),
  ]));
  expect(result.context).toMatchObject({ kind: "trip", key: "trip:new" });
  expect(result.changed).toBe(true);
});

test("merge and split resolve by overlap; deletion announces nearest context", () => {
  const stored = tripContext(trip("trip:a", ["a", "b"]));
  expect(resolveCurrentContext(stored, agg([trip("trip:merged", ["a", "b", "c"])]))).toMatchObject({
    context: { key: "trip:merged" }, changed: true,
  });
  expect(resolveCurrentContext(stored, agg([
    trip("trip:left", ["a"]), trip("trip:right", ["b"]),
  ])).context.key).toBe("trip:left");

  const deleted = resolveCurrentContext(
    { ...stored, startAt: "2026-01-10T10:00:00.000Z", endAt: "2026-01-10T10:00:00.000Z" },
    agg([
      trip("trip:far", ["z"], "2026-03-01T10:00:00.000Z"),
      trip("trip:near", ["y"], "2026-01-12T10:00:00.000Z"),
    ])
  );
  expect(deleted).toMatchObject({ context: { key: "trip:near" }, changed: true });
});

test("emptying inbox or home moves to a real context with a change flag", () => {
  const trips = [trip("trip:a", ["a"])];
  expect(resolveCurrentContext(specialContext("inbox"), agg(trips))).toMatchObject({
    context: { kind: "trip", key: "trip:a" }, changed: true,
  });
  expect(resolveCurrentContext(specialContext("home"), agg([], ["x"]))).toMatchObject({
    context: { kind: "inbox" }, changed: true,
  });
});

test("context photos and focused photo context are explicit", () => {
  const photos = [{ id: "a" }, { id: "x" }, { id: "h" }];
  const aggregation = agg([trip("trip:a", ["a"])], ["x"], ["h"]);
  expect(contextPhotos(specialContext("inbox"), aggregation).map((p) => p.id)).toEqual(["x"]);
  expect(contextForPhoto("x", aggregation)).toEqual(specialContext("inbox"));
  expect(contextForPhoto("h", aggregation)).toEqual(specialContext("home"));
  expect(contextForPhoto("a", aggregation)).toMatchObject({ kind: "trip", key: "trip:a" });
});

test("context header and selector are present on Photos, Map and Summary", () => {
  const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");
  for (const page of ["../pages/Timeline.jsx", "../pages/MapPage.jsx", "../pages/Summary.jsx"]) {
    expect(read(page)).toContain("<TripBar />");
  }
  const bar = read("../components/TripBar.jsx");
  expect(bar).toContain('t("context.open_trip")');
  expect(bar).toContain('t("context.change")');
  expect(bar).toContain('t("context.your_trips")');
  expect(bar).toContain('t("context.not_trips")');
  expect(bar).toContain('t("context.open_now")');
  expect(bar).toContain('role="dialog"');
  expect(bar).toContain('event.key === "Escape"');
  expect(bar).not.toContain("Stai guardando");
  const home = read("../pages/Home.jsx");
  expect(home).toContain('t("context.open_now")');
  expect(home).toContain('t("context.not_trips")');
  const add = home.slice(home.indexOf("function AddPage"));
  expect(add).not.toContain("<HomeSettings");
  expect(add).not.toContain("home.hero_title");
});
