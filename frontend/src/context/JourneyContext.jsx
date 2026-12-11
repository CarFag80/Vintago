import { createContext, useContext, useEffect, useReducer, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import { loadJourney, saveJourney, clearJourney } from "@/lib/storage";
import { useI18n } from "@/i18n/I18nContext";
import { initialJourneyState as initialState, journeyReducer as reducer } from "@/lib/journeyReducer";

const STORAGE_KEY = "vintago_journey_v1";

const JourneyContext = createContext(null);

export function JourneyProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { t } = useI18n();
  const saveFailedRef = useRef(false);

  // Hydrate from localStorage on mount
  useEffect(() => {
    const data = loadJourney(STORAGE_KEY);
    dispatch({ type: "HYDRATE", payload: data });
  }, []);

  // Persist on changes (after hydration). Warn once per failure streak
  // (e.g. localStorage quota full) instead of failing silently.
  useEffect(() => {
    if (!state.hydrated) return;
    const saved = saveJourney(STORAGE_KEY, {
      photos: state.photos,
      stops: state.stops,
      createdAt: state.createdAt,
      updatedAt: state.updatedAt,
    });
    if (!saved && !saveFailedRef.current) {
      saveFailedRef.current = true;
      toast.error(t("storage.toast_quota"));
    } else if (saved) {
      saveFailedRef.current = false;
    }
  }, [state.photos, state.stops, state.createdAt, state.updatedAt, state.hydrated, t]);

  const clearAll = useCallback(() => {
    clearJourney(STORAGE_KEY);
    dispatch({ type: "CLEAR_ALL" });
  }, []);

  const value = useMemo(() => ({ state, dispatch, clearAll }), [state, clearAll]);
  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useJourney() {
  const ctx = useContext(JourneyContext);
  if (!ctx) throw new Error("useJourney must be used inside JourneyProvider");
  return ctx;
}
