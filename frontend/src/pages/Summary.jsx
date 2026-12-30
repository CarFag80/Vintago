import { useMemo } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Check, ChevronRight, MapPin } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import SummaryStats from "@/components/SummaryStats";
import JourneyMap from "@/components/JourneyMap";
import AllTripsMap from "@/components/AllTripsMap";
import StopsList from "@/components/StopsList";
import ExportActions from "@/components/ExportActions";
import TripBar from "@/components/TripBar";
import PhotoPreview from "@/components/PhotoPreview";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { stopsForContext } from "@/lib/activeTripMap";
import { buildAllTripsSummary } from "@/lib/allTripsSummary";
import { tripContext } from "@/lib/currentContext";
import { formatShortDate } from "@/lib/format";
import { formatTripSubtitle, formatTripTitle, tripCoverPhoto, tripStopCount } from "@/lib/tripPresentation";

function dateRange(startAt, endAt, locale) {
  if (!startAt) return "";
  const start = formatShortDate(startAt, locale);
  const end = endAt && endAt.slice(0, 10) !== startAt.slice(0, 10)
    ? formatShortDate(endAt, locale)
    : "";
  return end ? `${start} – ${end}` : start;
}

function Cover({ photo }) {
  if (photo?.previewUrl && photo.previewStatus !== "unavailable") {
    return (
      <span className="block h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-vintago-surface-container sm:h-20 sm:w-20">
        <PhotoPreview photo={photo} />
      </span>
    );
  }
  return (
    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-vintago-terracotta/10 text-vintago-terracotta sm:h-20 sm:w-20" aria-hidden="true">
      <MapPin size={28} />
    </span>
  );
}

export default function Summary() {
  const { state, dispatch, aggregation, activeTrip, currentContext, currentContextPhotos } = useJourney();
  const { t, locale } = useI18n();

  const overview = useMemo(
    () => buildAllTripsSummary(aggregation, state.stops),
    [aggregation, state.stops]
  );
  const contextStops = useMemo(
    () => stopsForContext(state.stops, state.photos, currentContext, aggregation),
    [state.stops, state.photos, currentContext, aggregation]
  );
  const openStats = useMemo(() => {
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
  const openTitle = isTrip
    ? t("context.trip_summary")
    : currentContext?.kind === "inbox"
      ? t("context.inbox_photos")
      : t("context.home_photos_title");
  const period = overview.startAt
    ? t("summary.all_period", formatShortDate(overview.startAt, locale), formatShortDate(overview.endAt, locale))
    : "";

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-6 lg:py-8 lg:pb-10 space-y-8" data-testid="summary-page">
      <TripBar />

      {/* Overview: every trip together. */}
      <section data-testid="all-trips-overview" aria-labelledby="all-trips-title" className="space-y-5">
        <div>
          <h1 id="all-trips-title" className="text-2xl font-medium tracking-tight text-vintago-ink sm:text-3xl" style={{ fontFamily: "Outfit, sans-serif" }}>
            {t("summary.all_title")}
          </h1>
          <p className="mt-2 max-w-3xl text-base leading-relaxed text-vintago-ink-soft">
            {t("summary.all_intro")}
          </p>
          {period && <p className="mt-2 text-sm font-medium text-vintago-ink-soft">{period}</p>}
          {(overview.inboxCount > 0 || overview.homeCount > 0) && (
            <p className="mt-1 text-sm text-vintago-ink-soft">
              {t("summary.excluded_note", overview.inboxCount, overview.homeCount)}
            </p>
          )}
        </div>

        <SummaryStats
          trips={overview.tripCount}
          photos={overview.photoCount}
          stops={overview.stopCount}
          places={overview.placeCount}
        />

        <div>
          <h2 className="mb-3 text-xl font-medium text-vintago-ink" style={{ fontFamily: "Outfit, sans-serif" }}>
            {t("summary.all_map")}
          </h2>
          {overview.points.length > 0 ? (
            <AllTripsMap overview={overview} />
          ) : (
            <div className="rounded-3xl border border-dashed border-vintago-border bg-vintago-surface p-6 text-sm text-vintago-ink-soft" data-testid="all-trips-map-empty">
              {t("summary.all_map_empty")}
            </div>
          )}
        </div>

        <div>
          <h2 className="mb-3 text-xl font-medium text-vintago-ink" style={{ fontFamily: "Outfit, sans-serif" }}>
            {t("summary.all_list")}
          </h2>
          {overview.trips.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-vintago-border bg-vintago-surface p-6 text-sm text-vintago-ink-soft" data-testid="all-trips-list-empty">
              {t("summary.all_list_empty")}
            </div>
          ) : (
            <div className="grid gap-3 xl:grid-cols-2" data-testid="all-trips-list">
              {overview.trips.map(({ trip, photoCount, stopCount }) => {
                const selected = currentContext?.kind === "trip" && currentContext.key === trip.key;
                const title = formatTripTitle(trip, t);
                const subtitle = formatTripSubtitle(trip, t);
                const dates = dateRange(trip.startAt, trip.endAt, locale);
                return (
                  <Link
                    key={trip.key}
                    to="/photos"
                    aria-current={selected ? "true" : undefined}
                    aria-label={`${t("summary.open_trip")}: ${title}`}
                    data-testid={`all-trips-open-${trip.key}`}
                    onClick={() => dispatch({ type: "SET_CURRENT_CONTEXT", context: tripContext(trip) })}
                    className={`flex min-h-[96px] min-w-0 items-center gap-3 rounded-[1.75rem] border p-4 transition-colors sm:p-5 ${
                      selected
                        ? "border-vintago-terracotta bg-vintago-terracotta/10 ring-2 ring-vintago-terracotta/30"
                        : "border-vintago-border/60 bg-vintago-surface hover:bg-vintago-surface-container"
                    }`}
                  >
                    <Cover photo={tripCoverPhoto(trip)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-xl font-semibold leading-tight text-vintago-ink">{title}</span>
                        {selected && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-vintago-terracotta px-2.5 py-1 text-xs font-bold text-white">
                            <Check size={13} aria-hidden="true" /> {t("summary.open_now")}
                          </span>
                        )}
                      </span>
                      {subtitle && <span className="mt-0.5 block break-words text-sm font-medium text-vintago-ink-soft">{subtitle}</span>}
                      <span className="mt-0.5 block text-sm text-vintago-ink-soft">
                        {[dates, t("common.photo_count", photoCount), t("common.stop_count", stopCount)].filter(Boolean).join(" · ")}
                      </span>
                      <span className="mt-1 block text-sm font-semibold text-vintago-terracotta">{t("summary.open_trip")}</span>
                    </span>
                    <ChevronRight size={22} className="shrink-0 text-vintago-ink-soft" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Separate detail section for whatever is open now. */}
      <section data-testid="open-context-summary" aria-labelledby="open-context-title" className="space-y-5 border-t border-vintago-border/60 pt-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-vintago-terracotta">
            {t("summary.open_section")}
          </p>
          <h2 id="open-context-title" className="mt-1 text-2xl font-medium tracking-tight text-vintago-ink sm:text-3xl" style={{ fontFamily: "Outfit, sans-serif" }}>
            {openTitle}
          </h2>
          {!isTrip && currentContext && (
            <div className="mt-3 rounded-3xl border border-amber-300 bg-amber-50 p-5" role="status">
              <p className="font-medium text-amber-950">
                {currentContext.kind === "inbox" ? t("context.summary_special_inbox") : t("context.summary_special_home")}
              </p>
              <Link to="/photos" className="mt-3 inline-flex min-h-[52px] items-center rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white hover:bg-vintago-terracotta-light">
                {currentContext.kind === "inbox" ? t("context.sort_in_photos") : t("context.see_photos")}
              </Link>
            </div>
          )}
        </div>

        <SummaryStats {...openStats} />

        {isTrip ? (
          <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="min-w-0">
              <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-3 sm:p-4">
                <JourneyMap drawRoute heightClassName="summary-map-frame" />
              </div>
            </div>
            <div className="min-w-0">
              <h3 className="text-xl font-medium text-vintago-ink mb-3" style={{ fontFamily: "Outfit, sans-serif" }}>
                {t("summary.stops_in_order")}
              </h3>
              <StopsList compact />
            </div>
          </div>
        ) : (
          <div className="min-w-0">
            <h3 className="text-xl font-medium text-vintago-ink mb-3" style={{ fontFamily: "Outfit, sans-serif" }}>
              {t("summary.stops_in_order")}
            </h3>
            <StopsList compact />
          </div>
        )}
      </section>

      <ExportActions />
    </div>
  );
}
