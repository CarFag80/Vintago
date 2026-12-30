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

test("missing place: manual indication is the only primary path", () => {
  expect(photoPlaceState({ id: "p2", gps: null, linkedStopIds: [] }, [])).toMatchObject({
    kind: "missing",
    primary: "indicate_place",
    secondary: null,
  });
});

test("photo card renders one map action and quiet change-place when found", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../components/TimelineDayCard.jsx"),
    "utf8"
  );
  expect(source).toContain('t("photo.view_map")');
  expect(source).toContain('t("photo.change_place")');
  expect(source).not.toContain("recognise");
  expect(source).not.toContain("DinoPanel");
  expect(source).toContain('buttonLabel={t("photo.indicate_another")}');
  // Details stay closed by default: no open attribute on details.
  expect(source).not.toMatch(/<details[^>]*\bopen\b/);
});

test("generic Vatican area is not a specific saved place", () => {
  const photo = { id: "v", linkedStopIds: ["area"], placeMunicipality: "Città del Vaticano", placeName: "Città del Vaticano", gps: { lat: 41.9022, lng: 12.4539 } };
  const stop = { id: "area", name: "Città del Vaticano", lat: 41.9022, lng: 12.4539, confirmed: true, photoIds: ["v"] };
  expect(photoPlaceState(photo, [stop])).toMatchObject({ kind: "saved_area", genericArea: true, primary: "correct_place", secondary: "view_map" });
});

test("legacy visual proposal is ignored, generic area stays manual to correct", () => {
  const photo = { id: "v", linkedStopIds: ["area"], placeMunicipality: "Città del Vaticano", placeProposal: { status: "needs_confirmation", candidates: [{ name: "Piazza San Pietro", lat: 41.9022, lng: 12.4568 }], primaryIndex: 0 } };
  const stop = { id: "area", name: "Città del Vaticano", placeScope: "area", lat: 41.9022, lng: 12.4539, confirmed: true };
  expect(photoPlaceState(photo, [stop])).toMatchObject({ kind: "saved_area", placeName: "Città del Vaticano", primary: "correct_place" });
});

test("invalid saved coordinates do not offer map as primary", () => {
  const photo = { id: "v", linkedStopIds: ["s"], gps: null };
  const stop = { id: "s", name: "Piazza San Pietro", placeScope: "specific", lat: null, lng: null, confirmed: true };
  expect(photoPlaceState(photo, [stop])).toMatchObject({ kind: "saved", hasValidPosition: false, primary: "correct_place" });
});

test("manual first and no visual recognition UI",()=>{
 const fs=require("fs"),path=require("path");
 const src=fs.readFileSync(path.join(__dirname,"../components/TimelineDayCard.jsx"),"utf8");
 expect(src).toContain('t("photo.manual_first")');
 expect(src).toContain("<PlaceAssigner photo={p} dayPhotos={photos} onSaved=");
 expect(src).toContain("setSavedPlace({ photoId: p.id, stop })");
 expect(src).toContain("<PlacePropagationOffer photo={p} stop={savedPlace.stop}");
 expect(src).not.toContain("experimental_recognition");
 expect(src).not.toContain("DinoPanel");
});
