import { Hand, Lock } from "lucide-react";

// Mobile gesture separation: while inactive, a transparent layer with
// touch-action: pan-y lets one finger scroll the page over the map
// instead of Leaflet capturing the gesture and panning the map. The
// user explicitly activates the map to pan/zoom (including two-finger
// pinch), then locks it again to return to page scrolling.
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
          className="absolute bottom-3 left-1/2 flex min-h-[48px] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-vintago-ink px-5 py-3 text-sm font-semibold text-white shadow-lg"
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
      className="absolute right-3 top-3 z-[600] flex min-h-[44px] items-center gap-2 rounded-full bg-white/95 px-4 py-2.5 text-sm font-semibold text-vintago-ink shadow-lg"
    >
      <Lock size={16} />
      {t("map.deactivate")}
    </button>
  );
}
