import { MapContainer, Marker, TileLayer } from "react-leaflet";
import L from "leaflet";
import { MapPin } from "lucide-react";

const icon = L.divIcon({
  className: "vintago-marker",
  html: '<div class="vintago-marker-touch"><div class="vintago-marker-pin stop"></div></div>',
  iconSize: [44, 44],
  iconAnchor: [22, 40],
});

// Exact-place preview before saving: name, address/area, coordinates and
// a pin on the map, so a monument can be checked at a glance.
export default function PlacePreview({ place }) {
  if (!place) return null;
  return (
    <div data-testid="place-preview">
      <div className="font-medium text-vintago-ink">{place.name}</div>
      {place.detail ? <div className="mt-0.5 text-sm text-vintago-ink-soft">{place.detail}</div> : null}
      <div className="mt-1 flex items-center gap-1 text-xs text-vintago-ink-soft">
        <MapPin size={12} /> {Number(place.lat).toFixed(5)}, {Number(place.lng).toFixed(5)}
      </div>
      <div className="mt-3 h-44 overflow-hidden rounded-xl border border-vintago-border/60">
        <MapContainer center={[place.lat, place.lng]} zoom={16} dragging={false} touchZoom={false} doubleClickZoom={false} scrollWheelZoom={false} zoomControl={false} keyboard={false} className="h-full w-full touch-pan-y">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <Marker position={[place.lat, place.lng]} icon={icon} />
        </MapContainer>
      </div>
    </div>
  );
}
