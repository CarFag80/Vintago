// Pure journey state logic, kept free of React so it can be unit tested.
import { isRealPlaceName } from "./placeNameValidation";

export const initialJourneyState = {
  photos: [],
  stops: [],
  home: null,
  corrections: { mergePairs: [], splitAt: [], movePhoto: {} },
  titles: {},
  activeTripKey: null,
  currentContext: null,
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
  const manualDate = existing.dateSource === "manual" && existing.dateTaken;
  return {
    ...existing,
    ...incoming,
    // A manual date correction prevails over every re-import, including
    // a stripped copy with no date. Otherwise a stripped copy must not
    // erase facts read from an earlier original.
    dateTaken: manualDate ? existing.dateTaken : incoming.dateTaken || existing.dateTaken || null,
    dayKey: manualDate ? existing.dayKey : incoming.dateTaken ? incoming.dayKey : existing.dayKey || incoming.dayKey || "unknown",
    dateSource: manualDate ? "manual" : incoming.dateSource || existing.dateSource || null,
    manualDateTaken: manualDate ? existing.manualDateTaken || existing.dateTaken : existing.manualDateTaken || null,
    manualDayKey: manualDate ? existing.manualDayKey || existing.dayKey : existing.manualDayKey || null,
    manualTimeKnown: manualDate ? Boolean(existing.manualTimeKnown) : Boolean(existing.manualTimeKnown),
    cameraModel: incoming.cameraModel || existing.cameraModel || null,
    // A re-import with a corrected GPS position brings its own locality;
    // a stripped copy without GPS must not erase the known one.
    placeName: incoming.gps && incoming.placeName ? incoming.placeName : existing.placeName || incoming.placeName,
    placeLocality: incoming.gps && incoming.placeLocality ? incoming.placeLocality : existing.placeLocality || incoming.placeLocality,
    placeMunicipality: incoming.gps && incoming.placeMunicipality ? incoming.placeMunicipality : existing.placeMunicipality || incoming.placeMunicipality,
    placePreciseName: incoming.gps && incoming.placePreciseName ? incoming.placePreciseName : existing.placePreciseName || incoming.placePreciseName || null,
    placeKind: incoming.gps && incoming.placeKind ? incoming.placeKind : existing.placeKind || incoming.placeKind || null,
    placeConfidence: incoming.gps && incoming.placeConfidence ? incoming.placeConfidence : existing.placeConfidence || incoming.placeConfidence || null,
    placeDistanceMeters: incoming.gps && incoming.placeDistanceMeters != null ? incoming.placeDistanceMeters : existing.placeDistanceMeters ?? incoming.placeDistanceMeters ?? null,
    placeNameVersion: existing.placeNameVersion || incoming.placeNameVersion,
    previewUrl: keepPreview ? existing.previewUrl : incoming.previewUrl,
    previewStatus: keepPreview ? existing.previewStatus : incoming.previewStatus,
    previewError: keepPreview ? existing.previewError || null : incoming.previewError || null,
    gps,
    exifStatus: gps ? "gps" : incoming.exifStatus || existing.exifStatus,
    linkedStopIds,
    // Legacy visual-recognition hypotheses are discarded; saved places,
    // GPS and manual dates are preserved.
    placeProposal: null,
    status:
      linkedStopIds.length > 0
        ? "confirmed"
        : gps
          ? "needs_confirmation"
          : "unknown_location",
  };
}


// One photo has one place. Merge duplicate stops that share a photo, or
// have the same name nearby, preserving the most specific confirmed name.
// This also migrates saved duplicates created by older flows.
const normalizeStopName = (name) => String(name || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function stopDistanceKm(a, b) {
  if (![a?.lat, a?.lng, b?.lat, b?.lng].every(Number.isFinite)) return Infinity;
  const rad = (v) => (v * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat/2)**2 + Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
// A manually chosen locality/area IS the locality for trip titles.
// Search providers may attach a different administrative locality
// (choosing "Farfa · Fara in Sabina" arrived with locality
// "Castelnuovo di Farfa"), which titled the trip Castelnuovo even
// though the saved area was Farfa. Normalize on every dedupe, so
// existing saved stops migrate on hydrate and new selections are
// stored correctly. Specific POIs keep their locality context, and
// manual trip titles (state.titles) are never touched here.
export function normalizeManualAreaStop(stop) {
  if (!stop || stop.source !== "manual" || !stop.name) return stop;
  const isLocalityChoice = stop.kind === "locality" || stop.placeScope === "area";
  if (!isLocalityChoice) return stop;
  return { ...stop, locality: String(stop.name).trim() };
}

function preferredStop(a, b) {
  const score = (stop) => {
    let value = 0;
    if (stop.confirmed) value += 10;
    if (stop.placeScope === "specific") value += 8;
    if (stop.placeScope === "area" || stop.source === "generic_fallback") value -= 8;
    // A place explicitly chosen by the user is authoritative. It must
    // never lose a merge against an older GPS/reverse-geocoded stop,
    // even when the manual choice is a locality/area (Farfa) and the
    // automatic one looks more specific (Castelnuovo di Farfa).
    if (stop.source === "manual") value += 100;
    const name = normalizeStopName(stop.name);
    if (name && !/^(tappa|stop|luogo|place)\b/.test(name)) value += Math.min(name.length, 40) / 10;
    return value;
  };
  // Two manual choices for the same photo: the later one in the list
  // is the user's correction and wins, even if it is a locality/area
  // and the earlier propagated/assigned place was more specific.
  if (a.source === "manual" && b.source === "manual") return b;
  return score(b) > score(a) ? b : a;
}
export function dedupeStops(photos = [], stops = []) {
  const merged = [];
  (stops || []).filter(Boolean).map(normalizeManualAreaStop).filter((stop) => {
    // Migration: a placeholder saved by the old generic-fallback bug is
    // not a user confirmation. Manual stops keep the user's own name.
    const placeholderGeneric = !isRealPlaceName(stop.name) && stop.source !== "manual" &&
      (stop.source === "generic_fallback" || stop.placeScope === "area");
    return !placeholderGeneric;
  }).forEach((stop) => {
    const originalPhotoIds = Array.from(new Set(stop.photoIds || []));
    // photo.linkedStopIds is authoritative for the photo's one place.
    // If a manual correction replaced Castelnuovo with Farfa, the old
    // stop may still list the photo in photoIds; that stale listing
    // must not merge/resurrect it over the confirmed correction.
    const photoIds = originalPhotoIds.filter((photoId) => {
      const linkedPhoto = (photos || []).find((photo) => photo.id === photoId);
      const linked = linkedPhoto?.linkedStopIds || [];
      return linked.length !== 1 || linked[0] === stop.id;
    });
    const index = merged.findIndex((existing) => {
      const sharedPhoto = photoIds.some((id) => (existing.photoIds || []).includes(id));
      const sameNameNearby = normalizeStopName(existing.name) === normalizeStopName(stop.name) && stopDistanceKm(existing, stop) <= 0.25;
      return sharedPhoto || sameNameNearby;
    });
    if (index === -1) { merged.push({ ...stop, photoIds, _hadPhotoIds: originalPhotoIds.length > 0 }); return; }
    const existing = merged[index];
    const preferred = preferredStop(existing, stop);
    merged[index] = {
      ...existing, ...preferred,
      id: existing.id,
      name: preferred.name || existing.name,
      locality: preferred.source === "manual" ? preferred.locality || preferred.name || null : preferred.locality || existing.locality || stop.locality || null,
      municipality: preferred.source === "manual" ? preferred.municipality || preferred.locality || preferred.name || null : preferred.municipality || existing.municipality || stop.municipality || null,
      kind: preferred.source === "manual" ? preferred.kind || null : preferred.kind || existing.kind || stop.kind || null,
      placeScope: preferred.source === "manual" ? preferred.placeScope || null : preferred.placeScope || existing.placeScope || stop.placeScope || null,
      lat: preferred.lat, lng: preferred.lng,
      confirmed: Boolean(existing.confirmed || stop.confirmed),
      photoIds: Array.from(new Set([...(existing.photoIds || []), ...photoIds])),
      _hadPhotoIds: Boolean(existing._hadPhotoIds || originalPhotoIds.length),
      _mergedIds: Array.from(new Set([...(existing._mergedIds || [existing.id]), stop.id])),
    };
  });
  const canonical = new Map();
  merged.forEach((stop) => (stop._mergedIds || [stop.id]).forEach((id) => canonical.set(id, stop.id)));
  const cleanStops = merged.map(({ _mergedIds, ...stop }) => stop);
  const nextPhotos = (photos || []).map((photo) => {
    const linked = Array.from(new Set((photo.linkedStopIds || []).map((id) => canonical.get(id) || id).filter((id) => cleanStops.some((s) => s.id === id))));
    // Also link from stop.photoIds, then keep a single place per photo.
    cleanStops.forEach((stop) => { if ((stop.photoIds || []).includes(photo.id) && !linked.includes(stop.id)) linked.push(stop.id); });
    const chosen = linked[0] ? [linked[0]] : [];
    const chosenStop = chosen[0] ? cleanStops.find((stop) => stop.id === chosen[0]) : null;
    const confirmed = Boolean(chosenStop && chosenStop.confirmed !== false);
    const genericArea = Boolean(chosenStop && (chosenStop.placeScope === "area" || chosenStop.source === "generic_fallback"));
    return {
      ...photo,
      linkedStopIds: chosen,
      placeProposal: null,
      status: confirmed ? "confirmed" : photo.gps || chosen.length ? "needs_confirmation" : "unknown_location",
    };
  });
  const finalStops = cleanStops.map((stop) => ({
    ...stop,
    photoIds: nextPhotos.filter((photo) => (photo.linkedStopIds || []).includes(stop.id)).map((photo) => photo.id),
  })).filter((stop) => stop.photoIds.length > 0 || (stop.source === "manual" && !stop._hadPhotoIds))
    .map(({ _hadPhotoIds, ...stop }) => stop);
  return { photos: nextPhotos, stops: finalStops };
}
function withDedupedStops(state, photos, stops) {
  const deduped = dedupeStops(photos, stops);
  return { ...state, photos: deduped.photos, stops: deduped.stops, updatedAt: new Date().toISOString() };
}


// Automatic EXIF stops that still carry only a placeholder or the
// municipality/city are generic and may be reprocessed with the
// precise-place rule. Manual stops and named specific EXIF stops are
// user-confirmed data and are never renamed by migration.
export function isGenericExifStop(stop, photo = null) {
  if (!stop || stop.source !== "exif") return false;
  const name = String(stop.name || "").trim().toLowerCase();
  if (!name || /^(tappa|stop|luogo|place)\b/.test(name)) return true;
  const municipality = String(stop.municipality || photo?.placeMunicipality || "").trim().toLowerCase();
  return Boolean(municipality && name === municipality);
}

function cleanupAfterPhotoRemoval(state, photos, stops, removedPhoto) {
  const ids = new Set(photos.map((p) => p.id));
  const corrections = state.corrections || { mergePairs: [], splitAt: [], movePhoto: {} };
  const removedStopIds = new Set(removedPhoto?.linkedStopIds || []);
  return {
    // A place saved for the deleted photo must not keep an empty trip
    // alive on the map. A manual place that never had a photo linked
    // is independent user data and stays.
    stops: stops
      .map((stop) => ({
        ...stop,
        photoIds: (stop.photoIds || []).filter((id) => ids.has(id)),
      }))
      .filter((stop) =>
        stop.photoIds.length > 0 ||
        photos.some((photo) => (photo.linkedStopIds || []).includes(stop.id)) ||
        (stop.source === "manual" && !(state.stops.find((item) => item.id === stop.id)?.photoIds || []).length && !removedStopIds.has(stop.id))
      ),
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
      const deduped = dedupeStops(payload.photos || [], payload.stops || []);
      return {
        ...state,
        photos: deduped.photos,
        stops: deduped.stops,
        home: payload.home || null,
        corrections: payload.corrections || { mergePairs: [], splitAt: [], movePhoto: {} },
        titles: payload.titles || {},
        // Saved ghost: a trip context whose photos are all gone (for
        // example the only photo, with zero stops, was deleted before
        // an older build persisted the context) must not reopen.
        activeTripKey: deduped.photos.length === 0 ? null
          : payload.currentContext?.kind === "trip" ? payload.currentContext.key : payload.activeTripKey || null,
        currentContext: deduped.photos.length === 0 ? null
          : payload.currentContext || (payload.activeTripKey ? { kind: "trip", key: payload.activeTripKey, photoIds: [] } : null),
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
      const removedPhoto = state.photos.find((p) => p.id === action.id) || null;
      const photos = state.photos.filter((p) => p.id !== action.id);
      // A trip with zero stops exists only through its photos. When
      // the deleted photo was the last surviving one, clear the open
      // context in the same state transition instead of leaving a
      // ghost trip header that only a later effect would remove.
      // If other photos survive, the stored context is kept so the
      // resolver can announce the switch to the next trip/section.
      const contextGone = photos.length === 0;
      return {
        ...state,
        photos,
        ...cleanupAfterPhotoRemoval(state, photos, state.stops, removedPhoto),
        ...(contextGone ? { currentContext: null, activeTripKey: null } : {}),
        updatedAt: new Date().toISOString(),
      };
    }
    case "REMOVE_ALL_PHOTOS": {
      // Manual stops stay, simply unlinked from the deleted photos.
      const stops = state.stops.filter((s) => s.source === "manual").map((s)=>({ ...s, photoIds: [] }));
      return { ...state, photos: [], stops, corrections: { mergePairs: [], splitAt: [], movePhoto: {} }, titles: {}, activeTripKey: null, currentContext: null, updatedAt: new Date().toISOString() };
    }
    case "ASSOCIATE_STOP": {
      // Manual association reuses an existing stop for the
      // same place instead of creating duplicates. The photo GPS is
      // deliberately preserved: associating a named stop is not a
      // request to overwrite the position read from the file.
      const incoming = action.stop;
      if (!incoming || !isRealPlaceName(incoming.name)) return state;
      const photoIds = Array.from(new Set(action.photoIds || incoming.photoIds || []));
      const existing = state.stops.find(
        (stop) =>
          (incoming.sourceRef && stop.sourceRef === incoming.sourceRef) ||
          (stop.name?.trim().toLowerCase() === incoming.name?.trim().toLowerCase() &&
            Number.isFinite(stop.lat) && Number.isFinite(stop.lng) &&
            Math.abs(stop.lat - incoming.lat) < 0.002 &&
            Math.abs(((stop.lng - incoming.lng + 540) % 360) - 180) < 0.002)
      );
      const stop = existing
        ? {
            ...existing,
            name: incoming.name,
            lat: incoming.lat,
            lng: incoming.lng,
            source: incoming.source || existing.source,
            locality: normalizeManualAreaStop(incoming).locality || existing.locality || null,
            municipality: incoming.municipality || existing.municipality || null,
            kind: incoming.kind || existing.kind || null,
            placeScope: incoming.placeScope || existing.placeScope || null,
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
              placeProposal: null,
              // Explicit association replaces any previous place for
              // this photo; it is not merged with the old automatic one.
              linkedStopIds: [stop.id],
            }
          : photo
      );
      return withDedupedStops(state, photos, stops);
    }
    case "ADD_STOP": {
      const stop = action.stop;
      if (!stop || !isRealPlaceName(stop.name)) return state;
      const photos = state.photos.map((p) =>
        (stop.photoIds || []).includes(p.id)
          ? {
              ...p,
              status: "confirmed",
              placeProposal: null,
              // The newly confirmed place replaces the previous one.
              // Appending both links let dedupe resurrect the older
              // reverse-geocoded locality over the manual choice.
              linkedStopIds: [stop.id],
            }
          : p
      );
      return withDedupedStops(state, photos, [...state.stops, stop]);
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
        if (isLinked) {
          return {
            ...p,
            // Reusing/editing a confirmed stop is the user's latest
            // choice for this photo and replaces older links.
            linkedStopIds: [updated.id],
            placeProposal: null,
            status: "confirmed",
          };
        }
        return p;
      });
      return withDedupedStops(state, photos, stops);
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
      return {
        ...state,
        activeTripKey: action.key || null,
        currentContext: action.key
          ? { kind: "trip", key: action.key, photoIds: action.photoIds || state.currentContext?.photoIds || [] }
          : null,
      };
    case "SET_CURRENT_CONTEXT": {
      const context = action.context || null;
      return {
        ...state,
        currentContext: context,
        activeTripKey: context?.kind === "trip" ? context.key : null,
      };
    }
    case "UPDATE_PHOTO_DATE": {
      const photos = state.photos.map((photo) =>
        photo.id === action.id && action.date?.dateTaken
          ? { ...photo, ...action.date }
          : photo
      );
      const corrections = { ...(state.corrections || { mergePairs: [], splitAt: [], movePhoto: {} }) };
      if (corrections.movePhoto?.[action.id] === "inbox") {
        corrections.movePhoto = { ...corrections.movePhoto };
        delete corrections.movePhoto[action.id];
      }
      return { ...state, photos, corrections, updatedAt: new Date().toISOString() };
    }
    case "UPDATE_PHOTO_PLACE": {
      // Reverse geocoding labels an unconfirmed GPS photo and repairs
      // an old generic EXIF stop ("Tappa del..."). It never overwrites
      // a manual place or a confirmed named stop.
      const target = state.photos.find((p) => p.id === action.id);
      if (!target) return state;
      const linkedStops = state.stops.filter((stop) =>
        (target.linkedStopIds || []).includes(stop.id) ||
        (stop.photoIds || []).includes(target.id)
      );
      const genericExifStops = linkedStops.filter((stop) => isGenericExifStop(stop, target));
      if (linkedStops.length > 0 && genericExifStops.length !== linkedStops.length) {
        return state;
      }
      const preciseName = action.place?.placePreciseName ||
        String(action.place?.placeName || "").split(",")[0]?.trim() || null;
      const stops = state.stops.map((stop) => {
        if (!genericExifStops.some((item) => item.id === stop.id) || !preciseName) return stop;
        return {
          ...stop,
          name: preciseName,
          locality: action.place.placeLocality || stop.locality || null,
          municipality: action.place.placeMunicipality || stop.municipality || null,
          kind: action.place.placeKind || stop.kind || null,
          placeScope: action.place.placeKind === "quarter" || action.place.placeKind === "locality" ? "area" : "specific",
        };
      });
      return {
        ...state,
        stops,
        photos: state.photos.map((p) => p.id === action.id ? { ...p, ...action.place } : p),
        updatedAt: new Date().toISOString(),
      };
    }
    case "SET_ERROR":
      return { ...state, error: action.error };
    default:
      return state;
  }
}

// Build the stop created when a GPS photo pin is confirmed. The stop
// title is the precise place (POI/monument/road/quarter/locality),
// with the city only as fallback; the dated placeholder is last resort.
export function stopFromPhoto(photo, fallbackName, uid) {
  const labelHead = String(photo.placeName || "").split(",")[0]?.trim();
  const preciseName = photo.placePreciseName || labelHead || photo.placeLocality || photo.placeMunicipality || null;
  return {
    id: uid("stop"),
    name: preciseName || fallbackName,
    date: photo.dateTaken || null,
    lat: photo.gps.lat,
    lng: photo.gps.lng,
    photoIds: [photo.id],
    locality: photo.placeLocality || null,
    municipality: photo.placeMunicipality || null,
    kind: photo.placeKind || null,
    placeScope: photo.placeKind === "quarter" || photo.placeKind === "locality" ? "area" : "specific",
    source: "exif",
    confirmed: true,
    createdAt: new Date().toISOString(),
  };
}
