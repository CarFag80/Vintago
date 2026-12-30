import {
  initialJourneyState,
  journeyReducer,
  mergePhoto,
  stopFromPhoto,
} from "./journeyReducer";
import { aggregateJourney } from "./aggregation";
import { resolveCurrentContext, tripContext } from "./currentContext";

const photo = (overrides = {}) => ({
  id: "p1",
  fileName: "IMG_1.jpg",
  gps: { lat: 42.19, lng: 12.71 },
  dateTaken: "2026-12-08T17:11:50.000Z",
  dayKey: "2026-12-08",
  status: "needs_confirmation",
  linkedStopIds: [],
  exifStatus: "gps",
  ...overrides,
});

test("confirming a GPS photo creates a stop and marks it confirmed", () => {
  const state = { ...initialJourneyState, hydrated: true, photos: [photo()] };
  const stop = stopFromPhoto(state.photos[0], "Tappa del 8 dic 2026", (p) => `${p}_1`);
  const next = journeyReducer(state, { type: "ADD_STOP", stop });
  expect(next.stops).toHaveLength(1);
  expect(next.stops[0]).toMatchObject({ source: "exif", confirmed: true, lat: 42.19 });
  expect(next.photos[0].status).toBe("confirmed");
  expect(next.photos[0].linkedStopIds).toEqual(["stop_1"]);
  // Persisted shape survives a JSON round-trip (localStorage reload).
  const reloaded = JSON.parse(JSON.stringify({ photos: next.photos, stops: next.stops }));
  expect(reloaded.photos[0].status).toBe("confirmed");
  expect(reloaded.stops[0].photoIds).toEqual(["p1"]);
});


test("confirming a GPS photo titles the stop with the precise place, not the date or city", () => {
  const precise = photo({
    placeName: "Chiesa della Trinità dei Monti, Roma",
    placePreciseName: "Chiesa della Trinità dei Monti",
    placeLocality: null,
    placeMunicipality: "Roma",
    placeKind: "amenity",
  });
  const stop = stopFromPhoto(precise, "Tappa del 27 dic 2026", (p) => `${p}_precise`);
  expect(stop).toMatchObject({
    name: "Chiesa della Trinità dei Monti",
    municipality: "Roma",
    kind: "amenity",
    placeScope: "specific",
  });
});

test("precise re-naming repairs an old generic EXIF stop but not a manual place", () => {
  const generic = {
    id: "s_generic", name: "Tappa del 27 dic 2026", lat: 41.9065, lng: 12.4833,
    photoIds: ["p1"], source: "exif", confirmed: true,
  };
  const state = {
    ...initialJourneyState, hydrated: true,
    photos: [photo({ gps: { lat: 41.9065, lng: 12.4833 }, status: "confirmed", linkedStopIds: ["s_generic"], placeName: "Roma", placeNameVersion: 6 })],
    stops: [generic],
  };
  const next = journeyReducer(state, {
    type: "UPDATE_PHOTO_PLACE", id: "p1",
    place: {
      placeName: "Chiesa della Trinità dei Monti, Roma",
      placePreciseName: "Chiesa della Trinità dei Monti",
      placeLocality: null, placeMunicipality: "Roma",
      placeKind: "amenity", placeNameVersion: 7,
    },
  });
  expect(next.stops[0]).toMatchObject({
    name: "Chiesa della Trinità dei Monti", municipality: "Roma", kind: "amenity",
  });
  expect(next.photos[0].placeNameVersion).toBe(7);
});


test("precise reprocessing also repairs a city-only automatic EXIF stop", () => {
  const state = {
    ...initialJourneyState, hydrated: true,
    photos: [photo({
      gps: { lat: 41.9065, lng: 12.4833 }, status: "confirmed",
      linkedStopIds: ["s_city"], placeName: "Roma",
      placeMunicipality: "Roma", placeNameVersion: 6,
    })],
    stops: [{
      id: "s_city", name: "Roma", municipality: "Roma",
      lat: 41.9065, lng: 12.4833, photoIds: ["p1"],
      source: "exif", confirmed: true,
    }],
  };
  const next = journeyReducer(state, {
    type: "UPDATE_PHOTO_PLACE", id: "p1",
    place: {
      placeName: "Chiesa della Trinità dei Monti, Roma",
      placePreciseName: "Chiesa della Trinità dei Monti",
      placeMunicipality: "Roma", placeKind: "amenity", placeNameVersion: 7,
    },
  });
  expect(next.stops[0].name).toBe("Chiesa della Trinità dei Monti");
});

test("precise reprocessing does not rename a named specific EXIF stop", () => {
  const state = {
    ...initialJourneyState, hydrated: true,
    photos: [photo({ status: "confirmed", linkedStopIds: ["s_named"], placeNameVersion: 6 })],
    stops: [{
      id: "s_named", name: "Piazza di Spagna", municipality: "Roma",
      lat: 41.9057, lng: 12.4823, photoIds: ["p1"],
      source: "exif", confirmed: true,
    }],
  };
  const next = journeyReducer(state, {
    type: "UPDATE_PHOTO_PLACE", id: "p1",
    place: { placeName: "Altro luogo, Roma", placePreciseName: "Altro luogo", placeNameVersion: 7 },
  });
  expect(next).toBe(state);
});

test("deleting all photos keeps manual stops, unlinked", () => {
  const stop = { id: "s1", name: "Coltodino", photoIds: ["p1"], source: "manual" };
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [photo({ status: "confirmed", linkedStopIds: ["s1"] })],
    stops: [stop],
  };
  const next = journeyReducer(state, { type: "REMOVE_ALL_PHOTOS" });
  expect(next.photos).toEqual([]);
  expect(next.stops).toEqual([{ ...stop, photoIds: [] }]);
});

test("deleting one photo unlinks it from stops without deleting them", () => {
  const stop = { id: "s1", name: "Chiesa", photoIds: ["p1", "p2"], source: "manual" };
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [photo(), photo({ id: "p2" })],
    stops: [stop],
  };
  const next = journeyReducer(state, { type: "REMOVE_PHOTO", id: "p1" });
  expect(next.photos.map((p) => p.id)).toEqual(["p2"]);
  expect(next.stops[0].photoIds).toEqual(["p2"]);
});

test("deleting the only photo removes its trip, linked manual place and context", () => {
  const stop = {
    id: "s1", name: "Via del Corso", lat: 41.9009, lng: 12.4803,
    photoIds: ["p1"], source: "manual", confirmed: true,
  };
  const independent = {
    id: "s2", name: "Luogo salvato a mano", lat: 41.9, lng: 12.48,
    photoIds: [], source: "manual", confirmed: true,
  };
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [photo({ gps: null, status: "confirmed", linkedStopIds: ["s1"] })],
    stops: [stop, independent],
    titles: { p1: "Municipio Roma 1" },
    currentContext: { kind: "trip", key: "trip:p1", photoIds: ["p1"] },
    activeTripKey: "trip:p1",
  };
  const before = aggregateJourney(state);
  expect(before.trips).toHaveLength(1);

  const next = journeyReducer(state, { type: "REMOVE_PHOTO", id: "p1" });
  expect(next.photos).toEqual([]);
  // The place created for that photo goes with it; a place saved
  // independently, with no photo ever linked, is not collateral damage.
  expect(next.stops).toEqual([independent]);
  expect(next.titles).toEqual({});

  const after = aggregateJourney(next);
  expect(after.trips).toEqual([]);
  expect(resolveCurrentContext(tripContext(before.trips[0]), after))
    .toMatchObject({ context: null, trip: null, changed: true, reason: "empty" });
});

test("deleting the only photo with zero stops removes the trip and open context", () => {
  // Exact reported case: "Viaggio del 2025-03-16 · 1 foto · 0 tappe"
  // stayed open on the world map after its single photo was deleted.
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [photo({
      gps: null,
      status: "unknown_location",
      linkedStopIds: [],
      dateTaken: "2025-03-16T12:00:00.000Z",
      dayKey: "2025-03-16",
    })],
    stops: [],
    currentContext: { kind: "trip", key: "trip:p1", photoIds: ["p1"], title: "Viaggio del 2025-03-16" },
    activeTripKey: "trip:p1",
  };
  expect(aggregateJourney(state).trips).toHaveLength(1);

  const next = journeyReducer(state, { type: "REMOVE_PHOTO", id: "p1" });
  expect(next.photos).toEqual([]);
  expect(next.stops).toEqual([]);
  expect(next.currentContext).toBeNull();
  expect(next.activeTripKey).toBeNull();
  const after = aggregateJourney(next);
  expect(after.trips).toEqual([]);
  expect(resolveCurrentContext(state.currentContext, after))
    .toMatchObject({ context: null, trip: null, changed: true, reason: "empty" });

  // A ghost context persisted by an older build is dropped on hydrate.
  const reopened = journeyReducer(initialJourneyState, {
    type: "HYDRATE",
    payload: {
      photos: [],
      stops: [],
      currentContext: state.currentContext,
      activeTripKey: "trip:p1",
    },
  });
  expect(reopened.currentContext).toBeNull();
  expect(reopened.activeTripKey).toBeNull();
});

test("deleting one of two photos keeps the shared manual place and trip", () => {
  const stop = {
    id: "s1", name: "Via del Corso", lat: 41.9009, lng: 12.4803,
    photoIds: ["p1", "p2"], source: "manual", confirmed: true,
  };
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [
      photo({ gps: null, status: "confirmed", linkedStopIds: ["s1"] }),
      photo({ id: "p2", gps: null, status: "confirmed", linkedStopIds: ["s1"] }),
    ],
    stops: [stop],
  };
  const next = journeyReducer(state, { type: "REMOVE_PHOTO", id: "p1" });
  expect(next.stops).toEqual([{ ...stop, photoIds: ["p2"] }]);
  expect(aggregateJourney(next).trips).toHaveLength(1);
});

test("hydrate removes a ghost manual place whose only photo is already gone", () => {
  const next = journeyReducer(initialJourneyState, {
    type: "HYDRATE",
    payload: {
      photos: [],
      stops: [
        { id: "ghost", name: "Via del Corso", lat: 41.9009, lng: 12.4803, photoIds: ["deleted"], source: "manual", confirmed: true },
        { id: "independent", name: "Luogo salvato a mano", lat: 41.9, lng: 12.48, photoIds: [], source: "manual", confirmed: true },
      ],
      currentContext: { kind: "trip", key: "trip:deleted", photoIds: ["deleted"] },
      activeTripKey: "trip:deleted",
    },
  });
  expect(next.stops.map((stop) => stop.id)).toEqual(["independent"]);
});

test("re-import updates diagnosis/GPS and preserves stop links", () => {
  const existing = photo({
    gps: null,
    exifStatus: "no_gps",
    status: "confirmed",
    linkedStopIds: ["s1"],
  });
  const incoming = photo({ exifStatus: "gps" });
  const merged = mergePhoto(existing, incoming);
  expect(merged.gps).toEqual({ lat: 42.19, lng: 12.71 });
  expect(merged.exifStatus).toBe("gps");
  expect(merged.linkedStopIds).toEqual(["s1"]);
  expect(merged.status).toBe("confirmed");

  // A later copy without GPS must not erase known GPS.
  const mergedBack = mergePhoto(merged, photo({ gps: null, exifStatus: "no_gps" }));
  expect(mergedBack.gps).toEqual({ lat: 42.19, lng: 12.71 });
  expect(mergedBack.status).toBe("confirmed");
});

test("upsert replaces instead of duplicating", () => {
  const state = { ...initialJourneyState, hydrated: true, photos: [photo({ gps: null })] };
  const next = journeyReducer(state, { type: "UPSERT_PHOTOS", photos: [photo()] });
  expect(next.photos).toHaveLength(1);
  expect(next.photos[0].gps).toEqual({ lat: 42.19, lng: 12.71 });
  expect(next.photos[0].status).toBe("needs_confirmation");
});

test("associating a manual stop links the group and preserves photo GPS", () => {
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [photo(), photo({ id: "p2", gps: null, exifStatus: "no_gps", status: "unknown_location" })],
  };
  const next = journeyReducer(state, {
    type: "ASSOCIATE_STOP",
    photoIds: ["p1", "p2"],
    stop: {
      id: "stop_manual",
      name: "abbazia di Farfa",
      lat: 42.222,
      lng: 12.719,
      photoIds: ["p1", "p2"],
      source: "manual",
      sourceRef: "Q123",
      confirmed: true,
    },
  });
  expect(next.stops).toHaveLength(1);
  expect(next.photos[0].gps).toEqual({ lat: 42.19, lng: 12.71 });
  expect(next.photos.map((item) => item.status)).toEqual(["confirmed", "confirmed"]);
  expect(next.photos.map((item) => item.linkedStopIds)).toEqual([["stop_manual"], ["stop_manual"]]);

  const reused = journeyReducer(next, {
    type: "ASSOCIATE_STOP",
    photoIds: ["p2"],
    stop: {
      id: "stop_new",
      name: "abbazia di Farfa",
      lat: 42.222,
      lng: 12.719,
      photoIds: ["p2"],
      source: "manual",
      sourceRef: "Q123",
      confirmed: true,
    },
  });
  expect(reused.stops).toHaveLength(1);
  expect(reused.stops[0].id).toBe("stop_manual");
  expect(reused.stops[0].photoIds).toEqual(["p1", "p2"]);
});

test("choosing a street updates the existing place instead of duplicating pin/stop", () => {
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [photo({ gps: null, status: "confirmed", linkedStopIds: ["manual1"] })],
    stops: [{ id: "manual1", name: "Tappa del 7 apr 2011", lat: 42.153, lng: 12.649, photoIds: ["p1"], source: "manual", confirmed: true }],
  };
  const next = journeyReducer(state, {
    type: "ADD_STOP",
    stop: { id: "street1", name: "Via XXIV Maggio", lat: 42.1534, lng: 12.6492, photoIds: ["p1"], source: "manual", confirmed: true },
  });
  expect(next.stops).toHaveLength(1);
  expect(next.stops[0].name).toBe("Via XXIV Maggio");
  expect(next.photos[0].linkedStopIds).toHaveLength(1);
  expect(next.photos[0].status).toBe("confirmed");
});

test("hydration migrates duplicate saved stops for the same photo", () => {
  const next = journeyReducer(initialJourneyState, {
    type: "HYDRATE",
    payload: {
      photos: [photo({ gps: null, status: "confirmed", linkedStopIds: ["a", "b"] })],
      stops: [
        { id: "a", name: "Tappa manuale", lat: 42.153, lng: 12.649, photoIds: ["p1"], source: "manual", confirmed: true },
        { id: "b", name: "Via XXIV Maggio", lat: 42.1534, lng: 12.6492, photoIds: ["p1"], source: "manual", confirmed: true },
      ],
    },
  });
  expect(next.stops).toHaveLength(1);
  expect(next.stops[0].name).toBe("Via XXIV Maggio");
  expect(next.photos[0].linkedStopIds).toHaveLength(1);
});

test("changing place keeps one stop and one link", () => {
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [photo({ gps: null, status: "confirmed", linkedStopIds: ["a"] })],
    stops: [{ id: "a", name: "Passo Corese", lat: 42.156, lng: 12.652, photoIds: ["p1"], source: "manual", confirmed: true }],
  };
  const next = journeyReducer(state, {
    type: "UPDATE_STOP",
    stop: { id: "a", name: "Via XXIV Maggio", lat: 42.1534, lng: 12.6492, photoIds: ["p1"], source: "manual", confirmed: true },
  });
  expect(next.stops).toHaveLength(1);
  expect(next.stops[0].name).toBe("Via XXIV Maggio");
  expect(next.photos[0].linkedStopIds).toEqual(["a"]);
});

test("manual date survives stripped re-import and prevails", () => {
  const manual = {
    id: "v", fileName: "v.jpg", dateTaken: "2026-06-15T08:30:00.000Z", dayKey: "2026-06-15",
    dateSource: "manual", manualDateTaken: "2026-06-15T08:30:00.000Z", manualDayKey: "2026-06-15",
    gps: { lat: 41.9022, lng: 12.4539 }, linkedStopIds: ["area"], status: "confirmed",
  };
  const stripped = { ...manual, dateTaken: null, dayKey: "unknown", dateSource: null, gps: null, linkedStopIds: [] };
  let state = journeyReducer({ ...initialJourneyState, photos: [manual], stops: [{ id: "area", name: "Città del Vaticano", lat: 41.9022, lng: 12.4539, confirmed: true, photoIds: ["v"] }] }, { type: "ADD_PHOTOS", photos: [stripped] });
  expect(state.photos[0]).toMatchObject({ dateTaken: manual.dateTaken, dayKey: "2026-06-15", dateSource: "manual" });
});

test("manual specific place replaces generic area with one linked stop", () => {
  const photo = { id: "v", linkedStopIds: ["area"], placeMunicipality: "Città del Vaticano", gps: { lat: 41.9022, lng: 12.4539 }, status: "confirmed", placeProposal: { candidates: [{ name: "Luogo sbagliato", lat: 41.9, lng: 12.45 }] } };
  const area = { id: "area", name: "Città del Vaticano", placeScope: "area", lat: 41.9022, lng: 12.4539, confirmed: true, photoIds: ["v"] };
  let state = { ...initialJourneyState, photos: [photo], stops: [area] };
  const specific = { id: "specific", name: "Piazza San Pietro", placeScope: "specific", source: "manual", lat: 41.9022, lng: 12.4568, confirmed: true, photoIds: ["v"] };
  state = journeyReducer(state, { type: "ADD_STOP", stop: specific });
  expect(state.photos[0].linkedStopIds).toHaveLength(1);
  expect(state.stops[0]).toMatchObject({ name: "Piazza San Pietro", placeScope: "specific" });
  expect(state.photos[0].placeProposal).toBeNull();
  expect(state.stops.filter((stop) => (stop.photoIds || []).includes("v"))).toHaveLength(1);
});

test("placeholder proposal and generic stop are cleaned on hydrate, real/manual data stays", () => {
  const placeholderProposal = {
    status: "needs_confirmation", primaryId: "x", areaName: "il luogo della foto",
    candidates: [{ id: "x", name: "il luogo della foto", lat: 41.9, lng: 12.45 }],
  };
  const cleaned = journeyReducer(initialJourneyState, {
    type: "HYDRATE",
    payload: {
      photos: [
        photo({ id: "p1", gps: null, status: "needs_confirmation", linkedStopIds: ["bad"], placeProposal: placeholderProposal, dateSource: "manual", manualDateTaken: "2026-12-08T17:11:50.000Z" }),
        photo({ id: "p2", gps: null, status: "confirmed", linkedStopIds: ["manual"] }),
      ],
      stops: [
        { id: "bad", name: "il luogo della foto", source: "generic_fallback", placeScope: "area", lat: 41.9, lng: 12.45, confirmed: true, photoIds: ["p1"] },
        { id: "manual", name: "il luogo della foto", source: "manual", lat: 41.9, lng: 12.45, confirmed: true, photoIds: ["p2"] },
      ],
    },
  });
  expect(cleaned.photos[0]).toMatchObject({
    linkedStopIds: [], placeProposal: null, status: "unknown_location", dateSource: "manual",
  });
  expect(cleaned.stops.map((stop) => stop.id)).toEqual(["manual"]);
  expect(cleaned.photos[1]).toMatchObject({ linkedStopIds: ["manual"], status: "confirmed" });
});

test("legacy stored visual proposal is discarded on hydrate, saved data stays", () => {
  const cleaned = journeyReducer(initialJourneyState, {
    type: "HYDRATE",
    payload: {
      photos: [photo({
        gps: null, status: "needs_confirmation",
        placeProposal: { status: "needs_confirmation", primaryId: "real", candidates: [{ id: "real", name: "Piazza di Spagna", lat: 41.9057, lng: 12.4823 }] },
      })],
      stops: [],
    },
  });
  expect(cleaned.photos[0].placeProposal).toBeNull();
  expect(cleaned.photos[0].status).toBe("unknown_location");
});

test("placeholder cannot be persisted as saved stop; legacy proposal action is ignored", () => {
  const state = { ...initialJourneyState, hydrated: true, photos: [photo({ gps: null, status: "unknown_location" })] };
  const proposed = journeyReducer(state, {
    type: "SET_PLACE_PROPOSAL", photoIds: ["p1"],
    proposal: { status: "needs_confirmation", primaryId: "x", candidates: [{ id: "x", name: "Q12345", lat: 41.9, lng: 12.45 }] },
  });
  expect(proposed.photos[0].placeProposal).toBeFalsy();
  expect(proposed.photos[0].status).toBe("unknown_location");

  const badStop = { id: "bad", name: "il luogo della foto", source: "generic_fallback", placeScope: "area", lat: 41.9, lng: 12.45, confirmed: true, photoIds: ["p1"] };
  expect(journeyReducer(state, { type: "ADD_STOP", stop: badStop })).toBe(state);
  expect(journeyReducer(state, { type: "ASSOCIATE_STOP", photoIds: ["p1"], stop: badStop })).toBe(state);
});

test("hydrate migrates legacy activeTripKey and context selection syncs it", () => {
  const hydrated = journeyReducer(initialJourneyState, {
    type: "HYDRATE",
    payload: { photos: [photo()], stops: [], activeTripKey: "trip:p1" },
  });
  expect(hydrated.currentContext).toMatchObject({ kind: "trip", key: "trip:p1" });
  const inbox = journeyReducer(hydrated, {
    type: "SET_CURRENT_CONTEXT", context: { kind: "inbox" },
  });
  expect(inbox.currentContext).toEqual({ kind: "inbox" });
  expect(inbox.activeTripKey).toBeNull();
  const cleared = journeyReducer(inbox, { type: "CLEAR_ALL" });
  expect(cleared.currentContext).toBeNull();
});

test("locality survives stop association, dedupe and GPS re-import", () => {
  const state = { ...initialJourneyState, hydrated: true, photos: [photo()] };
  const stop = {
    id: "s1", name: "Vittoriano", lat: 41.8955, lng: 12.4823,
    photoIds: ["p1"], source: "manual", confirmed: true,
    locality: "Roma", municipality: "Roma", kind: "specific", placeScope: "specific",
  };
  const next = journeyReducer(state, { type: "ADD_STOP", stop });
  expect(next.stops[0]).toMatchObject({ locality: "Roma", municipality: "Roma", kind: "specific" });

  const merged = mergePhoto(
    photo({ placeLocality: "Roma", placeMunicipality: "Roma" }),
    photo({ gps: null, exifStatus: "no_gps" })
  );
  expect(merged).toMatchObject({ placeLocality: "Roma", placeMunicipality: "Roma" });
  const corrected = mergePhoto(merged, photo({
    gps: { lat: 40.8518, lng: 14.2681 }, placeLocality: "Napoli", placeMunicipality: "Napoli",
  }));
  expect(corrected).toMatchObject({ placeLocality: "Napoli", placeMunicipality: "Napoli" });
});


test("manual Farfa correction replaces pre-existing Castelnuovo on a no-GPS photo and retitles trip", () => {
  const noGps = photo({
    gps: null,
    exifStatus: "no_gps",
    dateTaken: "2026-10-18T10:00:00.000Z",
    dayKey: "2026-10-18",
    status: "confirmed",
    linkedStopIds: ["castelnuovo"],
    placeName: "Castelnuovo di Farfa",
    placeLocality: "Castelnuovo di Farfa",
    placeMunicipality: "Castelnuovo di Farfa",
  });
  const state = {
    ...initialJourneyState,
    hydrated: true,
    photos: [noGps],
    stops: [{
      id: "castelnuovo", name: "Castelnuovo di Farfa",
      lat: 42.216, lng: 12.705, photoIds: ["p1"],
      locality: "Castelnuovo di Farfa", municipality: "Castelnuovo di Farfa",
      kind: "locality", placeScope: "specific", source: "manual", confirmed: true,
    }],
  };
  expect(aggregateJourney(state).trips[0].title).toBe("Castelnuovo di Farfa");

  const next = journeyReducer(state, {
    type: "ADD_STOP",
    stop: {
      id: "farfa", name: "Farfa", lat: 42.222, lng: 12.719, photoIds: ["p1"],
      locality: "Farfa", municipality: "Fara in Sabina",
      kind: "locality", placeScope: "area", source: "manual", confirmed: true,
    },
  });

  expect(next.photos[0].gps).toBeNull();
  expect(next.photos[0].linkedStopIds).toEqual(["farfa"]);
  expect(next.stops).toHaveLength(1);
  expect(next.stops[0]).toMatchObject({
    id: "farfa", name: "Farfa", locality: "Farfa",
    municipality: "Fara in Sabina", photoIds: ["p1"],
  });
  expect(aggregateJourney(next).trips[0]).toMatchObject({
    title: "Farfa", subtitle: "",
  });

  // A late reverse-geocode label cannot overwrite the manual correction.
  const late = journeyReducer(next, {
    type: "UPDATE_PHOTO_PLACE", id: "p1",
    place: { placeName: "Castelnuovo di Farfa", placeLocality: "Castelnuovo di Farfa", placeMunicipality: "Castelnuovo di Farfa" },
  });
  expect(late).toBe(next);
  expect(aggregateJourney(late).trips[0].title).toBe("Farfa");
});

test("manual Farfa area with provider locality Castelnuovo titles trip Farfa, existing data migrates", () => {
  // Real saved shape behind the 1.0.6 screenshot: badge "Area
  // salvata: Farfa" but trip titled Castelnuovo di Farfa, because
  // the search result carried locality Castelnuovo di Farfa.
  const savedPhoto = photo({
    gps: null, exifStatus: "no_gps",
    dateTaken: "2026-10-18T17:31:00.000Z", dayKey: "2026-10-18",
    status: "confirmed", linkedStopIds: ["farfa"],
  });
  const savedStop = {
    id: "farfa", name: "Farfa", lat: 42.222, lng: 12.719, photoIds: ["p1"],
    locality: "Castelnuovo di Farfa", municipality: "Fara in Sabina",
    kind: "locality", placeScope: "area", source: "manual", confirmed: true,
  };
  // Even before migration, aggregation must not title it Castelnuovo.
  expect(aggregateJourney({ photos: [savedPhoto], stops: [savedStop] }).trips[0].title).toBe("Farfa");
  // Hydrate migrates the persisted stop itself.
  const hydrated = journeyReducer(initialJourneyState, {
    type: "HYDRATE",
    payload: { photos: [savedPhoto], stops: [savedStop], titles: {} },
  });
  expect(hydrated.stops[0]).toMatchObject({ name: "Farfa", locality: "Farfa", municipality: "Fara in Sabina" });
  expect(aggregateJourney(hydrated).trips[0].title).toBe("Farfa");
  // A manual trip title chosen by the user is never touched.
  const renamed = journeyReducer(initialJourneyState, {
    type: "HYDRATE",
    payload: { photos: [savedPhoto], stops: [savedStop], titles: { p1: "Weekend a Farfa" } },
  });
  expect(renamed.titles).toEqual({ p1: "Weekend a Farfa" });
  expect(aggregateJourney(renamed).trips[0]).toMatchObject({ title: "Weekend a Farfa", titleSource: "manual" });
  // New manual selection carrying the provider locality is stored clean.
  const selected = journeyReducer(
    { ...initialJourneyState, hydrated: true, photos: [{ ...savedPhoto, linkedStopIds: [] }], stops: [] },
    { type: "ADD_STOP", stop: { ...savedStop } }
  );
  expect(selected.stops[0].locality).toBe("Farfa");
  expect(aggregateJourney(selected).trips[0].title).toBe("Farfa");
});
