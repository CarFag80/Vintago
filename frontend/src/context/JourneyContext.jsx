import { createContext, useContext, useEffect, useReducer, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import { loadJourney, saveJourney, clearJourney } from "@/lib/storage";
import { useI18n } from "@/i18n/I18nContext";
import { initialJourneyState as initialState, journeyReducer as reducer } from "@/lib/journeyReducer";
import { aggregateJourney } from "@/lib/aggregation";
import { buildReverseGeocodeUrl, placeLabelFromNominatim } from "@/lib/placeNaming";

const STORAGE_KEY = "vintago_journey_v1";
const JourneyContext = createContext(null);

export function JourneyProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { t, locale } = useI18n();
  const saveFailedRef = useRef(false);
  const namingRef = useRef(new Set());

  useEffect(() => {
    dispatch({ type: "HYDRATE", payload: loadJourney(STORAGE_KEY) });
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    const saved = saveJourney(STORAGE_KEY, {
      photos: state.photos, stops: state.stops, home: state.home,
      corrections: state.corrections, titles: state.titles,
      activeTripKey: state.activeTripKey,
      createdAt: state.createdAt, updatedAt: state.updatedAt,
    });
    if (!saved && !saveFailedRef.current) {
      saveFailedRef.current = true;
      toast.error(t("storage.toast_quota"));
    } else if (saved) saveFailedRef.current = false;
  }, [state, t]);

  // Place names only: coordinates rounded to about 1 m go to Nominatim.
  // Photos themselves never leave the browser.
  useEffect(() => {
    if (!state.hydrated) return;
    const pending = state.photos.filter((p) => p.gps && p.placeNameVersion !== 6 && !namingRef.current.has(p.id));
    if (!pending.length) return;
    let cancelled = false;
    (async () => {
      for (const photo of pending.slice(0, 12)) {
        namingRef.current.add(photo.id);
        try {
          const fetchLabel = async (zoom) => {
            const response = await fetch(buildReverseGeocodeUrl(photo.gps, { language: locale, zoom }));
            if (!response.ok) throw new Error(String(response.status));
            return placeLabelFromNominatim(await response.json());
          };
          let result = await fetchLabel(16);
          if (!result.municipality) {
            const wider = await fetchLabel(10);
            result = { ...result, municipality: wider.municipality || wider.label || null,
              label: result.locality && wider.municipality ? `${result.locality}, ${wider.municipality}` : result.label || wider.label };
          }
          if (!cancelled && result.label) {
            dispatch({ type: "UPDATE_PHOTO_PLACE", id: photo.id, place: {
              placeName: result.label, placeLocality: result.locality || null,
              placeMunicipality: result.municipality || null, placeNameVersion: 6,
            }});
          }
        } catch {
          namingRef.current.delete(photo.id);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [state.hydrated, state.photos, locale]);

  const aggregation = useMemo(() => aggregateJourney({
    photos: state.photos, stops: state.stops, home: state.home,
    corrections: state.corrections, titles: state.titles,
  }), [state.photos, state.stops, state.home, state.corrections, state.titles]);

  const activeTrip = useMemo(() => (
    aggregation.trips.find((trip) => trip.key === state.activeTripKey) || aggregation.trips[aggregation.trips.length - 1] || null
  ), [aggregation.trips, state.activeTripKey]);

  const clearAll = useCallback(() => {
    clearJourney(STORAGE_KEY);
    dispatch({ type: "CLEAR_ALL" });
  }, []);

  const value = useMemo(() => ({ state, dispatch, clearAll, aggregation, activeTrip }), [state, clearAll, aggregation, activeTrip]);
  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useJourney() {
  const ctx = useContext(JourneyContext);
  if (!ctx) throw new Error("useJourney must be used inside JourneyProvider");
  return ctx;
}
