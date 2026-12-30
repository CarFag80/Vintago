import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMapEvents,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import { MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatShortDate, formatTime, uid } from "@/lib/format";
import { stopFromPhoto } from "@/lib/journeyReducer";
import { toast } from "sonner";
import PhotoPreview from "@/components/PhotoPreview";
import MapGestureOverlay, { MapInteractionController } from "@/components/MapGestureOverlay";
import {
  focusedPhotoMapData,
  mapFitSignature,
  mapPointsForActiveTrip,
  orderedNumberedStops,
  photosForContext,
  routePointsForContext,
  stopsForContext,
} from "@/lib/activeTripMap";

function buildIcon(kind) {
  return L.divIcon({
    className: "vintago-marker",
    html: `<div class="vintago-marker-touch"><div class="vintago-marker-pin ${kind}"></div></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 40],
    popupAnchor: [0, -38],
  });
}

const ICONS = {
  confirmed: buildIcon("confirmed"),
  unconfirmed: buildIcon("unconfirmed"),
  stop: buildIcon("stop"),
};

function MapClickHandler({ onClick }) {
  useMapEvents({
    click(e) {
      onClick && onClick(e.latlng);
    },
  });
  return null;
}

function FitToBounds({ points, signature }) {
  const map = useMap();
  const lastSignatureRef = useRef(null);
  useEffect(() => {
    if (!points || points.length === 0) return;
    // Frame on open / trip change / relevant data / explicit request
    // only: ordinary re-renders must not reset the user's zoom.
    if (lastSignatureRef.current === signature) return;
    lastSignatureRef.current = signature;
    const size = map.getSize();
    const padding = Math.max(36, Math.min(72, Math.round(Math.min(size.x, size.y) * 0.12)));
    if (points.length === 1) {
      map.flyTo([points[0].lat, points[0].lng], 14, { duration: 0.6 });
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.flyToBounds(bounds, { padding: [padding, padding], duration: 0.6, maxZoom: 14 });
  }, [points, signature, map]);
  return null;
}

export default function JourneyMap({ onMapClick, drawRoute = false, selectedStopId = null, height = null, heightClassName = "", fitRequest = 0, focusPhotoId = null }) {
  const { state, dispatch, aggregation, activeTrip, currentContext } = useJourney();
  const { t, locale } = useI18n();
  const mapRef = useRef(null);
  const [mapActive, setMapActive] = useState(false);
  // Only the open context: switching it must move pins, route and
  // framing there, never mix in another trip or section.
  const focused = useMemo(
    () => focusedPhotoMapData({ photos: state.photos, stops: state.stops, aggregation, activeTrip, currentContext, photoId: focusPhotoId }),
    [state.photos, state.stops, aggregation, activeTrip, currentContext, focusPhotoId]
  );
  const tripPhotos = useMemo(
    () => focused ? focused.photos : photosForContext(state.photos, currentContext, aggregation),
    [focused, state.photos, currentContext, aggregation]
  );
  const stops = useMemo(
    () => focused ? focused.stops : stopsForContext(state.stops, state.photos, currentContext, aggregation),
    [focused, state.stops, state.photos, currentContext, aggregation]
  );
  const linkedPhotoIds = useMemo(
    () => new Set(stops.flatMap((stop) => stop.photoIds || [])),
    [stops]
  );
  // One place, one pin: a photo already linked to a saved place is shown
  // by that place pin, not by a second photo pin at nearly the same spot.
  const photosWithGps = useMemo(
    () => tripPhotos.filter((p) => p.gps && !(p.linkedStopIds || []).length && !linkedPhotoIds.has(p.id)),
    [tripPhotos, linkedPhotoIds]
  );


  const routePoints = useMemo(() => {
    if (!drawRoute || (focused && !focused.isActiveTrip)) return [];
    return focused?.routePoints || routePointsForContext(currentContext, aggregation, stops);
  }, [focused, stops, drawRoute, currentContext, aggregation]);

  const numberedStops = useMemo(
    () => orderedNumberedStops(stops, tripPhotos, routePoints),
    [stops, tripPhotos, routePoints]
  );
  const allPoints = useMemo(
    () => mapPointsForActiveTrip({ photos: tripPhotos, stops, routePoints }),
    [tripPhotos, stops, routePoints]
  );
  const fitSignature = mapFitSignature(focused ? `photo:${focusPhotoId}` : currentContext?.kind === "trip" ? currentContext.key : currentContext?.kind, focused?.point ? [focused.point] : allPoints, fitRequest);

  const initialCenter = allPoints.length > 0 ? [allPoints[0].lat, allPoints[0].lng] : [20, 0];
  const initialZoom = allPoints.length > 0 ? 4 : 2;

  return (
    <div
      className={`relative z-0 isolate w-full rounded-3xl overflow-hidden border border-vintago-border/60 shadow-sm ${heightClassName}`}
      style={height ? { height } : undefined}
      data-testid="map-container"
    >
      <MapContainer
        center={initialCenter}
        zoom={initialZoom}
        dragging={false}
        touchZoom={false}
        doubleClickZoom={false}
        scrollWheelZoom={false}
        zoomControl
        keyboard={false}
        className="w-full h-full"
        whenCreated={(m) => (mapRef.current = m)}
      >
        <MapInteractionController active={mapActive} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitToBounds points={focused?.point ? [focused.point] : allPoints} signature={fitSignature} />
        {onMapClick && <MapClickHandler onClick={onMapClick} />}

        {photosWithGps.map((p) => (
          <Marker
            key={p.id}
            position={[p.gps.lat, p.gps.lng]}
            icon={p.status === "confirmed" ? ICONS.confirmed : ICONS.unconfirmed}
            ref={(marker) => { if (marker && focusPhotoId === p.id) setTimeout(() => marker.openPopup(), 700); }}
          >
            <Popup autoPan autoPanPaddingTopLeft={[16, 72]} autoPanPaddingBottomRight={[16, 24]} keepInView maxWidth={280} maxHeight={360}>
              <div className="max-h-[min(58dvh,340px)] w-[min(220px,calc(100vw-4rem))] overflow-y-auto overscroll-contain p-3 touch-pan-y" data-testid={`photo-popup-scroll-${p.id}`}>
                <div className="h-28 w-full overflow-hidden rounded-xl mb-3 bg-vintago-surface-container">
                  <PhotoPreview photo={p} />
                </div>
                <div className="break-words text-base font-medium text-vintago-ink">
                  {p.placeName || formatShortDate(p.dateTaken, locale)}
                </div>
                <div className="text-xs text-vintago-ink-soft">
                  {formatShortDate(p.dateTaken, locale)} · {formatTime(p.dateTaken, locale)}
                </div>
                <Link to={`/photos?photo=${encodeURIComponent(p.id)}`} className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-full border border-vintago-border bg-white px-4 py-2.5 text-sm font-medium text-vintago-ink">
                  {t("map.open_photo")}
                </Link>
                <div
                  className={`mt-2 inline-flex items-center gap-1 text-[11px] font-medium rounded-full px-2 py-0.5 ${
                    p.status === "confirmed"
                      ? "bg-vintago-moss/15 text-vintago-moss"
                      : "bg-vintago-surface-container text-vintago-ink-soft"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      p.status === "confirmed" ? "bg-vintago-moss" : "bg-[#8c8985]"
                    }`}
                  />
                  {p.status === "confirmed" ? t("timeline.status_confirmed") : t("timeline.status_needs_confirmation")}
                </div>
                {!(p.linkedStopIds || []).length && (
                  <button
                    type="button"
                    data-testid={`popup-confirm-stop-${p.id}`}
                    onClick={(event) => {
                      const scrollY = window.scrollY;
                      event.currentTarget.blur();
                      dispatch({
                        type: "ADD_STOP",
                        stop: stopFromPhoto(
                          p,
                          t("confirm_stop.default_name", formatShortDate(p.dateTaken, locale)),
                          uid
                        ),
                      });
                      toast.success(t("confirm_stop.toast"));
                      // Return gestures to the page and stay at the
                      // same scroll position: confirming must not
                      // throw the user back up or trap scrolling in
                      // the active map.
                      setMapActive(false);
                      requestAnimationFrame(() => window.scrollTo({ top: scrollY, behavior: "auto" }));
                    }}
                    className="sticky bottom-0 mt-3 flex min-h-[44px] w-full items-center justify-center rounded-full bg-vintago-moss px-4 py-2.5 text-sm font-medium text-white shadow-lg"
                  >
                    {t("confirm_stop.popup_button")}
                  </button>
                )}
              </div>
            </Popup>
          </Marker>
        ))}

        {numberedStops.filter((s) => s.lat != null && s.lng != null).map((s) => {
          const linkedPhotos = state.photos.filter((photo) =>
            (s.photoIds || []).includes(photo.id) || (photo.linkedStopIds || []).includes(s.id)
          );
          return (
          <Marker
            key={s.id}
            position={[s.lat, s.lng]}
            zIndexOffset={1000 + s.displayNumber}
            icon={L.divIcon({ className: "vintago-route-marker", html: `<div style="width:30px;height:30px;border-radius:999px;background:#B95C3E;color:white;display:flex;align-items:center;justify-content:center;font-weight:700;border:2px solid white;box-shadow:0 1px 6px rgba(0,0,0,.35)">${s.displayNumber}</div>`, iconSize: [30,30], iconAnchor: [15 - (s.pinOffset?.x || 0), 15 - (s.pinOffset?.y || 0)] })}
            ref={(marker) => { if (marker && focused?.photo && (s.photoIds || []).includes(focused.photo.id)) setTimeout(() => marker.openPopup(), 700); }}
          >
            <Popup autoPan autoPanPaddingTopLeft={[16, 72]} autoPanPaddingBottomRight={[16, 24]} keepInView maxWidth={320} maxHeight={420}>
              <div className="w-[min(280px,calc(100vw-4rem))] p-3">
                <div className="text-xs uppercase tracking-[0.18em] text-vintago-terracotta font-semibold mb-1">
                  {t("map.popup_stop")} · {s.source === "manual" ? t("map.popup_manual") : t("map.popup_exif")}
                </div>
                <div
                  className="text-base font-medium text-vintago-ink"
                  style={{ fontFamily: "Outfit, sans-serif" }}
                >
                  {s.name}
                </div>
                <div className="text-xs text-vintago-ink-soft mt-1">
                  {formatShortDate(s.date, locale)}
                </div>
                <div className="text-xs text-vintago-ink-soft mt-2 flex items-center gap-1">
                  <MapPin size={12} /> {t("map.popup_linked_photos", linkedPhotos.length)}
                </div>
                {linkedPhotos.length > 0 && (
                  <div className="mt-3 max-h-[min(46dvh,320px)] space-y-2 overflow-y-auto overscroll-contain pr-1 [-webkit-overflow-scrolling:touch]" data-testid={`stop-popup-photos-${s.id}`}>
                    {linkedPhotos.map((photo) => (
                      <Link key={photo.id} to={`/photos?photo=${encodeURIComponent(photo.id)}`} className="flex min-h-[64px] items-center gap-3 rounded-2xl bg-vintago-surface-container p-2 text-left" data-testid={`stop-popup-open-photo-${photo.id}`}>
                        <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-vintago-surface">
                          <PhotoPreview photo={photo} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-sm font-medium text-vintago-ink">{photo.placeName || s.name}</span>
                          <span className="block text-xs text-vintago-ink-soft">{formatShortDate(photo.dateTaken, locale)} · {formatTime(photo.dateTaken, locale)}</span>
                        </span>
                        <span className="shrink-0 text-xs font-medium text-vintago-terracotta">{t("map.open_photo")}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </Popup>
          </Marker>
          );
        })}

        {drawRoute && routePoints.length >= 2 && (
          <Polyline
            positions={routePoints.map((point)=>[point.lat,point.lng])}
            pathOptions={{
              color: "#B95C3E",
              weight: 4,
              opacity: 0.85,
              dashArray: "6 10",
              lineCap: "round",
            }}
          />
        )}
        {/* Numbered pins are the stops above, one per stop in list
            order. Route points only draw the line: numbering them
            separately created duplicate/incoherent numbers. */}
      </MapContainer>
      <MapGestureOverlay active={mapActive} onChange={setMapActive} t={t} testId="journey-map" />
    </div>
  );
}
