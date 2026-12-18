import { primaryProposalCandidate } from "./placeProposal";

// One clear next step for a photo, based only on what is already known.
// The UI renders exactly one primary action for the returned state;
// changing an already found/saved place stays a quiet secondary option.
// An unconfirmed recognition proposal is never treated as saved.
export function photoPlaceState(photo, stops = []) {
  const linkedIds = photo?.linkedStopIds || [];
  const linkedStop = (stops || []).find((stop) => linkedIds.includes(stop.id) && (stop.lat == null || (Number.isFinite(stop.lat) && Math.abs(stop.lat) <= 90)) && (stop.lng == null || (Number.isFinite(stop.lng) && Math.abs(stop.lng) <= 180))) || null;

  if (linkedStop && linkedStop.confirmed !== false) {
    return {
      kind: "saved",
      placeName: linkedStop.name || photo.placeName || "",
      stop: linkedStop,
      proposal: null,
      candidate: null,
      primary: "view_map",
      secondary: "change_place",
    };
  }

  const candidate = primaryProposalCandidate(photo?.placeProposal);
  if (candidate) {
    return {
      kind: "proposed",
      placeName: candidate.name,
      stop: linkedStop,
      proposal: photo.placeProposal,
      candidate,
      primary: "confirm_place",
      secondary: "change_place",
    };
  }

  if (linkedStop) {
    return {
      kind: "proposed",
      placeName: linkedStop.name || photo.placeName || "",
      stop: linkedStop,
      proposal: null,
      candidate: null,
      primary: "confirm_place",
      secondary: "change_place",
    };
  }

  if (photo?.gps && Number.isFinite(photo.gps.lat) && Number.isFinite(photo.gps.lng) && Math.abs(photo.gps.lat) <= 90 && Math.abs(photo.gps.lng) <= 180) {
    return {
      kind: "found",
      placeName: photo.placeName || "",
      stop: null,
      proposal: null,
      candidate: null,
      primary: "view_map",
      secondary: "change_place",
    };
  }

  return {
    kind: "missing",
    placeName: "",
    stop: null,
    proposal: null,
    candidate: null,
    primary: "indicate_place",
    secondary: "recognise_place",
  };
}
