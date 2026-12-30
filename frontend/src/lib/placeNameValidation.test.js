import { isRealPlaceName, normalizePlaceName } from "./placeNameValidation";
import { journeyReducer, initialJourneyState } from "./journeyReducer";
import { photoPlaceState } from "./photoPlaceActions";
import { mapPointsForActiveTrip } from "./activeTripMap";

test("placeholder and Q-id names are never real saved places", () => {
  expect(isRealPlaceName("Via del Corso")).toBe(true);
  expect(isRealPlaceName("Scalinata di Trinità dei Monti")).toBe(true);
  expect(isRealPlaceName("il luogo della foto")).toBe(false);
  expect(isRealPlaceName("Q12345")).toBe(false);
  expect(normalizePlaceName("Trinità dei Monti")).toBe("trinita dei monti");
});

test("legacy visual proposal does not create a place, pin or saved state", () => {
  const photo = {
    id: "p1", dateTaken: "2026-12-30T10:00:00.000Z", dayKey: "2026-12-30",
    gps: null, linkedStopIds: [], status: "needs_confirmation",
    placeProposal: { candidates: [{ name: "Piazza di Spagna", lat: 41.9057, lng: 12.4823 }] },
  };
  const hydrated = journeyReducer(initialJourneyState, { type: "HYDRATE", payload: { photos: [photo], stops: [] } });
  expect(hydrated.photos[0]).toMatchObject({ placeProposal: null, status: "unknown_location", linkedStopIds: [] });
  expect(photoPlaceState(photo, [])).toMatchObject({ kind: "missing", primary: "indicate_place", secondary: null });
  expect(mapPointsForActiveTrip({ photos: [photo], stops: [], routePoints: [] })).toEqual([]);
});
