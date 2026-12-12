import { Link, useLocation } from "react-router-dom";
import { ArrowRight, CalendarRange, Map as MapIcon, ScanSearch } from "lucide-react";
import UploadDropzone from "@/components/UploadDropzone";
import PhotoProcessingState from "@/components/PhotoProcessingState";
import HomeSettings from "@/components/HomeSettings";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { answerBoundary } from "@/lib/aggregation";
import { formatShortDate } from "@/lib/format";

export default function Home() {
  const { state, dispatch, aggregation, activeTrip } = useJourney();
  const { t, locale } = useI18n();
  const location = useLocation();
  const adding = location.pathname === "/add";
  const hasData = state.photos.length > 0;
  const question = aggregation.questions[0];

  return (
    <div data-testid="home-page" className="mx-auto w-full max-w-6xl px-4 pb-24 pt-8 sm:px-6 md:pb-12 lg:px-8 lg:pt-10">
      <h1 className="text-3xl font-medium tracking-tight text-vintago-ink sm:text-5xl" style={{ fontFamily: "Outfit, sans-serif" }}>
        {hasData && !adding ? t("trips.your_trips") : t("home.title")}
      </h1>
      {!hasData && (
        <>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-vintago-ink-soft sm:text-lg">{t("home.lede")}</p>
          <a href="#upload" className="mt-6 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white shadow-sm transition-colors hover:bg-vintago-terracotta-light">
            {t("home.cta_add")} <ArrowRight size={18} aria-hidden="true" />
          </a>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {[
              [CalendarRange, t("home.benefit_trips_title"), t("home.benefit_trips_body")],
              [MapIcon, t("home.benefit_map_title"), t("home.benefit_map_body")],
              [ScanSearch, t("home.benefit_places_title"), t("home.benefit_places_body")],
            ].map(([Icon, title, body]) => (
              <article key={title} className="rounded-3xl border border-vintago-border/60 bg-vintago-surface p-4 sm:p-5">
                <Icon size={22} className="text-vintago-terracotta" aria-hidden="true" />
                <h2 className="mt-3 font-medium text-vintago-ink">{title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-vintago-ink-soft">{body}</p>
              </article>
            ))}
          </div>
        </>
      )}

      {question && !adding && (
        <section className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-5">
          <p className="font-medium text-amber-950">{t("trips.question", question.beforeLabel, question.afterLabel, Math.round(question.gapHours))}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => dispatch({ type: "SET_CORRECTIONS", corrections: answerBoundary(state.corrections, question.beforePhotoId, question.afterPhotoId, "same") })} className="min-h-[48px] rounded-full bg-vintago-terracotta px-5 py-3 font-medium text-white">{t("trips.yes_merge")}</button>
            <button type="button" onClick={() => dispatch({ type: "SET_CORRECTIONS", corrections: answerBoundary(state.corrections, question.beforePhotoId, question.afterPhotoId, "separate") })} className="min-h-[48px] rounded-full border border-amber-300 bg-white px-5 py-3 font-medium">{t("trips.no_separate")}</button>
          </div>
        </section>
      )}

      {hasData && !adding && (
        <section className="mt-6 grid gap-3 lg:grid-cols-2">
          {aggregation.trips.map((trip) => {
            const active = activeTrip?.key === trip.key;
            return (
              <article key={trip.key} className="flex min-w-0 flex-wrap items-center gap-3 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-5">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-xl font-medium text-vintago-ink">{trip.title}</h2>
                  <p className="mt-1 text-sm text-vintago-ink-soft">
                    {formatShortDate(trip.startAt, locale)}{trip.endAt && trip.endAt !== trip.startAt ? ` — ${formatShortDate(trip.endAt, locale)}` : ""} · {t("common.photo_count", trip.photos.length)}
                  </p>
                  {active && <p className="mt-1 text-sm font-medium text-vintago-moss">{t("trips.watching")}</p>}
                </div>
                <Link to="/photos" onClick={() => dispatch({ type: "SET_ACTIVE_TRIP", key: trip.key })} className={`inline-flex min-h-[48px] items-center gap-2 rounded-full px-5 py-3 font-medium ${active ? "bg-vintago-terracotta text-white" : "border border-vintago-border"}`}>
                  {active ? t("trips.review_photos") : t("trips.open")} <ArrowRight size={16} />
                </Link>
              </article>
            );
          })}
          {aggregation.home.photos.length > 0 && <p className="rounded-3xl bg-vintago-surface p-5 text-sm">{t("trips.home_photos")} · {t("common.photo_count", aggregation.home.photos.length)}</p>}
          {aggregation.inbox.photos.length > 0 && <p className="rounded-3xl bg-vintago-surface p-5 text-sm">{t("trips.inbox")} · {t("common.photo_count", aggregation.inbox.photos.length)}</p>}
        </section>
      )}

      <section id="upload" className="mx-auto mt-8 w-full max-w-4xl">
        {hasData && !adding && <h2 className="mb-3 text-xl font-medium">{t("trips.add_photos")}</h2>}
        <UploadDropzone />
        <p className="mt-3 text-sm text-vintago-ink-soft">{t("trips.privacy_names")}</p>
      </section>

      <section className="mt-6"><HomeSettings /></section>
      <PhotoProcessingState />
    </div>
  );
}
