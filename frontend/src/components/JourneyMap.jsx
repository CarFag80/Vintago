import { useEffect, useMemo, useRef } from "react";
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
import { MapPin, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatShortDate, uid } from "@/lib/format";
import { stopFromPhoto } from "@/lib/journeyReducer";
import { toast } from "sonner";
import PhotoPreview from "@/components/PhotoPreview";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  focusedPhotoMapData,
  mapFitSignature,
  mapPointsForActiveTrip,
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
  const renderPhotoDelete = (photo, placeName = null) => {
    if (!photo) return null;
    return (
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <button
            type="button"
            data-testid={`popup-delete-photo-${photo.id}`}
            className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-red-300 bg-white px-4 py-2.5 text-sm font-medium text-red-700"
          >
            <Trash2 size={16} aria-hidden="true" /> {t("photos_admin.delete_one")}
          </button>
        </AlertDialogTrigger>
        <AlertDialogContent className="z-[1000] w-[calc(100vw-2rem)] max-w-md min-w-0 overflow-hidden [grid-template-columns:minmax(0,1fr)] bg-vintago-sand border border-vintago-border rounded-3xl">
          <AlertDialogHeader className="min-w-0">
            <AlertDialogTitle className="text-vintago-ink break-words">
              {t("photos_admin.delete_one_title", placeName || photo.placeName || formatShortDate(photo.dateTaken, locale))}
            </AlertDialogTitle>
            <AlertDialogDescription className="min-w-0 text-vintago-ink-soft leading-relaxed">
              <span className="block">{t("photos_admin.delete_one_body")}</span>
              <span className="mt-2 block max-w-full truncate text-xs" title={photo.fileName}>{photo.fileName}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px] rounded-full border-vintago-border bg-transparent text-vintago-ink-soft">
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              data-testid={`popup-delete-photo-confirm-${photo.id}`}
              className="min-h-[44px] rounded-full bg-red-600 hover:bg-red-700 text-white"
              onClick={() => dispatch({ type: "REMOVE_PHOTO", id: photo.id })}
            >
              {t("photos_admin.confirm_delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  };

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

  const allPoints = useMemo(
    () => mapPointsForActiveTrip({ photos: tripPhotos, stops, routePoints }),
    [tripPhotos, stops, routePoints]
  );
  const fitSignature = mapFitSignature(focused ? `photo:${focusPhotoId}` : currentContext?.kind === "trip" ? currentContext.key : currentContext?.kind, focused?.point ? [focused.point] : allPoints, fitRequest);

  const initialCenter = allPoints.length > 0 ? [allPoints[0].lat, allPoints[0].lng] : [20, 0];
  const initialZoom = allPoints.length > 0 ? 4 : 2;

  return (
    <div
      className={`relative w-full rounded-3xl overflow-hidden border border-vintago-border/60 shadow-sm ${heightClassName}`}
      style={height ? { height } : undefined}
      data-testid="map-container"
    >
      <MapContainer
        center={initialCenter}
        zoom={initialZoom}
        scrollWheelZoom
        className="w-full h-full"
        whenCreated={(m) => (mapRef.current = m)}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitToBounds points={focused?.point ? [focused.point] : allPoints} signature={fitSignature} />
        {onMapClick && <MapClickHandler onClick={onMapClick} />}

        {photosWithGps.filter((p) => !(drawRoute && routePoints.length >= 2 && routePoints.some((point) => point.photoId === p.id))).map((p) => (
          <Marker
            key={p.id}
            position={[p.gps.lat, p.gps.lng]}
            icon={p.status === "confirmed" ? ICONS.confirmed : ICONS.unconfirmed}
            ref={(marker) => { if (marker && focusPhotoId === p.id) setTimeout(() => marker.openPopup(), 700); }}
          >
            <Popup autoPanPadding={[16, 96]} maxWidth={280}>
              <div className="w-[min(220px,calc(100vw-4rem))] p-3">
                <div className="aspect-video w-full overflow-hidden rounded-xl mb-3 bg-vintago-surface-container">
                  <PhotoPreview photo={p} />
                </div>
                <div className="break-words text-base font-medium text-vintago-ink">
                  {p.placeName || formatShortDate(p.dateTaken, locale)}
                </div>
                {p.placeName && (
                  <div className="text-xs text-vintago-ink-soft mt-1">
                    {formatShortDate(p.dateTaken, locale)}
                  </div>
                )}
                <div className="truncate text-xs text-vintago-ink-soft" title={p.fileName}>
                  {p.fileName}
                </div>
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
                    onClick={() => {
                      dispatch({
                        type: "ADD_STOP",
                        stop: stopFromPhoto(
                          p,
                          t("confirm_stop.default_name", formatShortDate(p.dateTaken, locale)),
                          uid
                        ),
                      });
                      toast.success(t("confirm_stop.toast"));
                    }}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-full bg-vintago-moss px-4 py-2.5 text-sm font-medium text-white"
                  >
                    {t("confirm_stop.popup_button")}
                  </button>
                )}
                {renderPhotoDelete(p)}
              </div>
            </Popup>
          </Marker>
        ))}

        {stops.filter((s) => !(drawRoute && routePoints.length >= 2 && routePoints.some((point) => point.stopId === s.id))).map((s) => {
          const linkedPhotos = state.photos.filter((photo) =>
            (s.photoIds || []).includes(photo.id) || (photo.linkedStopIds || []).includes(s.id)
          );
          return (
          <Marker
            key={s.id}
            position={[s.lat, s.lng]}
            icon={ICONS.stop}
            ref={(marker) => { if (marker && focused?.photo && (s.photoIds || []).includes(focused.photo.id)) setTimeout(() => marker.openPopup(), 700); }}
          >
            <Popup autoPanPadding={[16, 96]} maxWidth={280}>
              <div className="w-[min(240px,calc(100vw-4rem))] p-3">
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
                {linkedPhotos.slice(0, 5).map((photo) => (
                  <div key={photo.id} className="mt-3 border-t border-vintago-border/60 pt-3">
                    <div className="text-sm font-medium text-vintago-ink">
                      {formatShortDate(photo.dateTaken, locale)}
                    </div>
                    <div className="truncate text-xs text-vintago-ink-soft" title={photo.fileName}>
                      {photo.fileName}
                    </div>
                    {renderPhotoDelete(photo, s.name)}
                  </div>
                ))}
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
        {drawRoute && routePoints.length >= 2 && routePoints.map((point, index) => (
          <Marker key={`${point.photoId || point.stopId || index}-${index}`} position={[point.lat, point.lng]} icon={L.divIcon({ className: "vintago-route-marker", html: `<div style="width:26px;height:26px;border-radius:999px;background:#B95C3E;color:white;display:flex;align-items:center;justify-content:center;font-weight:700;border:2px solid white;box-shadow:0 1px 6px rgba(0,0,0,.35)">${index + 1}</div>`, iconSize: [26,26], iconAnchor: [13,13] })}>
            <Popup autoPanPadding={[16, 96]} maxWidth={280}>
              <div className="w-[min(240px,calc(100vw-4rem))] p-3">
                <div className="break-words text-base font-medium text-vintago-ink">{point.name || `${index + 1}`}</div>
                {state.photos
                  .filter((photo) => photo.id === point.photoId || (point.stopId && ((photo.linkedStopIds || []).includes(point.stopId))))
                  .slice(0, 5)
                  .map((photo) => (
                    <div key={photo.id} className="mt-3 border-t border-vintago-border/60 pt-3">
                      <div className="text-sm font-medium text-vintago-ink">{formatShortDate(photo.dateTaken, locale)}</div>
                      <div className="truncate text-xs text-vintago-ink-soft" title={photo.fileName}>{photo.fileName}</div>
                      {renderPhotoDelete(photo, point.name)}
                    </div>
                  ))}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
