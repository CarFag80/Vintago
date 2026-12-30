import {
  buildReverseGeocodeUrl,
  classifyNearbyCandidate,
  formatNamingCoordinates,
  formatPlaceLabelFromNominatim,
  genericNatureLabel,
  isGenericPlaceName,
  isTrivialCandidate,
  normalizePlaceName,
  placeLabelFromNominatim,
  rankNearbyCandidates,
  roundNamingCoordinates,
  similarityLabel,
} from "./placeNaming";

describe("normalizePlaceName", () => {
  test("expands saint abbreviations, also inside compound names", () => {
    expect(normalizePlaceName("S.Angelo")).toBe("Sant'Angelo");
    expect(normalizePlaceName("S. Angelo")).toBe("Sant'Angelo");
    expect(normalizePlaceName("Paparo S.Angelo")).toBe("Paparo Sant'Angelo");
    expect(normalizePlaceName("S. Giovanni")).toBe("San Giovanni");
    expect(normalizePlaceName("S. Maria")).toBe("Santa Maria");
    expect(normalizePlaceName("S. Stefano")).toBe("Santo Stefano");
    expect(normalizePlaceName("S. Luca")).toBe("San Luca");
    expect(normalizePlaceName("Sta. Lucia")).toBe("Santa Lucia");
    expect(normalizePlaceName("Sant’ Angelo")).toBe("Sant'Angelo");
  });

  test("preserves ordinary names and cleans spacing/prefixes", () => {
    expect(normalizePlaceName("Montepaone")).toBe("Montepaone");
    expect(normalizePlaceName("  Fara   in Sabina ")).toBe("Fara in Sabina");
    expect(normalizePlaceName("Frazione Passo Corese")).toBe("Passo Corese");
    expect(normalizePlaceName("")).toBeNull();
    expect(normalizePlaceName(null)).toBeNull();
  });
});

describe("naming coordinates (~1 m)", () => {
  test("rounds to 5 decimal places and validates", () => {
    expect(roundNamingCoordinates({ lat: 42.1234564, lng: 12.1234519 })).toEqual({
      lat: 42.12346,
      lng: 12.12345,
    });
    expect(roundNamingCoordinates({ latitude: -0.000001, longitude: 0 })).toEqual({
      lat: 0,
      lng: 0,
    });
    expect(roundNamingCoordinates({ lat: 91, lng: 0 })).toBeNull();
    expect(roundNamingCoordinates(null)).toBeNull();
    expect(formatNamingCoordinates({ lat: 42.1234564, lng: 12.1234519 })).toBe(
      "42.12346, 12.12345"
    );
  });

  test("reverse-geocode URL carries only the rounded coordinates", () => {
    const url = buildReverseGeocodeUrl(
      { lat: 42.1234564, lng: 12.1234519 },
      { language: "it" }
    );
    expect(url).toContain("lat=42.12346");
    expect(url).toContain("lon=12.12345");
    expect(url).not.toContain("42.1234564");
    expect(url).toContain("zoom=18");
    expect(url).toContain("layer=address%2Cpoi%2Cnatural%2Cmanmade");
    expect(buildReverseGeocodeUrl({ lat: "x", lng: 0 })).toBeNull();
  });
});

describe("placeLabelFromNominatim", () => {
  test("clear frazione gives locality + comune", () => {
    const payload = {
      display_name: "Passo Corese, Fara in Sabina, Rieti, Lazio, Italia",
      address: { hamlet: "Passo Corese", municipality: "Fara in Sabina" },
    };
    expect(formatPlaceLabelFromNominatim(payload)).toBe(
      "Passo Corese, Fara in Sabina"
    );
    expect(placeLabelFromNominatim(payload)).toMatchObject({
      locality: "Passo Corese",
      municipality: "Fara in Sabina",
      kind: "locality",
    });
  });

  test("nested locality components combine and normalise saints", () => {
    const payload = {
      address: {
        hamlet: "Paparo",
        village: "S.Angelo",
        municipality: "Montepaone",
      },
    };
    expect(formatPlaceLabelFromNominatim(payload)).toBe(
      "Paparo Sant'Angelo, Montepaone"
    );
    expect(
      formatPlaceLabelFromNominatim({
        address: { hamlet: "Paparo S. Angelo", municipality: "Montepaone" },
      })
    ).toBe("Paparo Sant'Angelo, Montepaone");
    expect(
      formatPlaceLabelFromNominatim({
        address: { hamlet: "S.Angelo", town: "Montepaone" },
      })
    ).toBe("Sant'Angelo, Montepaone");
  });

  test("unattested hamlet next to the capoluogo falls back to the comune", () => {
    const payload = {
      name: "Via Roma",
      class: "highway",
      type: "residential",
      addresstype: "road",
      display_name: "Via Roma, Prime Case, Fara in Sabina, Lazio, Italia",
      address: {
        road: "Via Roma",
        hamlet: "Prime Case",
        village: "Fara in Sabina",
        municipality: "Fara in Sabina",
      },
    };
    expect(formatPlaceLabelFromNominatim(payload)).toBe("Fara in Sabina");
  });

  test("caller evidence can attest that same hamlet", () => {
    const payload = {
      address: {
        road: "Via delle Rose",
        hamlet: "Prime Case",
        village: "Fara in Sabina",
        municipality: "Fara in Sabina",
      },
    };
    expect(
      formatPlaceLabelFromNominatim(payload, {
        localityEvidence: { name: "Prime Case", distanceMeters: 120, isNearest: true },
      })
    ).toBe("Prime Case, Fara in Sabina");
    expect(
      formatPlaceLabelFromNominatim(payload, {
        localityEvidence: { name: "Prime Case", insideBoundary: true },
      })
    ).toBe("Prime Case, Fara in Sabina");
    // Far / not-nearest evidence is not enough.
    expect(
      formatPlaceLabelFromNominatim(payload, {
        localityEvidence: { name: "Prime Case", distanceMeters: 2400 },
      })
    ).toBe("Fara in Sabina");
  });

  test("recognisable piazza wins over the quarter", () => {
    const payload = {
      name: "Piazza Venezia",
      class: "place",
      type: "square",
      display_name: "Piazza Venezia, Trevi, Roma, Lazio, Italia",
      address: {
        square: "Piazza Venezia",
        suburb: "Trevi",
        quarter: "Trevi",
        city: "Roma",
      },
    };
    expect(formatPlaceLabelFromNominatim(payload)).toBe("Piazza Venezia, Roma");
    expect(placeLabelFromNominatim(payload).kind).toBe("specific_place");
  });

  test("precise place keeps a genuine frazione as locality context", () => {
    const payload = {
      name: "Abbazia di Santa Maria",
      class: "historic",
      type: "monastery",
      address: {
        historic: "Abbazia di Santa Maria",
        hamlet: "Farfa",
        municipality: "Fara in Sabina",
      },
    };
    expect(formatPlaceLabelFromNominatim(payload)).toBe("Abbazia di Santa Maria, Farfa");
    expect(placeLabelFromNominatim(payload)).toMatchObject({
      preciseName: "Abbazia di Santa Maria",
      locality: "Farfa",
      municipality: "Fara in Sabina",
    });
  });

  test("quarter comes before the city, city is only fallback", () => {
    const payload = { address: { quarter: "Trevi", city: "Roma" } };
    expect(formatPlaceLabelFromNominatim(payload)).toBe("Trevi, Roma");
    expect(placeLabelFromNominatim(payload)).toMatchObject({
      preciseName: "Trevi", preciseKind: "quarter", municipality: "Roma",
    });
    expect(formatPlaceLabelFromNominatim(payload, { includeQuarter: false })).toBe("Roma");
  });

  test("nearby POI/monument wins over city only at high confidence", () => {
    const payload = {
      name: "Chiesa della Trinità dei Monti",
      class: "amenity",
      type: "place_of_worship",
      lat: "41.90650",
      lon: "12.48330",
      address: {
        amenity: "Chiesa della Trinità dei Monti",
        road: "Piazza della Trinità dei Monti",
        quarter: "Campo Marzio",
        city: "Roma",
      },
    };
    const near = placeLabelFromNominatim(payload, {
      coordinates: { lat: 41.90645, lng: 12.48325 },
    });
    expect(near).toMatchObject({
      label: "Chiesa della Trinità dei Monti, Roma",
      preciseName: "Chiesa della Trinità dei Monti",
      municipality: "Roma",
      confidence: "high",
    });
    expect(near.distanceMeters).toBeLessThan(20);

    // Same POI, GPS far away: it must not hijack the place; quarter wins.
    const far = placeLabelFromNominatim(payload, {
      coordinates: { lat: 41.92, lng: 12.50 },
    });
    expect(far.label).toBe("Campo Marzio, Roma");
    expect(far.preciseKind).toBe("quarter");
  });

  test("urban road comes before quarter and city when near", () => {
    const payload = {
      name: "Via del Corso",
      class: "highway",
      type: "primary",
      lat: "41.90090",
      lon: "12.48030",
      address: { road: "Via del Corso", quarter: "Pigna", city: "Roma" },
    };
    expect(placeLabelFromNominatim(payload, {
      coordinates: { lat: 41.90092, lng: 12.48032 },
    })).toMatchObject({
      label: "Via del Corso, Roma",
      preciseName: "Via del Corso",
      preciseKind: "road",
      confidence: "high",
    });
  });

  test("generic beach/nature anchors to the comune, not the small locality", () => {
    const beach = {
      name: "Spiaggia",
      class: "natural",
      type: "beach",
      address: {
        natural: "Spiaggia",
        hamlet: "Paparo S.Angelo",
        municipality: "Montepaone",
      },
    };
    expect(formatPlaceLabelFromNominatim(beach)).toBe("Spiaggia di Montepaone");
    expect(genericNatureLabel("beach", "Montepaone")).toBe(
      "Spiaggia di Montepaone"
    );
    expect(genericNatureLabel("wood", "Fara in Sabina")).toBe(
      "Bosco di Fara in Sabina"
    );
    expect(isGenericPlaceName("Spiaggia")).toBe(true);
    expect(isGenericPlaceName("Spiaggia di Caminia")).toBe(false);
  });

  test("named natural place keeps its name", () => {
    const payload = {
      name: "Spiaggia di Caminia",
      class: "natural",
      type: "beach",
      address: { natural: "Spiaggia di Caminia", municipality: "Stalettì" },
    };
    expect(formatPlaceLabelFromNominatim(payload)).toBe(
      "Spiaggia di Caminia, Stalettì"
    );
  });

  test("everyday amenity at the point is not a specific place", () => {
    const payload = {
      name: "Bar Centrale",
      class: "amenity",
      type: "cafe",
      address: { amenity: "Bar Centrale", town: "Rieti" },
    };
    expect(formatPlaceLabelFromNominatim(payload)).toBe("Rieti");
  });

  test("display_name fallback: head + comune, quarters/roads handled", () => {
    expect(
      formatPlaceLabelFromNominatim({
        display_name: "Piazza Venezia, Trevi, Roma, Lazio, Italia",
      })
    ).toBe("Piazza Venezia, Roma");
    expect(
      formatPlaceLabelFromNominatim({
        display_name: "Passo Corese, Fara in Sabina, Lazio, Italia",
      })
    ).toBe("Passo Corese, Fara in Sabina");
    expect(
      formatPlaceLabelFromNominatim({
        display_name: "Via Roma, Prime Case, Fara in Sabina, Lazio, Italia",
      })
    ).toBe("Fara in Sabina");
    expect(formatPlaceLabelFromNominatim({})).toBeNull();
    expect(formatPlaceLabelFromNominatim(null)).toBeNull();
  });
});

describe("nearby candidates", () => {
  const candidates = [
    { name: "Parcheggio Centrale", tags: { amenity: "parking" }, distanceMeters: 40 },
    { name: "Bar del Corso", tags: { amenity: "cafe" }, distanceMeters: 60 },
    { name: "Chiesa", tags: { amenity: "place_of_worship" }, distanceMeters: 80 },
    {
      name: "Vittoriano",
      tags: { historic: "memorial", wikidata: "Q1" },
      distanceMeters: 130,
      references: [{ url: "a" }, { url: "b" }, { url: "c" }],
      sitelinks: 40,
    },
    {
      name: "Tomba del Milite Ignoto",
      tags: { historic: "tomb" },
      distanceMeters: 150,
      references: [{ url: "a" }],
    },
    {
      name: "Teatro Flavio",
      tags: { amenity: "theatre" },
      distanceMeters: 900,
      references: [{ url: "a" }, { url: "b" }],
    },
    {
      name: "Spiaggia Lunga",
      tags: { natural: "beach" },
      distanceMeters: 6000,
      references: [{ url: "a" }, { url: "b" }, { url: "c" }, { url: "d" }],
    },
  ];

  test("classifies supported categories and trivial places", () => {
    expect(classifyNearbyCandidate({ name: "Museo Civico", tags: { tourism: "museum" } })).toBe("museum");
    expect(classifyNearbyCandidate({ name: "Teatro Comunale" })).toBe("theatre");
    expect(classifyNearbyCandidate({ name: "Piazza del Popolo" })).toBe("piazza");
    expect(classifyNearbyCandidate({ name: "Abbazia di Farfa" })).toBe("church");
    expect(classifyNearbyCandidate({ name: "Parco Fluviale", tags: { leisure: "park" } })).toBe("natural");
    expect(isTrivialCandidate(candidates[0])).toBe(true);
    expect(isTrivialCandidate(candidates[1])).toBe(true);
    expect(isTrivialCandidate(candidates[2])).toBe(true); // generic name
    expect(isTrivialCandidate(candidates[3])).toBe(false);
  });

  test("filters trivial/far candidates and ranks by distance, type, references", () => {
    const ranked = rankNearbyCandidates(candidates);
    expect(ranked.map((c) => c.name)).toEqual([
      "Vittoriano",
      "Tomba del Milite Ignoto",
      "Teatro Flavio",
    ]);
    expect(ranked[0]).toMatchObject({ category: "historic", rank: 1, referenceCount: 3 });
    // Input not mutated / annotated in place.
    expect(candidates[3].rank).toBeUndefined();
  });

  test("references can lift a slightly farther candidate; options apply", () => {
    const ranked = rankNearbyCandidates(
      [
        { name: "Chiesa di San Paolo", tags: { amenity: "place_of_worship" }, distanceKm: 0.3 },
        {
          name: "Museo del Mare",
          tags: { tourism: "museum" },
          distanceMeters: 420,
          references: [{}, {}, {}, {}],
        },
      ],
      { limit: 1 }
    );
    expect(ranked).toHaveLength(1);
    expect(ranked[0].name).toBe("Museo del Mare");
    expect(
      rankNearbyCandidates(candidates, { categories: ["theatre"] }).map((c) => c.name)
    ).toEqual(["Teatro Flavio"]);
    expect(rankNearbyCandidates(candidates, { minReferences: 2 }).map((c) => c.name)).toEqual([
      "Vittoriano",
      "Teatro Flavio",
    ]);
  });

  test("distance can be derived from a centre", () => {
    const ranked = rankNearbyCandidates(
      [{ name: "Castello Alto", tags: { historic: "castle" }, lat: 42.201, lng: 12.71 }],
      { center: { lat: 42.2, lng: 12.71 } }
    );
    expect(ranked[0].distanceMeters).toBeGreaterThan(100);
    expect(ranked[0].distanceMeters).toBeLessThan(125);
  });
});

describe("similarityLabel (prudent)", () => {
  test("very similar needs score, margin and more than one reference", () => {
    expect(similarityLabel(0.74, 0.57, { referenceCount: 3 })).toEqual({
      code: "very_similar",
      label: "Molto simile",
    });
    expect(similarityLabel(0.74, 0.57, { referenceCount: 1 }).code).toBe("similar");
    expect(similarityLabel(0.9, 0.01, { referenceCount: 4 }).code).toBe("possible");
  });

  test("weak or ambiguous scores stay uncertain", () => {
    expect(similarityLabel(0.26, 0.03).code).toBe("uncertain");
    expect(similarityLabel(0.5, 0.1).code).toBe("similar");
    expect(similarityLabel(0.36, 0.06).code).toBe("possible");
    expect(similarityLabel(0.1, 0.1).code).toBe("weak");
    expect(similarityLabel(NaN).code).toBe("uncertain");
  });
});
