import fs from "fs";
import path from "path";
import {
  alternativeProposalCandidates,
  buildPlaceProposal,
  isRealPlaceName,
  primaryProposalCandidate,
  proposalReasonCode,
  sanitizePlaceProposal,
} from "./placeProposal";

const visual = {
  id: "a",
  sourceRef: "Q1",
  name: "Abbazia di Farfa",
  lat: 42.222,
  lng: 12.719,
  matchBasis: "visual",
  confidence: "very_similar",
  score: 0.74,
  references: [{ url: "https://example.test/farfa.jpg" }],
};
const alternative = {
  id: "b",
  sourceRef: "Q2",
  name: "Chiesa vicina",
  lat: 42.23,
  lng: 12.72,
  matchBasis: "visual",
  confidence: "possible",
  score: 0.5,
};

test("visual proposal explains itself by reference images, not by a score", () => {
  expect(proposalReasonCode(visual)).toBe("reference_images");
  const proposal = buildPlaceProposal([visual, alternative], { areaName: "Fara in Sabina" });
  expect(proposal.status).toBe("needs_confirmation");
  expect(primaryProposalCandidate(proposal)).toMatchObject({
    name: "Abbazia di Farfa",
    reasonCode: "reference_images",
    thumbnailUrl: "https://example.test/farfa.jpg",
  });
  expect(alternativeProposalCandidates(proposal).map((item) => item.name)).toEqual(["Chiesa vicina"]);
});

test("weak and generic proposals are labelled as hypotheses", () => {
  expect(proposalReasonCode({ ...visual, confidence: "uncertain" })).toBe("weak");
  expect(proposalReasonCode({ ...visual, matchBasis: "generic_fallback", score: null })).toBe("weak");
});

test("nearby proposal reason follows trip context or searched area", () => {
  const nearby = { ...alternative, matchBasis: "nearby_only", confidence: "unscored", score: null };
  expect(proposalReasonCode(nearby, { areaSource: "trip_context" })).toBe("near_trip_photos");
  expect(proposalReasonCode(nearby, { areaSource: "searched_area" })).toBe("searched_area");
  expect(proposalReasonCode(nearby, { photoHasGps: true })).toBe("near_photo_position");
});

test("proposal persistence keeps primary plus already-computed alternatives", () => {
  const proposal = buildPlaceProposal([visual, alternative], {
    createdAt: "2026-12-18T18:30:00.000Z",
  });
  const reloaded = JSON.parse(JSON.stringify(proposal));
  expect(reloaded.status).toBe("needs_confirmation");
  expect(primaryProposalCandidate(reloaded).name).toBe("Abbazia di Farfa");
  expect(alternativeProposalCandidates(reloaded)).toHaveLength(1);
});

test("trust card foregrounds why and one-tap correction, not similarity percentages", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../components/PlaceProposalCard.jsx"),
    "utf8"
  );
  expect(source).toContain('t("proposal.title")');
  expect(source).toContain('t("proposal.why_label")');
  expect(source).toContain('t("proposal.yes_save")');
  expect(source).toContain('t("proposal.not_this")');
  expect(source).toContain('t("proposal.use_this")');
  expect(source).toContain('t("proposal.search_another")');
  expect(source).toContain('t("proposal.leave_for_now")');
  expect(source).not.toContain("similarity");
  expect(source).not.toContain("score.toLocaleString");
});

describe("proposal persistence in journey state", () => {
  const { journeyReducer } = require("./journeyReducer");
  const { photoPlaceState } = require("./photoPlaceActions");
  const { proposalPointsForActiveTrip, mapPointsForActiveTrip, routePointsForActiveTrip } = require("./activeTripMap");
  const basePhoto = {
    id: "p1", fileName: "a.jpg", dateTaken: "2026-12-18T10:00:00.000Z", dayKey: "2026-12-18",
    gps: null, linkedStopIds: [], status: "unknown_location", previewUrl: "data:image/jpeg;base64,x",
  };
  const proposal = buildPlaceProposal([
    { id: "wrong", name: "Wrong", lat: 42, lng: 12, matchBasis: "visual" },
    { id: "right", name: "Right", lat: 42.01, lng: 12.01, matchBasis: "visual" },
  ], { areaName: "Roma", areaSource: "searched_area" });

  test("set, reopen, defer and confirm keep hypothesis separate from saved place", () => {
    let state = journeyReducer({ photos: [basePhoto], stops: [] }, {
      type: "SET_PLACE_PROPOSAL", photoIds: ["p1"], proposal,
    });
    expect(state.stops).toEqual([]);
    expect(photoPlaceState(state.photos[0], state.stops)).toMatchObject({
      kind: "proposed", primary: "confirm_place", placeName: "Wrong",
    });
    const reopened = journeyReducer(state, { type: "HYDRATE", payload: JSON.parse(JSON.stringify(state)) });
    expect(reopened.photos[0].placeProposal.primaryId).toBe("wrong");
    expect(reopened.stops).toEqual([]);

    const deferred = journeyReducer(reopened, { type: "CLEAR_PLACE_PROPOSAL", photoIds: ["p1"] });
    expect(photoPlaceState(deferred.photos[0], deferred.stops).kind).toBe("missing");

    const confirmed = journeyReducer(reopened, {
      type: "ASSOCIATE_STOP", photoIds: ["p1"],
      stop: { id: "s1", name: "Right", lat: 42.01, lng: 12.01, confirmed: true, source: "manual", photoIds: ["p1"] },
    });
    expect(confirmed.photos[0].placeProposal).toBeNull();
    expect(confirmed.stops).toHaveLength(1);
    expect(photoPlaceState(confirmed.photos[0], confirmed.stops)).toMatchObject({ kind: "saved", primary: "view_map" });
  });

  test("proposal pin frames map but does not join route", () => {
    const photo = { ...basePhoto, placeProposal: proposal, status: "needs_confirmation" };
    expect(proposalPointsForActiveTrip([photo])).toHaveLength(1);
    expect(mapPointsForActiveTrip({ photos: [photo], stops: [], routePoints: [] })).toEqual([{ lat: 42, lng: 12 }]);
    expect(routePointsForActiveTrip({ routePoints: [] }, [])).toEqual([]);
  });

  test("re-import preserves an unconfirmed proposal", () => {
    const existing = { ...basePhoto, placeProposal: proposal, status: "needs_confirmation" };
    const state = journeyReducer({ photos: [existing], stops: [] }, {
      type: "UPSERT_PHOTOS", photos: [{ ...basePhoto, previewUrl: "data:image/jpeg;base64,y" }],
    });
    expect(state.photos[0].placeProposal.primaryId).toBe("wrong");
    expect(state.photos[0].previewUrl).toContain("base64,y");
  });
});

test("placeholder and Q-id names are never real place proposals", () => {
  expect(isRealPlaceName("il luogo della foto")).toBe(false);
  expect(isRealPlaceName(" Il Luogo della Foto ")).toBe(false);
  expect(isRealPlaceName("the photo's place")).toBe(false);
  expect(isRealPlaceName("the photo’s place")).toBe(false);
  expect(isRealPlaceName("Q12345")).toBe(false);
  expect(isRealPlaceName("Piazza San Pietro")).toBe(true);
  expect(buildPlaceProposal([
    { id: "x", name: "il luogo della foto", lat: 41.9, lng: 12.45, matchBasis: "generic_fallback" },
  ], { areaName: "the photo's place" })).toBeNull();
  const mixed = buildPlaceProposal([
    { id: "x", name: "il luogo della foto", lat: 41.9, lng: 12.45, matchBasis: "generic_fallback" },
    { id: "real", name: "Piazza San Pietro", lat: 41.9022, lng: 12.4568, matchBasis: "nearby_only" },
  ], { areaName: "il luogo della foto" });
  expect(primaryProposalCandidate(mixed).name).toBe("Piazza San Pietro");
  expect(mixed.areaName).toBeNull();
});

test("sanitizing a stored proposal removes placeholders and promotes a real candidate", () => {
  expect(sanitizePlaceProposal({
    status: "needs_confirmation", primaryId: "x", areaName: "il luogo della foto",
    candidates: [{ id: "x", name: "il luogo della foto", lat: 41.9, lng: 12.45 }],
  })).toBeNull();
  const cleaned = sanitizePlaceProposal({
    status: "needs_confirmation", primaryId: "x", areaName: "il luogo della foto",
    candidates: [
      { id: "x", name: "the photo's place", lat: 41.9, lng: 12.45 },
      { id: "real", name: "Basilica di San Pietro", lat: 41.9022, lng: 12.4539 },
    ],
  });
  expect(cleaned.primaryId).toBe("real");
  expect(cleaned.candidates.map((c) => c.name)).toEqual(["Basilica di San Pietro"]);
  expect(cleaned.areaName).toBeNull();
});

test("weak specific place does not become primary over street fallback",()=>{
 const proposal=buildPlaceProposal([
  {id:"spagna",name:"Piazza di Spagna",lat:41.9057,lng:12.4823,score:0.42,confidence:"uncertain",matchBasis:"visual"},
  {id:"corso",name:"Via del Corso",lat:41.902,lng:12.481,kind:"street",matchBasis:"nearby_only",confidence:"unscored"},
 ],{});
 expect(proposal.primaryId).toBe("corso");
 expect(proposal.recognitionUncertain).toBe(true);
});
