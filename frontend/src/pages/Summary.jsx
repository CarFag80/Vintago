import { useMemo } from "react";
import { BarChart3, MapPin } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import SummaryStats from "@/components/SummaryStats";
import JourneyMap from "@/components/JourneyMap";
import StopsList from "@/components/StopsList";
import ExportActions from "@/components/ExportActions";
import TripBar from "@/components/TripBar";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatShortDate } from "@/lib/format";
import { photosForActiveTrip, stopsForActiveTrip } from "@/lib/activeTripMap";

export default function Summary() {
  const { state, activeTrip } = useJourney();
  const { t, locale } = useI18n();

  const tripPhotos = useMemo(
    () => photosForActiveTrip(state.photos, activeTrip),
    [state.photos, activeTrip]
  );
  const tripStops = useMemo(
    () => stopsForActiveTrip(state.stops, state.photos, activeTrip),
    [state.stops, state.photos, activeTrip]
  );
  const stats = useMemo(() => {
    const dayKeys = new Set(
      tripPhotos.map((p) => p.dayKey).filter((k) => k && k !== "unknown")
    );
    const withGps = tripPhotos.filter((p) => p.gps || (p.linkedStopIds || []).length > 0).length;
    return {
      days: dayKeys.size,
      stops: Math.max(tripStops.filter((stop) => stop.confirmed !== false).length, (activeTrip?.visits || []).filter((visit) => visit.confirmed).length),
      photos: tripPhotos.length,
      withGps,
    };
  }, [tripPhotos, tripStops, activeTrip]);

  const dateRange = useMemo(() => {
    const dates = tripPhotos
      .map((p) => p.dateTaken)
      .filter(Boolean)
      .map((d) => new Date(d).getTime())
      .filter((t) => !isNaN(t));
    if (dates.length === 0) return null;
    return {
      start: new Date(Math.min(...dates)).toISOString(),
      end: new Date(Math.max(...dates)).toISOString(),
    };
  }, [tripPhotos]);

  if (!activeTrip && state.photos.length > 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-28 lg:pb-12">
        <EmptyState icon={MapPin} title={t("trips.no_trip_title")} description={t("trips.no_trip_body")} actionLabel={t("trips.check_photos")} actionTo="/photos" testId="no-trip-empty" />
      </div>
    );
  }
  if (state.photos.length === 0 && state.stops.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12" data-testid="summary-page">
        <EmptyState
          icon={BarChart3}
          title={t("summary.empty_title")}
          description={t("summary.empty_body")}
          actionLabel={t("summary.empty_cta")}
          actionTo="/"
          testId="summary-empty"
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 lg:py-8 lg:pb-12 space-y-6" data-testid="summary-page">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.22em] text-vintago-terracotta font-semibold">
            {t("summary.eyebrow")}
          </div>
          <h1
            className="text-3xl sm:text-4xl font-medium tracking-tight text-vintago-ink mt-2"
            style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.03em" }}
          >
            {t("summary.title")}
          </h1>
          {dateRange && (
            <p className="text-vintago-ink-soft mt-2 leading-relaxed">
              {formatShortDate(dateRange.start, locale)} — {formatShortDate(dateRange.end, locale)}
            </p>
          )}
        </div>
        <ExportActions />
      </div>

      <TripBar /><SummaryStats {...stats} />

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-3 sm:p-4">
            <JourneyMap drawRoute height="clamp(20rem, 55vh, 34rem)" />
          </div>
        </div>
        <div className="min-w-0">
          <h2
            className="text-xl font-medium text-vintago-ink mb-3"
            style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.02em" }}
          >
            {t("summary.stops_in_order")}
          </h2>
          <StopsList compact />
        </div>
      </div>
    </div>
  );
}
