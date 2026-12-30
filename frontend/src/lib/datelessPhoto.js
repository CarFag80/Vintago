// Manual date correction for a photo whose file has no readable date.
// The correction is explicit user data: it prevails over a later stripped
// re-import and is never invented automatically.

export function isDatelessPhoto(photo) {
  if (!photo) return false;
  const time = photo.dateTaken ? new Date(photo.dateTaken).getTime() : NaN;
  // The timeline groups by dayKey: if that is missing/unknown the photo
  // is shown as "Data sconosciuta", so it must always offer manual date
  // entry even if an inconsistent stored dateTaken happens to parse.
  return !Number.isFinite(time) || !photo.dayKey || photo.dayKey === "unknown";
}

export function buildManualPhotoDate(dateValue, timeValue = "", now = new Date()) {
  const date = String(dateValue || "").trim();
  const time = String(timeValue || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (time && !/^\d{2}:\d{2}$/.test(time)) return null;

  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time ? time.split(":").map(Number) : [12, 0];
  if (
    month < 1 || month > 12 || day < 1 || day > 31 ||
    hour < 0 || hour > 23 || minute < 0 || minute > 59
  ) return null;

  // Interpret the chosen wall-clock date/time in the user's timezone.
  // Midday is the neutral default when only a date is known: it keeps
  // the photo on the chosen day without pretending to know the hour.
  const local = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    local.getFullYear() !== year ||
    local.getMonth() !== month - 1 ||
    local.getDate() !== day ||
    local.getHours() !== hour ||
    local.getMinutes() !== minute
  ) return null;
  if (local.getTime() > now.getTime()) return null;

  return {
    dateTaken: local.toISOString(),
    dayKey: date,
    dateSource: "manual",
    manualDateTaken: local.toISOString(),
    manualDayKey: date,
    manualTimeKnown: Boolean(time),
  };
}
