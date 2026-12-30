// Everything shown on the Map page belongs to the open context (a trip,
// To sort out, or Photos at home): pins, route, side panel and counts.
// Photos/stops from another context must never leak into that view.
export function activeTripPhotoIds(activeTrip) {
  return new Set(activeTrip?.photoIds || (activeTrip?.photos || []).map((p) => p.id));
}

export function photosForActiveTrip(photos = [], activeTrip) {
  if (!activeTrip) return [];
  const ids = activeTripPhotoIds(activeTrip);
  return photos.filter((photo) => ids.has(photo.id));
}

export function stopsForActiveTrip(stops = [], photos = [], activeTrip) {
  if (!activeTrip) return [];
  const ids = activeTripPhotoIds(activeTrip);
  const linkedStopIds = new Set(
    photos
      .filter((photo) => ids.has(photo.id))
      .flatMap((photo) => photo.linkedStopIds || [])
  );
  return stops.filter(
    (stop) =>
      linkedStopIds.has(stop.id) ||
      (stop.photoIds || []).some((photoId) => ids.has(photoId))
  );
}

// Route points for the viewed trip, in photo order. Shared by the map
// (which draws the line) and the page (which decides whether the route
// legend and show/hide control apply at all).
export function routePointsForActiveTrip(activeTrip, stops = []) {
  const points = activeTrip?.routePoints?.length
    ? activeTrip.routePoints
    : [...stops]
        .filter((s) => s.confirmed !== false && s.lat != null && s.lng != null)
        .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  return points
    .filter((point) => validPoint(point))
    .map((point) => ({ ...point, lat: point.lat, lng: point.lng }));
}

// A route line only exists with at least two different places: a single
// pin (or repeated photos of the same place) has no line to explain or
// hide, so the legend and route control stay hidden.
export function hasVisibleRoute(routePoints = []) {
  const seen = new Set();
  for (const point of routePoints) {
    if (!validPoint(point)) continue;
    seen.add(`${point.lat.toFixed(6)},${point.lng.toFixed(6)}`);
    if (seen.size >= 2) return true;
  }
  return false;
}

function validPoint(point) {
  return Number.isFinite(point?.lat) && Number.isFinite(point?.lng) &&
    Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

export function mapPointsForActiveTrip({ photos = [], stops = [], routePoints = [] }) {
  const seen = new Set();
  const points = [];
  const add = (lat, lng) => {
    if (!validPoint({ lat, lng })) return;
    const key = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    if (seen.has(key)) return;
    seen.add(key);
    points.push({ lat, lng });
  };
  routePoints.forEach((point) => add(point.lat, point.lng));
  stops.forEach((stop) => add(stop.lat, stop.lng));
  photos.forEach((photo) => {
    if (photo.gps && !(photo.linkedStopIds || []).length) add(photo.gps.lat, photo.gps.lng);
  });
  return points;
}

// Framing runs only when this signature changes: opening the map,
// switching trip, relevant place data changing, or an explicit
// "Inquadra viaggio" request. Plain re-renders keep the user's zoom.
export function mapFitSignature(activeTripKey, points = [], fitRequest = 0) {
  const coords = points.map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`).join(";");
  return `${activeTripKey || "all"}|${fitRequest}|${coords}`;
}

// Contextual map for one photo. A photo still in the inbox/home, or in
// another trip, is shown alone and explicitly: it must never silently
// borrow the active trip's pins, route or empty state.
export function focusedPhotoMapData({
  photos = [],
  stops = [],
  aggregation = null,
  activeTrip = null,
  currentContext = null,
  photoId = null,
} = {}) {
  if (!photoId) return null;
  const photo = (photos || []).find((item) => item.id === photoId) || null;
  if (!photo) return { photo: null, bucket: "missing", photos: [], stops: [], routePoints: [], point: null };

  const trip = (aggregation?.trips || []).find((item) =>
    (item.photoIds || []).includes(photo.id)
  ) || null;
  const bucket = trip
    ? "trip"
    : (aggregation?.home?.photoIds || []).includes(photo.id)
      ? "home"
      : "inbox";

  const linkedStops = (stops || []).filter(
    (stop) =>
      (photo.linkedStopIds || []).includes(stop.id) ||
      (stop.photoIds || []).includes(photo.id)
  );
  const stop = linkedStops[0] || null;
  const point = validPoint(stop)
    ? { lat: stop.lat, lng: stop.lng, name: stop.name, stopId: stop.id, photoId: photo.id }
    : validPoint(photo.gps)
      ? { lat: photo.gps.lat, lng: photo.gps.lng, name: photo.placeName || "", stopId: null, photoId: photo.id }
      : null;

  const focusedContext = trip
    ? { kind: "trip", key: trip.key }
    : { kind: bucket };
  const openContext = currentContext || (activeTrip ? { kind: "trip", key: activeTrip.key } : null);
  const isCurrentContext = Boolean(openContext) &&
    openContext.kind === focusedContext.kind &&
    (focusedContext.kind !== "trip" || openContext.key === focusedContext.key);
  if (isCurrentContext) {
    const contextPhotos = photosForContext(photos, openContext, aggregation);
    const contextStops = stopsForContext(stops, photos, openContext, aggregation);
    return {
      photo,
      bucket,
      trip,
      context: focusedContext,
      isActiveTrip: true,
      isCurrentContext: true,
      photos: contextPhotos,
      stops: contextStops,
      routePoints: routePointsForContext(openContext, aggregation, contextStops),
      point,
      stop,
    };
  }

  return {
    photo,
    bucket,
    trip,
    context: focusedContext,
    isActiveTrip: false,
    isCurrentContext: false,
    photos: [photo],
    stops: linkedStops,
    routePoints: [],
    point,
    stop,
  };
}


export function contextPhotoIds(context, aggregation) {
  if (!context) return new Set();
  if (context.kind === "inbox") return new Set(aggregation?.inbox?.photoIds || []);
  if (context.kind === "home") return new Set(aggregation?.home?.photoIds || []);
  const trip = (aggregation?.trips || []).find((item) => item.key === context.key);
  return new Set(trip?.photoIds || []);
}

export function photosForContext(photos = [], context, aggregation) {
  const ids = contextPhotoIds(context, aggregation);
  return photos.filter((photo) => ids.has(photo.id));
}

export function stopsForContext(stops = [], photos = [], context, aggregation) {
  const ids = contextPhotoIds(context, aggregation);
  const linkedStopIds = new Set(
    photos.filter((photo) => ids.has(photo.id)).flatMap((photo) => photo.linkedStopIds || [])
  );
  return stops.filter(
    (stop) => linkedStopIds.has(stop.id) || (stop.photoIds || []).some((photoId) => ids.has(photoId))
  );
}

export function routePointsForContext(context, aggregation, stops = []) {
  if (context?.kind !== "trip") return [];
  const trip = (aggregation?.trips || []).find((item) => item.key === context.key);
  return routePointsForActiveTrip(trip, stops);
}

// One numbering for the stop list and the numbered map pins. Stops are
// ordered by their earliest linked photo (the order the trip was lived
// and photographed), never by the stop record's own date/insertion
// order, and each stop gets exactly one number even if the route
// returns to it later or several photos share it.
function photoTime(photo) {
  const time = photo?.dateTaken ? new Date(photo.dateTaken).getTime() : NaN;
  return Number.isFinite(time) ? time : null;
}

function distanceKm(a, b) {
  if (!validPoint(a) || !validPoint(b)) return Infinity;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function orderedNumberedStops(stops = [], photos = [], routePoints = []) {
  const byId = new Map();
  (stops || []).forEach((stop) => {
    if (stop?.id && !byId.has(stop.id)) byId.set(stop.id, stop);
  });
  const routeIndex = new Map();
  (routePoints || []).forEach((point, index) => {
    if (point?.stopId && !routeIndex.has(point.stopId)) routeIndex.set(point.stopId, index);
  });
  const earliest = new Map();
  (photos || []).forEach((photo) => {
    const time = photoTime(photo);
    if (time == null) return;
    const linked = new Set([
      ...(photo.linkedStopIds || []),
      ...[...byId.values()].filter((stop) => (stop.photoIds || []).includes(photo.id)).map((stop) => stop.id),
    ]);
    linked.forEach((stopId) => {
      if (!earliest.has(stopId) || time < earliest.get(stopId)) earliest.set(stopId, time);
    });
  });
  const ordered = [...byId.values()].sort((a, b) => {
    const ta = earliest.get(a.id);
    const tb = earliest.get(b.id);
    if (ta != null && tb != null && ta !== tb) return ta - tb;
    if (ta != null && tb == null) return -1;
    if (ta == null && tb != null) return 1;
    const ra = routeIndex.get(a.id);
    const rb = routeIndex.get(b.id);
    if (ra != null && rb != null && ra !== rb) return ra - rb;
    if (ra != null && rb == null) return -1;
    if (ra == null && rb != null) return 1;
    const da = a.date ? new Date(a.date).getTime() : NaN;
    const db = b.date ? new Date(b.date).getTime() : NaN;
    if (Number.isFinite(da) && Number.isFinite(db) && da !== db) return da - db;
    return String(a.name || "").localeCompare(String(b.name || "")) ||
      String(a.id).localeCompare(String(b.id));
  });
  // Pins at (nearly) the same coordinates would hide each other: give
  // each a small pixel offset around the shared point so every number
  // stays readable and tappable.
  const clusters = [];
  return ordered.map((stop, index) => {
    let cluster = clusters.find((items) => distanceKm(items[0], stop) <= 0.03);
    if (!cluster) {
      cluster = [];
      clusters.push(cluster);
    }
    const overlapIndex = cluster.length;
    cluster.push(stop);
    const angle = overlapIndex * (Math.PI * 2 / 6) - Math.PI / 2;
    const radius = overlapIndex === 0 ? 0 : 18;
    return {
      ...stop,
      displayNumber: index + 1,
      overlapIndex,
      pinOffset: {
        x: Math.round(Math.cos(angle) * radius) || 0,
        y: Math.round(Math.sin(angle) * radius) || 0,
      },
    };
  });
}
