import { createContext, useContext, useEffect, useReducer, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import { loadJourney, saveJourney, clearJourney } from "@/lib/storage";
import { useI18n } from "@/i18n/I18nContext";
import { initialJourneyState as initialState, isGenericExifStop, journeyReducer as reducer } from "@/lib/journeyReducer";
import { aggregateJourney } from "@/lib/aggregation";
import { contextPhotos, normalizeStoredContext, resolveCurrentContext, sameContext } from "@/lib/currentContext";
import { formatTripTitle } from "@/lib/tripPresentation";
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
      currentContext: state.currentContext,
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
    const genericExifStopIds = new Set(state.stops
      .filter((stop) => {
        const linkedPhoto = state.photos.find((photo) =>
          (photo.linkedStopIds || []).includes(stop.id) || (stop.photoIds || []).includes(photo.id)
        );
        return isGenericExifStop(stop, linkedPhoto);
      })
      .map((stop) => stop.id));
    const pending = state.photos.filter((p) => {
      if (!p.gps || p.placeNameVersion === 7 || namingRef.current.has(p.id)) return false;
      const linked = p.linkedStopIds || [];
      // Reprocess photos already present: unconfirmed GPS photos and
      // generic automatic EXIF stops (placeholder or city-only) get
      // the precise-place rule. Manual and named specific confirmed
      // places are never renamed by reverse geocoding.
      return linked.length === 0 || linked.every((id) => genericExifStopIds.has(id));
    });
    if (!pending.length) return;
    let cancelled = false;
    (async () => {
      for (const photo of pending.slice(0, 12)) {
        namingRef.current.add(photo.id);
        try {
          const fetchLabel = async (zoom) => {
            const response = await fetch(buildReverseGeocodeUrl(photo.gps, { language: locale, zoom }));
            if (!response.ok) throw new Error(String(response.status));
            return placeLabelFromNominatim(await response.json(), { coordinates: photo.gps });
          };
          // Zoom 18 + POI layer: building/POI detail, not just major
          // streets/city. Distance to the returned object is checked
          // in placeNaming before a precise name can win.
          let result = await fetchLabel(18);
          if (!result.municipality) {
            const wider = await fetchLabel(10);
            result = { ...result, municipality: wider.municipality || wider.label || null,
              label: result.preciseName && wider.municipality && result.preciseKind !== "municipality"
                ? `${result.preciseName}, ${result.locality || wider.municipality}`
                : result.label || wider.label };
          }
          if (!cancelled && result.label) {
            dispatch({ type: "UPDATE_PHOTO_PLACE", id: photo.id, place: {
              placeName: result.label,
              placePreciseName: result.preciseName || null,
              placeLocality: result.locality || null,
              placeMunicipality: result.municipality || null,
              placeKind: result.preciseKind || result.kind || null,
              placeConfidence: result.confidence || null,
              placeDistanceMeters: result.distanceMeters ?? null,
              placeNameVersion: 7,
            }});
          }
        } catch {
          namingRef.current.delete(photo.id);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [state.hydrated, state.photos, state.stops, locale]);

  const aggregation = useMemo(() => aggregateJourney({
    photos: state.photos, stops: state.stops, home: state.home,
    corrections: state.corrections, titles: state.titles,
  }), [state.photos, state.stops, state.home, state.corrections, state.titles]);

  const storedContext = useMemo(
    () => normalizeStoredContext(state.currentContext, state.activeTripKey, aggregation),
    [state.currentContext, state.activeTripKey, aggregation]
  );
  const resolvedContext = useMemo(
    () => resolveCurrentContext(storedContext, aggregation),
    [storedContext, aggregation]
  );
  const currentContext = resolvedContext.context;
  const activeTrip = resolvedContext.trip;
  const currentContextPhotos = useMemo(
    () => contextPhotos(currentContext, aggregation),
    [currentContext, aggregation]
  );

  // Persist the resolved context. If the stored one disappeared
  // (merge/split/delete/home change) the switch is announced, never
  // silent; ordinary key changes following the same photos are not.
  const announcedContextRef = useRef(null);
  useEffect(() => {
    if (!state.hydrated) return;
    if (!sameContext(storedContext, currentContext)) {
      dispatch({ type: "SET_CURRENT_CONTEXT", context: currentContext });
      const identity = currentContext
        ? currentContext.kind === "trip" ? currentContext.key : currentContext.kind
        : "none";
      const samePhotos = storedContext?.kind === "trip" && currentContext?.kind === "trip" &&
        (storedContext.photoIds || []).length === (currentContext.photoIds || []).length &&
        (storedContext.photoIds || []).every((id) => (currentContext.photoIds || []).includes(id));
      if (resolvedContext.changed && storedContext && !samePhotos && announcedContextRef.current !== identity) {
        announcedContextRef.current = identity;
        const label = currentContext?.kind === "trip"
          ? formatTripTitle(activeTrip, t)
          : currentContext?.kind === "inbox"
            ? t("trips.inbox")
            : currentContext?.kind === "home"
              ? t("trips.home_photos")
              : null;
        const storedPhotoIds = storedContext?.kind === "trip" ? storedContext.photoIds || [] : [];
        const survivingIds = new Set([
          ...aggregation.trips.flatMap((trip) => trip.photoIds || []),
          ...(aggregation.inbox.photoIds || []),
          ...(aggregation.home.photoIds || []),
        ]);
        const tripRemoved = storedContext?.kind === "trip" && storedPhotoIds.length > 0 &&
          storedPhotoIds.every((id) => !survivingIds.has(id));
        if (tripRemoved) {
          const removed = t("context.trip_removed_announce", storedContext.title || "");
          toast.info(label ? `${removed} ${t("context.changed_announce", label)}` : removed);
        } else if (label) toast.info(t("context.changed_announce", label));
      }
    }
  }, [state.hydrated, storedContext, currentContext, resolvedContext.changed, activeTrip, aggregation, t]);

  const clearAll = useCallback(() => {
    clearJourney(STORAGE_KEY);
    dispatch({ type: "CLEAR_ALL" });
  }, []);

  const value = useMemo(() => ({
    state, dispatch, clearAll, aggregation, activeTrip,
    currentContext, currentContextPhotos,
  }), [state, clearAll, aggregation, activeTrip, currentContext, currentContextPhotos]);
  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useJourney() {
  const ctx = useContext(JourneyContext);
  if (!ctx) throw new Error("useJourney must be used inside JourneyProvider");
  return ctx;
}
