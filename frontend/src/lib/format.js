export function formatDayKey(dayKey, locale, unknownLabel = "Unknown date") {
  if (!dayKey || dayKey === "unknown") return unknownLabel;
  try {
    const [y, m, d] = dayKey.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString(locale || undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return dayKey;
  }
}

export function formatShortDate(iso, locale) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(locale || undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "—";
  }
}

export function formatTime(iso, locale) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString(locale || undefined, { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function formatCoords(lat, lng) {
  if (lat == null || lng == null) return "—";
  return `${lat.toFixed(4)}°, ${lng.toFixed(4)}°`;
}

export function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
