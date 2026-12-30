import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatShortDate } from "@/lib/format";
import { tripContext } from "@/lib/currentContext";
import { formatTripTitle } from "@/lib/tripPresentation";
import MapGestureOverlay, { MapInteractionController } from "@/components/MapGestureOverlay";

function pinIcon(offsetIndex = 0) {
  // Nearby places (Via del Corso / Piazza Colonna) would hide each
  // other: fan repeated/nearby pins out a few pixels, like the
  // numbered stop pins on the trip map.
  const offsets = [[0, 0], [14, 6], [-14, 6], [0, -12], [18, -8], [-18, -8]];
  const [dx, dy] = offsets[offsetIndex % offsets.length];
  return L.divIcon({
    className: "vintago-marker",
    html: '<div class="vintago-marker-touch"><div class="vintago-marker-pin stop"></div></div>',
    iconSize: [44, 44],
    iconAnchor: [22 - dx, 40 - dy],
    popupAnchor: [dx, -38 + dy],
  });
}

function FitAll({ points }) {
  const map = useMap();
  const signature = points.map((p) => `${p.tripKey}:${p.lat.toFixed(6)},${p.lng.toFixed(6)}`).join(";");
  const lastRef = useRef(null);
  useEffect(() => {
    if (!points.length || lastRef.current === signature) return;
    lastRef.current = signature;
    if (points.length === 1) {
      map.flyTo([points[0].lat, points[0].lng], 12, { duration: 0.6 });
      return;
    }
    const size = map.getSize();
    const padding = Math.max(36, Math.min(72, Math.round(Math.min(size.x, size.y) * 0.12)));
    map.flyToBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), {
      padding: [padding, padding],
      duration: 0.6,
      maxZoom: 13,
    });
  }, [map, points, signature]);
  return null;
}

// Overview map: every trip's places together, one route line per trip
// (never a line joining two different trips), each pin opening its trip.
export default function AllTripsMap({ overview }) {
  const { dispatch, aggregation } = useJourney();
  const { t, locale } = useI18n();
  const points = overview?.points || [];
  const [mapActive, setMapActive] = useState(false);
  const tripsByKey = useMemo(
    () => new Map((aggregation.trips || []).map((trip) => [trip.key, trip])),
    [aggregation.trips]
  );
  const segments = useMemo(
    () => (overview?.trips || [])
      .map((row) => row.points)
      .filter((segment) => segment.length >= 2),
    [overview]
  );

  if (!points.length) return null;
  const center = [points[0].lat, points[0].lng];

  return (
    <div
      className="all-trips-map-frame relative z-0 isolate w-full overflow-hidden rounded-3xl border border-vintago-border/60 shadow-sm"
      data-testid="all-trips-map"
    >
      <MapContainer center={center} zoom={5} dragging={false} touchZoom={false} doubleClickZoom={false} scrollWheelZoom={false} zoomControl keyboard={false} className="h-full w-full">
        <MapInteractionController active={mapActive} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitAll points={points} />
        {segments.map((segment, index) => (
          <Polyline
            key={`${segment[0].tripKey}-${index}`}
            positions={segment.map((point) => [point.lat, point.lng])}
            pathOptions={{ color: "#B95C3E", weight: 3, opacity: 0.65, dashArray: "6 10", lineCap: "round" }}
          />
        ))}
        {points.map((point, index) => {
          const nearIndex = points.slice(0, index).filter((other) =>
            Math.abs(other.lat - point.lat) < 0.002 && Math.abs(other.lng - point.lng) < 0.002
          ).length;
          const trip = tripsByKey.get(point.tripKey);
          const tripTitle = trip ? formatTripTitle(trip, t) : point.tripTitle;
          return (
            <Marker key={`${point.tripKey}-${point.stopId || point.photoId || index}`} position={[point.lat, point.lng]} icon={pinIcon(nearIndex)}>
              <Popup autoPan autoPanPaddingTopLeft={[16, 72]} autoPanPaddingBottomRight={[16, 24]} keepInView maxWidth={280} maxHeight={360}>
                <div className="w-[min(240px,calc(100vw-4rem))] p-3">
                  <div className="text-xs font-semibold uppercase tracking-[0.18em] text-vintago-terracotta">
                    {tripTitle}
                  </div>
                  <div className="mt-1 break-words text-base font-medium text-vintago-ink" style={{ fontFamily: "Outfit, sans-serif" }}>
                    {point.name || tripTitle}
                  </div>
                  <div className="mt-1 text-xs text-vintago-ink-soft">
                    {formatShortDate(point.at || point.tripStartAt, locale)}
                  </div>
                  {trip && (
                    <Link
                      to="/photos"
                      onClick={() => dispatch({ type: "SET_CURRENT_CONTEXT", context: tripContext(trip) })}
                      className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-full bg-vintago-terracotta px-4 py-2.5 text-sm font-medium text-white"
                    >
                      {t("summary.open_trip")}
                    </Link>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      <MapGestureOverlay active={mapActive} onChange={setMapActive} t={t} testId="all-trips-map" />
    </div>
  );
}
