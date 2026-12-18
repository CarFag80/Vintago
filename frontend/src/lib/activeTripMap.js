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

// Recognition proposals are visible as uncertain pins, but they are not
// stops and never join the route/title/summary until the user confirms.
export function proposalPointsForActiveTrip(photos = []) {
  const groups = new Map();
  for (const photo of photos) {
    if ((photo.linkedStopIds || []).length || !photo.placeProposal) continue;
    const proposal = photo.placeProposal;
    const candidate = (proposal.candidates || []).find(
      (item) => item.id === proposal.primaryId
    ) || proposal.candidates?.[0];
    if (!candidate || !validPoint(candidate)) continue;
    const key = `${proposal.createdAt || ""}|${candidate.id}|${candidate.lat.toFixed(6)},${candidate.lng.toFixed(6)}`;
    if (!groups.has(key)) {
      groups.set(key, {
        id: key,
        name: candidate.name,
        lat: candidate.lat,
        lng: candidate.lng,
        photoIds: [],
        proposal,
        candidate,
      });
    }
    groups.get(key).photoIds.push(photo.id);
  }
  return [...groups.values()];
}

// Unique visible points for framing: one pin per place, route points
// included, duplicates collapsed so a single place frames as one pin.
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
  proposalPointsForActiveTrip(photos).forEach((point) => add(point.lat, point.lng));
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
