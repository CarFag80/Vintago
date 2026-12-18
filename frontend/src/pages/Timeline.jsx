import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Compass, Map as MapIcon, ScanSearch, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import EmptyState from "@/components/EmptyState";
import TimelineDayCard from "@/components/TimelineDayCard";
import PhotoProcessingState from "@/components/PhotoProcessingState";
import TripBar from "@/components/TripBar";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { answerBoundary, movePhotoToTrip, renameTrip } from "@/lib/aggregation";
import { contextForPhoto, sameContext, specialContext } from "@/lib/currentContext";
import { formatTripTitle } from "@/lib/tripPresentation";

function groupByDay(photos) {
  const map = new Map();
  [...photos].sort((a,b) => String(a.dateTaken||"").localeCompare(String(b.dateTaken||""))).forEach((p) => {
    const key = p.dayKey || "unknown";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(p);
  });
  return [...map.entries()].map(([dayKey, items]) => ({ dayKey, photos: items }));
}

export default function Timeline() {
  const { state, dispatch, aggregation, activeTrip, currentContext, currentContextPhotos } = useJourney();
  const { t } = useI18n();
  const [title, setTitle] = useState("");
  const [mergeKey, setMergeKey] = useState("");
  const [splitId, setSplitId] = useState("");
  const [movePhotoId, setMovePhotoId] = useState("");
  const [moveTarget, setMoveTarget] = useState("");
  const [searchParams] = useSearchParams();
  const focusedPhotoId = searchParams.get("photo");
  const justAdded = searchParams.get("added") === "1";
  const focusedTrip = focusedPhotoId
    ? aggregation.trips.find((trip) => trip.photoIds.includes(focusedPhotoId)) || null
    : null;
  const focusedContext = useMemo(
    () => contextForPhoto(focusedPhotoId, aggregation),
    [focusedPhotoId, aggregation]
  );
  const focusedExists = Boolean(focusedContext);
  const grouped = useMemo(() => groupByDay(currentContextPhotos || []), [currentContextPhotos]);

  // A focused photo declares its real context: opening it switches the
  // header to that trip/section instead of showing it inside another.
  useEffect(() => {
    if (focusedContext && !sameContext(currentContext, focusedContext)) {
      dispatch({ type: "SET_CURRENT_CONTEXT", context: focusedContext });
    }
  }, [dispatch, focusedContext, currentContext]);

  useEffect(() => {
    if (!focusedPhotoId || !focusedExists) return undefined;
    if (!sameContext(currentContext, focusedContext)) return undefined;
    const timer = setTimeout(() => {
      document.getElementById(`timeline-photo-${focusedPhotoId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => clearTimeout(timer);
  }, [currentContext, focusedContext, focusedExists, focusedPhotoId]);

  const otherTrips = aggregation.trips.filter((trip) => trip.key !== activeTrip?.key);
  const firstPlaceToCheck = (currentContextPhotos || []).find(
    (photo) => photo.placeProposal || !(photo.linkedStopIds || []).length
  );

  if (!state.photos.length) return <div className="empty-state-page mx-auto w-full max-w-4xl px-4 py-8 pb-6 sm:px-6 lg:pb-10"><EmptyState icon={Compass} title={t("timeline.empty_title")} description={t("timeline.empty_body")} actionLabel={t("trips.add_photos")} actionTo="/add" testId="timeline-empty" /></div>;

  const merge = () => {
    const target = aggregation.trips.find((trip) => trip.key === mergeKey);
    if (!target || !activeTrip) return;
    const ordered = [activeTrip, target].sort((a,b) => String(a.startAt).localeCompare(String(b.startAt)));
    dispatch({ type: "SET_CORRECTIONS", corrections: answerBoundary(state.corrections, ordered[0].photos[ordered[0].photos.length-1].id, ordered[1].photos[0].id, "same") });
    setMergeKey("");
  };

  const pageTitle = currentContext?.kind === "trip"
    ? t("context.trip_photos")
    : currentContext?.kind === "inbox"
      ? t("context.inbox_photos")
      : t("context.home_photos_title");

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 pb-6 sm:px-6 lg:pb-10 lg:px-8 lg:py-8" data-testid="timeline-page">
      <TripBar />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-medium text-vintago-ink sm:text-3xl" style={{ fontFamily: "Outfit, sans-serif" }}>{pageTitle}</h1>
        {currentContext?.kind === "trip" && (firstPlaceToCheck ? (
          <Link to={`/photos?photo=${encodeURIComponent(firstPlaceToCheck.id)}`} className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white hover:bg-vintago-terracotta-light">
            <ScanSearch size={18} aria-hidden="true" /> {t("context.check_places")}
          </Link>
        ) : (
          <Link to="/map" className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white hover:bg-vintago-terracotta-light">
            <MapIcon size={18} aria-hidden="true" /> {t("photo.view_map")}
          </Link>
        ))}
      </div>

      {justAdded && focusedExists && (
        <p role="status" className="mb-5 rounded-2xl border border-vintago-moss/30 bg-vintago-moss/10 px-4 py-3 font-medium text-vintago-ink">
          {focusedTrip ? t("timeline.just_added_in", formatTripTitle(focusedTrip, t)) : focusedContext?.kind === "home" ? t("timeline.just_added_home") : t("timeline.just_added_inbox")}
        </p>
      )}

      {currentContext?.kind !== "inbox" && aggregation.inbox.photos.length > 0 && (
        <button
          type="button"
          onClick={() => {
            dispatch({ type: "SET_CURRENT_CONTEXT", context: specialContext("inbox") });
            requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
          }}
          className="mb-5 flex min-h-[56px] w-full items-center gap-3 rounded-3xl border border-amber-300 bg-amber-50 px-4 py-3 text-left font-medium text-amber-950"
        >
          <TriangleAlert size={20} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{t("context.inbox_strip", aggregation.inbox.photos.length)}</span>
          <span className="shrink-0 font-semibold text-vintago-terracotta">{t("context.open_section")}</span>
        </button>
      )}

      <div className="space-y-5">
        {grouped.map((g) => <TimelineDayCard key={g.dayKey} dayKey={g.dayKey} photos={g.photos} focusedPhotoId={focusedPhotoId} />)}
      </div>

      {activeTrip && currentContext?.kind === "trip" && (
        <details className="mt-8 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-5">
          <summary className="flex min-h-[44px] cursor-pointer items-center font-medium">{t("context.other_options_trip", formatTripTitle(activeTrip, t))}</summary>
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <label className="text-sm font-medium">{t("trips.rename")}<input value={title} onChange={(e)=>setTitle(e.target.value)} placeholder={formatTripTitle(activeTrip, t)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4" /></label>
              {activeTrip.automaticTitle && <p className="mt-1 text-sm text-vintago-ink-soft">{t("context.automatic_title", activeTrip.automaticTitle)}</p>}
              <button disabled={!title.trim()} onClick={() => { dispatch({type:"SET_TITLES", titles: renameTrip(state.titles, activeTrip.key, title.trim())}); toast.success(t("trips.saved_name", title.trim())); setTitle(""); }} className="mt-2 min-h-[48px] rounded-full bg-vintago-moss px-5 py-3 font-medium text-white disabled:opacity-50">{t("trips.rename_save")}</button>
              <button onClick={() => dispatch({type:"SET_TITLES", titles: renameTrip(state.titles, activeTrip.key, null)})} className="ml-2 min-h-[44px] text-sm">{t("trips.auto_title")}</button>
            </div>
            {otherTrips.length > 0 && <div>
              <label className="text-sm font-medium">{t("trips.merge_with")}<select value={mergeKey} onChange={(e)=>setMergeKey(e.target.value)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4"><option value="">{t("trips.choose_trip")}</option>{otherTrips.map((trip)=><option key={trip.key} value={trip.key}>{formatTripTitle(trip, t)}</option>)}</select></label>
              <button disabled={!mergeKey} onClick={merge} className="mt-2 min-h-[48px] rounded-full border border-vintago-border px-5 py-3 font-medium disabled:opacity-50">{t("trips.apply")}</button>
            </div>}
            <div>
              <label className="text-sm font-medium">{t("trips.split_here")}<select value={splitId} onChange={(e)=>setSplitId(e.target.value)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4"><option value="">{t("trips.choose_trip")}</option>{activeTrip.photos.slice(1).map((p)=><option key={p.id} value={p.id}>{p.fileName}</option>)}</select></label>
              <button disabled={!splitId} onClick={() => { dispatch({type:"SET_CORRECTIONS", corrections:{...state.corrections, splitAt:[...new Set([...(state.corrections.splitAt||[]), splitId])]}}); setSplitId(""); }} className="mt-2 min-h-[48px] rounded-full border border-vintago-border px-5 py-3 font-medium disabled:opacity-50">{t("trips.apply")}</button>
            </div>
            {otherTrips.length > 0 && <div>
              <div className="text-sm font-medium">{t("trips.move_photo")}</div>
              <select value={movePhotoId} onChange={(e)=>setMovePhotoId(e.target.value)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4"><option value="">{t("common.photo_count", activeTrip.photos.length)}</option>{activeTrip.photos.map((p)=><option key={p.id} value={p.id}>{p.fileName}</option>)}</select>
              <select value={moveTarget} onChange={(e)=>setMoveTarget(e.target.value)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4"><option value="">{t("trips.choose_trip")}</option>{otherTrips.map((trip)=><option key={trip.key} value={trip.key}>{formatTripTitle(trip, t)}</option>)}</select>
              <button disabled={!movePhotoId || !moveTarget} onClick={() => { dispatch({type:"SET_CORRECTIONS", corrections: movePhotoToTrip(state.corrections, movePhotoId, moveTarget)}); setMovePhotoId(""); setMoveTarget(""); }} className="mt-2 min-h-[48px] rounded-full border border-vintago-border px-5 py-3 font-medium disabled:opacity-50">{t("trips.apply")}</button>
            </div>}
          </div>
        </details>
      )}
      <PhotoProcessingState />
    </div>
  );
}
