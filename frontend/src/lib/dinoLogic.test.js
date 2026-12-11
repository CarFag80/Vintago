import {
  confidenceLabel,
  contextSearchCenter,
  dedupeReferences,
  groupPhotosAround,
  rankCandidates,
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
  expect(roundSearchCenter({ lat: 42.196776, lng: 12.714311 })).toEqual({
    lat: 42.2,
    lng: 12.71,
  });
});

test("context centre ignores the selected photo GPS", () => {
  const selected = photo("a", "2026-12-08T17:11:00.000Z", { lat: 42.1967, lng: 12.7143 });
  expect(contextSearchCenter(selected, [selected], [])).toBeNull();
  const nearby = photo("b", "2026-12-08T17:12:00.000Z", { lat: 42.1967, lng: 12.7143 });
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
