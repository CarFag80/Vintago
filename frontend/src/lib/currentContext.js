// The current context is the one thing Photos, Map and Summary are
// showing: a trip, the undated inbox, or Photos at home. It is explicit
// and persisted, so changing tab never silently changes what the user
// is looking at. A trip context also remembers its photo ids: trip keys
// derive from the first dated photo and can change when an older photo
// joins, so identity is resolved by photo overlap, never by silently
// falling back to the last trip.

export function tripContext(trip) {
  if (!trip) return null;
  return {
    kind: "trip",
    key: trip.key,
    photoIds: [...(trip.photoIds || (trip.photos || []).map((p) => p.id))],
    startAt: trip.startAt || null,
    endAt: trip.endAt || null,
    title: trip.title || null,
  };
}

export function specialContext(kind) {
  return kind === "inbox" || kind === "home" ? { kind } : null;
}

export function contextFromLegacyActiveTripKey(activeTripKey, aggregation) {
  if (!activeTripKey) return null;
  const trip = (aggregation?.trips || []).find((item) => item.key === activeTripKey);
  // Even if the key no longer resolves, keep it as a stored trip context:
  // resolution below can still use overlap/date evidence and announce a
  // change instead of pretending the last trip was chosen.
  return trip ? tripContext(trip) : { kind: "trip", key: activeTripKey, photoIds: [] };
}

export function normalizeStoredContext(raw, legacyActiveTripKey, aggregation) {
  if (raw && (raw.kind === "inbox" || raw.kind === "home")) return { kind: raw.kind };
  if (raw && raw.kind === "trip" && raw.key) {
    return {
      kind: "trip",
      key: raw.key,
      photoIds: Array.isArray(raw.photoIds) ? raw.photoIds.filter(Boolean) : [],
      startAt: raw.startAt || null,
      endAt: raw.endAt || null,
      title: raw.title || null,
    };
  }
  return contextFromLegacyActiveTripKey(legacyActiveTripKey, aggregation);
}

function contextIdentity(context) {
  if (!context) return null;
  return context.kind === "trip" ? `trip:${context.key}` : context.kind;
}

function overlapCount(ids, photoIds) {
  if (!ids?.length || !photoIds?.length) return 0;
  const set = new Set(photoIds);
  return ids.filter((id) => set.has(id)).length;
}

function dateDistanceMs(context, trip) {
  const stored = [context?.startAt, context?.endAt]
    .map((value) => (value ? new Date(value).getTime() : NaN))
    .filter(Number.isFinite);
  const candidate = [trip?.startAt, trip?.endAt]
    .map((value) => (value ? new Date(value).getTime() : NaN))
    .filter(Number.isFinite);
  if (!stored.length || !candidate.length) return Infinity;
  return Math.min(...stored.flatMap((a) => candidate.map((b) => Math.abs(a - b))));
}

export function initialContext(aggregation) {
  const trips = aggregation?.trips || [];
  if (trips.length) return tripContext(trips[trips.length - 1]);
  if ((aggregation?.inbox?.photos || aggregation?.inbox?.photoIds || []).length) return { kind: "inbox" };
  if ((aggregation?.home?.photos || aggregation?.home?.photoIds || []).length) return { kind: "home" };
  return null;
}

// Resolve a stored context against the current aggregation.
// Returns { context, trip, changed, reason } where changed means the
// stored context no longer exists and a different one had to be chosen;
// callers must announce that instead of switching silently.
export function resolveCurrentContext(stored, aggregation) {
  const trips = aggregation?.trips || [];
  const inboxCount = (aggregation?.inbox?.photos || aggregation?.inbox?.photoIds || []).length;
  const homeCount = (aggregation?.home?.photos || aggregation?.home?.photoIds || []).length;
  const hasPhotos = trips.length > 0 || inboxCount > 0 || homeCount > 0;
  if (!hasPhotos) return { context: null, trip: null, changed: Boolean(stored), reason: "empty" };

  if (!stored) {
    const context = initialContext(aggregation);
    const trip = context?.kind === "trip" ? trips.find((item) => item.key === context.key) || null : null;
    return { context, trip, changed: false, reason: "initial" };
  }

  if (stored.kind === "inbox" && inboxCount > 0) {
    return { context: { kind: "inbox" }, trip: null, changed: false, reason: "stored" };
  }
  if (stored.kind === "home" && homeCount > 0) {
    return { context: { kind: "home" }, trip: null, changed: false, reason: "stored" };
  }

  if (stored.kind === "trip") {
    const exact = trips.find((trip) => trip.key === stored.key);
    if (exact) return { context: tripContext(exact), trip: exact, changed: false, reason: "stored" };

    // Key changed (older photo joined, merge/split, home change):
    // follow the photos, not the key.
    const candidates = [
      ...trips.map((trip) => ({
        context: tripContext(trip),
        trip,
        overlap: overlapCount(stored.photoIds, trip.photoIds),
        distance: dateDistanceMs(stored, trip),
        order: trips.indexOf(trip),
      })),
      ...(inboxCount ? [{
        context: { kind: "inbox" }, trip: null,
        overlap: overlapCount(stored.photoIds, aggregation.inbox.photoIds),
        distance: Infinity, order: trips.length,
      }] : []),
      ...(homeCount ? [{
        context: { kind: "home" }, trip: null,
        overlap: overlapCount(stored.photoIds, aggregation.home.photoIds),
        distance: Infinity, order: trips.length + 1,
      }] : []),
    ];
    const byOverlap = candidates
      .filter((candidate) => candidate.overlap > 0)
      .sort((a, b) => b.overlap - a.overlap || a.distance - b.distance || a.order - b.order)[0];
    if (byOverlap) {
      return { context: byOverlap.context, trip: byOverlap.trip, changed: true, reason: "overlap" };
    }
    // No photo survived in any bucket: choose the nearest trip by date
    // (announced), otherwise the special section that still has photos.
    const nearestTrip = candidates
      .filter((candidate) => candidate.trip)
      .sort((a, b) => a.distance - b.distance || a.order - b.order)[0];
    if (nearestTrip) {
      return { context: nearestTrip.context, trip: nearestTrip.trip, changed: true, reason: "nearest" };
    }
  }

  const fallback = initialContext(aggregation);
  const trip = fallback?.kind === "trip" ? trips.find((item) => item.key === fallback.key) || null : null;
  return {
    context: fallback,
    trip,
    changed: contextIdentity(stored) !== contextIdentity(fallback),
    reason: "fallback",
  };
}

export function contextPhotos(context, aggregation) {
  if (!context) return [];
  if (context.kind === "inbox") return aggregation?.inbox?.photos || [];
  if (context.kind === "home") return aggregation?.home?.photos || [];
  const trip = (aggregation?.trips || []).find((item) => item.key === context.key);
  return trip?.photos || [];
}

export function contextForPhoto(photoId, aggregation) {
  if (!photoId) return null;
  const trip = (aggregation?.trips || []).find((item) => (item.photoIds || []).includes(photoId));
  if (trip) return tripContext(trip);
  if ((aggregation?.inbox?.photoIds || []).includes(photoId)) return { kind: "inbox" };
  if ((aggregation?.home?.photoIds || []).includes(photoId)) return { kind: "home" };
  return null;
}

export function sameContext(a, b) {
  return contextIdentity(a) === contextIdentity(b);
}

export const migrateLegacyContext = (activeTripKey, aggregation) =>
  contextFromLegacyActiveTripKey(activeTripKey, aggregation);
