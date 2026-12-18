import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin } from "lucide-react";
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
import {
  focusedPhotoMapData,
  hasVisibleRoute,
  routePointsForActiveTrip,
  stopsForActiveTrip,
} from "@/lib/activeTripMap";

export default function MapPage() {
  const { state, aggregation, activeTrip } = useJourney();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const focusPhotoId = searchParams.get("photo");
  const focused = useMemo(
    () => focusedPhotoMapData({ photos: state.photos, stops: state.stops, aggregation, activeTrip, photoId: focusPhotoId }),
    [state.photos, state.stops, aggregation, activeTrip, focusPhotoId]
  );
  const [pendingLatLng, setPendingLatLng] = useState(null);
  const [editingStop, setEditingStop] = useState(null);
  const [showRoute, setShowRoute] = useState(true);
  const [fitRequest, setFitRequest] = useState(0);

  // Switching the viewed trip clears any selection from the previous
  // trip so the side panel can never show another trip's stop.
  useEffect(() => {
    setPendingLatLng(null);
    setEditingStop(null);
  }, [activeTrip?.key]);

  const formOpen = Boolean(pendingLatLng) || Boolean(editingStop);

  // The route legend and show/hide control only apply when the viewed
  // trip really has a line: at least two different places.
  const routeVisible = !focused || focused.isActiveTrip
    ? hasVisibleRoute(
        routePointsForActiveTrip(
          activeTrip,
          stopsForActiveTrip(state.stops, state.photos, activeTrip)
        )
      )
    : false;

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

  if (!focused && !activeTrip && state.photos.length > 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-28 lg:pb-12">
        <EmptyState icon={MapPin} title={t("trips.no_trip_title")} description={t("trips.no_trip_body")} actionLabel={t("trips.check_photos")} actionTo="/photos" testId="no-trip-empty" />
      </div>
    );
  }
  if (!focused && state.photos.length === 0 && state.stops.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12" data-testid="map-page">
        <EmptyState
          icon={MapPin}
          title={t("map.empty_title")}
          description={t("map.empty_body")}
          actionLabel={t("map.empty_cta")}
          actionTo="/"
          testId="map-empty"
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-28 lg:pb-12" data-testid="map-page">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <div className="text-xs uppercase tracking-[0.22em] text-vintago-terracotta font-semibold">
            {t("map.eyebrow")}
          </div>
          <h1
            className="text-3xl sm:text-4xl font-medium tracking-tight text-vintago-ink mt-2"
            style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.03em" }}
          >
            {t("map.title")}
          </h1>
          <p className="text-vintago-ink-soft mt-2 max-w-xl leading-relaxed text-sm sm:text-base">
            {t("map.subtitle")}
          </p>
        </div>
      </div>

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
          <Link to="/photos" className="mt-4 inline-flex min-h-[48px] items-center rounded-full bg-vintago-moss px-5 py-3 font-medium text-white">{t("map.back_to_photos")}</Link>
        </div>
      )}
      {focused?.photo && focused.point && !focused.isActiveTrip && (
        <div className="mb-5 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-5" data-testid="focused-photo-banner">
          <h2 className="text-xl font-semibold text-vintago-ink">{t("map.focused_inbox_title")}</h2>
          <p className="mt-1 text-sm text-vintago-ink-soft">
            {focused.bucket === "home" ? t("map.focused_home_body") : focused.bucket === "trip" ? t("map.focused_other_trip_body") : t("map.focused_inbox_body")}
          </p>
          {isDatelessPhoto(focused.photo) && <DatelessPhotoActions photo={focused.photo} primary />}
        </div>
      )}

      {(!focused || focused.point) && <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          {(!focused || focused.isActiveTrip) && <TripBar />}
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
          <JourneyMap onMapClick={focused && !focused.isActiveTrip ? null : handleMapClick} drawRoute={showRoute} height="clamp(22rem, 62vh, 42rem)" fitRequest={fitRequest} focusPhotoId={focusPhotoId} />
          <div className="mt-3 flex flex-col gap-3" data-testid="map-route-controls">
            {routeVisible && (
              <p className="w-full text-sm leading-relaxed text-vintago-ink-soft">{t("trips.route_legend")}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setFitRequest((v) => v + 1)} className="min-h-[44px] flex-1 rounded-full border border-vintago-border px-4 py-2 text-sm font-medium sm:flex-none">{focused && !focused.isActiveTrip ? t("map.fit_photo") : t("trips.fit_trip")}</button>
              {routeVisible && (
                <button type="button" onClick={() => setShowRoute((v) => !v)} className="min-h-[44px] flex-1 rounded-full border border-vintago-border px-4 py-2 text-sm font-medium sm:flex-none">{showRoute ? t("trips.route_hide") : t("trips.route_show")}</button>
              )}
            </div>
          </div>
          {(!focused || focused.isActiveTrip) && <ConfirmStopsList />}
        </div>

        <aside
          className="min-w-0"
          data-testid="stops-panel"
        >
          {focused && !focused.isActiveTrip ? (
            <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-5">
              <p className="break-words font-medium text-vintago-ink">{focused.point?.name || focused.photo?.fileName}</p>
              <Link to="/photos" className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-full border border-vintago-border px-5 py-3 font-medium text-vintago-ink">{t("map.back_to_photos")}</Link>
            </div>
          ) : formOpen ? (
            <ManualStopForm
              pendingLatLng={pendingLatLng}
              editingStop={editingStop}
              onClose={closeForm}
            />
          ) : (
            <div className="space-y-4">
              <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-5">
                <div className="text-xs uppercase tracking-[0.18em] text-vintago-terracotta font-semibold">
                  {t("map.tip_label")}
                </div>
                <p className="text-sm text-vintago-ink-soft mt-2 leading-relaxed">
                  {t("map.tip_body")}
                </p>
              </div>
              <StopsList onEdit={handleEdit} />
            </div>
          )}
        </aside>
      </div>}
    </div>
  );
}
