import { Link, useLocation } from "react-router-dom";
import { ArrowRight, CalendarRange, Check, ChevronRight, Home as HomeIcon, ImagePlus, Map as MapIcon, MapPin, TriangleAlert } from "lucide-react";
import UploadDropzone from "@/components/UploadDropzone";
import PhotoProcessingState from "@/components/PhotoProcessingState";
import HomeSettings from "@/components/HomeSettings";
import PhotoPreview from "@/components/PhotoPreview";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { answerBoundary } from "@/lib/aggregation";
import { specialContext, tripContext } from "@/lib/currentContext";
import { formatShortDate } from "@/lib/format";
import { contextCoverPhoto, formatTripSubtitle, formatTripTitle, tripCoverPhoto, tripStopCount } from "@/lib/tripPresentation";

function Cover({ photo, kind }) {
  if (photo?.previewUrl && photo.previewStatus !== "unavailable") {
    return <span className="block h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-vintago-surface-container sm:h-20 sm:w-20"><PhotoPreview photo={photo} /></span>;
  }
  const Icon = kind === "inbox" ? TriangleAlert : kind === "home" ? HomeIcon : MapIcon;
  return <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-vintago-terracotta/10 text-vintago-terracotta sm:h-20 sm:w-20" aria-hidden="true"><Icon size={28} /></span>;
}

export default function Home() {
  const { state, dispatch, aggregation, activeTrip, currentContext } = useJourney();
  const { t, locale } = useI18n();
  const location = useLocation();
  const adding = location.pathname === "/add";
  const hasData = state.photos.length > 0;
  const question = aggregation.questions[0];

  if (adding) {
    const openName = currentContext?.kind === "trip" && activeTrip
      ? formatTripTitle(activeTrip, t)
      : currentContext?.kind === "inbox"
        ? t("trips.inbox")
        : currentContext?.kind === "home"
          ? t("trips.home_photos")
          : "";
    return (
      <div data-testid="add-page" className="mx-auto w-full max-w-4xl px-4 pb-6 pt-8 sm:px-6 lg:pb-10 lg:pt-10">
        <h1 className="text-3xl font-medium tracking-tight text-vintago-ink sm:text-5xl" style={{ fontFamily: "Outfit, sans-serif" }}>
          {t("context.add_title")}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-vintago-ink-soft sm:text-lg">
          {t("context.add_note", openName, currentContext?.kind)}
        </p>
        <section id="upload" className="mt-8">
          <UploadDropzone />
          <p className="mt-3 text-sm text-vintago-ink-soft">{t("trips.privacy_names")}</p>
        </section>
        <PhotoProcessingState />
      </div>
    );
  }

  return (
    <div data-testid="home-page" className="home-page-layout mx-auto w-full max-w-7xl px-4 pb-6 pt-8 sm:px-6 lg:pb-10 lg:px-8 lg:pt-10">
      {!hasData ? (
        <>
          <h1 className="text-3xl font-medium tracking-tight text-vintago-ink sm:text-5xl" style={{ fontFamily: "Outfit, sans-serif" }}>
            {t("home.title")}
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-vintago-ink-soft sm:text-lg">{t("home.lede")}</p>
          <Link to="/add" className="mt-6 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white shadow-sm transition-colors hover:bg-vintago-terracotta-light">
            {t("home.cta_add")} <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {[
              [CalendarRange, t("home.benefit_trips_title"), t("home.benefit_trips_body")],
              [MapIcon, t("home.benefit_map_title"), t("home.benefit_map_body")],
              [MapPin, t("home.benefit_places_title"), t("home.benefit_places_body")],
            ].map(([Icon, title, body]) => (
              <article key={title} className="rounded-3xl border border-vintago-border/60 bg-vintago-surface p-4 sm:p-5">
                <Icon size={22} className="text-vintago-terracotta" aria-hidden="true" />
                <h2 className="mt-3 font-medium text-vintago-ink">{title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-vintago-ink-soft">{body}</p>
              </article>
            ))}
          </div>
          <section className="home-settings-anchor" data-testid="home-settings-anchor"><HomeSettings /></section>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-3xl font-medium tracking-tight text-vintago-ink sm:text-5xl" style={{ fontFamily: "Outfit, sans-serif" }}>
              {t("trips.your_trips")}
            </h1>
            <Link to="/add" className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white shadow-sm hover:bg-vintago-terracotta-light">
              <ImagePlus size={19} aria-hidden="true" /> {t("trips.add_photos")}
            </Link>
          </div>

          {question && (
            <section className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-5">
              <p className="font-medium text-amber-950">{t("trips.question", question.beforeLabel, question.afterLabel, Math.round(question.gapHours))}</p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button type="button" onClick={() => dispatch({ type: "SET_CORRECTIONS", corrections: answerBoundary(state.corrections, question.beforePhotoId, question.afterPhotoId, "same") })} className="min-h-[48px] rounded-full bg-vintago-terracotta px-5 py-3 font-medium text-white">{t("trips.yes_merge")}</button>
                <button type="button" onClick={() => dispatch({ type: "SET_CORRECTIONS", corrections: answerBoundary(state.corrections, question.beforePhotoId, question.afterPhotoId, "separate") })} className="min-h-[48px] rounded-full border border-amber-300 bg-white px-5 py-3 font-medium">{t("trips.no_separate")}</button>
              </div>
            </section>
          )}

          <section className="mt-6 grid gap-3 xl:grid-cols-2" aria-label={t("trips.your_trips")}>
            {aggregation.trips.map((trip) => {
              const selected = currentContext?.kind === "trip" && currentContext.key === trip.key;
              const title = formatTripTitle(trip, t);
              const subtitle = formatTripSubtitle(trip, t);
              const dates = trip.startAt
                ? `${formatShortDate(trip.startAt, locale)}${trip.endAt && trip.endAt.slice(0, 10) !== trip.startAt.slice(0, 10) ? ` – ${formatShortDate(trip.endAt, locale)}` : ""}`
                : "";
              return (
                <Link
                  key={trip.key}
                  to="/photos"
                  aria-current={selected ? "true" : undefined}
                  onClick={() => dispatch({ type: "SET_CURRENT_CONTEXT", context: tripContext(trip) })}
                  className={`flex min-h-[96px] min-w-0 items-center gap-3 rounded-[1.75rem] border p-4 transition-colors sm:p-5 ${
                    selected
                      ? "border-vintago-terracotta bg-vintago-terracotta/10 ring-2 ring-vintago-terracotta/30"
                      : "border-vintago-border/60 bg-vintago-surface hover:bg-vintago-surface-container"
                  }`}
                >
                  <Cover photo={tripCoverPhoto(trip)} kind="trip" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="break-words text-xl font-semibold leading-tight text-vintago-ink">{title}</span>
                      {selected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-vintago-terracotta px-2.5 py-1 text-xs font-bold text-white">
                          <Check size={13} aria-hidden="true" /> {t("context.open_now")}
                        </span>
                      )}
                    </span>
                    {subtitle && <span className="mt-0.5 block break-words text-sm font-medium text-vintago-ink-soft">{subtitle}</span>}
                    <span className="mt-0.5 block text-sm text-vintago-ink-soft">
                      {[dates, t("common.photo_count", trip.photos.length), t("common.stop_count", tripStopCount(trip, state.stops))].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <ChevronRight size={22} className="shrink-0 text-vintago-ink-soft" aria-hidden="true" />
                </Link>
              );
            })}
          </section>

          {(aggregation.inbox.photos.length > 0 || aggregation.home.photos.length > 0) && (
            <section className="mt-6" aria-label={t("context.not_trips")}>
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-vintago-ink-soft">{t("context.not_trips")}</h2>
              <div className="mt-2 grid gap-3 xl:grid-cols-2">
                {aggregation.inbox.photos.length > 0 && (() => {
                  const selected = currentContext?.kind === "inbox";
                  return (
                    <Link to="/photos" aria-current={selected ? "true" : undefined} onClick={() => dispatch({ type: "SET_CURRENT_CONTEXT", context: specialContext("inbox") })} className={`flex min-h-[88px] items-center gap-3 rounded-[1.75rem] border p-4 ${selected ? "border-vintago-terracotta bg-vintago-terracotta/10 ring-2 ring-vintago-terracotta/30" : "border-vintago-border/60 bg-vintago-surface"}`}>
                      <Cover photo={contextCoverPhoto({ kind: "inbox" }, aggregation)} kind="inbox" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-lg font-semibold text-vintago-ink">{t("trips.inbox")}</span>
                          {selected && <span className="rounded-full bg-vintago-terracotta px-2.5 py-1 text-xs font-bold text-white">{t("context.open_now")}</span>}
                        </span>
                        <span className="block text-sm text-vintago-ink-soft">{t("common.photo_count", aggregation.inbox.photos.length)} · {t("context.inbox_hint")}</span>
                      </span>
                      <ChevronRight size={22} className="shrink-0 text-vintago-ink-soft" aria-hidden="true" />
                    </Link>
                  );
                })()}
                {aggregation.home.photos.length > 0 && (() => {
                  const selected = currentContext?.kind === "home";
                  return (
                    <Link to="/photos" aria-current={selected ? "true" : undefined} onClick={() => dispatch({ type: "SET_CURRENT_CONTEXT", context: specialContext("home") })} className={`flex min-h-[88px] items-center gap-3 rounded-[1.75rem] border p-4 ${selected ? "border-vintago-terracotta bg-vintago-terracotta/10 ring-2 ring-vintago-terracotta/30" : "border-vintago-border/60 bg-vintago-surface"}`}>
                      <Cover photo={contextCoverPhoto({ kind: "home" }, aggregation)} kind="home" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-lg font-semibold text-vintago-ink">{t("trips.home_photos")}</span>
                          {selected && <span className="rounded-full bg-vintago-terracotta px-2.5 py-1 text-xs font-bold text-white">{t("context.open_now")}</span>}
                        </span>
                        <span className="block text-sm text-vintago-ink-soft">{t("common.photo_count", aggregation.home.photos.length)} · {t("context.home_hint")}</span>
                      </span>
                      <ChevronRight size={22} className="shrink-0 text-vintago-ink-soft" aria-hidden="true" />
                    </Link>
                  );
                })()}
              </div>
            </section>
          )}

          <section className="home-settings-anchor" data-testid="home-settings-anchor"><HomeSettings /></section>
        </>
      )}
      <PhotoProcessingState />
    </div>
  );
}
