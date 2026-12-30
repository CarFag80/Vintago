// A recognition result is a hypothesis, not a saved place. This module
// keeps that distinction explicit and persistable: the proposal can be
// shown on the photo and as an uncertain map pin, but it never becomes
// a stop, route point, trip title or summary place until the user saves
// one candidate.

const PLACEHOLDER_PLACE_NAMES = new Set([
  "il luogo della foto",
  "luogo della foto",
  "the photo s place",
  "the photos place",
  "photo s place",
  "photos place",
  "the place in the photo",
  "place in the photo",
]);

export function normalizePlaceName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// A UI label is not a place. Recognition candidates, generic fallbacks
// and saved stops must all pass this gate, in either supported language.
export function isRealPlaceName(name) {
  if (typeof name !== "string") return false;
  const trimmed = name.trim();
  if (!trimmed || /^Q\d+$/i.test(trimmed)) return false;
  return !PLACEHOLDER_PLACE_NAMES.has(normalizePlaceName(trimmed));
}

export function proposalCandidateId(candidate) {
  if (!candidate) return null;
  return String(candidate.sourceRef || candidate.id || candidate.name || "");
}

function validCandidate(candidate) {
  return Boolean(
    candidate &&
      isRealPlaceName(candidate.name) &&
      Number.isFinite(candidate.lat) &&
      Number.isFinite(candidate.lng) &&
      Math.abs(candidate.lat) <= 90 &&
      Math.abs(candidate.lng) <= 180
  );
}

export function proposalReasonCode(candidate, context = {}) {
  if (!candidate) return "weak";
  if (
    candidate.matchBasis === "generic_fallback" ||
    candidate.confidence === "uncertain" ||
    candidate.confidence === "weak"
  ) {
    return "weak";
  }
  if (candidate.matchBasis === "visual" || Number.isFinite(candidate.score)) {
    return "reference_images";
  }
  if (context.areaSource === "trip_context" || context.areaSource === "group_gps") {
    return "near_trip_photos";
  }
  if (context.areaSource === "photo_place" || context.photoHasGps) {
    return "near_photo_position";
  }
  return "searched_area";
}

function serializeCandidate(candidate, context) {
  if (candidate.matchBasis === "generic_fallback" && !candidate.locality && !candidate.municipality) {
    candidate = { ...candidate, locality: candidate.name, municipality: candidate.name };
  }
  const thumbnailUrl =
    candidate.thumbnailUrl ||
    candidate.references?.find((reference) => reference?.url)?.url ||
    null;
  return {
    id: proposalCandidateId(candidate),
    name: candidate.name.trim(),
    lat: candidate.lat,
    lng: candidate.lng,
    sourceRef: candidate.sourceRef || null,
    matchBasis: candidate.matchBasis || (Number.isFinite(candidate.score) ? "visual" : "nearby_only"),
    confidence: candidate.confidence || (Number.isFinite(candidate.score) ? "possible" : "unscored"),
    reasonCode: candidate.reasonCode || proposalReasonCode(candidate, context),
    distanceKm: Number.isFinite(candidate.distanceKm) ? candidate.distanceKm : null,
    score: Number.isFinite(candidate.score) ? candidate.score : null,
    margin: Number.isFinite(candidate.margin) ? candidate.margin : null,
    referenceCount: Number.isFinite(candidate.referenceCount)
      ? candidate.referenceCount
      : candidate.references?.length || 0,
    thumbnailUrl,
    locality: typeof candidate.locality === "string" && candidate.locality.trim()
      ? candidate.locality.trim()
      : typeof context.areaLocality === "string" && context.areaLocality.trim()
        ? context.areaLocality.trim() : null,
    municipality: typeof candidate.municipality === "string" && candidate.municipality.trim()
      ? candidate.municipality.trim()
      : typeof context.areaMunicipality === "string" && context.areaMunicipality.trim()
        ? context.areaMunicipality.trim() : null,
    kind: candidate.kind || null,
  };
}

// Store at most ten already-computed candidates. The UI foregrounds the
// primary proposal and at most five alternatives at a time; the rest stay
// behind "show more" instead of turning correction into a long list.
export function buildPlaceProposal(candidates = [], context = {}) {
  const seen = new Set();
  const serialized = [];
  for (const candidate of candidates || []) {
    if (!validCandidate(candidate)) continue;
    const item = serializeCandidate(candidate, context);
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    serialized.push(item);
    if (serialized.length >= 10) break;
  }
  if (!serialized.length) return null;
  const confident = (c) => ["very_similar", "possible"].includes(c.confidence);
  const fallback = serialized.find((c) => c.matchBasis === "generic_fallback" || ["street", "square", "locality"].includes(c.kind));
  const primary = confident(serialized[0]) ? serialized[0] : fallback || serialized[0];
  const ordered = [primary, ...serialized.filter((c) => c.id !== primary.id)];
  return {
    status: "needs_confirmation",
    primaryId: primary.id,
    recognitionUncertain: !confident(serialized[0]),
    candidates: ordered,
    areaName: isRealPlaceName(context.areaName) ? context.areaName.trim() : null,
    photoHasGps: Boolean(context.photoHasGps),
    createdAt: context.createdAt || new Date().toISOString(),
  };
}

export function proposalCandidates(proposal) {
  if (!proposal || proposal.status !== "needs_confirmation") return [];
  return (proposal.candidates || []).filter(validCandidate);
}

export function primaryProposalCandidate(proposal) {
  const candidates = proposalCandidates(proposal);
  return candidates.find((candidate) => candidate.id === proposal.primaryId) || candidates[0] || null;
}

export function alternativeProposalCandidates(proposal) {
  const primary = primaryProposalCandidate(proposal);
  if (!primary) return [];
  return proposalCandidates(proposal).filter((candidate) => candidate.id !== primary.id);
}

// Clean a proposal read from storage or received from an older build.
// Placeholder/Q-id candidates are removed; if a real candidate remains
// it becomes primary, otherwise there is no proposal at all.
export function sanitizePlaceProposal(proposal) {
  if (!proposal || proposal.status !== "needs_confirmation") return null;
  const seen = new Set();
  const candidates = [];
  for (const candidate of proposal.candidates || []) {
    if (!validCandidate(candidate)) continue;
    const id = String(candidate.id || proposalCandidateId(candidate));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    candidates.push({ ...candidate, id, name: candidate.name.trim() });
  }
  if (!candidates.length) return null;
  const primary = candidates.find((candidate) => candidate.id === proposal.primaryId) || candidates[0];
  return {
    ...proposal,
    status: "needs_confirmation",
    primaryId: primary.id,
    candidates,
    areaName: isRealPlaceName(proposal.areaName) ? proposal.areaName.trim() : null,
  };
}
