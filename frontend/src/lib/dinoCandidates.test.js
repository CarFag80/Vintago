import {
  buildOverpassQuery,
  buildWikidataQuery,
  findDinoCandidateSet,
  findDinoCandidates,
  mergeCandidates,
  normalizeGenericFallback,
  parseOverpassCandidates,
} from "./dinoCandidates";

const center = { lat: 38.91, lng: 16.59 }; // Calabria coast, rounded

const wikidataPayload = (bindings) => ({ results: { bindings } });
const binding = ({ id, label, point, type, image, commons, sitelinks = "3" }) => ({
  place: { value: `http://www.wikidata.org/entity/${id}` },
  placeLabel: { value: label },
  coord: { value: point },
  type: { value: `http://www.wikidata.org/entity/${type}` },
  sitelinks: { value: sitelinks },
  ...(image ? { image: { value: image } } : {}),
  ...(commons ? { commons: { value: commons } } : {}),
});

function mockFetch({ wikidata = wikidataPayload([]), overpass = { elements: [] } } = {}) {
  const calls = [];
  global.fetch = jest.fn(async (url, options = {}) => {
    const href = String(url);
    calls.push({ url: href, body: options.body ? String(options.body) : "" });
    let payload = { query: { pages: {} }, entities: {} };
    if (href.includes("query.wikidata.org")) payload = wikidata;
    else if (href.includes("overpass")) payload = overpass;
    return { ok: true, status: 200, json: async () => payload };
  });
  return calls;
}

afterEach(() => {
  delete global.fetch;
});

test("named beach without reference photos stays a selectable nearby proposal", async () => {
  mockFetch({
    wikidata: wikidataPayload([
      binding({
        id: "Q100",
        label: "Chiesa di San Nicola",
        point: "Point(16.6 38.92)",
        type: "Q16970",
        image: "http://commons.wikimedia.org/wiki/Special:FilePath/Chiesa.jpg",
        sitelinks: "10",
      }),
    ]),
    overpass: {
      elements: [
        {
          type: "way",
          id: 42,
          center: { lat: 38.915, lon: 16.595 },
          tags: { name: "Spiaggia di Caminia", natural: "beach" },
        },
        {
          type: "node",
          id: 43,
          lat: 38.93,
          lon: 16.61,
          tags: { name: "Belvedere sul Golfo", tourism: "viewpoint" },
        },
      ],
    },
  });

  const set = await findDinoCandidateSet({
    center,
    radiusKm: 15,
    locale: "it",
    genericFallback: { name: "Stalettì", lat: 38.77, lng: 16.54 },
  });

  expect(set.candidates.map((c) => c.name)).toEqual(["Chiesa di San Nicola"]);
  expect(set.candidates[0]).toMatchObject({
    kind: "church",
    matchBasis: "visual",
    hasReferences: true,
    requiresManualConfirmation: true,
  });
  const beach = set.nearbyProposals.find((c) => c.name === "Spiaggia di Caminia");
  expect(beach).toMatchObject({
    kind: "beach",
    references: [],
    hasReferences: false,
    matchBasis: "nearby_only",
    selectable: true,
    requiresManualConfirmation: true,
  });
  expect(set.nearbyProposals.map((c) => c.name)).toContain("Belvedere sul Golfo");
  // Generic comune fallback is proposed last, never as a visual match.
  expect(set.nearbyProposals[set.nearbyProposals.length - 1]).toMatchObject({
    name: "Stalettì",
    kind: "locality",
    matchBasis: "generic_fallback",
  });
  expect(set.limitations).toContain("no_reference_visual_match_unavailable");
  expect(set.actions).toEqual([]);
});

test("findDinoCandidates keeps the flat-array API, visual first", async () => {
  mockFetch({
    overpass: {
      elements: [
        {
          type: "way",
          id: 7,
          center: { lat: 38.915, lon: 16.595 },
          tags: { name: "Spiaggia di Caminia", natural: "beach" },
        },
      ],
    },
  });
  const all = await findDinoCandidates({ center, radiusKm: 5, locale: "it" });
  expect(all).toHaveLength(1);
  expect(all[0]).toMatchObject({ name: "Spiaggia di Caminia", references: [] });

  const visualOnly = await findDinoCandidates({
    center,
    radiusKm: 5,
    locale: "it",
    includeNearbyProposals: false,
  });
  expect(visualOnly).toEqual([]);
});

test("place-type hint restricts both queries and results to beaches/nature", async () => {
  const calls = mockFetch({
    wikidata: wikidataPayload([
      binding({
        id: "Q200",
        label: "Spiaggia di Copanello",
        point: "Point(16.58 38.9)",
        type: "Q40080",
      }),
      binding({
        id: "Q201",
        label: "Museo Diocesano",
        point: "Point(16.6 38.92)",
        type: "Q33506",
        image: "http://commons.wikimedia.org/wiki/Special:FilePath/Museo.jpg",
      }),
    ]),
    overpass: { elements: [] },
  });

  const set = await findDinoCandidateSet({
    center,
    radiusKm: 15,
    locale: "it",
    placeType: "spiaggia",
  });

  expect(set.placeType).toBe("beach");
  expect(set.candidates).toEqual([]);
  expect(set.nearbyProposals.map((c) => c.name)).toEqual(["Spiaggia di Copanello"]);
  const sparql = decodeURIComponent(calls.find((c) => c.url.includes("query.wikidata")).url).replace(/\+/g, " ");
  expect(sparql).toContain("wd:Q40080");
  expect(sparql).not.toContain("wd:Q33506");
  const overpassBody = decodeURIComponent(calls.find((c) => c.url.includes("overpass")).body);
  expect(overpassBody).toContain('["natural"~"^(beach)$"]');
  expect(overpassBody).not.toContain("museum");
  expect(set.actions.map((a) => a.code)).toContain("use_nearby_proposal");
});

test("no results still returns useful actions and the generic fallback", async () => {
  mockFetch();
  const set = await findDinoCandidateSet({
    center,
    radiusKm: 5,
    locale: "it",
    genericFallback: { name: "Stalettì", lat: 38.77, lng: 16.54 },
  });
  expect(set.candidates).toEqual([]);
  expect(set.nearbyProposals.map((c) => c.name)).toEqual(["Stalettì"]);
  const codes = set.actions.map((a) => a.code);
  expect(codes).toContain("widen_radius");
  expect(codes).toContain("manual_place_search");
  expect(codes).toContain("use_generic_fallback");
  expect(set.actions.find((a) => a.code === "widen_radius").suggestedRadiusKm).toBeGreaterThan(5);
});

test("country scope is capped, notable-only and honest about limits", async () => {
  const calls = mockFetch({
    wikidata: wikidataPayload([
      binding({
        id: "Q300",
        label: "Spiaggia di Tropea",
        point: "Point(15.9 38.68)",
        type: "Q40080",
        image: "http://commons.wikimedia.org/wiki/Special:FilePath/Tropea.jpg",
        sitelinks: "25",
      }),
    ]),
  });
  const set = await findDinoCandidateSet({
    center: { lat: 41.9, lng: 12.5 },
    radiusKm: 900,
    locale: "it",
    scope: "country",
    area: { country: "Italia", center: { lat: 41.9, lng: 12.5 } },
    placeType: "spiaggia-natura",
  });
  expect(set.radiusKm).toBe(150);
  expect(set.limitations).toEqual(
    expect.arrayContaining([
      "country_scope_notable_only",
      "large_area_low_precision",
      "radius_capped_for_scope",
      "osm_skipped_large_area",
    ])
  );
  // Overpass is not queried at country scale.
  expect(calls.some((c) => c.url.includes("overpass"))).toBe(false);
  const sparql = decodeURIComponent(calls.find((c) => c.url.includes("query.wikidata")).url).replace(/\+/g, " ");
  expect(sparql).toContain("FILTER(?sitelinks >= 8)");
  expect(set.candidates.map((c) => c.name)).toEqual(["Spiaggia di Tropea"]);
});

test("missing centre returns actions instead of pretending to search", async () => {
  mockFetch();
  const set = await findDinoCandidateSet({
    locale: "it",
    area: { country: "Italia" },
    placeType: "beach",
  });
  expect(set.center).toBeNull();
  expect(set.candidates).toEqual([]);
  expect(set.actions.map((a) => a.code)).toEqual(
    expect.arrayContaining(["choose_area", "specify_city"])
  );
  await expect(findDinoCandidates({ locale: "it" })).rejects.toThrow(
    "Missing search centre"
  );
});

test("query builders cover historic, cultural and natural kinds", () => {
  const sparql = buildWikidataQuery({ center, radiusKm: 15, locale: "it" });
  // church, museum, theatre, square, village, port, beach, lake, mountain, park
  ["Q16970", "Q33506", "Q24354", "Q174782", "Q532", "Q44782", "Q40080", "Q23397", "Q8502", "Q22698"]
    .forEach((qid) => expect(sparql).toContain(`wd:${qid}`));
  const overpass = buildOverpassQuery({ center, radiusKm: 15 });
  expect(overpass).toContain('["natural"~"^(beach)$"]');
  expect(overpass).toContain('["tourism"~"^(viewpoint)$"]');
  expect(overpass).toContain('["place"~"^(square)$"]');
  expect(overpass).toContain('["historic"]');
});

test("Overpass parsing classifies kinds and keeps named natural places", () => {
  const parsed = parseOverpassCandidates(
    {
      elements: [
        { type: "node", id: 1, lat: 38.91, lon: 16.59, tags: { name: "Porto di Catanzaro Lido", harbour: "yes" } },
        { type: "node", id: 2, lat: 38.92, lon: 16.6, tags: { name: "Piazza Prefettura", place: "square" } },
        { type: "node", id: 3, lat: 38.93, lon: 16.61, tags: { natural: "beach" } },
      ],
    },
    center
  );
  expect(parsed.map((c) => [c.name, c.kind])).toEqual([
    ["Porto di Catanzaro Lido", "port"],
    ["Piazza Prefettura", "square"],
  ]);
});

test("merge keeps visual quota and nearby proposals separate", () => {
  const church = {
    id: "Q1", sourceRef: "Q1", name: "Chiesa", lat: 38.91, lng: 16.59,
    distanceKm: 1, sitelinks: 5, kind: "church", categories: ["church", "historic"],
    commonsCategory: null,
    references: [{ url: "https://example.test/chiesa.jpg", title: "chiesa.jpg" }],
    sources: ["Wikidata"],
  };
  const beach = {
    id: "osm-way-1", sourceRef: "osm-way-1", name: "Spiaggia", lat: 38.92, lng: 16.6,
    distanceKm: 0.5, sitelinks: 0, kind: "beach", categories: ["beach", "nature"],
    commonsCategory: null, references: [], sources: ["OpenStreetMap"],
  };
  expect(mergeCandidates([[church, beach]]).map((c) => c.name)).toEqual(["Chiesa", "Spiaggia"]);
  expect(mergeCandidates([[church, beach]], { includeNearbyProposals: false })).toHaveLength(1);
  expect(normalizeGenericFallback({ name: "Stalettì", lat: 38.77, lng: 16.54 }, center))
    .toMatchObject({ kind: "locality", matchBasis: "generic_fallback", references: [] });
  expect(normalizeGenericFallback({ name: "Senza coordinate" }, center)).toBeNull();
});

test("foreign landmark hotels and buildings are candidates in Dubai and Paris", async () => {
  const dubaiCenter = { lat: 25.2, lng: 55.27 };
  const sparql = buildWikidataQuery({ center: dubaiCenter, radiusKm: 30, locale: "it" });
  expect(sparql).toContain("Point(55.27 25.2)");
  expect(sparql).toContain("wd:Q27686");
  expect(buildOverpassQuery({ center: dubaiCenter, radiusKm: 30 })).toContain("hotel");

  mockFetch({
    wikidata: wikidataPayload([
      binding({
        id: "Q24588",
        label: "Burj Al Arab",
        point: "Point(55.1853 25.1412)",
        type: "Q27686",
        image: "http://commons.wikimedia.org/wiki/Special:FilePath/Burj_Al_Arab.jpg",
        sitelinks: "70",
      }),
    ]),
  });
  const dubai = await findDinoCandidateSet({ center: dubaiCenter, radiusKm: 30, locale: "it" });
  expect(dubai.candidates.map((c) => c.name)).toContain("Burj Al Arab");
  expect(dubai.candidates[0].requiresManualConfirmation).toBe(true);

  mockFetch({
    wikidata: wikidataPayload([
      binding({
        id: "Q243",
        label: "Torre Eiffel",
        point: "Point(2.2945 48.8584)",
        type: "Q11303",
        image: "http://commons.wikimedia.org/wiki/Special:FilePath/Eiffel_Tower.jpg",
        sitelinks: "200",
      }),
    ]),
  });
  const paris = await findDinoCandidateSet({
    center: { lat: 48.86, lng: 2.35 }, radiusKm: 15, locale: "it",
  });
  expect(paris.candidates.map((c) => c.name)).toContain("Torre Eiffel");
});

test("Rome centre 5 and 30 km: split queries keep Altare della Patria candidate", async () => {
  const rome = { lat: 41.9, lng: 12.5 };
  for (const radiusKm of [5, 30]) {
    const calls = [];
    global.fetch = jest.fn(async (url, options = {}) => {
      const href = String(url);
      calls.push(href);
      if (href.includes("query.wikidata.org")) {
        const query = decodeURIComponent(href);
        const isMuseum = query.includes("wd:Q33506");
        return { ok: true, status: 200, json: async () => wikidataPayload(isMuseum ? [
          // No label in SPARQL rows: labels are fetched in batches so the
          // dense-city query stays fast enough to finish.
          { place: { value: "http://www.wikidata.org/entity/Q506234" },
            coord: { value: "Point(12.4823 41.8955)" },
            image: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/Altare_della_Patria.jpg" },
            commons: { value: "Vittoriano (Rome)" }, sitelinks: { value: "43" },
            type: { value: "http://www.wikidata.org/entity/Q33506" } },
        ] : []) };
      }
      if (href.includes("wbgetentities")) {
        return { ok: true, status: 200, json: async () => ({ entities: {
          Q506234: { labels: { it: { value: "Altare della Patria" }, en: { value: "Altare della Patria" } },
            aliases: { it: [{ value: "Vittoriano" }] } },
        } }) };
      }
      return { ok: true, status: 200, json: async () => ({ query: { pages: {} }, entities: {} }) };
    });
    const set = await findDinoCandidateSet({ center: rome, radiusKm, locale: "it" });
    expect(set.candidates.map((c) => c.name)).toContain("Altare della Patria");
    expect(set.candidates.find((c) => c.name === "Altare della Patria"))
      .toMatchObject({ sourceRef: "Q506234", hasReferences: true, requiresManualConfirmation: true });
    // Split by kind instead of one all-types query that timed out in Rome.
    expect(calls.filter((url) => url.includes("query.wikidata.org")).length).toBeGreaterThan(5);
    expect(calls.some((url) => decodeURIComponent(url).includes("wikibase:language"))).toBe(false);
    if (radiusKm > 15) {
      // No huge Overpass sweep around a capital at 30 km.
      expect(calls.some((url) => url.includes("overpass"))).toBe(false);
    }
  }
});

test("Altare della Patria and Vittoriano variants merge into one candidate", () => {
  const base = { lat: 41.8955, lng: 12.4823, distanceKm: 1.4, sitelinks: 43,
    kind: "museum", categories: ["museum", "cultural"], commonsCategory: "Vittoriano (Rome)",
    references: [{ url: "https://example.test/a.jpg", title: "a.jpg" }], sources: ["Wikidata"] };
  const merged = mergeCandidates([[
    { ...base, id: "Q506234", sourceRef: "Q506234", name: "Altare della Patria" },
    { ...base, id: "osm-way-1", sourceRef: "osm-way-1", name: "Vittoriano", sources: ["OpenStreetMap"] },
  ]]);
  expect(merged).toHaveLength(1);
  expect(merged[0].aliasNames).toContain("Vittoriano");
});

test("Vatican generic area nearby proposals include St Peter's Square without auto-saving", async () => {
  mockFetch({
    wikidata: wikidataPayload([
      binding({ id: "Q12512", label: "Basilica di San Pietro", point: "Point(12.4539 41.9022)", type: "Q16970", image: "http://commons.wikimedia.org/wiki/Special:FilePath/Basilica.jpg", sitelinks: "100" }),
    ]),
    overpass: {
      elements: [
        { type: "way", id: 100, center: { lat: 41.9022, lon: 12.4568 }, tags: { name: "Piazza San Pietro", place: "square" } },
        { type: "way", id: 101, center: { lat: 41.9022, lon: 12.4539 }, tags: { name: "Basilica di San Pietro", amenity: "place_of_worship", building: "church" } },
      ],
    },
  });
  const set = await findDinoCandidateSet({
    center: { lat: 41.9022, lng: 12.4539 },
    radiusKm: 5,
    locale: "it",
    genericFallback: { name: "Città del Vaticano", lat: 41.9022, lng: 12.4539 },
  });
  const names = [...set.candidates, ...set.nearbyProposals].map((c) => c.name);
  expect(names).toContain("Piazza San Pietro");
  expect(names).toContain("Basilica di San Pietro");
  [...set.candidates, ...set.nearbyProposals].forEach((candidate) => {
    expect(candidate.requiresManualConfirmation).toBe(true);
  });
});

test("generic fallback rejects placeholder and Q-id names but keeps a real locality", () => {
  expect(normalizeGenericFallback({ name: "il luogo della foto", lat: 41.9, lng: 12.45 }, center)).toBeNull();
  expect(normalizeGenericFallback({ name: "the photo’s place", lat: 41.9, lng: 12.45 }, center)).toBeNull();
  expect(normalizeGenericFallback({ name: "Q12345", lat: 41.9, lng: 12.45 }, center)).toBeNull();
  expect(normalizeGenericFallback({ name: "Città del Vaticano", lat: 41.9022, lng: 12.4539 }, center))
    .toMatchObject({ name: "Città del Vaticano", matchBasis: "generic_fallback" });
});

test("Rome centre candidates include Via del Corso, Spanish Steps and Piazza di Spagna",()=>{
 const rome={lat:41.905,lng:12.482};
 const q=buildOverpassQuery({center:rome,radiusKm:5});
 expect(q).toContain('highway'); expect(q).toContain('steps'); expect(q).toContain('pedestrian');
 const parsed=parseOverpassCandidates({elements:[
  {type:"way",id:1,center:{lat:41.902,lon:12.481},tags:{name:"Via del Corso",highway:"primary"}},
  {type:"way",id:2,center:{lat:41.906,lon:12.483},tags:{name:"Scalinata di Trinità dei Monti",highway:"steps",wikidata:"Q841078"}},
  {type:"way",id:3,center:{lat:41.905,lon:12.482},tags:{name:"Piazza di Spagna",highway:"pedestrian"}},
 ]},rome);
 expect(parsed.map(c=>[c.name,c.kind])).toEqual(expect.arrayContaining([["Via del Corso","street"],["Scalinata di Trinità dei Monti","historic"],["Piazza di Spagna","square"]]));
 const merged=mergeCandidates([parsed],{limit:5,nearbyLimit:8});
 expect(merged.map(c=>c.name)).toEqual(expect.arrayContaining(["Via del Corso","Scalinata di Trinità dei Monti","Piazza di Spagna"]));
});
