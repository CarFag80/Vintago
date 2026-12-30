import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, Home, ImagePlus, MapPin, TriangleAlert, X } from "lucide-react";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatShortDate } from "@/lib/format";
import { specialContext, tripContext } from "@/lib/currentContext";
import { contextCoverPhoto, formatTripSubtitle, formatTripTitle, tripCoverPhoto, tripStopCount } from "@/lib/tripPresentation";
import PhotoPreview from "@/components/PhotoPreview";

function dateRange(trip, locale) {
  if (!trip?.startAt) return "";
  const start = formatShortDate(trip.startAt, locale);
  const end = trip.endAt && trip.endAt.slice(0, 10) !== trip.startAt.slice(0, 10)
    ? formatShortDate(trip.endAt, locale)
    : "";
  return end ? `${start} – ${end}` : start;
}

function Cover({ photo, kind }) {
  if (photo?.previewUrl && photo.previewStatus !== "unavailable") {
    return (
      <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-vintago-surface-container sm:h-16 sm:w-16">
        <PhotoPreview photo={photo} />
      </span>
    );
  }
  const Icon = kind === "inbox" ? TriangleAlert : kind === "home" ? Home : MapPin;
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-vintago-terracotta/10 text-vintago-terracotta sm:h-16 sm:w-16" aria-hidden="true">
      <Icon size={26} />
    </span>
  );
}

export default function TripBar() {
  const { state, dispatch, aggregation, activeTrip, currentContext } = useJourney();
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [flash, setFlash] = useState(false);
  const changeRef = useRef(null);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  const isTrip = currentContext?.kind === "trip" && activeTrip;
  const title = isTrip
    ? formatTripTitle(activeTrip, t)
    : currentContext?.kind === "inbox"
      ? t("trips.inbox")
      : currentContext?.kind === "home"
        ? t("trips.home_photos")
        : null;
  const subtitle = isTrip ? formatTripSubtitle(activeTrip, t) : "";
  const dates = isTrip ? dateRange(activeTrip, locale) : "";
  const photoCount = isTrip
    ? activeTrip.photos.length
    : currentContext?.kind === "inbox"
      ? aggregation.inbox.photos.length
      : currentContext?.kind === "home"
        ? aggregation.home.photos.length
        : 0;
  const stopCount = isTrip ? tripStopCount(activeTrip, state.stops) : 0;
  const cover = useMemo(
    () => (isTrip ? tripCoverPhoto(activeTrip) : contextCoverPhoto(currentContext, aggregation)),
    [isTrip, activeTrip, currentContext, aggregation]
  );

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const changeButton = changeRef.current;
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll(
        'button, a[href], [tabindex]:not([tabindex="-1"])'
      )].filter((element) => !element.disabled);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
      else changeButton?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!flash) return undefined;
    const timer = setTimeout(() => setFlash(false), 1400);
    return () => clearTimeout(timer);
  }, [flash]);

  if (!currentContext || !title) return null;

  const selectContext = (context, label, labelDates = "") => {
    dispatch({ type: "SET_CURRENT_CONTEXT", context });
    setOpen(false);
    setAnnouncement(t("context.opened_announce", label, labelDates));
    setFlash(true);
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  };

  const rowClass = (selected) =>
    `flex min-h-[72px] w-full items-center gap-3 rounded-3xl border p-3 text-left transition-colors sm:p-4 ${
      selected
        ? "border-vintago-terracotta bg-vintago-terracotta/10 ring-2 ring-vintago-terracotta/30"
        : "border-vintago-border/60 bg-white hover:bg-vintago-surface-container"
    }`;

  return (
    <>
      <section
        data-testid="current-context-header"
        aria-label={isTrip ? t("context.open_trip") : title}
        className={`sticky top-20 z-40 mb-4 flex min-w-0 items-center gap-3 rounded-[1.75rem] border bg-vintago-surface/95 p-3 shadow-sm backdrop-blur-xl transition-shadow sm:p-4 ${
          flash ? "border-vintago-terracotta ring-4 ring-vintago-terracotta/25" : "border-vintago-border/60"
        }`}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 rounded-3xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vintago-terracotta"
          aria-haspopup="dialog"
        >
          <Cover photo={cover} kind={currentContext.kind} />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-vintago-terracotta">
              {isTrip ? t("context.open_trip") : t("context.not_a_trip")}
            </span>
            <span className="block break-words text-xl font-semibold leading-tight text-vintago-ink sm:text-2xl" style={{ fontFamily: "Outfit, sans-serif" }}>
              {title}
            </span>
            {subtitle && <span className="mt-0.5 block break-words text-sm font-medium text-vintago-ink-soft">{subtitle}</span>}
            <span className="mt-0.5 block text-sm text-vintago-ink-soft">
              {[dates, t("common.photo_count", photoCount), isTrip ? t("common.stop_count", stopCount) : ""]
                .filter(Boolean).join(" · ")}
            </span>
          </span>
        </button>
        <button
          ref={changeRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          data-testid="context-change"
          className="inline-flex min-h-[52px] shrink-0 items-center gap-1 rounded-full bg-vintago-terracotta px-4 py-3 font-medium text-white hover:bg-vintago-terracotta-light sm:px-5"
        >
          {t("context.change")} <ChevronRight size={18} aria-hidden="true" />
        </button>
        <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
      </section>

      {open && (
        <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="context-selector-title"
            data-testid="context-selector"
            className="max-h-[88dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-[2rem] bg-vintago-sand p-4 shadow-2xl sm:rounded-[2rem] sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="context-selector-title" className="text-2xl font-semibold text-vintago-ink" style={{ fontFamily: "Outfit, sans-serif" }}>
                {t("context.choose")}
              </h2>
              <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label={t("common.close")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-vintago-surface text-vintago-ink-soft">
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            {aggregation.trips.length > 0 && (
              <>
                <h3 className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-vintago-ink-soft">{t("context.your_trips")}</h3>
                <div className="mt-2 space-y-2">
                  {aggregation.trips.map((trip) => {
                    const selected = currentContext.kind === "trip" && currentContext.key === trip.key;
                    const tripTitle = formatTripTitle(trip, t);
                    const tripSubtitle = formatTripSubtitle(trip, t);
                    const tripDates = dateRange(trip, locale);
                    return (
                      <button
                        key={trip.key}
                        type="button"
                        aria-current={selected ? "true" : undefined}
                        onClick={() => selectContext(tripContext(trip), tripTitle, tripDates)}
                        className={rowClass(selected)}
                      >
                        <Cover photo={tripCoverPhoto(trip)} kind="trip" />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-lg font-semibold leading-tight text-vintago-ink">{tripTitle}</span>
                          {tripSubtitle && <span className="mt-0.5 block break-words text-sm text-vintago-ink-soft">{tripSubtitle}</span>}
                          <span className="mt-0.5 block text-sm text-vintago-ink-soft">
                            {[tripDates, t("common.photo_count", trip.photos.length), t("common.stop_count", tripStopCount(trip, state.stops))].filter(Boolean).join(" · ")}
                          </span>
                          {selected && <span className="mt-1 block text-sm font-semibold text-vintago-terracotta">{t("context.open_now")}</span>}
                        </span>
                        {selected && <Check size={24} className="shrink-0 text-vintago-terracotta" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {(aggregation.inbox.photos.length > 0 || aggregation.home.photos.length > 0) && (
              <>
                <h3 className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-vintago-ink-soft">{t("context.not_trips")}</h3>
                <div className="mt-2 space-y-2">
                  {aggregation.inbox.photos.length > 0 && (() => {
                    const selected = currentContext.kind === "inbox";
                    return (
                      <button type="button" aria-current={selected ? "true" : undefined} onClick={() => selectContext(specialContext("inbox"), t("trips.inbox"))} className={rowClass(selected)}>
                        <Cover photo={contextCoverPhoto({ kind: "inbox" }, aggregation)} kind="inbox" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-lg font-semibold text-vintago-ink">{t("trips.inbox")}</span>
                          <span className="block text-sm text-vintago-ink-soft">{t("common.photo_count", aggregation.inbox.photos.length)} · {t("context.inbox_hint")}</span>
                          {selected && <span className="mt-1 block text-sm font-semibold text-vintago-terracotta">{t("context.open_now")}</span>}
                        </span>
                        {selected && <Check size={24} className="shrink-0 text-vintago-terracotta" aria-hidden="true" />}
                      </button>
                    );
                  })()}
                  {aggregation.home.photos.length > 0 && (() => {
                    const selected = currentContext.kind === "home";
                    return (
                      <button type="button" aria-current={selected ? "true" : undefined} onClick={() => selectContext(specialContext("home"), t("trips.home_photos"))} className={rowClass(selected)}>
                        <Cover photo={contextCoverPhoto({ kind: "home" }, aggregation)} kind="home" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-lg font-semibold text-vintago-ink">{t("trips.home_photos")}</span>
                          <span className="block text-sm text-vintago-ink-soft">{t("common.photo_count", aggregation.home.photos.length)} · {t("context.home_hint")}</span>
                          {selected && <span className="mt-1 block text-sm font-semibold text-vintago-terracotta">{t("context.open_now")}</span>}
                        </span>
                        {selected && <Check size={24} className="shrink-0 text-vintago-terracotta" aria-hidden="true" />}
                      </button>
                    );
                  })()}
                </div>
              </>
            )}

            <Link to="/add" onClick={() => setOpen(false)} className="mt-6 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white hover:bg-vintago-terracotta-light">
              <ImagePlus size={19} aria-hidden="true" /> {t("trips.add_photos")}
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
