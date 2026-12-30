// Pure trip aggregation for Vintago: groups photos into trips, home
// photos and an undated inbox, clusters each trip into visits, and
// builds chronological route points. No React, no I/O, no hardcoded
// places: every rule below is driven only by dates, distances and the
// user's own corrections, so it works for any journey anywhere.
//
// Inputs
// ------
// photos: [{ id, dateTaken, gps: {lat, lng} | null, linkedStopIds, status }]
//   dateTaken may be an ISO string, a Date, epoch ms, or null/invalid.
//   An optional place name (placeName / locationName / locality string)
//   is used for titles and labels when present.
// stops:  [{ id, name, lat, lng, photoIds, confirmed, locality,
//            municipality, kind, placeScope }]
// home:   { name, lat, lng, radiusKm: 1 | 3 } | null   (optional)
// titles: { [anchorPhotoId]: "Manual trip title" }
//
// Corrections (persist these; they always prevail over the automatic
// rules, including home separation and strong >14-day separation):
// corrections: {
//   mergePairs: [[beforePhotoId, afterPhotoId], ...],
//     // force the boundary between these two consecutive away photos
//     // to be "same trip" (answers an uncertain boundary with "same").
//   splitAt: [photoId, ...],
//     // force a new trip starting at this photo (answers an uncertain
//     // boundary with "separate", or splits even a <=36h gap).
//   movePhoto: { [photoId]: anchorPhotoId | "home" | "inbox" },
//     // move one photo into the trip that contains anchorPhotoId
//     // (the trip key "trip:<anchorPhotoId>" is also accepted), or
//     // into the home / inbox bucket. This is the strongest correction:
//     // it can pull a home or undated photo into a trip and vice versa.
// }
// If a boundary is in both mergePairs and splitAt, splitAt wins; the
// answerBoundary() helper below keeps the two mutually exclusive.
//
// Trip identity: a trip's key is "trip:<anchorPhotoId>" where the anchor
// is its chronologically first dated photo before movePhoto corrections.
// Titles and movePhoto targets are resolved against *any* photo that
// ends up in the trip, so they survive merges/splits that change which
// photo is first.
//
// Segmentation rules (consecutive dated photos away from home):
//   gap <= 36h          same trip
//   36h < gap <= 96h    uncertain: provisionally separate trips and a
//                       named question is emitted for the UI to ask
//   96h < gap <= 14d    new trip
//   gap > 14d           new trip, strong separation (no question)
// Chaining applies: photos every <=36h stay one trip however long the
// whole journey lasts. A dated photo at home between two away photos
// separates the outings even on the same day and to the same place.
// Undated photos go to the inbox ("Da sistemare"), except undated
// photos whose GPS is inside the home radius, which need no sorting
// and go to "Foto a casa".

export const AGGREGATION_DEFAULTS = {
  sameTripMaxHours: 36,
  uncertainMaxHours: 96,
  strongSeparationHours: 14 * 24,
  defaultHomeRadiusKm: 1,
  visitRadiusKm: 0.5, // photos further apart than this start a new visit
  visitGapHours: 6, // returning after this long is a separate visit
  passageMaxMinutes: 15, // brief unnamed cluster = passage
  stopMinMinutes: 45, // long unnamed cluster = stop
  routeCollapseKm: 0.1, // consecutive route points closer than this merge
};

const HOUR_MS = 3600 * 1000;

export function emptyCorrections() {
  return { mergePairs: [], splitAt: [], movePhoto: {} };
}

function normalizeCorrections(corrections) {
  const c = corrections || {};
  return {
    mergePairs: Array.isArray(c.mergePairs) ? c.mergePairs : [],
    splitAt: Array.isArray(c.splitAt) ? c.splitAt : [],
    movePhoto:
      c.movePhoto && typeof c.movePhoto === "object" ? c.movePhoto : {},
  };
}

// --- small pure helpers -------------------------------------------------

export function parsePhotoDate(photo) {
  const raw = photo ? photo.dateTaken : null;
  if (raw == null) return null;
  const time =
    raw instanceof Date ? raw.getTime() : new Date(raw).getTime();
  return Number.isFinite(time) ? time : null;
}

export function isValidPosition(pos) {
  return (
    !!pos &&
    Number.isFinite(pos.lat) &&
    Number.isFinite(pos.lng) &&
    pos.lat >= -90 &&
    pos.lat <= 90 &&
    pos.lng >= -180 &&
    pos.lng <= 180
  );
}

export function haversineKm(a, b) {
  if (!isValidPosition(a) || !isValidPosition(b)) return Infinity;
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function classifyGap(gapHours, options = {}) {
  const o = { ...AGGREGATION_DEFAULTS, ...options };
  if (gapHours <= o.sameTripMaxHours) return "same";
  if (gapHours <= o.uncertainMaxHours) return "uncertain";
  if (gapHours <= o.strongSeparationHours) return "new";
  return "strong";
}

export function isAtHome(photo, home, options = {}) {
  if (!home || !isValidPosition(home) || !photo || !isValidPosition(photo.gps)) {
    return false;
  }
  const radius =
    Number.isFinite(home.radiusKm) && home.radiusKm > 0
      ? home.radiusKm
      : options.defaultHomeRadiusKm || AGGREGATION_DEFAULTS.defaultHomeRadiusKm;
  return haversineKm(photo.gps, home) <= radius;
}

function photoPlaceName(photo) {
  if (!photo) return null;
  const name = photo.placeName || photo.locationName || photo.locality;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

// A photo's effective position: a confirmed linked stop wins over raw
// GPS (the user confirmed that place); otherwise the GPS fix; otherwise
// null. Returns { lat, lng, name, stopId, source: "stop" | "gps" }.
function cleanPlaceField(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function resolvePhotoPosition(photo, stopsById) {
  if (!photo) return null;
  const linked = Array.isArray(photo.linkedStopIds) ? photo.linkedStopIds : [];
  for (const stopId of linked) {
    const stop = stopsById ? stopsById.get(stopId) : null;
    if (stop && stop.confirmed && isValidPosition(stop)) {
      return {
        lat: stop.lat,
        lng: stop.lng,
        name: stop.name || photoPlaceName(photo),
        stopId: stop.id,
        source: "stop",
        // Locality/municipality are what trip titles are built from.
        // Older stops may not carry them: fall back to the linked
        // photo's reverse-geocoded locality, never invent a city.
        // Manual confirmed places never inherit locality/municipality
        // from reverse geocoding: choosing Farfa must not title the
        // trip Castelnuovo di Farfa because GPS labelling said so.
        locality: stop.source === "manual" && (stop.kind === "locality" || stop.placeScope === "area")
          ? cleanPlaceField(stop.name)
          : stop.source === "manual"
            ? cleanPlaceField(stop.locality) || cleanPlaceField(stop.name)
          : cleanPlaceField(stop.locality) || cleanPlaceField(photo.placeLocality),
        municipality: stop.source === "manual"
          ? cleanPlaceField(stop.municipality) || cleanPlaceField(stop.locality) || cleanPlaceField(stop.name)
          : cleanPlaceField(stop.municipality) || cleanPlaceField(photo.placeMunicipality),
        kind: stop.kind || null,
        placeScope: stop.placeScope || (stop.source === "generic_fallback" ? "area" : null),
        stopSource: stop.source || null,
      };
    }
  }
  if (isValidPosition(photo.gps)) {
    return {
      lat: photo.gps.lat,
      lng: photo.gps.lng,
      name: photoPlaceName(photo),
      stopId: null,
      source: "gps",
      locality: cleanPlaceField(photo.placeLocality),
      municipality: cleanPlaceField(photo.placeMunicipality),
      kind: photo.placeKind || null,
      placeScope: null,
      stopSource: null,
    };
  }
  return null;
}

function stopsIndex(stops) {
  const byId = new Map();
  (stops || []).forEach((stop) => {
    if (stop && stop.id != null) byId.set(stop.id, stop);
  });
  return byId;
}

function byDateThenId(a, b) {
  const ta = parsePhotoDate(a);
  const tb = parsePhotoDate(b);
  if (ta == null && tb == null) return String(a.id).localeCompare(String(b.id));
  if (ta == null) return 1; // undated last
  if (tb == null) return -1;
  return ta - tb || String(a.id).localeCompare(String(b.id));
}

function isoOrNull(time) {
  return time == null ? null : new Date(time).toISOString();
}

function dateLabel(photo) {
  const time = parsePhotoDate(photo);
  return time == null
    ? "una foto senza data"
    : `la foto del ${new Date(time).toISOString().slice(0, 10)}`;
}

function photoLabel(photo, stopsById) {
  const pos = resolvePhotoPosition(photo, stopsById);
  return (pos && pos.name) || dateLabel(photo);
}

// --- visits & route ------------------------------------------------------

// Cluster a trip's photos (already chronological) into visits. A new
// visit starts when the position moves beyond visitRadiusKm, when a
// different confirmed stop appears, or after visitGapHours away — so
// returning to the same place later is a separate visit. Photos with
// no position join the current visit (or the first one, if leading).
export function buildVisits(photos, stops, options = {}) {
  const o = { ...AGGREGATION_DEFAULTS, ...options };
  const stopsById = stopsIndex(stops);
  const visits = [];
  let pending = []; // leading unpositioned photos

  const startVisit = (photo, pos) => {
    const visit = {
      id: `visit:${photo.id}`,
      name: pos ? pos.name : null,
      locality: pos ? pos.locality : null,
      municipality: pos ? pos.municipality : null,
      kind: pos ? pos.kind : null,
      placeScope: pos ? pos.placeScope : null,
      stopId: pos ? pos.stopId : null,
      confirmed: !!(pos && pos.stopId),
      lat: pos ? pos.lat : null,
      lng: pos ? pos.lng : null,
      photoIds: [...pending.map((p) => p.id), photo.id],
      _photos: [...pending, photo],
      _positions: pos ? [pos] : [],
    };
    pending = [];
    visits.push(visit);
    return visit;
  };

  (photos || []).forEach((photo) => {
    const pos = resolvePhotoPosition(photo, stopsById);
    const current = visits[visits.length - 1];
    if (!pos) {
      if (current) {
        current.photoIds.push(photo.id);
        current._photos.push(photo);
      } else {
        pending.push(photo);
      }
      return;
    }
    if (!current) {
      startVisit(photo, pos);
      return;
    }
    const lastPhoto = current._photos[current._photos.length - 1];
    const gapHours =
      parsePhotoDate(photo) != null && parsePhotoDate(lastPhoto) != null
        ? (parsePhotoDate(photo) - parsePhotoDate(lastPhoto)) / HOUR_MS
        : 0;
    const movedKm =
      current.lat == null ? Infinity : haversineKm(current, pos);
    const differentStop =
      pos.stopId && current.stopId && pos.stopId !== current.stopId;
    if (differentStop || movedKm > o.visitRadiusKm || gapHours > o.visitGapHours) {
      startVisit(photo, pos);
    } else {
      current.photoIds.push(photo.id);
      current._photos.push(photo);
      current._positions.push(pos);
      if (!current.name && pos.name) current.name = pos.name;
      if (!current.locality && pos.locality) current.locality = pos.locality;
      if (!current.municipality && pos.municipality) current.municipality = pos.municipality;
      if (!current.kind && pos.kind) current.kind = pos.kind;
      if (!current.placeScope && pos.placeScope) current.placeScope = pos.placeScope;
      if (!current.stopId && pos.stopId) {
        current.stopId = pos.stopId;
        current.confirmed = true;
      }
      // Centroid of the cluster so far.
      current.lat =
        current._positions.reduce((sum, p) => sum + p.lat, 0) /
        current._positions.length;
      // Unwrap longitudes around the first point so a visit crossing the
      // antimeridian (Fiji/Tonga) centres near +/-180, not near 0.
      const baseLng = current._positions[0].lng;
      const unwrapped = current._positions.map(
        (p) => baseLng + (((p.lng - baseLng + 540) % 360) - 180)
      );
      current.lng =
        ((unwrapped.reduce((sum, value) => sum + value, 0) /
          unwrapped.length + 540) % 360) - 180;
    }
  });

  if (visits.length === 0 && pending.length > 0) {
    visits.push({
      id: `visit:${pending[0].id}`,
      name: null,
      stopId: null,
      confirmed: false,
      lat: null,
      lng: null,
      photoIds: pending.map((p) => p.id),
      _photos: pending,
      _positions: [],
    });
  }

  return visits.map((visit) => {
    const times = visit._photos
      .map(parsePhotoDate)
      .filter((t) => t != null);
    const start = times.length ? Math.min(...times) : null;
    const end = times.length ? Math.max(...times) : null;
    const durationMinutes =
      start != null && end != null ? (end - start) / 60000 : 0;
    const kind = visit.confirmed
      ? "stop"
      : durationMinutes >= o.stopMinMinutes
        ? "stop"
        : visit.photoIds.length === 1 || durationMinutes < o.passageMaxMinutes
          ? "passage"
          : "visit";
    return {
      id: visit.id,
      name: visit.name,
      locality: visit.locality || null,
      municipality: visit.municipality || null,
      kind: visit.kind || null,
      placeScope: visit.placeScope || null,
      stopId: visit.stopId,
      confirmed: visit.confirmed,
      lat: visit.lat,
      lng: visit.lng,
      photoIds: visit.photoIds,
      startAt: isoOrNull(start),
      endAt: isoOrNull(end),
      durationMinutes,
      kind, // "stop" (tappa) | "visit" (visita) | "passage" (passaggio)
    };
  });
}

// Chronological route points from confirmed places / GPS. Photos with
// no position are excluded; consecutive points within routeCollapseKm
// collapse into one (keeping a name if a later duplicate has one).
// Returning to a place later keeps its point: the route goes back.
export function buildRoutePoints(photos, stops, options = {}) {
  const o = { ...AGGREGATION_DEFAULTS, ...options };
  const stopsById = stopsIndex(stops);
  const points = [];
  [...(photos || [])].sort(byDateThenId).forEach((photo) => {
    const pos = resolvePhotoPosition(photo, stopsById);
    if (!pos) return;
    const last = points[points.length - 1];
    if (last && haversineKm(last, pos) <= o.routeCollapseKm) {
      if (!last.name && pos.name) last.name = pos.name;
      if (!last.stopId && pos.stopId) {
        last.stopId = pos.stopId;
        last.source = pos.source;
      }
      return;
    }
    points.push({
      lat: pos.lat,
      lng: pos.lng,
      name: pos.name,
      stopId: pos.stopId,
      source: pos.source,
      photoId: photo.id,
      at: isoOrNull(parsePhotoDate(photo)),
    });
  });
  return points;
}

// --- titles ---------------------------------------------------------------

function normalizeTitleName(value) {
  return String(value || "")
    .trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function sameTitleName(a, b) {
  return Boolean(a && b && normalizeTitleName(a) === normalizeTitleName(b));
}

// A generic nature/area label ("Spiaggia di Montepaone") carries its
// locality in the name; a dated placeholder stop name does not.
function localityFromGenericName(name) {
  const match = String(name || "").trim().match(
    /^(?:spiaggia|beach|lago|lake|monte|mount|baia|bay)\s+(?:di|del|della|dei|delle|of)\s+(.+)$/i
  );
  return match ? match[1].trim() : null;
}

function isPlaceholderStopName(name) {
  return /^(tappa|stop|luogo|place)\b/i.test(String(name || "").trim());
}

// Evidence for the automatic title, one entry per photo. Only confirmed
// stops and GPS positions count: an unconfirmed legacy hypothesis
// never titles a trip. Specific places become the subtitle; the title
// itself is the prevailing locality/municipality, so adding another
// photo in the same city cannot rename the trip after its last stop.
function titleEvidence(tripPhotos, visits, stopsById) {
  const visitByPhotoId = new Map();
  visits.forEach((visit) => visit.photoIds.forEach((id) => visitByPhotoId.set(id, visit.id)));
  const evidence = [];
  tripPhotos.forEach((photo, index) => {
    const pos = resolvePhotoPosition(photo, stopsById);
    if (!pos) return;
    let locality = cleanPlaceField(pos.locality);
    let municipality = cleanPlaceField(pos.municipality);
    const isArea = pos.placeScope === "area" || pos.placeScope === "generic" || pos.stopSource === "generic_fallback";
    let specificName = null;
    if (pos.source === "stop") {
      if (isArea) {
        locality = locality || localityFromGenericName(pos.name) || cleanPlaceField(pos.name);
        municipality = municipality || locality;
      } else if (pos.name && !isPlaceholderStopName(pos.name)) {
        specificName = pos.name.trim();
      }
    } else if (pos.name) {
      // GPS label: "Piazza Venezia, Roma" -> specific + municipality;
      // "Farfa, Fara in Sabina" -> locality + municipality, no specific.
      let head = pos.name.trim();
      if (municipality && head.toLowerCase().endsWith(`, ${municipality.toLowerCase()}`)) {
        head = head.slice(0, head.length - municipality.length - 2).trim();
      }
      if (head && !sameTitleName(head, locality) && !sameTitleName(head, municipality) &&
          !isPlaceholderStopName(head)) {
        specificName = head;
      }
    }
    if (specificName && (sameTitleName(specificName, locality) || sameTitleName(specificName, municipality))) {
      specificName = null;
    }
    if (!locality && !municipality && !specificName) return;
    const time = parsePhotoDate(photo);
    evidence.push({
      photoId: photo.id,
      index,
      time,
      day: photo.dayKey && photo.dayKey !== "unknown"
        ? photo.dayKey
        : time != null ? new Date(time).toISOString().slice(0, 10) : null,
      visitId: visitByPhotoId.get(photo.id) || null,
      locality,
      municipality,
      specificName,
      confirmed: pos.source === "stop",
      isArea,
      isManualArea: pos.stopSource === "manual" && isArea,
    });
  });
  return evidence;
}

function groupTitleEvidence(evidence) {
  const groups = new Map();
  evidence.forEach((item) => {
    if (!item.locality && !item.municipality) return;
    const key = normalizeTitleName(item.municipality || item.locality);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        municipality: item.municipality || null,
        items: [],
        localities: new Map(),
        days: new Set(),
        visits: new Set(),
        firstIndex: item.index,
        firstTime: item.time,
      });
    }
    const group = groups.get(key);
    group.items.push(item);
    if (!group.municipality && item.municipality) group.municipality = item.municipality;
    if (item.locality) {
      const localityKey = normalizeTitleName(item.locality);
      const entry = group.localities.get(localityKey) || { name: item.locality, count: 0, firstIndex: item.index };
      entry.count += 1;
      group.localities.set(localityKey, entry);
    }
    if (item.day) group.days.add(item.day);
    if (item.visitId) group.visits.add(item.visitId);
    group.firstIndex = Math.min(group.firstIndex, item.index);
    if (item.time != null && (group.firstTime == null || item.time < group.firstTime)) {
      group.firstTime = item.time;
    }
  });
  return [...groups.values()].map((group) => {
    const localities = [...group.localities.values()]
      .sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex);
    // One inhabited locality (Farfa alone) titles the trip; several
    // substantial localities of one comune (Farfa + Passo Corese)
    // title it with the comune (Fara in Sabina).
    const substantialLocalities = localities.filter(
      (entry) => entry.count >= 2 || entry.count / group.items.length >= 0.25
    );
    const specificNames = new Set(
      group.items
        .map((item) => item.specificName)
        .filter(Boolean)
        .map(normalizeTitleName)
    );
    const hasManualArea = group.items.some((item) => item.isManualArea);
    const leadingLocalityCoverage = localities.length
      ? localities[0].count / group.items.length
      : 0;
    let displayName;
    if (!localities.length) displayName = group.municipality;
    else if (
      group.municipality &&
      !sameTitleName(localities[0].name, group.municipality) &&
      !hasManualArea &&
      (specificNames.size >= 1 || leadingLocalityCoverage < 0.5)
    ) {
      // Even one precise POI stop titles the trip with its comune/city
      // (Rieti, Roma), not with a district/locality (Regina Pacis,
      // Colonna). Precise stops remain in subtitle/visits. A manually
      // chosen area (Farfa) is exempt and keeps its own name.
      displayName = group.municipality;
    }
    else if (substantialLocalities.length <= 1) displayName = localities[0].name;
    else displayName = group.municipality || localities[0].name;
    return {
      ...group,
      displayName,
      photoCount: group.items.length,
      dayCount: group.days.size,
      visitCount: group.visits.size,
    };
  });
}

function compareTitleGroups(a, b) {
  // Prevalence: distinct days, then photos, then visits. A later
  // locality must exceed the earlier one, not merely tie it, so the
  // title does not flip when a same-city photo is added.
  return b.dayCount - a.dayCount ||
    b.photoCount - a.photoCount ||
    b.visitCount - a.visitCount ||
    a.firstIndex - b.firstIndex;
}

function joinTitleNames(names) {
  if (names.length <= 1) return names[0] || "";
  if (names.length === 2) return `${names[0]} e ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

function automaticTripTitle(tripPhotos, visits, stopsById) {
  const evidence = titleEvidence(tripPhotos, visits, stopsById);
  const specifics = [];
  const seenSpecifics = new Set();
  evidence.forEach((item) => {
    if (!item.specificName) return;
    const key = normalizeTitleName(item.specificName);
    if (seenSpecifics.has(key)) return;
    seenSpecifics.add(key);
    specifics.push(item.specificName);
  });
  const subtitleStops = specifics.slice(0, 3);
  const subtitleHasMore = specifics.length > 3;

  const groups = groupTitleEvidence(evidence);
  if (groups.length) {
    const totalEvidence = groups.reduce((sum, group) => sum + group.photoCount, 0);
    const ranked = [...groups].sort(compareTitleGroups);
    const substantial = groups
      .filter((group) =>
        group === ranked[0] ||
        group.photoCount >= 2 ||
        group.dayCount >= 2 ||
        group.photoCount / totalEvidence >= 0.25
      )
      .sort((a, b) => a.firstIndex - b.firstIndex);
    const shown = substantial.slice(0, 3);
    const title = substantial.length > 3
      ? `${shown[0].displayName} e altre città`
      : joinTitleNames(shown.map((group) => group.displayName));
    return {
      title,
      titleSource: substantial.length > 1 ? "multi-locality" : "locality",
      subtitle: subtitleStops.join(" · "),
      subtitleStops,
      subtitleHasMore,
      localityTitle: title,
      titleNames: shown.map((group) => group.displayName),
      titleHasMoreCities: substantial.length > 3,
    };
  }

  if (specifics.length) {
    // Old stop without locality evidence: keep the most frequent
    // specific name provisionally (first on a tie), never invent a city.
    const counts = new Map();
    evidence.forEach((item) => {
      if (!item.specificName) return;
      const key = normalizeTitleName(item.specificName);
      const entry = counts.get(key) || { name: item.specificName, count: 0, firstIndex: item.index };
      entry.count += 1;
      counts.set(key, entry);
    });
    const chosen = [...counts.values()]
      .sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex)[0];
    const rest = specifics.filter((name) => !sameTitleName(name, chosen.name)).slice(0, 3);
    return {
      title: chosen.name,
      titleSource: "position",
      subtitle: rest.join(" · "),
      subtitleStops: rest,
      subtitleHasMore: specifics.length > rest.length + 1,
      localityTitle: null,
      titleNames: [chosen.name],
      titleHasMoreCities: false,
    };
  }

  const firstTime = tripPhotos
    .map(parsePhotoDate)
    .filter((t) => t != null)
    .sort((a, b) => a - b)[0];
  if (firstTime != null) {
    return {
      title: `Viaggio del ${new Date(firstTime).toISOString().slice(0, 10)}`,
      titleSource: "date",
      subtitle: "",
      subtitleStops: [],
      subtitleHasMore: false,
      localityTitle: null,
      titleNames: [],
      titleHasMoreCities: false,
    };
  }
  return {
    title: "Viaggio",
    titleSource: "fallback",
    subtitle: "",
    subtitleStops: [],
    subtitleHasMore: false,
    localityTitle: null,
    titleNames: [],
    titleHasMoreCities: false,
  };
}

function tripTitle(tripPhotos, visits, titles, stopsById) {
  const automatic = automaticTripTitle(tripPhotos, visits, stopsById);
  // Manual rename wins absolutely; keyed by anchor but resolved via
  // any member, so it survives merges/splits and new photos.
  for (const photo of tripPhotos) {
    const manual = titles ? titles[photo.id] : null;
    if (typeof manual === "string" && manual.trim()) {
      const subtitleParts = [];
      if (automatic.localityTitle && !sameTitleName(automatic.localityTitle, manual)) {
        subtitleParts.push(automatic.localityTitle);
      }
      automatic.subtitleStops.forEach((name) => {
        if (!subtitleParts.some((part) => sameTitleName(part, name))) subtitleParts.push(name);
      });
      const subtitleStops = subtitleParts.slice(0, 3);
      return {
        title: manual.trim(),
        titleSource: "manual",
        subtitle: subtitleStops.join(" · "),
        subtitleStops,
        subtitleHasMore: automatic.subtitleHasMore || subtitleParts.length > 3,
        automaticTitle: automatic.title,
        titleNames: [manual.trim()],
        titleHasMoreCities: false,
      };
    }
  }
  return { ...automatic, automaticTitle: automatic.title };
}

// --- main aggregation ------------------------------------------------------

export function aggregateJourney({
  photos = [],
  stops = [],
  home = null,
  corrections = {},
  titles = {},
  options = {},
} = {}) {
  const o = { ...AGGREGATION_DEFAULTS, ...options };
  const corr = normalizeCorrections(corrections);
  const stopsById = stopsIndex(stops);
  const seenIds = new Set();
  const all = (photos || []).filter((p) => {
    if (!p || p.id == null || seenIds.has(p.id)) return false;
    seenIds.add(p.id);
    return true;
  });

  const dated = all.filter((p) => parsePhotoDate(p) != null).sort(byDateThenId);
  const undated = all.filter((p) => parsePhotoDate(p) == null);

  const homePhotos = [];
  const inboxPhotos = [];
  const awayDated = [];
  const atHome = (photo) => {
    if (!home || !isValidPosition(home)) return false;
    const pos = resolvePhotoPosition(photo, stopsById);
    if (!pos) return false;
    const radius = Number.isFinite(home.radiusKm) && home.radiusKm > 0 ? home.radiusKm : o.defaultHomeRadiusKm;
    return haversineKm(pos, home) <= radius;
  };
  dated.forEach((photo) => {
    if (atHome(photo)) homePhotos.push(photo);
    else awayDated.push(photo);
  });
  undated.forEach((photo) => {
    if (atHome(photo)) homePhotos.push(photo);
    else inboxPhotos.push(photo);
  });

  const homeTimes = homePhotos
    .map(parsePhotoDate)
    .filter((t) => t != null)
    .sort((a, b) => a - b);
  const homeBetween = (t1, t2) =>
    homeTimes.some((t) => t > t1 && t < t2);

  const mergeSet = new Set(
    corr.mergePairs
      .filter((pair) => Array.isArray(pair) && pair.length >= 2)
      .map(([a, b]) => `${a}->${b}`)
  );
  const splitSet = new Set(corr.splitAt);

  // Segment the away photos; collect boundaries and open questions.
  const segments = []; // arrays of photos, chronological
  const boundaries = [];
  const questions = [];
  awayDated.forEach((photo, index) => {
    if (index === 0) {
      segments.push([photo]);
      return;
    }
    const before = awayDated[index - 1];
    const gapHours =
      (parsePhotoDate(photo) - parsePhotoDate(before)) / HOUR_MS;
    const returnedHome = homeBetween(
      parsePhotoDate(before),
      parsePhotoDate(photo)
    );
    let kind = classifyGap(gapHours, o);
    if (returnedHome) kind = "home-return";

    let decision;
    let source = "auto";
    if (splitSet.has(photo.id)) {
      decision = "separate";
      source = "correction";
    } else if (mergeSet.has(`${before.id}->${photo.id}`)) {
      decision = "same";
      source = "correction";
    } else if (kind === "same") {
      decision = "same";
    } else {
      // uncertain / new / strong / home-return all separate by default;
      // only "uncertain" asks the user.
      decision = "separate";
    }

    boundaries.push({
      beforePhotoId: before.id,
      afterPhotoId: photo.id,
      gapHours,
      kind,
      decision,
      source,
    });

    if (kind === "uncertain" && source === "auto") {
      const beforeLabel = photoLabel(before, stopsById);
      const afterLabel = photoLabel(photo, stopsById);
      questions.push({
        id: `boundary:${before.id}:${photo.id}`,
        type: "uncertain-boundary",
        beforePhotoId: before.id,
        afterPhotoId: photo.id,
        gapHours,
        beforeLabel,
        afterLabel,
        question: `Tra ${beforeLabel} e ${afterLabel} passano circa ${Math.round(
          gapHours
        )} ore: è lo stesso viaggio o sono due viaggi diversi?`,
        choices: [
          { value: "same", label: "Stesso viaggio" },
          { value: "separate", label: "Viaggi diversi" },
        ],
      });
    }

    if (decision === "same") segments[segments.length - 1].push(photo);
    else segments.push([photo]);
  });

  // Apply movePhoto corrections (strongest): reassign single photos to
  // another segment (resolved by any member photo id), home or inbox.
  const segmentOf = new Map();
  segments.forEach((segment, i) =>
    segment.forEach((photo) => segmentOf.set(photo.id, i))
  );
  const buckets = { home: [...homePhotos], inbox: [...inboxPhotos] };
  const movedOut = new Set();
  Object.entries(corr.movePhoto).forEach(([photoId, rawTarget]) => {
    const photo = all.find((p) => p.id === photoId);
    if (!photo || rawTarget == null) return;
    const target = String(rawTarget).replace(/^trip:/, "");
    if (target === "home" || target === "inbox") {
      movedOut.add(photoId);
      if (!buckets[target].some((p) => p.id === photoId)) {
        buckets[target].push(photo);
      }
      return;
    }
    const targetSegment = segmentOf.get(target);
    if (targetSegment == null) return; // ghost target: ignore
    if (segmentOf.get(photoId) === targetSegment) return; // already there
    movedOut.add(photoId);
    segments[targetSegment].push(photo);
  });
  // Remove moved photos from their original bucket/segment. A photo
  // moved into a segment was appended there, so keep that copy only.
  const finalSegments = segments
    .map((segment, i) =>
      segment.filter(
        (photo) =>
          !movedOut.has(photo.id) ||
          corr.movePhoto[photo.id] != null &&
            segmentOf.get(
              String(corr.movePhoto[photo.id]).replace(/^trip:/, "")
            ) === i
      )
    )
    .filter((segment) => segment.length > 0);
  ["home", "inbox"].forEach((key) => {
    buckets[key] = buckets[key].filter(
      (photo) =>
        !movedOut.has(photo.id) || corr.movePhoto[photo.id] === key
    );
  });

  const trips = finalSegments
    .map((segment) => [...segment].sort(byDateThenId))
    .sort((a, b) => byDateThenId(a[0], b[0]))
    .map((tripPhotos) => {
      const datedInTrip = tripPhotos.filter(
        (p) => parsePhotoDate(p) != null
      );
      const anchor = datedInTrip[0] || tripPhotos[0];
      const visits = buildVisits(tripPhotos, stops, o);
      const { title, titleSource, subtitle, subtitleStops, subtitleHasMore, automaticTitle, titleNames, titleHasMoreCities } = tripTitle(tripPhotos, visits, titles, stopsById);
      return {
        key: `trip:${anchor.id}`,
        anchorPhotoId: anchor.id,
        title,
        titleSource, // manual | locality | multi-locality | position | date | fallback
        subtitle,
        subtitleStops,
        subtitleHasMore,
        automaticTitle,
        titleNames,
        titleHasMoreCities,
        photoIds: tripPhotos.map((p) => p.id),
        photos: tripPhotos,
        startAt: isoOrNull(
          datedInTrip.length ? parsePhotoDate(datedInTrip[0]) : null
        ),
        endAt: isoOrNull(
          datedInTrip.length
            ? parsePhotoDate(datedInTrip[datedInTrip.length - 1])
            : null
        ),
        visits,
        routePoints: buildRoutePoints(tripPhotos, stops, o),
      };
    });

  const bucket = (key, title, bucketPhotos) => {
    const sorted = [...bucketPhotos].sort(byDateThenId);
    return {
      key,
      title,
      photoIds: sorted.map((p) => p.id),
      photos: sorted,
    };
  };

  return {
    trips,
    home: bucket("home", "Foto a casa", buckets.home),
    inbox: bucket("inbox", "Da sistemare", buckets.inbox),
    questions,
    boundaries,
  };
}

// --- correction / title helpers for the UI (immutable) ---------------------

// Record the user's answer to an uncertain boundary (or any boundary).
// answer: "same" | "separate". Keeps mergePairs/splitAt exclusive.
export function answerBoundary(corrections, beforePhotoId, afterPhotoId, answer) {
  const corr = normalizeCorrections(corrections);
  const mergePairs = corr.mergePairs.filter(
    (pair) => !(pair[0] === beforePhotoId && pair[1] === afterPhotoId)
  );
  const splitAt = corr.splitAt.filter((id) => id !== afterPhotoId);
  if (answer === "same") mergePairs.push([beforePhotoId, afterPhotoId]);
  else if (answer === "separate") splitAt.push(afterPhotoId);
  return { ...corr, mergePairs, splitAt };
}

// Move one photo to a trip (trip key or anchor photo id), "home",
// "inbox", or null to clear a previous move.
export function movePhotoToTrip(corrections, photoId, target) {
  const corr = normalizeCorrections(corrections);
  const movePhoto = { ...corr.movePhoto };
  if (target == null) delete movePhoto[photoId];
  else movePhoto[photoId] = String(target).replace(/^trip:/, "");
  return { ...corr, movePhoto };
}

// Rename a trip (trip key or anchor photo id); empty/null clears it.
export function renameTrip(titles, tripKeyOrAnchor, title) {
  const next = { ...(titles || {}) };
  const anchor = String(tripKeyOrAnchor).replace(/^trip:/, "");
  if (title == null || !String(title).trim()) delete next[anchor];
  else next[anchor] = String(title).trim();
  return next;
}

// --- cleanup after deletions ------------------------------------------------

// Drop ghosts left behind when photos are deleted: stops whose photos
// are all gone, corrections/titles referencing deleted photos. Stops
// that never had photos (manually created) are kept, unlinked; a stop
// still linked from a surviving photo is kept with photoIds rebuilt
// from the surviving links. Returns fresh objects; inputs untouched.
export function cleanupAggregationState({
  photos = [],
  stops = [],
  corrections = {},
  titles = {},
} = {}) {
  const alive = new Set((photos || []).map((p) => p && p.id).filter(Boolean));
  const corr = normalizeCorrections(corrections);

  const linkedByPhoto = new Map();
  (photos || []).forEach((photo) => {
    (photo.linkedStopIds || []).forEach((stopId) => {
      if (!linkedByPhoto.has(stopId)) linkedByPhoto.set(stopId, []);
      linkedByPhoto.get(stopId).push(photo.id);
    });
  });

  const cleanStops = (stops || [])
    .filter((stop) => stop && stop.id != null)
    .map((stop) => {
      const declared = (stop.photoIds || []).filter((id) => alive.has(id));
      const linked = linkedByPhoto.get(stop.id) || [];
      const photoIds = Array.from(new Set([...declared, ...linked]));
      return { stop, photoIds, hadPhotos: (stop.photoIds || []).length > 0 };
    })
    .filter(
      ({ photoIds, hadPhotos }) => photoIds.length > 0 || !hadPhotos
    )
    .map(({ stop, photoIds }) => ({ ...stop, photoIds }));

  const cleanCorrections = {
    mergePairs: corr.mergePairs.filter(
      (pair) =>
        Array.isArray(pair) && alive.has(pair[0]) && alive.has(pair[1])
    ),
    splitAt: corr.splitAt.filter((id) => alive.has(id)),
    movePhoto: Object.fromEntries(
      Object.entries(corr.movePhoto).filter(
        ([photoId, target]) =>
          alive.has(photoId) &&
          (target === "home" || target === "inbox" || alive.has(target))
      )
    ),
  };

  const cleanTitles = Object.fromEntries(
    Object.entries(titles || {}).filter(([anchor]) => alive.has(anchor))
  );

  return {
    stops: cleanStops,
    corrections: cleanCorrections,
    titles: cleanTitles,
  };
}
