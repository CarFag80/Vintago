// Pure journey state logic, kept free of React so it can be unit tested.

export const initialJourneyState = {
  photos: [],
  stops: [],
  home: null,
  corrections: { mergePairs: [], splitAt: [], movePhoto: {} },
  titles: {},
  activeTripKey: null,
  createdAt: null,
  updatedAt: null,
  hydrated: false,
  isProcessing: false,
  processingProgress: { current: 0, total: 0 },
  error: null,
};

// Re-importing a photo already present refreshes its diagnosis/GPS
// without losing stop links or a confirmed status. A re-import that
// arrives without GPS never erases GPS read from an earlier original.
export function mergePhoto(existing, incoming) {
  if (!existing) return incoming;
  const gps = incoming.gps || existing.gps || null;
  const linkedStopIds = existing.linkedStopIds || [];
  const keepPreview =
    incoming.previewStatus === "unavailable" && existing.previewUrl;
  return {
    ...existing,
    ...incoming,
    previewUrl: keepPreview ? existing.previewUrl : incoming.previewUrl,
    previewStatus: keepPreview ? existing.previewStatus : incoming.previewStatus,
    previewError: keepPreview ? existing.previewError || null : incoming.previewError || null,
    gps,
    exifStatus: gps ? "gps" : incoming.exifStatus || existing.exifStatus,
    linkedStopIds,
    status:
      linkedStopIds.length > 0
        ? "confirmed"
        : gps
          ? "needs_confirmation"
          : "unknown_location",
  };
}

function cleanupAfterPhotoRemoval(state, photos, stops) {
  const ids = new Set(photos.map((p) => p.id));
  const corrections = state.corrections || { mergePairs: [], splitAt: [], movePhoto: {} };
  return {
    stops: stops.filter((stop) => stop.source === "manual" || (stop.photoIds || []).some((id) => ids.has(id))),
    corrections: {
      mergePairs: (corrections.mergePairs || []).filter(([a,b]) => ids.has(a) && ids.has(b)),
      splitAt: (corrections.splitAt || []).filter((id) => ids.has(id)),
      movePhoto: Object.fromEntries(Object.entries(corrections.movePhoto || {}).filter(([id,target]) => ids.has(id) && (target === "home" || target === "inbox" || ids.has(target)))),
    },
    titles: Object.fromEntries(Object.entries(state.titles || {}).filter(([id]) => ids.has(id))),
  };
}

export function journeyReducer(state, action) {
  switch (action.type) {
    case "HYDRATE": {
      const payload = action.payload || {};
      return {
        ...state,
        photos: payload.photos || [],
        stops: payload.stops || [],
        home: payload.home || null,
        corrections: payload.corrections || { mergePairs: [], splitAt: [], movePhoto: {} },
        titles: payload.titles || {},
        activeTripKey: payload.activeTripKey || null,
        createdAt: payload.createdAt || null,
        updatedAt: payload.updatedAt || null,
        hydrated: true,
      };
    }
    case "PROCESSING_START":
      return {
        ...state,
        isProcessing: true,
        processingProgress: { current: 0, total: action.total },
        error: null,
      };
    case "PROCESSING_PROGRESS":
      return {
        ...state,
        processingProgress: { current: action.current, total: state.processingProgress.total },
      };
    case "PROCESSING_END":
      return {
        ...state,
        isProcessing: false,
        processingProgress: { current: 0, total: 0 },
      };
    case "UPSERT_PHOTOS": {
      const now = new Date().toISOString();
      const byId = new Map(state.photos.map((p) => [p.id, p]));
      action.photos.forEach((incoming) => {
        byId.set(incoming.id, mergePhoto(byId.get(incoming.id), incoming));
      });
      return {
        ...state,
        photos: Array.from(byId.values()),
        createdAt: state.createdAt || now,
        updatedAt: now,
      };
    }
    case "REMOVE_PHOTO": {
      const photos = state.photos.filter((p) => p.id !== action.id);
      const stops = state.stops.map((s) => ({
        ...s,
        photoIds: (s.photoIds || []).filter((pid) => pid !== action.id),
      }));
      return { ...state, photos, ...cleanupAfterPhotoRemoval(state, photos, stops), updatedAt: new Date().toISOString() };
    }
    case "REMOVE_ALL_PHOTOS": {
      // Manual stops stay, simply unlinked from the deleted photos.
      const stops = state.stops.filter((s) => s.source === "manual").map((s)=>({ ...s, photoIds: [] }));
      return { ...state, photos: [], stops, corrections: { mergePairs: [], splitAt: [], movePhoto: {} }, titles: {}, activeTripKey: null, updatedAt: new Date().toISOString() };
    }
    case "ASSOCIATE_STOP": {
      // Recognition/manual association reuses an existing stop for the
      // same place instead of creating duplicates. The photo GPS is
      // deliberately preserved: associating a named stop is not a
      // request to overwrite the position read from the file.
      const incoming = action.stop;
      const photoIds = Array.from(new Set(action.photoIds || incoming.photoIds || []));
      const existing = state.stops.find(
        (stop) =>
          (incoming.sourceRef && stop.sourceRef === incoming.sourceRef) ||
          (stop.name?.trim().toLowerCase() === incoming.name?.trim().toLowerCase() &&
            Math.abs((stop.lat || 0) - incoming.lat) < 0.002 &&
            Math.abs((stop.lng || 0) - incoming.lng) < 0.002)
      );
      const stop = existing
        ? {
            ...existing,
            name: incoming.name,
            lat: incoming.lat,
            lng: incoming.lng,
            source: incoming.source || existing.source,
            sourceRef: incoming.sourceRef || existing.sourceRef,
            confirmed: true,
            photoIds: Array.from(new Set([...(existing.photoIds || []), ...photoIds])),
          }
        : { ...incoming, photoIds, confirmed: true };
      const stops = existing
        ? state.stops.map((item) => (item.id === existing.id ? stop : item))
        : [...state.stops, stop];
      const photos = state.photos.map((photo) =>
        photoIds.includes(photo.id)
          ? {
              ...photo,
              status: "confirmed",
              linkedStopIds: Array.from(new Set([...(photo.linkedStopIds || []), stop.id])),
            }
          : photo
      );
      return { ...state, stops, photos, updatedAt: new Date().toISOString() };
    }
    case "ADD_STOP": {
      const stop = action.stop;
      const photos = state.photos.map((p) =>
        (stop.photoIds || []).includes(p.id)
          ? {
              ...p,
              status: "confirmed",
              linkedStopIds: Array.from(new Set([...(p.linkedStopIds || []), stop.id])),
            }
          : p
      );
      return {
        ...state,
        stops: [...state.stops, stop],
        photos,
        updatedAt: new Date().toISOString(),
      };
    }
    case "UPDATE_STOP": {
      const updated = action.stop;
      const stops = state.stops.map((s) => (s.id === updated.id ? updated : s));
      const photos = state.photos.map((p) => {
        const wasLinked = (p.linkedStopIds || []).includes(updated.id);
        const isLinked = (updated.photoIds || []).includes(p.id);
        if (wasLinked && !isLinked) {
          const linked = (p.linkedStopIds || []).filter((id) => id !== updated.id);
          return {
            ...p,
            linkedStopIds: linked,
            status: linked.length > 0 ? "confirmed" : p.gps ? "needs_confirmation" : "unknown_location",
          };
        }
        if (!wasLinked && isLinked) {
          return {
            ...p,
            linkedStopIds: [...(p.linkedStopIds || []), updated.id],
            status: "confirmed",
          };
        }
        return p;
      });
      return { ...state, stops, photos, updatedAt: new Date().toISOString() };
    }
    case "DELETE_STOP": {
      const stops = state.stops.filter((s) => s.id !== action.id);
      const photos = state.photos.map((p) => {
        if (!(p.linkedStopIds || []).includes(action.id)) return p;
        const linked = (p.linkedStopIds || []).filter((id) => id !== action.id);
        return {
          ...p,
          linkedStopIds: linked,
          status: linked.length > 0 ? "confirmed" : p.gps ? "needs_confirmation" : "unknown_location",
        };
      });
      return { ...state, stops, photos, updatedAt: new Date().toISOString() };
    }
    case "CLEAR_ALL":
      return { ...initialJourneyState, hydrated: true };
    case "SET_HOME":
      return { ...state, home: action.home || null, updatedAt: new Date().toISOString() };
    case "SET_CORRECTIONS":
      return { ...state, corrections: action.corrections, updatedAt: new Date().toISOString() };
    case "SET_TITLES":
      return { ...state, titles: action.titles || {}, updatedAt: new Date().toISOString() };
    case "SET_ACTIVE_TRIP":
      return { ...state, activeTripKey: action.key || null };
    case "UPDATE_PHOTO_PLACE":
      return { ...state, photos: state.photos.map((p) => p.id === action.id ? { ...p, ...action.place } : p), updatedAt: new Date().toISOString() };
    case "SET_ERROR":
      return { ...state, error: action.error };
    default:
      return state;
  }
}

// Build the stop created when a GPS photo pin is confirmed.
export function stopFromPhoto(photo, name, uid) {
  return {
    id: uid("stop"),
    name,
    date: photo.dateTaken || null,
    lat: photo.gps.lat,
    lng: photo.gps.lng,
    photoIds: [photo.id],
    source: "exif",
    confirmed: true,
    createdAt: new Date().toISOString(),
  };
}
