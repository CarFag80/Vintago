// What the user should do right after adding photos. Pure and testable:
// the upload panel shows this outcome instead of leaving the user to hunt
// for the photos in another screen.
export function summarizeUpload(photos = [], { existingCount = 0, updatedCount = 0 } = {}) {
  const added = photos.length;
  const withPlace = photos.filter((p) => (p.gps && Number.isFinite(p.gps.lat) && Number.isFinite(p.gps.lng) && Math.abs(p.gps.lat) <= 90 && Math.abs(p.gps.lng) <= 180) || (p.linkedStopIds || []).length).length;
  const withoutPlace = added - withPlace;
  const withoutDate = photos.filter((p) => !p.dateTaken || !p.dayKey || p.dayKey === "unknown").length;
  const isNewTrip = existingCount === 0 && added > 0;

  let primary = { key: "view_trip", to: "/photos" };
  if (withoutPlace > 0) primary = { key: "check_photos", to: "/photos" };
  else if (added > 0 && withPlace === added) primary = { key: "view_trip", to: "/photos" };

  return {
    added,
    updated: updatedCount,
    withPlace,
    withoutPlace,
    withoutDate,
    isNewTrip,
    primary,
    secondary: withPlace > 0 ? { key: "view_map", to: "/map" } : null,
  };
}
