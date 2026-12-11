import { createContext, useContext, useEffect, useReducer, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import { loadJourney, saveJourney, clearJourney } from "@/lib/storage";
import { useI18n } from "@/i18n/I18nContext";

const STORAGE_KEY = "vintago_journey_v1";

const initialState = {
  photos: [],
  stops: [],
  createdAt: null,
  updatedAt: null,
  hydrated: false,
  isProcessing: false,
  processingProgress: { current: 0, total: 0 },
  error: null,
};

function reducer(state, action) {
  switch (action.type) {
    case "HYDRATE": {
      const payload = action.payload || {};
      return {
        ...state,
        photos: payload.photos || [],
        stops: payload.stops || [],
        createdAt: payload.createdAt || null,
        updatedAt: payload.updatedAt || null,
        hydrated: true,
      };
    }
    case "PROCESSING_START":
      return {
        ...state,
        isProcessing: true,
        processingProgress: { current: 0, total: action.total },
        error: null,
      };
    case "PROCESSING_PROGRESS":
      return {
        ...state,
        processingProgress: { current: action.current, total: state.processingProgress.total },
      };
    case "PROCESSING_END":
      return {
        ...state,
        isProcessing: false,
        processingProgress: { current: 0, total: 0 },
      };
    case "ADD_PHOTOS": {
      const now = new Date().toISOString();
      const allPhotos = [...state.photos, ...action.photos];
      return {
        ...state,
        photos: allPhotos,
        createdAt: state.createdAt || now,
        updatedAt: now,
      };
    }
    case "REMOVE_PHOTO": {
      const photos = state.photos.filter((p) => p.id !== action.id);
      const stops = state.stops.map((s) => ({
        ...s,
        photoIds: (s.photoIds || []).filter((pid) => pid !== action.id),
      }));
      return { ...state, photos, stops, updatedAt: new Date().toISOString() };
    }
    case "ADD_STOP": {
      const stop = action.stop;
      const photos = state.photos.map((p) =>
        (stop.photoIds || []).includes(p.id)
          ? {
              ...p,
              status: "confirmed",
              linkedStopIds: Array.from(new Set([...(p.linkedStopIds || []), stop.id])),
            }
          : p
      );
      return {
        ...state,
        stops: [...state.stops, stop],
        photos,
        updatedAt: new Date().toISOString(),
      };
    }
    case "UPDATE_STOP": {
      const updated = action.stop;
      const stops = state.stops.map((s) => (s.id === updated.id ? updated : s));
      const photos = state.photos.map((p) => {
        const wasLinked = (p.linkedStopIds || []).includes(updated.id);
        const isLinked = (updated.photoIds || []).includes(p.id);
        if (wasLinked && !isLinked) {
          const linked = (p.linkedStopIds || []).filter((id) => id !== updated.id);
          return {
            ...p,
            linkedStopIds: linked,
            status: linked.length > 0 ? "confirmed" : p.gps ? "needs_confirmation" : "unknown_location",
          };
        }
        if (!wasLinked && isLinked) {
          return {
            ...p,
            linkedStopIds: [...(p.linkedStopIds || []), updated.id],
            status: "confirmed",
          };
        }
        return p;
      });
      return { ...state, stops, photos, updatedAt: new Date().toISOString() };
    }
    case "DELETE_STOP": {
      const stops = state.stops.filter((s) => s.id !== action.id);
      const photos = state.photos.map((p) => {
        if (!(p.linkedStopIds || []).includes(action.id)) return p;
        const linked = (p.linkedStopIds || []).filter((id) => id !== action.id);
        return {
          ...p,
          linkedStopIds: linked,
          status: linked.length > 0 ? "confirmed" : p.gps ? "needs_confirmation" : "unknown_location",
        };
      });
      return { ...state, stops, photos, updatedAt: new Date().toISOString() };
    }
    case "CLEAR_ALL":
      return { ...initialState, hydrated: true };
    case "SET_ERROR":
      return { ...state, error: action.error };
    default:
      return state;
  }
}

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
