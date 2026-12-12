import fs from "fs";
import path from "path";
import { photoPlaceState } from "./photoPlaceActions";

const castellabate = {
  id: "p1",
  gps: { lat: 40.28, lng: 14.95 },
  placeName: "Castellabate",
  linkedStopIds: [],
};

test("place already found: one primary next step, change stays secondary", () => {
  expect(photoPlaceState(castellabate, [])).toMatchObject({
    kind: "found",
    placeName: "Castellabate",
    primary: "view_map",
    secondary: "change_place",
  });
});

test("saved place: view map primary, change secondary", () => {
  const stop = { id: "s1", name: "Via XXIV Maggio", confirmed: true, photoIds: ["p1"] };
  expect(photoPlaceState({ ...castellabate, linkedStopIds: ["s1"] }, [stop])).toMatchObject({
    kind: "saved",
    placeName: "Via XXIV Maggio",
    primary: "view_map",
    secondary: "change_place",
  });
});

test("proposed place: confirm is the single primary step", () => {
  const stop = { id: "s1", name: "Castellabate", confirmed: false, photoIds: ["p1"] };
  expect(photoPlaceState({ ...castellabate, linkedStopIds: ["s1"] }, [stop])).toMatchObject({
    kind: "proposed",
    primary: "confirm_place",
    secondary: "change_place",
  });
});

test("missing place: indicate primary, recognition secondary in same flow", () => {
  expect(photoPlaceState({ id: "p2", gps: null, linkedStopIds: [] }, [])).toMatchObject({
    kind: "missing",
    primary: "indicate_place",
    secondary: "recognise_place",
  });
});

test("photo card never renders recognise + indicate as two big competing actions when found", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../components/TimelineDayCard.jsx"),
    "utf8"
  );
  expect(source).toContain('t("photo.view_map")');
  expect(source).toContain('t("photo.change_place")');
  expect(source).toContain('buttonLabel={t("photo.recognise_again")}');
  expect(source).toContain('buttonLabel={t("photo.indicate_another")}');
  // Details stay closed by default: no open attribute on details.
  expect(source).not.toMatch(/<details[^>]*\bopen\b/);
});
