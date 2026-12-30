// Pure overview of every trip for the Summary tab. The open-trip
// section stays separate below it: these totals and points only ever
// come from trips, never from the inbox or Photos at home, so the
// overview cannot quietly borrow another section's photos.

import { tripStopCount } from "./tripPresentation";

function validPoint(point) {
  return Number.isFinite(point?.lat) && Number.isFinite(point?.lng) &&
    Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

function placeKey(point) {
  if (point.stopId) return `stop:${point.stopId}`;
  return `coord:${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
}

function photoDay(photo) {
  if (photo?.dayKey && photo.dayKey !== "unknown") return photo.dayKey;
  const time = photo?.dateTaken ? new Date(photo.dateTaken).getTime() : NaN;
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
}

export function buildAllTripsSummary(aggregation, stops = []) {
  const trips = aggregation?.trips || [];
  const points = [];
  const placeKeys = new Set();
  const days = new Set();
  let photoCount = 0;
  let stopCount = 0;
  let withPlace = 0;
  let startAt = null;
  let endAt = null;

  const tripRows = trips.map((trip) => {
    const photos = trip.photos || [];
    // Places come from confirmed stops and unlinked GPS photos, not
    // routePoints: the route collapses nearby consecutive places
    // (Via del Corso / Piazza Colonna) into one point, which would
    // hide a real place from the overview map and totals.
    const linkedStopIds = new Set(photos.flatMap((photo) => photo.linkedStopIds || []));
    const stopPoints = (stops || [])
      .filter((stop) => linkedStopIds.has(stop.id) && stop.confirmed !== false && validPoint(stop))
      .map((stop) => ({
        lat: stop.lat,
        lng: stop.lng,
        name: stop.name || "",
        stopId: stop.id,
        photoId: (stop.photoIds || []).find((id) => photos.some((photo) => photo.id === id)) || null,
        at: stop.date || null,
        confirmed: stop.confirmed !== false,
        source: stop.source || null,
      }));
    const gpsPoints = photos
      .filter((photo) => validPoint(photo.gps) && !(photo.linkedStopIds || []).length)
      .map((photo) => ({
        lat: photo.gps.lat,
        lng: photo.gps.lng,
        name: photo.placeName || "",
        stopId: null,
        photoId: photo.id,
        at: photo.dateTaken || null,
        confirmed: photo.status === "confirmed",
        source: null,
      }));
    const seenTripPlaces = new Set();
    const tripPoints = [...stopPoints, ...gpsPoints]
      .filter((point) => {
        const key = placeKey(point);
        if (seenTripPlaces.has(key)) return false;
        seenTripPlaces.add(key);
        return true;
      })
      .map((point) => ({
        ...point,
        tripKey: trip.key,
        tripTitle: trip.title || "",
        tripStartAt: trip.startAt || null,
        tripEndAt: trip.endAt || null,
      }));
    const tripPlaceKeys = new Set(tripPoints.map(placeKey));
    tripPlaceKeys.forEach((key) => placeKeys.add(key));
    points.push(...tripPoints);

    photos.forEach((photo) => {
      const day = photoDay(photo);
      if (day) days.add(day);
      if (photo.gps || (photo.linkedStopIds || []).length > 0) withPlace += 1;
    });
    photoCount += photos.length;
    const stopsInTrip = tripStopCount(trip, stops);
    stopCount += stopsInTrip;
    if (trip.startAt && (!startAt || trip.startAt < startAt)) startAt = trip.startAt;
    if (trip.endAt && (!endAt || trip.endAt > endAt)) endAt = trip.endAt;

    return {
      trip,
      photoCount: photos.length,
      stopCount: stopsInTrip,
      placeCount: tripPlaceKeys.size,
      points: tripPoints,
    };
  });

  return {
    tripCount: trips.length,
    photoCount,
    stopCount,
    placeCount: placeKeys.size,
    days: days.size,
    withPlace,
    startAt,
    endAt,
    points,
    trips: tripRows,
    inboxCount: aggregation?.inbox?.photos?.length || aggregation?.inbox?.photoIds?.length || 0,
    homeCount: aggregation?.home?.photos?.length || aggregation?.home?.photoIds?.length || 0,
  };
}
