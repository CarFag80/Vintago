// PWA helpers: service worker registration and install-prompt state.
// Kept dependency-free and testable; the UI lives in InstallAppButton.

export function isStandalone(win = typeof window !== "undefined" ? window : undefined) {
  if (!win) return false;
  const displayMode = win.matchMedia && win.matchMedia("(display-mode: standalone)");
  return Boolean((displayMode && displayMode.matches) || win.navigator?.standalone === true);
}

export function isIosSafari(win = typeof window !== "undefined" ? window : undefined) {
  if (!win?.navigator) return false;
  const ua = win.navigator.userAgent || "";
  const isIos =
    /iphone|ipad|ipod/i.test(ua) ||
    // iPadOS 13+ reports a Mac UA but exposes touch points.
    (/macintosh/i.test(ua) && (win.navigator.maxTouchPoints || 0) > 1);
  const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
  return isIos && isSafari;
}

// Register the service worker only in production builds, so local
// development and tests are never served from a stale cache.
// Returns a promise resolving to the registration, or null when skipped.
export function registerServiceWorker({
  env = process.env.NODE_ENV,
  publicUrl = process.env.PUBLIC_URL || "",
  nav = typeof navigator !== "undefined" ? navigator : undefined,
  win = typeof window !== "undefined" ? window : undefined,
} = {}) {
  // The Android app already embeds the frontend in its APK assets.
  // A service worker there would only add a stale-cache risk.
  if (env !== "production" || !nav || !("serviceWorker" in nav) || !win || win.location?.hostname === "vintago.local") {
    return Promise.resolve(null);
  }
  const swUrl = `${publicUrl}/service-worker.js`;
  const register = () => nav.serviceWorker.register(swUrl).catch(() => null);
  if (win.document?.readyState === "complete") return register();
  return new Promise((resolve) => {
    win.addEventListener("load", () => resolve(register()), { once: true });
  });
}
