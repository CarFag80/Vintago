import {
  buildDinoNoResultActions,
  confidenceLabel,
  contextSearchCenter,
  dedupeReferences,
  groupPhotosAround,
  isRecognitionReady,
  normalizePlaceTypeHint,
  placeTypeMatches,
  rankCandidates,
  recognitionAreaProposal,
  resolveDinoSearchContext,
  roundSearchCenter,
  scoreCandidate,
  selectDiverseReferences,
} from "./dinoLogic";
import {
  mergeCandidates,
  parseCommonsImages,
  parseOverpassCandidates,
  parseWikidataCandidates,
} from "./dinoCandidates";

const photo = (id, time, gps = null) => ({
  id,
  dateTaken: time,
  gps,
  previewUrl: "data:image/jpeg;base64,x",
});

test("groups photos within ±15 minutes only", () => {
  const center = photo("b", "2026-12-08T17:11:00.000Z");
  const group = groupPhotosAround(center, [
    photo("a", "2026-12-08T16:57:00.000Z"),
    center,
    photo("c", "2026-12-08T17:26:00.000Z"),
    photo("d", "2026-12-08T17:27:00.000Z"),
    photo("e", null),
  ]);
  expect(group.map((item) => item.id)).toEqual(["a", "b", "c"]);
});

test("search centre is rounded to about 1 km", () => {
  expect(roundSearchCenter({ lat: 42.201234, lng: 12.712345 })).toEqual({
    lat: 42.2,
    lng: 12.71,
  });
});

test("context centre comes from nearby GPS photos, not the selected no-GPS photo", () => {
  const selected = photo("a", "2026-12-08T17:11:00.000Z");
  expect(contextSearchCenter(selected, [selected], [])).toBeNull();
  const nearby = photo("b", "2026-12-08T17:12:00.000Z", { lat: 42.2012, lng: 12.7123 });
  expect(contextSearchCenter(selected, [selected, nearby], [])).toEqual({ lat: 42.2, lng: 12.71 });
});

test("scoring uses best reference per photo and reports margin", () => {
  const score = scoreCandidate(
    [[1, 0], [0, 1]],
    [[1, 0], [0.6, 0.8], [0, 1]]
  );
  expect(score).toBeCloseTo(1);
  const ranked = rankCandidates([
    { name: "Farfa", score: 0.74 },
    { name: "Other", score: 0.17 },
  ]);
  expect(ranked[0]).toMatchObject({ rank: 1, confidence: "very_similar" });
  expect(ranked[0].margin).toBeCloseTo(0.57);
  expect(confidenceLabel(0.26, 0.03)).toBe("uncertain");
});

test("references are deduplicated and diversified", () => {
  const refs = [
    { url: "https://upload.wikimedia.org/thumb/Farfa_interno.jpg/384px-Farfa_interno.jpg", title: "Farfa interno.jpg", width: 384 },
    { url: "https://commons.wikimedia.org/wiki/Special:FilePath/Farfa_interno.jpg?width=384", title: "Farfa interno.jpg" },
    { url: "https://example.test/Farfa_facciata.jpg", title: "Farfa facciata.jpg", width: 800 },
    { url: "https://example.test/Farfa_veduta.jpg", title: "Farfa veduta.jpg", width: 800 },
    { url: "https://example.test/Farfa_mappa.svg", title: "Farfa mappa.svg", width: 800 },
    { url: "https://example.test/small.jpg", title: "small.jpg", width: 100 },
  ];
  expect(dedupeReferences(refs)).toHaveLength(5);
  expect(selectDiverseReferences(refs).map((ref) => ref.title)).toEqual([
    "Farfa interno.jpg",
    "Farfa facciata.jpg",
    "Farfa veduta.jpg",
  ]);
});

test("parses and merges Wikidata and Overpass candidates", () => {
  const center = { lat: 42.2, lng: 12.71 };
  const wikidata = parseWikidataCandidates(
    {
      results: {
        bindings: [
          {
            place: { value: "http://www.wikidata.org/entity/Q123" },
            placeLabel: { value: "abbazia di Farfa" },
            coord: { value: "Point(12.719 42.222)" },
            image: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/Farfa.jpg" },
            commons: { value: "Abbazia di Farfa" },
            sitelinks: { value: "15" },
          },
        ],
      },
    },
    center
  );
  const overpass = parseOverpassCandidates(
    {
      elements: [
        {
          type: "way",
          id: 1,
          center: { lat: 42.2221, lon: 12.7191 },
          tags: { name: "Abbazia di Farfa", wikidata: "Q123" },
        },
      ],
    },
    center
  );
  const merged = mergeCandidates([wikidata, overpass]);
  expect(merged).toHaveLength(1);
  expect(merged[0].sources).toEqual(["Wikidata", "OpenStreetMap"]);
  expect(merged[0].commonsCategory).toBe("Abbazia di Farfa");
  expect(merged[0].references[0].url).toContain("Special:FilePath/Farfa.jpg");
});

test("Commons parser keeps only usable raster thumbnails", () => {
  const images = parseCommonsImages({
    query: {
      pages: {
        1: {
          title: "File:Farfa interno.jpg",
          imageinfo: [{ thumburl: "https://upload.wikimedia.org/farfa.jpg", thumbwidth: 384, mime: "image/jpeg" }],
        },
        2: {
          title: "File:Map.svg",
          imageinfo: [{ thumburl: "https://upload.wikimedia.org/map.svg", thumbwidth: 384, mime: "image/svg+xml" }],
        },
      },
    },
  });
  expect(images).toEqual([
    {
      url: "https://upload.wikimedia.org/farfa.jpg",
      title: "Farfa interno.jpg",
      width: 384,
      source: "Wikimedia Commons",
    },
  ]);
});

test("photo with GPS centres the search on itself, rounded", () => {
  const selected = photo("a", "2026-12-08T17:11:00.000Z", { lat: 42.2012, lng: 12.7123 });
  expect(contextSearchCenter(selected, [selected], [])).toEqual({ lat: 42.2, lng: 12.71 });
  const context = resolveDinoSearchContext({ photo: selected, group: [selected], stops: [] });
  expect(context).toMatchObject({
    center: { lat: 42.2, lng: 12.71 },
    source: "photo_gps",
    scope: "nearby",
    requiresManualConfirmation: true,
  });
});

test("stops from another trip do not centre a no-GPS search", () => {
  const selected = photo("a", "2026-12-08T17:11:00.000Z");
  const oldStop = { lat: 45.46, lng: 9.19, date: "2026-08-01T10:00:00.000Z" };
  expect(contextSearchCenter(selected, [selected], [oldStop])).toBeNull();
  const tripStop = { lat: 42.22, lng: 12.72, date: "2026-12-08T09:00:00.000Z" };
  expect(contextSearchCenter(selected, [selected], [oldStop, tripStop])).toEqual({
    lat: 42.22,
    lng: 12.72,
  });
});

test("place-type hints accept Italian labels and nature families", () => {
  expect(normalizePlaceTypeHint("Spiaggia")).toBe("beach");
  expect(normalizePlaceTypeHint("punto panoramico")).toBe("viewpoint");
  expect(normalizePlaceTypeHint("spiaggia-natura")).toBe("beach_nature");
  expect(normalizePlaceTypeHint("qualcosa")).toBeNull();
  expect(placeTypeMatches({ kind: "beach", categories: ["beach", "nature"] }, "natura")).toBe(true);
  expect(placeTypeMatches({ kind: "museum", categories: ["museum", "cultural"] }, "spiaggia")).toBe(false);
});

test("unscored nearby proposals rank after visual matches, never as matches", () => {
  const ranked = rankCandidates([
    { name: "Spiaggia di Caminia", kind: "beach", score: null, distanceKm: 0.4, matchBasis: "nearby_only" },
    { name: "Stalettì", kind: "locality", score: null, distanceKm: 0.1, matchBasis: "generic_fallback" },
    { name: "Chiesa", kind: "church", score: 0.4, distanceKm: 2 },
  ]);
  expect(ranked.map((c) => c.name)).toEqual(["Chiesa", "Spiaggia di Caminia", "Stalettì"]);
  expect(ranked[1]).toMatchObject({
    score: null,
    confidence: "unscored",
    selectable: true,
    requiresManualConfirmation: true,
  });
});

test("unknown-area context reports scope limits and next actions", () => {
  const context = resolveDinoSearchContext({
    photo: photo("a", null),
    group: [],
    stops: [],
    area: { country: "Italia" },
    placeType: "spiaggia-natura",
    radiusKm: 900,
  });
  expect(context.center).toBeNull();
  expect(context.scope).toBe("country");
  expect(context.radiusKm).toBe(150);
  expect(context.limitations).toEqual(
    expect.arrayContaining([
      "country_scope_notable_only",
      "missing_search_centre",
      "natural_places_may_lack_references",
    ])
  );
  expect(buildDinoNoResultActions({ scope: "country", radiusKm: 150 }).map((a) => a.code))
    .toEqual(expect.arrayContaining(["choose_smaller_area", "specify_city", "manual_place_search"]));
});


test("undated foreign photo proposes its known city, never an unrelated stop near home", () => {
  const dubai = { id: "dubai", dateTaken: null, gps: null, placeName: "Dubai", linkedStopIds: ["dubai-stop"] };
  const stops = [
    { id: "home-stop", name: "Passo Corese", lat: 42.22, lng: 12.72, date: null, photoIds: [] },
    { id: "dubai-stop", name: "Dubai", lat: 25.2048, lng: 55.2708, date: null, photoIds: ["dubai"] },
  ];
  expect(recognitionAreaProposal(dubai, [dubai], stops)).toEqual({
    name: "Dubai", center: { lat: 25.2, lng: 55.27 }, source: "linked_place",
    locality: "Dubai", municipality: "Dubai",
  });
  const unknown = { id: "unknown", dateTaken: null, gps: null };
  expect(contextSearchCenter(unknown, [unknown], stops)).toBeNull();
  expect(recognitionAreaProposal(unknown, [unknown], stops)).toBeNull();
});

test("manual area works for another foreign city and gates recognition by area plus radius", () => {
  const paris = { name: "Parigi", center: { lat: 48.8566, lng: 2.3522 } };
  expect(isRecognitionReady(null, 15)).toBe(false);
  expect(isRecognitionReady(paris, null)).toBe(false);
  expect(isRecognitionReady({ name: "Parigi", center: null }, 15)).toBe(false);
  expect(isRecognitionReady(paris, 60)).toBe(true);
  expect(isRecognitionReady(paris, 45)).toBe(false);
});

test("generic foreign place name is proposed for manual search without inventing a centre", () => {
  const photo = { id: "p", dateTaken: null, gps: null, placeName: "Dubai" };
  expect(recognitionAreaProposal(photo, [photo], [])).toEqual({
    name: "Dubai", center: null, source: "photo_place",
    locality: "Dubai", municipality: "Dubai",
  });
});

test("unnamed trip-context area stays unnamed but can gate radius and recognition", () => {
  const photo = { id: "p", dateTaken: "2026-12-18T17:11:00.000Z", gps: null, linkedStopIds: [] };
  const nearby = { id: "near", dateTaken: "2026-12-18T17:05:00.000Z", gps: { lat: 41.9028, lng: 12.4964 } };
  const proposal = recognitionAreaProposal(photo, [photo, nearby], []);
  expect(proposal).toMatchObject({ name: null, source: "trip_context" });
  expect(proposal.center).toBeTruthy();
  expect(isRecognitionReady(proposal, null)).toBe(false);
  expect(isRecognitionReady(proposal, 5)).toBe(true);
  expect(recognitionAreaProposal({ ...photo, placeName: "il luogo della foto" }, [photo, nearby], []).name).toBeNull();
});

test("GPS distance prior: Piazza Colonna beats farther Piazza di Spagna",()=>{
 const ranked=rankCandidates([
  {name:"Piazza di Spagna",score:0.48,lat:41.9057,lng:12.4823,referenceCount:3},
  {name:"Piazza Colonna",score:0.44,lat:41.9009,lng:12.4803,referenceCount:3},
 ],{photoGps:{lat:41.9009,lng:12.4803}});
 expect(ranked[0].name).toBe("Piazza Colonna");
});
test("low ambiguous visual score is uncertain",()=>{
 const ranked=rankCandidates([{name:"Piazza di Spagna",score:0.42,referenceCount:3},{name:"Piazza Colonna",score:0.40,referenceCount:3}]);
 expect(ranked[0].confidence).toBe("uncertain");
});
