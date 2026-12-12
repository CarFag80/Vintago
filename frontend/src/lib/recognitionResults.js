// Recognition results are published only when the whole search is
// complete. While it runs the UI shows progress and cancel only: partial
// candidates are often completely wrong and must not look selectable.
export const RECOGNITION_VISIBLE_LIMIT = 5;

export function visibleRecognitionResults({
  running = false,
  results = [],
  nearbyProposals = [],
  expanded = false,
  limit = RECOGNITION_VISIBLE_LIMIT,
} = {}) {
  if (running) {
    return { results: [], nearbyProposals: [], total: 0, hiddenCount: 0 };
  }
  const ranked = [...results].sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));
  const nearby = [...nearbyProposals].sort(
    (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
  );
  const total = ranked.length + nearby.length;
  if (expanded) {
    return { results: ranked, nearbyProposals: nearby, total, hiddenCount: 0 };
  }
  const visibleResults = ranked.slice(0, limit);
  const visibleNearby = nearby.slice(0, Math.max(0, limit - visibleResults.length));
  return {
    results: visibleResults,
    nearbyProposals: visibleNearby,
    total,
    hiddenCount: Math.max(0, total - visibleResults.length - visibleNearby.length),
  };
}
