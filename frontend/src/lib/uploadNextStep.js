// What the user should do right after adding photos. Pure and testable:
// the upload panel names the real destination of every photo instead of
// leaving the user on whichever trip happened to be open before.
import { aggregateJourney } from "./aggregation";
import { mergePhoto } from "./journeyReducer";

function hasPlace(photo) {
  const gps = photo?.gps;
  return Boolean(
    (gps && Number.isFinite(gps.lat) && Number.isFinite(gps.lng) &&
      Math.abs(gps.lat) <= 90 && Math.abs(gps.lng) <= 180) ||
    (photo?.linkedStopIds || []).length
  );
}

function hasPosition(photo, stopsById) {
  if (photo?.gps && hasPlace(photo)) return true;
  return (photo?.linkedStopIds || []).some((id) => {
    const stop = stopsById.get(id);
    return stop && Number.isFinite(stop.lat) && Number.isFinite(stop.lng) &&
      Math.abs(stop.lat) <= 90 && Math.abs(stop.lng) <= 180;
  });
}

function aggregateState(state, photos) {
  return aggregateJourney({
    photos,
    stops: state?.stops || [],
    home: state?.home || null,
    corrections: state?.corrections || {},
    titles: state?.titles || {},
  });
}

// Map each uploaded/updated photo to where aggregation actually put it:
// an existing or new trip, the undated inbox, or Photos at home. The
// resulting photos are merged exactly as UPSERT_PHOTOS merges them, so
// manual dates and saved places are the real ones.
export function buildUploadSummary(results = [], beforeState = {}) {
  const beforePhotos = beforeState.photos || [];
  const existingIds = new Set(beforePhotos.map((photo) => photo.id));
  const byId = new Map(beforePhotos.map((photo) => [photo.id, photo]));
  const uploadedIds = [];
  for (const incoming of results || []) {
    if (!incoming?.id) continue;
    if (!uploadedIds.includes(incoming.id)) uploadedIds.push(incoming.id);
    byId.set(incoming.id, mergePhoto(byId.get(incoming.id), incoming));
  }
  const afterPhotos = Array.from(byId.values());
  const afterById = new Map(afterPhotos.map((photo) => [photo.id, photo]));
  const beforeAggregation = aggregateState(beforeState, beforePhotos);
  const afterAggregation = aggregateState(beforeState, afterPhotos);
  const beforeTripKeys = new Set(beforeAggregation.trips.map((trip) => trip.key));
  const stopsById = new Map((beforeState.stops || []).map((stop) => [stop.id, stop]));

  const destinationByPhotoId = new Map();
  afterAggregation.trips.forEach((trip) => {
    const containsExistingPhoto = trip.photoIds.some((id) => existingIds.has(id));
    const isNewTrip = !beforeTripKeys.has(trip.key) && !containsExistingPhoto;
    trip.photoIds.forEach((id) => destinationByPhotoId.set(id, {
      kind: "trip",
      key: trip.key,
      tripKey: trip.key,
      title: trip.title,
      subtitle: trip.subtitle || "",
      subtitleStops: trip.subtitleStops || [],
      titleNames: trip.titleNames || [],
      titleHasMoreCities: Boolean(trip.titleHasMoreCities),
      titleSource: trip.titleSource || null,
      startAt: trip.startAt,
      endAt: trip.endAt,
      isNewTrip,
    }));
  });
  afterAggregation.inbox.photoIds.forEach((id) => destinationByPhotoId.set(id, {
    kind: "inbox", key: "inbox", tripKey: null, title: null,
    startAt: null, endAt: null, isNewTrip: false,
  }));
  afterAggregation.home.photoIds.forEach((id) => destinationByPhotoId.set(id, {
    kind: "home", key: "home", tripKey: null, title: null,
    startAt: null, endAt: null, isNewTrip: false,
  }));

  const grouped = new Map();
  uploadedIds.forEach((id) => {
    const destination = destinationByPhotoId.get(id) || {
      kind: "inbox", key: "inbox", tripKey: null, title: null,
      startAt: null, endAt: null, isNewTrip: false,
    };
    if (!grouped.has(destination.key)) {
      grouped.set(destination.key, {
        ...destination,
        photoIds: [],
        freshCount: 0,
        updatedCount: 0,
        withPlace: 0,
        withoutPlace: 0,
        withoutDate: 0,
        mapPhotoId: null,
      });
    }
    const group = grouped.get(destination.key);
    const photo = afterById.get(id);
    group.photoIds.push(id);
    if (existingIds.has(id)) group.updatedCount += 1;
    else group.freshCount += 1;
    if (hasPlace(photo)) group.withPlace += 1;
    else group.withoutPlace += 1;
    if (!photo?.dateTaken || !photo?.dayKey || photo.dayKey === "unknown") group.withoutDate += 1;
    if (!group.mapPhotoId && hasPosition(photo, stopsById)) group.mapPhotoId = id;
  });

  const destinations = Array.from(grouped.values()).map((destination) => {
    const primaryPhotoId = destination.photoIds[0];
    const needsAction = destination.kind === "inbox" || destination.withoutPlace > 0;
    return {
      ...destination,
      count: destination.photoIds.length,
      primaryPhotoId,
      needsAction,
      to: `/photos?photo=${encodeURIComponent(primaryPhotoId)}&added=1`,
      mapTo: destination.mapPhotoId
        ? `/map?photo=${encodeURIComponent(destination.mapPhotoId)}`
        : null,
    };
  }).sort((a, b) => {
    if (a.needsAction !== b.needsAction) return a.needsAction ? -1 : 1;
    if (a.kind === "inbox" && b.kind !== "inbox") return -1;
    if (b.kind === "inbox" && a.kind !== "inbox") return 1;
    if (a.count !== b.count) return b.count - a.count;
    return String(a.startAt || "").localeCompare(String(b.startAt || ""));
  });

  const uploadedPhotos = uploadedIds.map((id) => afterById.get(id)).filter(Boolean);
  const fresh = uploadedIds.filter((id) => !existingIds.has(id)).length;
  const updated = uploadedIds.length - fresh;
  const withPlace = uploadedPhotos.filter(hasPlace).length;
  const withoutPlace = uploadedPhotos.length - withPlace;
  const withoutDate = uploadedPhotos.filter(
    (photo) => !photo.dateTaken || !photo.dayKey || photo.dayKey === "unknown"
  ).length;
  const missingPlacePhotos = uploadedPhotos.filter((photo) => !hasPlace(photo));
  const primaryDestination = destinations[0] || null;
  const mapDestination = destinations.find((destination) => destination.mapTo) || null;

  return {
    added: fresh,
    updated,
    total: uploadedIds.length,
    withPlace,
    withoutPlace,
    missingPlacePhotoIds: missingPlacePhotos.map((photo) => photo.id),
    missingPlaceDate: missingPlacePhotos[0]?.dateTaken || null,
    withoutDate,
    isNewTrip: destinations.some((destination) => destination.isNewTrip),
    destinations,
    primaryDestination,
    mapDestination,
    primary: primaryDestination
      ? {
          key: primaryDestination.count === 1 ? "go_to_photo" : "see_photos",
          to: primaryDestination.to,
          destination: primaryDestination,
        }
      : { key: "view_trip", to: "/photos" },
    secondary: mapDestination
      ? { key: "view_map", to: mapDestination.mapTo, destination: mapDestination }
      : null,
  };
}

// Backwards-compatible lightweight summary for callers/tests that do not
// have the full journey state. The upload UI uses buildUploadSummary.
export function summarizeUpload(photos = [], { existingCount = 0, updatedCount = 0 } = {}) {
  const added = photos.length;
  const withPlace = photos.filter(hasPlace).length;
  const withoutPlace = added - withPlace;
  const missingPlacePhotos = photos.filter((photo) => !hasPlace(photo));
  const withoutDate = photos.filter((p) => !p.dateTaken || !p.dayKey || p.dayKey === "unknown").length;
  const isNewTrip = existingCount === 0 && added > 0;
  const firstPhotoId = photos[0]?.id;
  const primary = {
    key: withoutPlace > 0 ? "check_photos" : "view_trip",
    to: firstPhotoId ? `/photos?photo=${encodeURIComponent(firstPhotoId)}&added=1` : "/photos",
  };
  const mapPhoto = photos.find((photo) => hasPlace(photo));
  return {
    added,
    updated: updatedCount,
    total: added,
    withPlace,
    withoutPlace,
    missingPlacePhotoIds: missingPlacePhotos.map((photo) => photo.id),
    missingPlaceDate: missingPlacePhotos[0]?.dateTaken || null,
    withoutDate,
    isNewTrip,
    destinations: [],
    primaryDestination: null,
    mapDestination: null,
    primary,
    secondary: mapPhoto
      ? { key: "view_map", to: `/map?photo=${encodeURIComponent(mapPhoto.id)}` }
      : null,
  };
}
