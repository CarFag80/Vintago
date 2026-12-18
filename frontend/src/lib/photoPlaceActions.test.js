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

test("generic Vatican area is not a specific saved place", () => {
  const photo = { id: "v", linkedStopIds: ["area"], placeMunicipality: "Città del Vaticano", placeName: "Città del Vaticano", gps: { lat: 41.9022, lng: 12.4539 } };
  const stop = { id: "area", name: "Città del Vaticano", lat: 41.9022, lng: 12.4539, confirmed: true, photoIds: ["v"] };
  expect(photoPlaceState(photo, [stop])).toMatchObject({ kind: "saved_area", genericArea: true, primary: "recognise_specific", secondary: "view_map" });
});

test("specific proposal wins over generic area but remains unconfirmed", () => {
  const photo = { id: "v", linkedStopIds: ["area"], placeMunicipality: "Città del Vaticano", placeProposal: { status: "needs_confirmation", candidates: [{ name: "Piazza San Pietro", lat: 41.9022, lng: 12.4568 }], primaryIndex: 0 } };
  const stop = { id: "area", name: "Città del Vaticano", placeScope: "area", lat: 41.9022, lng: 12.4539, confirmed: true };
  expect(photoPlaceState(photo, [stop])).toMatchObject({ kind: "proposed", placeName: "Piazza San Pietro", primary: "confirm_place" });
});

test("invalid saved coordinates do not offer map as primary", () => {
  const photo = { id: "v", linkedStopIds: ["s"], gps: null };
  const stop = { id: "s", name: "Piazza San Pietro", placeScope: "specific", lat: null, lng: null, confirmed: true };
  expect(photoPlaceState(photo, [stop])).toMatchObject({ kind: "saved", hasValidPosition: false, primary: "correct_place" });
});
