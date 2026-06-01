import { useState } from "react";
import { MapPin, Plus, X } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import JourneyMap from "@/components/JourneyMap";
import ManualStopForm from "@/components/ManualStopForm";
import StopsList from "@/components/StopsList";
import { useJourney } from "@/context/JourneyContext";

export default function MapPage() {
  const { state } = useJourney();
  const [pendingLatLng, setPendingLatLng] = useState(null);
  const [editingStop, setEditingStop] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const formOpen = Boolean(pendingLatLng) || Boolean(editingStop);

  const handleMapClick = (latlng) => {
    setEditingStop(null);
    setPendingLatLng(latlng);
    setDrawerOpen(true);
  };

  const handleEdit = (stop) => {
    setPendingLatLng(null);
    setEditingStop(stop);
    setDrawerOpen(true);
  };

  const closeForm = () => {
    setPendingLatLng(null);
    setEditingStop(null);
  };

  if (state.photos.length === 0 && state.stops.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12" data-testid="map-page">
        <EmptyState
          icon={MapPin}
          title="No places to plot yet"
          description="Upload photos first or jump straight to the timeline to start building stops."
          actionLabel="Upload photos"
          actionTo="/"
          testId="map-empty"
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8" data-testid="map-page">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <div className="text-xs uppercase tracking-[0.22em] text-vintago-terracotta font-semibold">
            Plot the route
          </div>
          <h1
            className="text-3xl sm:text-4xl font-medium tracking-tight text-vintago-ink mt-2"
            style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.03em" }}
          >
            Map
          </h1>
          <p className="text-vintago-ink-soft mt-2 max-w-xl leading-relaxed text-sm sm:text-base">
            Photos with GPS appear as pins. Click anywhere on the map to drop a manual stop and
            link the photos that belong to that place.
          </p>
        </div>
        <button
          onClick={() => setDrawerOpen((v) => !v)}
          className="lg:hidden inline-flex items-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-5 py-2.5 text-sm font-medium shadow-sm"
          data-testid="toggle-stops-drawer"
        >
          <Plus size={16} />
          {drawerOpen ? "Hide stops" : "Stops"}
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 relative">
          <JourneyMap onMapClick={handleMapClick} height="min(72vh, 720px)" />
          <div className="absolute top-4 left-4 right-4 lg:right-auto flex flex-wrap gap-2 z-[400] pointer-events-none">
            <span className="pointer-events-auto inline-flex items-center gap-2 text-xs font-medium bg-vintago-sand/95 backdrop-blur rounded-full px-3 py-1.5 border border-vintago-border/60 shadow-sm">
              <span className="vintago-marker-pin confirmed" style={{ width: 12, height: 12, borderWidth: 2 }} />
              Confirmed
            </span>
            <span className="pointer-events-auto inline-flex items-center gap-2 text-xs font-medium bg-vintago-sand/95 backdrop-blur rounded-full px-3 py-1.5 border border-vintago-border/60 shadow-sm">
              <span className="vintago-marker-pin unconfirmed" style={{ width: 12, height: 12, borderWidth: 2 }} />
              Needs confirmation
            </span>
            <span className="pointer-events-auto inline-flex items-center gap-2 text-xs font-medium bg-vintago-sand/95 backdrop-blur rounded-full px-3 py-1.5 border border-vintago-border/60 shadow-sm">
              <span className="vintago-marker-pin stop" style={{ width: 12, height: 12, borderWidth: 2 }} />
              Manual stop
            </span>
          </div>
        </div>

        <aside
          className={`lg:col-span-4 ${drawerOpen ? "block" : "hidden lg:block"}`}
          data-testid="stops-panel"
        >
          {formOpen ? (
            <ManualStopForm
              pendingLatLng={pendingLatLng}
              editingStop={editingStop}
              onClose={closeForm}
            />
          ) : (
            <div className="space-y-4">
              <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-5">
                <div className="text-xs uppercase tracking-[0.18em] text-vintago-terracotta font-semibold">
                  Tip
                </div>
                <p className="text-sm text-vintago-ink-soft mt-2 leading-relaxed">
                  Click anywhere on the map to drop a new stop. You can link photos from that day so
                  they turn green and become confirmed.
                </p>
              </div>
              <StopsList onEdit={handleEdit} />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
