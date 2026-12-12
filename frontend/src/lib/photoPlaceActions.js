// One clear next step for a photo, based only on what is already known.
// The UI renders exactly one primary action for the returned state;
// changing an already found/saved place stays a quiet secondary option.
export function photoPlaceState(photo, stops = []) {
  const linkedIds = photo?.linkedStopIds || [];
  const linkedStop = (stops || []).find((stop) => linkedIds.includes(stop.id)) || null;

  if (linkedStop) {
    return {
      kind: linkedStop.confirmed === false ? "proposed" : "saved",
      placeName: linkedStop.name || photo.placeName || "",
      stop: linkedStop,
      primary: linkedStop.confirmed === false ? "confirm_place" : "view_map",
      secondary: "change_place",
    };
  }

  if (photo?.gps) {
    return {
      kind: "found",
      placeName: photo.placeName || "",
      stop: null,
      primary: "view_map",
      secondary: "change_place",
    };
  }

  return {
    kind: "missing",
    placeName: "",
    stop: null,
    primary: "indicate_place",
    secondary: "recognise_place",
  };
}
