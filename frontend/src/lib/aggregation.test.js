import {
  aggregateJourney,
  answerBoundary,
  buildRoutePoints,
  buildVisits,
  classifyGap,
  cleanupAggregationState,
  emptyCorrections,
  haversineKm,
  movePhotoToTrip,
  renameTrip,
} from "./aggregation";

const H = 3600 * 1000;
const T0 = Date.parse("2026-01-01T10:00:00.000Z");
const at = (hours) => new Date(T0 + hours * H).toISOString();

// Two generic places ~55 km apart, plus a home base.
const PLACE_A = { lat: 45.0, lng: 9.0 };
const PLACE_B = { lat: 45.5, lng: 9.0 };
const HOME = { name: "Casa", lat: 44.0, lng: 9.0, radiusKm: 1 };

const photo = (id, hours, gps = PLACE_A, overrides = {}) => ({
  id,
  dateTaken: hours == null ? null : at(hours),
  gps,
  linkedStopIds: [],
  status: gps ? "needs_confirmation" : "unknown_location",
  ...overrides,
});

const stop = (id, name, pos, photoIds) => ({
  id,
  name,
  lat: pos.lat,
  lng: pos.lng,
  photoIds,
  confirmed: true,
});

test("classifyGap thresholds: 36h same, 96h uncertain, 14d strong", () => {
  expect(classifyGap(36)).toBe("same");
  expect(classifyGap(36.1)).toBe("uncertain");
  expect(classifyGap(96)).toBe("uncertain");
  expect(classifyGap(96.1)).toBe("new");
  expect(classifyGap(14 * 24)).toBe("new");
  expect(classifyGap(14 * 24 + 1)).toBe("strong");
  expect(haversineKm(PLACE_A, PLACE_A)).toBe(0);
});

test("photos within 36h chain into one long trip; >96h starts a new one", () => {
  // Every 24h for 20 days: one trip despite spanning >14 days.
  const chain = Array.from({ length: 21 }, (_, i) => photo(`c${i}`, i * 24));
  const later = photo("later", 20 * 24 + 100);
  const { trips, questions } = aggregateJourney({ photos: [...chain, later] });
  expect(trips).toHaveLength(2);
  expect(trips[0].photoIds).toHaveLength(21);
  expect(trips[1].photoIds).toEqual(["later"]);
  expect(questions).toEqual([]);
});

test("36-96h gap is provisionally separate and asks a named question", () => {
  const photos = [
    photo("a", 0, PLACE_A, { linkedStopIds: ["s1"] }),
    photo("b", 48, PLACE_B, { linkedStopIds: ["s2"] }),
  ];
  const stops = [
    stop("s1", "Prima tappa", PLACE_A, ["a"]),
    stop("s2", "Seconda tappa", PLACE_B, ["b"]),
  ];
  const result = aggregateJourney({ photos, stops });
  expect(result.trips).toHaveLength(2);
  expect(result.questions).toHaveLength(1);
  expect(result.questions[0]).toMatchObject({
    type: "uncertain-boundary",
    beforePhotoId: "a",
    afterPhotoId: "b",
    beforeLabel: "Prima tappa",
    afterLabel: "Seconda tappa",
  });
  expect(result.questions[0].question).toContain("Prima tappa");
  expect(result.questions[0].question).toContain("Seconda tappa");

  // Answering "same" merges and silences the question, persistently.
  const merged = answerBoundary(emptyCorrections(), "a", "b", "same");
  const after = aggregateJourney({ photos, stops, corrections: merged });
  expect(after.trips).toHaveLength(1);
  expect(after.questions).toEqual([]);

  // Answering "separate" keeps two trips and also silences it.
  const separate = answerBoundary(merged, "a", "b", "separate");
  expect(separate.mergePairs).toEqual([]);
  const afterSeparate = aggregateJourney({
    photos,
    stops,
    corrections: separate,
  });
  expect(afterSeparate.trips).toHaveLength(2);
  expect(afterSeparate.questions).toEqual([]);
});

test(">14 days is a strong separation with no question", () => {
  const { trips, questions, boundaries } = aggregateJourney({
    photos: [photo("a", 0), photo("b", 15 * 24)],
  });
  expect(trips).toHaveLength(2);
  expect(questions).toEqual([]);
  expect(boundaries[0]).toMatchObject({ kind: "strong", decision: "separate" });
});

test("undated photos go to the Da sistemare inbox", () => {
  const result = aggregateJourney({
    photos: [photo("a", 0), photo("x", null), photo("y", null, null)],
  });
  expect(result.inbox.title).toBe("Da sistemare");
  expect(result.inbox.photoIds).toEqual(["x", "y"]);
  expect(result.trips[0].photoIds).toEqual(["a"]);
});

test("home photos are bucketed and a return home separates outings", () => {
  const photos = [
    photo("out1", 0, PLACE_A),
    photo("home1", 5, { lat: 44.001, lng: 9.0 }),
    photo("out2", 9, PLACE_A), // same place, same day, still a new outing
  ];
  const result = aggregateJourney({ photos, home: HOME });
  expect(result.home.title).toBe("Foto a casa");
  expect(result.home.photoIds).toEqual(["home1"]);
  expect(result.trips.map((t) => t.photoIds)).toEqual([["out1"], ["out2"]]);
  expect(result.boundaries[0].kind).toBe("home-return");
});

test("home radius is honoured (1 km vs 3 km) and undated home GPS needs no sorting", () => {
  const near = photo("near", 0, { lat: 44.02, lng: 9.0 }); // ~2.2 km away
  const undatedHome = photo("uh", null, { lat: 44.0, lng: 9.0 });
  const small = aggregateJourney({ photos: [near, undatedHome], home: HOME });
  expect(small.home.photoIds).toEqual(["uh"]);
  expect(small.trips[0].photoIds).toEqual(["near"]);

  const large = aggregateJourney({
    photos: [near, undatedHome],
    home: { ...HOME, radiusKm: 3 },
  });
  expect(large.home.photoIds).toEqual(["near", "uh"]);
  expect(large.trips).toEqual([]);
});

test("away for many days with daily photos stays one trip even with home set", () => {
  const photos = Array.from({ length: 10 }, (_, i) =>
    photo(`d${i}`, i * 24, PLACE_B)
  );
  const { trips } = aggregateJourney({ photos, home: HOME });
  expect(trips).toHaveLength(1);
});

test("manual corrections prevail: split a short gap, merge a strong one", () => {
  const photos = [photo("a", 0), photo("b", 2), photo("c", 2 + 20 * 24)];
  const corrections = {
    mergePairs: [["b", "c"]], // overrides >14d strong separation
    splitAt: ["b"], // overrides <=36h same-trip rule
    movePhoto: {},
  };
  const { trips } = aggregateJourney({ photos, corrections });
  expect(trips.map((t) => t.photoIds)).toEqual([["a"], ["b", "c"]]);
});

test("movePhoto moves a photo between trips, home and inbox; clearing restores", () => {
  const photos = [
    photo("a", 0),
    photo("b", 200, PLACE_B),
    photo("x", null, null),
  ];
  let corrections = movePhotoToTrip(emptyCorrections(), "x", "trip:a");
  let result = aggregateJourney({ photos, corrections });
  expect(result.trips[0].photoIds).toEqual(["a", "x"]);
  expect(result.inbox.photoIds).toEqual([]);

  corrections = movePhotoToTrip(corrections, "a", "home");
  result = aggregateJourney({ photos, corrections });
  expect(result.home.photoIds).toEqual(["a"]);

  corrections = movePhotoToTrip(corrections, "a", null);
  result = aggregateJourney({ photos, corrections });
  expect(result.home.photoIds).toEqual([]);
  expect(result.trips[0].photoIds).toEqual(["a", "x"]);
});

test("trip titles: provisional specific place on tie, position for one, manual rename wins", () => {
  const photos = [
    photo("a", 0, PLACE_A, { linkedStopIds: ["s1"] }),
    photo("b", 3, PLACE_B, { linkedStopIds: ["s2"] }),
    photo("solo", 300, PLACE_B, { linkedStopIds: ["s2"] }),
  ];
  const stops = [
    stop("s1", "Prima tappa", PLACE_A, ["a"]),
    stop("s2", "Ultima tappa", PLACE_B, ["b", "solo"]),
  ];
  const { trips } = aggregateJourney({ photos, stops });
  expect(trips[0]).toMatchObject({ title: "Prima tappa", titleSource: "position" });
  expect(trips[1]).toMatchObject({ title: "Ultima tappa", titleSource: "position" });

  const titles = renameTrip({}, trips[0].key, "Weekend lungo");
  const renamed = aggregateJourney({ photos, stops, titles });
  expect(renamed.trips[0]).toMatchObject({
    title: "Weekend lungo",
    titleSource: "manual",
  });
  // Clearing the rename falls back to the automatic title.
  const cleared = aggregateJourney({
    photos,
    stops,
    titles: renameTrip(titles, trips[0].key, ""),
  });
  expect(cleared.trips[0].title).toBe("Prima tappa");
});

test("visits cluster by distance/permanence; returning later is a separate visit", () => {
  const photos = [
    photo("a", 0, PLACE_A),
    photo("b", 1, { lat: 45.001, lng: 9.0 }), // ~100 m away, 1h later
    photo("c", 2, PLACE_B), // far away, brief
    photo("d", 2.2, PLACE_B),
    photo("e", 12, PLACE_A), // back at A after >6h: new visit
  ];
  const visits = buildVisits(photos, []);
  expect(visits.map((v) => v.photoIds)).toEqual([
    ["a", "b"],
    ["c", "d"],
    ["e"],
  ]);
  expect(visits[0].kind).toBe("stop"); // 60 minutes of permanence
  expect(visits[1].kind).toBe("passage"); // 12 minutes, unnamed
  expect(visits[2].kind).toBe("passage");
});

test("a confirmed stop makes a visit a stop and distinct stops split visits", () => {
  const photos = [
    photo("a", 0, PLACE_A, { linkedStopIds: ["s1"] }),
    photo("b", 0.5, { lat: 45.002, lng: 9.0 }, { linkedStopIds: ["s2"] }),
  ];
  const stops = [
    stop("s1", "Luogo uno", PLACE_A, ["a"]),
    stop("s2", "Luogo due", { lat: 45.002, lng: 9.0 }, ["b"]),
  ];
  const visits = buildVisits(photos, stops);
  expect(visits).toHaveLength(2);
  expect(visits.map((v) => [v.name, v.kind, v.confirmed])).toEqual([
    ["Luogo uno", "stop", true],
    ["Luogo due", "stop", true],
  ]);
});

test("routePoints are chronological, collapse nearby duplicates, skip unpositioned", () => {
  const photos = [
    photo("c", 4, PLACE_B),
    photo("a", 0, PLACE_A, { linkedStopIds: ["s1"] }),
    photo("dup", 1, { lat: 45.0005, lng: 9.0 }), // ~55 m from A
    photo("none", 2, null),
    photo("back", 8, PLACE_A), // return kept as its own point
  ];
  const stops = [stop("s1", "Partenza", PLACE_A, ["a"])];
  const points = buildRoutePoints(photos, stops);
  expect(points.map((p) => p.photoId)).toEqual(["a", "c", "back"]);
  expect(points[0]).toMatchObject({ name: "Partenza", source: "stop" });
  expect(points[1].source).toBe("gps");
});

test("cleanup removes ghost stops, corrections and titles after deletion", () => {
  const photos = [photo("a", 0, PLACE_A, { linkedStopIds: ["s1"] })];
  const stops = [
    stop("s1", "Viva", PLACE_A, ["a", "gone"]),
    stop("s2", "Fantasma", PLACE_B, ["gone"]),
    { id: "s3", name: "Manuale vuota", lat: 1, lng: 1, photoIds: [], confirmed: true },
  ];
  const corrections = {
    mergePairs: [["a", "gone"]],
    splitAt: ["gone"],
    movePhoto: { gone: "a", a: "gone" },
  };
  const titles = { a: "Titolo vivo", gone: "Titolo fantasma" };
  const cleaned = cleanupAggregationState({ photos, stops, corrections, titles });
  expect(cleaned.stops.map((s) => s.id)).toEqual(["s1", "s3"]);
  expect(cleaned.stops[0].photoIds).toEqual(["a"]);
  expect(cleaned.corrections).toEqual(emptyCorrections());
  expect(cleaned.titles).toEqual({ a: "Titolo vivo" });
  // Inputs are not mutated.
  expect(stops[0].photoIds).toEqual(["a", "gone"]);
});

test("aggregateJourney tolerates empty and ghost-laden input", () => {
  expect(aggregateJourney()).toMatchObject({ trips: [], questions: [] });
  const result = aggregateJourney({
    photos: [photo("a", 0)],
    corrections: { mergePairs: [["a", "ghost"]], splitAt: ["ghost"], movePhoto: { a: "ghost" } },
    titles: { ghost: "Nope" },
  });
  expect(result.trips).toHaveLength(1);
  expect(result.trips[0].photoIds).toEqual(["a"]);
});

const placePhoto = (id, hours, stopId, overrides = {}) =>
  photo(id, hours, PLACE_A, { linkedStopIds: [stopId], ...overrides });
const placeStop = (id, name, photoIds, locality, municipality = locality, extra = {}) => ({
  id, name, lat: PLACE_A.lat, lng: PLACE_A.lng, photoIds, confirmed: true,
  locality, municipality, kind: "specific", placeScope: "specific", ...extra,
});

test("automatic title is prevailing locality with specific stops as subtitle", () => {
  const photos = [placePhoto("a", 0, "vittoriano"), placePhoto("b", 2, "galleria")];
  const stops = [
    placeStop("vittoriano", "Vittoriano", ["a"], "Roma"),
    placeStop("galleria", "Galleria Alberto Sordi", ["b"], "Roma"),
  ];
  const trip = aggregateJourney({ photos, stops }).trips[0];
  expect(trip).toMatchObject({
    title: "Roma",
    subtitle: "Vittoriano · Galleria Alberto Sordi",
    titleSource: "locality",
  });
  const reversed = aggregateJourney({
    photos: [placePhoto("a", 0, "galleria"), placePhoto("b", 2, "vittoriano")],
    stops,
  }).trips[0];
  expect(reversed.title).toBe("Roma");
  expect(reversed.subtitle).toBe("Galleria Alberto Sordi · Vittoriano");

  const solo = aggregateJourney({ photos: [photos[0]], stops }).trips[0];
  expect(solo).toMatchObject({ title: "Roma", subtitle: "Vittoriano" });
});

test("adding same-city stops is stable and one passing photo does not rename", () => {
  const romePhotos = Array.from({ length: 20 }, (_, i) => placePhoto(`r${i}`, i, "vittoriano"));
  const stops = [
    placeStop("vittoriano", "Vittoriano", romePhotos.map((p) => p.id), "Roma"),
    placeStop("napoli", "Lungomare", ["n"], "Napoli"),
  ];
  const trip = aggregateJourney({
    photos: [...romePhotos, placePhoto("n", 21, "napoli")],
    stops,
  }).trips[0];
  expect(trip.title).toBe("Roma");
  expect(trip.subtitle).toContain("Vittoriano");
});

test("substantial multi-city title is chronological; tie keeps first locality", () => {
  const photos = [
    placePhoto("r1", 0, "roma"), placePhoto("r2", 1, "roma"),
    placePhoto("n1", 5, "napoli"), placePhoto("n2", 6, "napoli"),
  ];
  const stops = [
    placeStop("roma", "Vittoriano", ["r1", "r2"], "Roma"),
    placeStop("napoli", "Lungomare", ["n1", "n2"], "Napoli"),
  ];
  const trip = aggregateJourney({ photos, stops }).trips[0];
  expect(trip.titleNames).toEqual(["Roma", "Napoli"]);
  expect(trip.titleSource).toBe("multi-locality");
});

test("locality examples: Farfa, Fara in Sabina, Montepaone, Vatican, Dubai", () => {
  const one = (name, locality, municipality, extra = {}) => aggregateJourney({
    photos: [placePhoto("a", 0, "s")],
    stops: [placeStop("s", name, ["a"], locality, municipality, extra)],
  }).trips[0];
  expect(one("Farfa", "Farfa", "Fara in Sabina").title).toBe("Farfa");
  expect(one("Spiaggia di Montepaone", "Montepaone", "Montepaone", {
    kind: "natural", placeScope: "generic",
  })).toMatchObject({ title: "Montepaone", subtitle: "" });
  expect(one("Piazza San Pietro", "Città del Vaticano", "Città del Vaticano"))
    .toMatchObject({ title: "Città del Vaticano", subtitle: "Piazza San Pietro" });
  expect(one("Burj Al Arab", "Dubai", "Dubai"))
    .toMatchObject({ title: "Dubai", subtitle: "Burj Al Arab" });

  const farfaPasso = aggregateJourney({
    photos: [placePhoto("a", 0, "farfa"), placePhoto("b", 2, "passo")],
    stops: [
      placeStop("farfa", "Farfa", ["a"], "Farfa", "Fara in Sabina", { kind: "locality", placeScope: "generic" }),
      placeStop("passo", "Passo Corese", ["b"], "Passo Corese", "Fara in Sabina", { kind: "locality", placeScope: "generic" }),
    ],
  }).trips[0];
  expect(farfaPasso.title).toBe("Fara in Sabina");
});

test("several precise stops in one city title trip with city, existing Colonna data migrates", () => {
  const photos = [
    placePhoto("presepio", 0, "presepio"),
    placePhoto("trinita", 1, "trinita"),
    placePhoto("colonna", 2, "colonna"),
    placePhoto("colonna2", 3, "colonna"),
    placePhoto("spagna", 4, "spagna"),
  ];
  const stops = [
    placeStop("presepio", "Presepio monumentale napoletano del'700", ["presepio"], "Piazza di Spagna", "Roma"),
    placeStop("trinita", "Chiesa della Trinità dei Monti", ["trinita"], "Roma", "Roma"),
    placeStop("colonna", "Piazza Colonna", ["colonna", "colonna2"], "Colonna", "Roma", { source: "manual" }),
    placeStop("spagna", "Piazza di Spagna", ["spagna"], "Roma", "Roma"),
  ];
  const trip = aggregateJourney({ photos, stops }).trips[0];
  expect(trip.title).toBe("Roma");
  expect(trip.subtitle).toContain("Presepio monumentale napoletano del'700");
  expect(trip.subtitle).toContain("Chiesa della Trinità dei Monti");
  expect(trip.subtitle).toContain("Piazza Colonna");
  expect(trip.visits.map((visit) => visit.name)).toContain("Piazza Colonna");

  const manual = aggregateJourney({ photos, stops, titles: { presepio: "Natale a Roma" } }).trips[0];
  expect(manual).toMatchObject({ title: "Natale a Roma", titleSource: "manual", automaticTitle: "Roma" });
});

test("single precise POI titles trip with city; manual area and rename prevail", () => {
  const photos = [placePhoto("teatro", 0, "teatro", { gps: null })];
  const stops = [
    placeStop(
      "teatro",
      "Teatro Flavio Vespasiano",
      ["teatro"],
      "Regina Pacis",
      "Rieti",
      { source: "manual", kind: "theatre" }
    ),
  ];
  const trip = aggregateJourney({ photos, stops }).trips[0];
  expect(trip).toMatchObject({
    title: "Rieti",
    subtitle: "Teatro Flavio Vespasiano",
    automaticTitle: "Rieti",
  });
  expect(trip.visits[0].name).toBe("Teatro Flavio Vespasiano");

  const renamed = aggregateJourney({
    photos,
    stops,
    titles: { teatro: "Serata a teatro" },
  }).trips[0];
  expect(renamed).toMatchObject({
    title: "Serata a teatro",
    titleSource: "manual",
    automaticTitle: "Rieti",
  });

  const farfa = aggregateJourney({
    photos: [placePhoto("farfa", 0, "farfa")],
    stops: [
      placeStop("farfa", "Farfa", ["farfa"], "Farfa", "Fara in Sabina", {
        source: "manual",
        kind: "locality",
        placeScope: "area",
      }),
    ],
  }).trips[0];
  expect(farfa).toMatchObject({ title: "Farfa", subtitle: "" });
});

test("unconfirmed proposals never title; manual title is absolute", () => {
  const photos = [photo("a", 0, null, {
    status: "unknown_location",
    placeProposal: { name: "Galleria Alberto Sordi", locality: "Roma", municipality: "Roma" },
  })];
  const trip = aggregateJourney({ photos }).trips[0];
  expect(trip.title).not.toBe("Roma");
  expect(trip.subtitle || "").not.toContain("Galleria");

  const rome = aggregateJourney({
    photos: [placePhoto("a", 0, "s")],
    stops: [placeStop("s", "Vittoriano", ["a"], "Roma")],
    titles: { a: "Il nostro weekend" },
  }).trips[0];
  expect(rome).toMatchObject({ title: "Il nostro weekend", titleSource: "manual" });
  expect(rome.subtitle).toContain("Roma");
  expect(rome.subtitle).toContain("Vittoriano");
});

test("old stop without locality infers from linked GPS photo or stays provisional", () => {
  const gpsPhoto = photo("a", 0, PLACE_A, {
    linkedStopIds: ["s"], placeName: "Vittoriano, Roma",
    placeLocality: "Roma", placeMunicipality: "Roma",
  });
  const oldStop = { id: "s", name: "Vittoriano", lat: 1, lng: 2, photoIds: ["a"], confirmed: true };
  expect(aggregateJourney({ photos: [gpsPhoto], stops: [oldStop] }).trips[0])
    .toMatchObject({ title: "Roma", subtitle: "Vittoriano" });

  const noLocality = aggregateJourney({
    photos: [photo("a", 0, null, { linkedStopIds: ["s"], status: "unknown_location" })],
    stops: [oldStop],
  }).trips[0];
  expect(noLocality.title).toBe("Vittoriano");
});
