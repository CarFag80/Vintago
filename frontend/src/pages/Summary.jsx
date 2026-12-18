import { useMemo } from "react";
import { Link } from "react-router-dom";
import { BarChart3 } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import SummaryStats from "@/components/SummaryStats";
import JourneyMap from "@/components/JourneyMap";
import StopsList from "@/components/StopsList";
import ExportActions from "@/components/ExportActions";
import TripBar from "@/components/TripBar";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { stopsForContext } from "@/lib/activeTripMap";
import { tripStopCount } from "@/lib/tripPresentation";

export default function Summary() {
  const { state, aggregation, activeTrip, currentContext, currentContextPhotos } = useJourney();
  const { t } = useI18n();

  const contextStops = useMemo(
    () => stopsForContext(state.stops, state.photos, currentContext, aggregation),
    [state.stops, state.photos, currentContext, aggregation]
  );
  const stats = useMemo(() => {
    const photos = currentContextPhotos || [];
    const dayKeys = new Set(photos.map((p) => p.dayKey).filter((k) => k && k !== "unknown"));
    const withGps = photos.filter((p) => p.gps || (p.linkedStopIds || []).length > 0).length;
    return {
      days: dayKeys.size,
      stops: currentContext?.kind === "trip"
        ? tripStopCount(activeTrip, state.stops)
        : contextStops.filter((stop) => stop.confirmed !== false).length,
      photos: photos.length,
      withGps,
    };
  }, [currentContextPhotos, currentContext, activeTrip, state.stops, contextStops]);

  if (state.photos.length === 0 && state.stops.length === 0) {
    return (
      <div className="empty-state-page max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 pb-6 lg:pb-10" data-testid="summary-page">
        <EmptyState icon={BarChart3} title={t("summary.empty_title")} description={t("summary.empty_body")} actionLabel={t("trips.add_photos")} actionTo="/add" testId="summary-empty" />
      </div>
    );
  }

  const isTrip = currentContext?.kind === "trip";
  const pageTitle = isTrip
    ? t("context.trip_summary")
    : currentContext?.kind === "inbox"
      ? t("context.inbox_photos")
      : t("context.home_photos_title");

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-6 lg:py-8 lg:pb-10 space-y-6" data-testid="summary-page">
      <TripBar />
      <div>
        <h1 className="text-2xl font-medium tracking-tight text-vintago-ink sm:text-3xl" style={{ fontFamily: "Outfit, sans-serif" }}>
          {pageTitle}
        </h1>
        {!isTrip && (
          <div className="mt-3 rounded-3xl border border-amber-300 bg-amber-50 p-5" role="status">
            <p className="font-medium text-amber-950">
              {currentContext?.kind === "inbox" ? t("context.summary_special_inbox") : t("context.summary_special_home")}
            </p>
            <Link to="/photos" className="mt-3 inline-flex min-h-[52px] items-center rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white hover:bg-vintago-terracotta-light">
              {currentContext?.kind === "inbox" ? t("context.sort_in_photos") : t("context.see_photos")}
            </Link>
          </div>
        )}
      </div>

      <SummaryStats {...stats} />

      {isTrip ? (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0">
            <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-3 sm:p-4">
              <JourneyMap drawRoute heightClassName="summary-map-frame" />
            </div>
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-medium text-vintago-ink mb-3" style={{ fontFamily: "Outfit, sans-serif" }}>
              {t("summary.stops_in_order")}
            </h2>
            <StopsList compact />
          </div>
        </div>
      ) : (
        <div className="min-w-0">
          <h2 className="text-xl font-medium text-vintago-ink mb-3" style={{ fontFamily: "Outfit, sans-serif" }}>
            {t("summary.stops_in_order")}
          </h2>
          <StopsList compact />
        </div>
      )}

      <ExportActions />
    </div>
  );
}
