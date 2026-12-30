import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  useMapEvents,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import { MapPin, X } from "lucide-react";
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
  // Pin details live in a bottom-sheet panel BELOW the map, never in
  // a Leaflet popup: the popup covered "Apri foto", hid extra photos
  // and made confirming a stop a scroll hunt inside the map frame.
  const [selected, setSelected] = useState(null); // {type:"photo"|"stop", id}
  const panelRef = useRef(null);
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


  const selectedPhoto = selected?.type === "photo"
    ? state.photos.find((photo) => photo.id === selected.id) || null : null;
  const selectedStop = selected?.type === "stop"
    ? stops.find((stop) => stop.id === selected.id) || null : null;
  const selectedPhotos = selectedStop
    ? state.photos.filter((photo) => (selectedStop.photoIds || []).includes(photo.id) || (photo.linkedStopIds || []).includes(selectedStop.id))
    : selectedPhoto ? [selectedPhoto] : [];
  useEffect(() => {
    if (!focusPhotoId) return;
    const stop = stops.find((item) => (item.photoIds || []).includes(focusPhotoId));
    if (stop) setSelected({ type: "stop", id: stop.id });
    else if (state.photos.some((photo) => photo.id === focusPhotoId)) setSelected({ type: "photo", id: focusPhotoId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPhotoId]);
  useEffect(() => {
    if (selected) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selected]);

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
    <>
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
            eventHandlers={{ click: () => setSelected({ type: "photo", id: p.id }) }}
          />
        ))}

        {numberedStops.filter((s) => s.lat != null && s.lng != null).map((s) => (
          <Marker
            key={s.id}
            position={[s.lat, s.lng]}
            zIndexOffset={1000 + s.displayNumber}
            icon={L.divIcon({ className: "vintago-route-marker", html: `<div style="width:30px;height:30px;border-radius:999px;background:#B95C3E;color:white;display:flex;align-items:center;justify-content:center;font-weight:700;border:2px solid white;box-shadow:0 1px 6px rgba(0,0,0,.35)">${s.displayNumber}</div>`, iconSize: [30,30], iconAnchor: [15 - (s.pinOffset?.x || 0), 15 - (s.pinOffset?.y || 0)] })}
            eventHandlers={{ click: () => setSelected({ type: "stop", id: s.id }) }}
          />
        ))}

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
    {(selectedStop || selectedPhoto) && (
      <section
        ref={panelRef}
        data-testid="map-place-panel"
        className="relative z-0 mt-3 max-h-[72dvh] overflow-y-auto overscroll-contain rounded-t-3xl rounded-b-3xl border border-vintago-border/60 bg-white shadow-xl"
      >
        <div className="sticky top-0 z-10 flex items-start gap-3 bg-white/95 px-4 pb-2 pt-4 backdrop-blur">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-vintago-terracotta">
              {selectedStop ? `${t("map.popup_stop")} · ${selectedStop.source === "manual" ? t("map.popup_manual") : t("map.popup_exif")}` : t("map.popup_stop")}
            </div>
            <h3 className="break-words text-lg font-semibold text-vintago-ink" style={{ fontFamily: "Outfit, sans-serif" }}>
              {selectedStop ? selectedStop.name : selectedPhoto.placeName || formatShortDate(selectedPhoto.dateTaken, locale)}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-vintago-ink-soft">
              <span>{formatShortDate(selectedStop ? selectedStop.date : selectedPhoto.dateTaken, locale)}{selectedPhoto ? ` · ${formatTime(selectedPhoto.dateTaken, locale)}` : ""}</span>
              <span className="inline-flex items-center gap-1"><MapPin size={12} />{t("map.popup_linked_photos", selectedPhotos.length)}</span>
            </div>
          </div>
          <button type="button" aria-label={t("common.close")} data-testid="map-place-panel-close" onClick={() => setSelected(null)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-vintago-surface-container text-vintago-ink">
            <X size={20} />
          </button>
        </div>
        <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-4 pb-3 pt-1" data-testid="map-place-gallery">
          {selectedPhotos.map((photo) => (
            <article key={photo.id} className="w-44 shrink-0 snap-start overflow-hidden rounded-2xl bg-vintago-surface-container" data-testid={`stop-popup-open-photo-${photo.id}`}>
              <div className="h-28 w-full overflow-hidden bg-vintago-surface">
                <PhotoPreview photo={photo} />
              </div>
              <div className="p-2.5">
                <div className="break-words text-sm font-medium text-vintago-ink">{photo.placeName || selectedStop?.name || formatShortDate(photo.dateTaken, locale)}</div>
                <div className="text-xs text-vintago-ink-soft">{formatShortDate(photo.dateTaken, locale)} · {formatTime(photo.dateTaken, locale)}</div>
                <Link to={`/photos?photo=${encodeURIComponent(photo.id)}`} className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-full border border-vintago-border bg-white px-3 py-2 text-sm font-medium text-vintago-ink">
                  {t("map.open_photo")}
                </Link>
              </div>
            </article>
          ))}
        </div>
        <div className="sticky bottom-0 z-10 bg-white/95 px-4 pb-4 pt-2 backdrop-blur">
          {selectedPhoto && !(selectedPhoto.linkedStopIds || []).length ? (
            <button
              type="button"
              data-testid={`popup-confirm-stop-${selectedPhoto.id}`}
              onClick={(event) => {
                const scrollY = window.scrollY;
                event.currentTarget.blur();
                dispatch({ type: "ADD_STOP", stop: stopFromPhoto(selectedPhoto, t("confirm_stop.default_name", formatShortDate(selectedPhoto.dateTaken, locale)), uid) });
                toast.success(t("confirm_stop.toast"));
                setMapActive(false);
                requestAnimationFrame(() => window.scrollTo({ top: scrollY, behavior: "auto" }));
              }}
              className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-vintago-moss px-4 py-3 text-sm font-semibold text-white shadow-lg"
            >
              {t("confirm_stop.popup_button")}
            </button>
          ) : selectedStop && selectedStop.confirmed === false ? (
            <button
              type="button"
              data-testid={`panel-confirm-stop-${selectedStop.id}`}
              onClick={() => { dispatch({ type: "UPDATE_STOP", stop: { ...selectedStop, confirmed: true } }); toast.success(t("confirm_stop.toast")); setMapActive(false); }}
              className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-vintago-moss px-4 py-3 text-sm font-semibold text-white shadow-lg"
            >
              {t("confirm_stop.popup_button")}
            </button>
          ) : (
            <div className="flex min-h-[44px] items-center justify-center rounded-full bg-vintago-moss/15 px-4 py-2 text-sm font-medium text-vintago-moss">
              {t("timeline.status_confirmed")}
            </div>
          )}
        </div>
      </section>
    )}
    </>
  );
}
