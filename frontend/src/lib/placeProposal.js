// A recognition result is a hypothesis, not a saved place. This module
// keeps that distinction explicit and persistable: the proposal can be
// shown on the photo and as an uncertain map pin, but it never becomes
// a stop, route point, trip title or summary place until the user saves
// one candidate.

export function proposalCandidateId(candidate) {
  if (!candidate) return null;
  return String(candidate.sourceRef || candidate.id || candidate.name || "");
}

function validCandidate(candidate) {
  return Boolean(
    candidate &&
      typeof candidate.name === "string" &&
      candidate.name.trim() &&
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
    referenceCount: Number.isFinite(candidate.referenceCount)
      ? candidate.referenceCount
      : candidate.references?.length || 0,
    thumbnailUrl,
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
  return {
    status: "needs_confirmation",
    primaryId: serialized[0].id,
    candidates: serialized,
    areaName: context.areaName || null,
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
