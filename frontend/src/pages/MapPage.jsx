import { useState } from "react";
import { MapPin, Plus, X } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import JourneyMap from "@/components/JourneyMap";
import ManualStopForm from "@/components/ManualStopForm";
import StopsList from "@/components/StopsList";
import ConfirmStopsList from "@/components/ConfirmStopsList";
import TripBar from "@/components/TripBar";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";

export default function MapPage() {
  const { state } = useJourney();
  const { t } = useI18n();
  const [pendingLatLng, setPendingLatLng] = useState(null);
  const [editingStop, setEditingStop] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showRoute, setShowRoute] = useState(true);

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
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-24 md:pb-12" data-testid="map-page">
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
        <button
          onClick={() => setDrawerOpen((v) => !v)}
          className="lg:hidden inline-flex min-h-[44px] items-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-5 py-2.5 text-sm font-medium shadow-sm"
          data-testid="toggle-stops-drawer"
        >
          <Plus size={16} />
          {drawerOpen ? t("map.hide_stops") : t("map.toggle_stops")}
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 relative">
          <TripBar /><JourneyMap onMapClick={handleMapClick} drawRoute={showRoute} height="min(68vh, 640px)" /><div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-vintago-ink-soft">{t("trips.route_legend")}</p><button type="button" onClick={()=>setShowRoute((v)=>!v)} className="min-h-[44px] rounded-full border border-vintago-border px-4 py-2 text-sm font-medium">{showRoute ? t("trips.route_hide") : t("trips.route_show")}</button></div>
          <div className="absolute top-4 left-4 right-4 lg:right-auto flex flex-wrap gap-2 z-[400] pointer-events-none">
            <span className="pointer-events-auto inline-flex items-center gap-2 text-xs font-medium bg-vintago-sand/95 backdrop-blur rounded-full px-3 py-1.5 border border-vintago-border/60 shadow-sm">
              <span className="vintago-marker-pin confirmed" style={{ width: 12, height: 12, borderWidth: 2 }} />
              {t("map.legend_confirmed")}
            </span>
            <span className="pointer-events-auto inline-flex items-center gap-2 text-xs font-medium bg-vintago-sand/95 backdrop-blur rounded-full px-3 py-1.5 border border-vintago-border/60 shadow-sm">
              <span className="vintago-marker-pin unconfirmed" style={{ width: 12, height: 12, borderWidth: 2 }} />
              {t("map.legend_unconfirmed")}
            </span>
            <span className="pointer-events-auto inline-flex items-center gap-2 text-xs font-medium bg-vintago-sand/95 backdrop-blur rounded-full px-3 py-1.5 border border-vintago-border/60 shadow-sm">
              <span className="vintago-marker-pin stop" style={{ width: 12, height: 12, borderWidth: 2 }} />
              {t("map.legend_stop")}
            </span>
          </div>
          <ConfirmStopsList />
        </div>

        <aside
          className="lg:col-span-4 block"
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
      </div>
    </div>
  );
}
