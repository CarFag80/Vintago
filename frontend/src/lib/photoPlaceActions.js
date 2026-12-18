import { isRealPlaceName, primaryProposalCandidate } from "./placeProposal";

function normalizeName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function isValidPlacePosition(point) {
  return Boolean(
    point &&
      Number.isFinite(point.lat) &&
      Number.isFinite(point.lng) &&
      Math.abs(point.lat) <= 90 &&
      Math.abs(point.lng) <= 180
  );
}

// A saved municipality/city/state is useful, but it is not the specific
// place in the photo. Existing saves may not carry placeScope, so infer
// the generic area from the reverse-geocoded municipality as well.
export function isGenericAreaStop(photo, stop) {
  if (!stop) return false;
  if (stop.placeScope === "specific") return false;
  if (stop.placeScope === "area" || stop.source === "generic_fallback") return true;

  const stopName = normalizeName(stop.name);
  if (!stopName || stopName.includes(",")) return false;
  const municipality = normalizeName(photo?.placeMunicipality);
  if (municipality && stopName === municipality) return true;

  const placeName = normalizeName(photo?.placeName);
  const locality = normalizeName(photo?.placeLocality);
  return Boolean(
    placeName &&
      stopName === placeName &&
      (!locality || locality === placeName || locality === municipality)
  );
}

// One clear next step for a photo, based only on what is already known.
// The UI renders exactly one primary action for the returned state;
// changing an already found/saved place stays a quiet secondary option.
// An unconfirmed recognition proposal is never treated as saved, and a
// generic saved area is never presented as a specific recognised place.
export function photoPlaceState(photo, stops = []) {
  const linkedIds = photo?.linkedStopIds || [];
  const linkedStop =
    (stops || []).find((stop) => linkedIds.includes(stop.id) && (isRealPlaceName(stop.name) || stop.source === "manual")) || null;
  const candidate = primaryProposalCandidate(photo?.placeProposal);
  const genericArea = isGenericAreaStop(photo, linkedStop);
  const hasValidPosition = isValidPlacePosition(linkedStop) || isValidPlacePosition(photo?.gps);

  if (linkedStop && linkedStop.confirmed !== false && !genericArea) {
    return {
      kind: "saved",
      placeName: linkedStop.name || photo.placeName || "",
      stop: linkedStop,
      proposal: null,
      candidate: null,
      genericArea: false,
      hasValidPosition,
      primary: hasValidPosition ? "view_map" : "correct_place",
      secondary: "change_place",
    };
  }

  if (candidate) {
    return {
      kind: "proposed",
      placeName: candidate.name,
      stop: linkedStop,
      proposal: photo.placeProposal,
      candidate,
      genericArea,
      hasValidPosition: isValidPlacePosition(candidate),
      primary: "confirm_place",
      secondary: "change_place",
    };
  }

  if (linkedStop && linkedStop.confirmed !== false && genericArea) {
    return {
      kind: "saved_area",
      placeName: linkedStop.name || photo.placeName || "",
      stop: linkedStop,
      proposal: null,
      candidate: null,
      genericArea: true,
      hasValidPosition,
      primary: "recognise_specific",
      secondary: hasValidPosition ? "view_map" : "correct_place",
    };
  }

  if (linkedStop) {
    return {
      kind: "proposed",
      placeName: linkedStop.name || photo.placeName || "",
      stop: linkedStop,
      proposal: null,
      candidate: null,
      genericArea,
      hasValidPosition,
      primary: "confirm_place",
      secondary: "change_place",
    };
  }

  if (isValidPlacePosition(photo?.gps)) {
    return {
      kind: "found",
      placeName: photo.placeName || "",
      stop: null,
      proposal: null,
      candidate: null,
      genericArea: false,
      hasValidPosition: true,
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
    genericArea: false,
    hasValidPosition: false,
    primary: "indicate_place",
    secondary: "recognise_place",
  };
}
