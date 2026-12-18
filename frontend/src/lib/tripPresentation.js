// Shared presentation for a trip wherever it is named: context header,
// selector, Home list and upload destination all show the same stable
// locality title plus its specific stops as subtitle.

export function formatTripTitle(trip, t) {
  if (!trip) return "";
  if (trip.titleSource === "manual") return trip.title;
  const names = (trip.titleNames || []).filter(Boolean);
  if (!names.length) return trip.title || "";
  if (trip.titleHasMoreCities) {
    return t ? t("context.title_more_cities", names[0]) : `${names[0]} e altre città`;
  }
  if (names.length === 1) return names[0];
  const conjunction = t ? t("context.title_and") : "e";
  if (names.length === 2) return `${names[0]} ${conjunction} ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} ${conjunction} ${names[names.length - 1]}`;
}

export function formatTripSubtitle(trip, t) {
  if (!trip) return "";
  const parts = [...(trip.subtitleStops || [])];
  if (trip.subtitleHasMore && t) parts.push(t("context.more_stops"));
  return parts.join(" · ");
}

export function tripCoverPhoto(trip) {
  const photos = trip?.photos || [];
  return photos.find((photo) => photo.previewUrl && photo.previewStatus !== "unavailable") || photos[0] || null;
}

export function tripStopCount(trip, stops = []) {
  const linked = new Set((trip?.photos || []).flatMap((photo) => photo.linkedStopIds || []));
  const confirmedStops = (stops || []).filter(
    (stop) => linked.has(stop.id) && stop.confirmed !== false
  ).length;
  const confirmedVisits = (trip?.visits || []).filter((visit) => visit.confirmed).length;
  return Math.max(confirmedStops, confirmedVisits);
}

export function contextCoverPhoto(context, aggregation) {
  if (!context) return null;
  const photos = context.kind === "trip"
    ? (aggregation?.trips || []).find((trip) => trip.key === context.key)?.photos || []
    : aggregation?.[context.kind]?.photos || [];
  return photos.find((photo) => photo.previewUrl && photo.previewStatus !== "unavailable") || photos[0] || null;
}
