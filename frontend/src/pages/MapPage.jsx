import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin, ScanSearch } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import JourneyMap from "@/components/JourneyMap";
import ManualStopForm from "@/components/ManualStopForm";
import StopsList from "@/components/StopsList";
import ConfirmStopsList from "@/components/ConfirmStopsList";
import TripBar from "@/components/TripBar";
import DatelessPhotoActions from "@/components/DatelessPhotoActions";
import { isDatelessPhoto } from "@/lib/datelessPhoto";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { sameContext } from "@/lib/currentContext";
import {
  focusedPhotoMapData,
  hasVisibleRoute,
  mapPointsForActiveTrip,
  photosForContext,
  proposalPointsForActiveTrip,
  routePointsForContext,
  stopsForContext,
} from "@/lib/activeTripMap";

export default function MapPage() {
  const { state, dispatch, aggregation, activeTrip, currentContext, currentContextPhotos } = useJourney();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const focusPhotoId = searchParams.get("photo");
  const focused = useMemo(
    () => focusedPhotoMapData({ photos: state.photos, stops: state.stops, aggregation, activeTrip, currentContext, photoId: focusPhotoId }),
    [state.photos, state.stops, aggregation, activeTrip, currentContext, focusPhotoId]
  );
  const [pendingLatLng, setPendingLatLng] = useState(null);
  const [editingStop, setEditingStop] = useState(null);
  const [showRoute, setShowRoute] = useState(true);
  const [fitRequest, setFitRequest] = useState(0);

  // A focused photo opens its real context, declared by the header,
  // instead of borrowing the previous trip's pins.
  useEffect(() => {
    if (focused?.context && !sameContext(currentContext, focused.context)) {
      dispatch({ type: "SET_CURRENT_CONTEXT", context: focused.context });
    }
  }, [dispatch, focused?.context, currentContext]);

  useEffect(() => {
    setPendingLatLng(null);
    setEditingStop(null);
  }, [currentContext?.kind, currentContext?.key]);

  const formOpen = Boolean(pendingLatLng) || Boolean(editingStop);
  const contextStops = useMemo(
    () => stopsForContext(state.stops, state.photos, currentContext, aggregation),
    [state.stops, state.photos, currentContext, aggregation]
  );
  const routePoints = useMemo(
    () => routePointsForContext(currentContext, aggregation, contextStops),
    [currentContext, aggregation, contextStops]
  );
  const routeVisible = currentContext?.kind === "trip" && hasVisibleRoute(routePoints);
  const contextPoints = useMemo(
    () => mapPointsForActiveTrip({ photos: currentContextPhotos || [], stops: contextStops, routePoints }),
    [currentContextPhotos, contextStops, routePoints]
  );
  const firstPlaceToConfirm = (currentContextPhotos || []).find(
    (photo) => photo.placeProposal || (photo.gps && !(photo.linkedStopIds || []).length)
  );
  const proposalCount = proposalPointsForActiveTrip(currentContextPhotos || []).length;

  const handleMapClick = (latlng) => {
    setEditingStop(null);
    setPendingLatLng(latlng);
  };
  const handleEdit = (stop) => {
    setPendingLatLng(null);
    setEditingStop(stop);
  };
  const closeForm = () => {
    setPendingLatLng(null);
    setEditingStop(null);
  };

  if (state.photos.length === 0 && state.stops.length === 0) {
    return (
      <div className="empty-state-page max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 pb-6 lg:pb-10" data-testid="map-page">
        <EmptyState icon={MapPin} title={t("map.empty_title")} description={t("map.empty_body")} actionLabel={t("trips.add_photos")} actionTo="/add" testId="map-empty" />
      </div>
    );
  }

  const pageTitle = currentContext?.kind === "trip"
    ? t("context.trip_map")
    : currentContext?.kind === "inbox"
      ? t("context.inbox_photos")
      : t("context.home_photos_title");
  const showMap = !focused || Boolean(focused.point) || contextPoints.length > 0;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-6 lg:pb-10" data-testid="map-page">
      <TripBar />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-medium tracking-tight text-vintago-ink sm:text-3xl" style={{ fontFamily: "Outfit, sans-serif" }}>
          {pageTitle}
        </h1>
        {firstPlaceToConfirm || proposalCount > 0 ? (
          <Link to={`/photos?photo=${encodeURIComponent(firstPlaceToConfirm.id)}`} className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white hover:bg-vintago-terracotta-light">
            <ScanSearch size={18} aria-hidden="true" /> {t("context.confirm_places")}
          </Link>
        ) : (
          <button type="button" onClick={() => setFitRequest((value) => value + 1)} className="inline-flex min-h-[52px] items-center rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white hover:bg-vintago-terracotta-light">
            {focusPhotoId ? t("map.fit_photo") : currentContext?.kind === "trip" ? t("trips.fit_trip") : t("context.fit_context")}
          </button>
        )}
      </div>

      {currentContext?.kind !== "trip" && (
        <div className="mb-5 rounded-3xl border border-amber-300 bg-amber-50 p-5" role="status">
          <p className="font-medium text-amber-950">
            {currentContext?.kind === "inbox" ? t("context.map_special_inbox") : t("context.map_special_home")}
          </p>
          <Link to="/photos" className="mt-3 inline-flex min-h-[48px] items-center rounded-full bg-vintago-moss px-5 py-3 font-medium text-white">
            {currentContext?.kind === "inbox" ? t("context.sort_in_photos") : t("context.see_photos")}
          </Link>
        </div>
      )}

      {focused && !focused.photo && (
        <div className="mb-5 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-5" role="status">
          <h2 className="text-xl font-semibold text-vintago-ink">{t("map.focused_missing_title")}</h2>
          <p className="mt-1 text-sm text-vintago-ink-soft">{t("map.focused_missing_body")}</p>
          <Link to="/photos" className="mt-4 inline-flex min-h-[48px] items-center rounded-full bg-vintago-moss px-5 py-3 font-medium text-white">{t("map.back_to_photos")}</Link>
        </div>
      )}
      {focused?.photo && !focused.point && (
        <div className="mb-5 rounded-3xl border border-amber-300 bg-amber-50 p-5" role="status">
          <h2 className="text-xl font-semibold text-vintago-ink">{t("map.focused_no_position_title")}</h2>
          <p className="mt-1 text-sm text-vintago-ink-soft">{t("map.focused_no_position_body")}</p>
          <Link to={`/photos?photo=${encodeURIComponent(focused.photo.id)}`} className="mt-4 inline-flex min-h-[48px] items-center rounded-full bg-vintago-moss px-5 py-3 font-medium text-white">{t("map.back_to_photos")}</Link>
          {isDatelessPhoto(focused.photo) && <DatelessPhotoActions photo={focused.photo} primary />}
        </div>
      )}
      {focused?.photo && focused.point && focused.bucket !== "trip" && (
        <div className="mb-5 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-5" data-testid="focused-photo-banner">
          <h2 className="text-xl font-semibold text-vintago-ink">{t("map.focused_inbox_title")}</h2>
          <p className="mt-1 text-sm text-vintago-ink-soft">
            {focused.bucket === "home" ? t("map.focused_home_body") : t("map.focused_inbox_body")}
          </p>
          {isDatelessPhoto(focused.photo) && <DatelessPhotoActions photo={focused.photo} primary />}
        </div>
      )}

      {showMap ? (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2" aria-label={t("map.legend_confirmed")}>
              <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-vintago-border/60 bg-vintago-surface px-3 py-1.5 text-xs font-medium leading-tight">
                <span className="vintago-marker-pin confirmed shrink-0" style={{ width: 12, height: 12, borderWidth: 2 }} />
                <span className="min-w-0">{t("map.legend_confirmed")}</span>
              </span>
              <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-vintago-border/60 bg-vintago-surface px-3 py-1.5 text-xs font-medium leading-tight">
                <span className="vintago-marker-pin proposal shrink-0" style={{ width: 14, height: 14, borderWidth: 2, fontSize: 14 }} />
                <span className="min-w-0">{t("map.legend_unconfirmed")}</span>
              </span>
              <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-vintago-border/60 bg-vintago-surface px-3 py-1.5 text-xs font-medium leading-tight">
                <span className="vintago-marker-pin stop shrink-0" style={{ width: 12, height: 12, borderWidth: 2 }} />
                <span className="min-w-0">{t("map.legend_stop")}</span>
              </span>
            </div>
            <JourneyMap onMapClick={handleMapClick} drawRoute={showRoute && currentContext?.kind === "trip"} heightClassName="map-page-frame" fitRequest={fitRequest} focusPhotoId={focusPhotoId} />
            <div className="mt-3 flex flex-col gap-3" data-testid="map-route-controls">
              {routeVisible && <p className="w-full text-sm leading-relaxed text-vintago-ink-soft">{t("trips.route_legend")}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setFitRequest((value) => value + 1)} className="min-h-[44px] flex-1 rounded-full border border-vintago-border px-4 py-2 text-sm font-medium sm:flex-none">{focusPhotoId ? t("map.fit_photo") : currentContext?.kind === "trip" ? t("trips.fit_trip") : t("context.fit_context")}</button>
                {routeVisible && (
                  <button type="button" onClick={() => setShowRoute((value) => !value)} className="min-h-[44px] flex-1 rounded-full border border-vintago-border px-4 py-2 text-sm font-medium sm:flex-none">{showRoute ? t("trips.route_hide") : t("trips.route_show")}</button>
                )}
              </div>
            </div>
            <ConfirmStopsList />
          </div>

          <aside className="min-w-0" data-testid="stops-panel">
            {formOpen ? (
              <ManualStopForm pendingLatLng={pendingLatLng} editingStop={editingStop} onClose={closeForm} />
            ) : (
              <div className="space-y-4">
                <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-5">
                  <div className="text-xs uppercase tracking-[0.18em] text-vintago-terracotta font-semibold">{t("map.tip_label")}</div>
                  <p className="text-sm text-vintago-ink-soft mt-2 leading-relaxed">{t("map.tip_body")}</p>
                </div>
                <StopsList onEdit={handleEdit} />
              </div>
            )}
          </aside>
        </div>
      ) : (
        <EmptyState icon={MapPin} title={t("map.focused_no_position_title")} description={t("map.focused_no_position_body")} actionLabel={t("map.back_to_photos")} actionTo="/photos" testId="map-no-position" />
      )}
    </div>
  );
}
