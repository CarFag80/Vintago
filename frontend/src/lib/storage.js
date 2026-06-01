export function loadJourney(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    console.warn("Failed to load journey from localStorage", e);
    return null;
  }
}

export function saveJourney(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn("Failed to persist journey to localStorage", e);
  }
}

export function clearJourney(key) {
  try {
    localStorage.removeItem(key);
  } catch (e) {
    console.warn("Failed to clear journey from localStorage", e);
  }
}
