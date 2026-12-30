import { useEffect } from "react";
import { useMap } from "react-leaflet";
import { Hand, Lock } from "lucide-react";

// React-Leaflet treats MapContainer interaction props as initial Leaflet
// options: changing dragging/touchZoom props after mount does not toggle
// the handlers. This controller, rendered inside MapContainer, switches
// the real Leaflet handlers so an activated map can actually pan/zoom
// and a locked map returns one-finger gestures to page scrolling.
export function MapInteractionController({ active }) {
  const map = useMap();
  useEffect(() => {
    const handlers = [
      map.dragging,
      map.touchZoom,
      map.doubleClickZoom,
      map.scrollWheelZoom,
      map.boxZoom,
      map.keyboard,
    ].filter(Boolean);
    handlers.forEach((handler) => (active ? handler.enable() : handler.disable()));
    if (map.zoomControl) {
      if (active) map.zoomControl.addTo(map);
      else map.zoomControl.remove();
    }
    const container = map.getContainer();
    container.style.touchAction = active ? "none" : "pan-y";
    container.dataset.mapActive = active ? "true" : "false";
  }, [active, map]);
  return null;
}

// Mobile gesture separation: while inactive, a transparent layer with
// touch-action: pan-y lets one finger scroll the page over the map
// instead of Leaflet capturing the gesture. The activate/lock button is
// anchored to the top-right inside the map frame (never sticky and never
// at the map bottom). The frame itself is an isolated z-0 stacking
// context, so when only the top strip of a partially scrolled map is
// visible just above the viewport bottom, this button still renders
// and hit-tests below the fixed z-50 tab bar instead of covering the
// Mappa/Riepilogo tabs. Activating enables free pan/pinch/zoom; locking
// restores page scrolling.
export default function MapGestureOverlay({ active, onChange, t, testId }) {
  if (!active) {
    return (
      <div
        className="absolute inset-0 z-[500] touch-pan-y"
        data-testid={`${testId}-gesture-gate`}
        aria-label={t("map.gesture_hint")}
      >
        <button
          type="button"
          onClick={() => onChange(true)}
          data-testid={`${testId}-activate`}
          className="absolute right-3 top-3 flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-full bg-vintago-ink px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
        >
          <Hand size={17} />
          {t("map.activate")}
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onChange(false)}
      data-testid={`${testId}-deactivate`}
      className="absolute right-3 top-3 z-[600] flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-full bg-white/95 px-4 py-2.5 text-sm font-semibold text-vintago-ink shadow-lg"
    >
      <Lock size={16} />
      {t("map.deactivate")}
    </button>
  );
}
