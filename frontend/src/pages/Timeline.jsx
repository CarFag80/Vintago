import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Compass } from "lucide-react";
import { toast } from "sonner";
import EmptyState from "@/components/EmptyState";
import TimelineDayCard from "@/components/TimelineDayCard";
import PhotoProcessingState from "@/components/PhotoProcessingState";
import TripBar from "@/components/TripBar";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { answerBoundary, movePhotoToTrip, renameTrip } from "@/lib/aggregation";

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
  const { state, dispatch, aggregation, activeTrip } = useJourney();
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
  const focusedInInbox = Boolean(focusedPhotoId && aggregation.inbox.photoIds.includes(focusedPhotoId));
  const focusedInHome = Boolean(focusedPhotoId && aggregation.home.photoIds.includes(focusedPhotoId));
  const focusedExists = Boolean(focusedTrip || focusedInInbox || focusedInHome);
  const grouped = useMemo(() => groupByDay(activeTrip?.photos || []), [activeTrip]);

  useEffect(() => {
    if (focusedTrip && state.activeTripKey !== focusedTrip.key) {
      dispatch({ type: "SET_ACTIVE_TRIP", key: focusedTrip.key });
    }
  }, [dispatch, focusedTrip, state.activeTripKey]);

  useEffect(() => {
    if (!focusedPhotoId || !focusedExists) return undefined;
    if (focusedTrip && activeTrip?.key !== focusedTrip.key) return undefined;
    const timer = setTimeout(() => {
      document.getElementById(`timeline-photo-${focusedPhotoId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => clearTimeout(timer);
  }, [activeTrip?.key, focusedExists, focusedPhotoId, focusedTrip]);
  const otherTrips = aggregation.trips.filter((trip) => trip.key !== activeTrip?.key);

  if (!state.photos.length) return <div className="mx-auto max-w-4xl px-4 py-12 pb-28 lg:pb-12"><EmptyState icon={Compass} title={t("timeline.empty_title")} description={t("timeline.empty_body")} actionLabel={t("trips.add_photos")} actionTo="/add" testId="timeline-empty" /></div>;

  const merge = () => {
    const target = aggregation.trips.find((trip) => trip.key === mergeKey);
    if (!target || !activeTrip) return;
    const ordered = [activeTrip, target].sort((a,b) => String(a.startAt).localeCompare(String(b.startAt)));
    dispatch({ type: "SET_CORRECTIONS", corrections: answerBoundary(state.corrections, ordered[0].photos[ordered[0].photos.length-1].id, ordered[1].photos[0].id, "same") });
    setMergeKey("");
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 pb-28 sm:px-6 lg:pb-12 lg:px-8 lg:py-8" data-testid="timeline-page">
      <h1 className="mb-5 text-3xl font-medium text-vintago-ink sm:text-4xl" style={{ fontFamily: "Outfit, sans-serif" }}>{t("nav.timeline")}</h1>
      <TripBar />
      {justAdded && focusedExists && (
        <p role="status" className="mb-5 rounded-2xl border border-vintago-moss/30 bg-vintago-moss/10 px-4 py-3 font-medium text-vintago-ink">
          {focusedTrip ? t("timeline.just_added_in", focusedTrip.title) : focusedInInbox ? t("timeline.just_added_inbox") : t("timeline.just_added_home")}
        </p>
      )}
      <div className="space-y-5">
        {grouped.map((g) => <TimelineDayCard key={g.dayKey} dayKey={g.dayKey} photos={g.photos} focusedPhotoId={focusedPhotoId} />)}
      </div>

      {aggregation.inbox.photos.length > 0 && <section className="mt-8"><h2 className="mb-3 text-xl font-medium">{t("trips.inbox")}</h2>{groupByDay(aggregation.inbox.photos).map((g)=><TimelineDayCard key={g.dayKey} dayKey={g.dayKey} photos={g.photos} focusedPhotoId={focusedPhotoId} />)}</section>}
      {aggregation.home.photos.length > 0 && <section className="mt-8"><h2 className="mb-3 text-xl font-medium">{t("trips.home_photos")}</h2>{groupByDay(aggregation.home.photos).map((g)=><TimelineDayCard key={g.dayKey} dayKey={g.dayKey} photos={g.photos} focusedPhotoId={focusedPhotoId} />)}</section>}

      {activeTrip && (
        <details className="mt-8 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-5">
          <summary className="flex min-h-[44px] cursor-pointer items-center font-medium">{t("trips.other_options")}</summary>
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <label className="text-sm font-medium">{t("trips.rename")}<input value={title} onChange={(e)=>setTitle(e.target.value)} placeholder={activeTrip.title} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4" /></label>
              <button disabled={!title.trim()} onClick={() => { dispatch({type:"SET_TITLES", titles: renameTrip(state.titles, activeTrip.key, title.trim())}); toast.success(t("trips.saved_name", title.trim())); setTitle(""); }} className="mt-2 min-h-[48px] rounded-full bg-vintago-moss px-5 py-3 font-medium text-white disabled:opacity-50">{t("trips.rename_save")}</button>
              <button onClick={() => dispatch({type:"SET_TITLES", titles: renameTrip(state.titles, activeTrip.key, null)})} className="ml-2 min-h-[44px] text-sm">{t("trips.auto_title")}</button>
            </div>
            {otherTrips.length > 0 && <div>
              <label className="text-sm font-medium">{t("trips.merge_with")}<select value={mergeKey} onChange={(e)=>setMergeKey(e.target.value)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4"><option value="">{t("trips.choose_trip")}</option>{otherTrips.map((trip)=><option key={trip.key} value={trip.key}>{trip.title}</option>)}</select></label>
              <button disabled={!mergeKey} onClick={merge} className="mt-2 min-h-[48px] rounded-full border border-vintago-border px-5 py-3 font-medium disabled:opacity-50">{t("trips.apply")}</button>
            </div>}
            <div>
              <label className="text-sm font-medium">{t("trips.split_here")}<select value={splitId} onChange={(e)=>setSplitId(e.target.value)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4"><option value="">{t("trips.choose_trip")}</option>{activeTrip.photos.slice(1).map((p)=><option key={p.id} value={p.id}>{p.fileName}</option>)}</select></label>
              <button disabled={!splitId} onClick={() => { dispatch({type:"SET_CORRECTIONS", corrections:{...state.corrections, splitAt:[...new Set([...(state.corrections.splitAt||[]), splitId])]}}); setSplitId(""); }} className="mt-2 min-h-[48px] rounded-full border border-vintago-border px-5 py-3 font-medium disabled:opacity-50">{t("trips.apply")}</button>
            </div>
            {otherTrips.length > 0 && <div>
              <div className="text-sm font-medium">{t("trips.move_photo")}</div>
              <select value={movePhotoId} onChange={(e)=>setMovePhotoId(e.target.value)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4"><option value="">{t("common.photo_count", activeTrip.photos.length)}</option>{activeTrip.photos.map((p)=><option key={p.id} value={p.id}>{p.fileName}</option>)}</select>
              <select value={moveTarget} onChange={(e)=>setMoveTarget(e.target.value)} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4"><option value="">{t("trips.choose_trip")}</option>{otherTrips.map((trip)=><option key={trip.key} value={trip.key}>{trip.title}</option>)}</select>
              <button disabled={!movePhotoId || !moveTarget} onClick={() => { dispatch({type:"SET_CORRECTIONS", corrections: movePhotoToTrip(state.corrections, movePhotoId, moveTarget)}); setMovePhotoId(""); setMoveTarget(""); }} className="mt-2 min-h-[48px] rounded-full border border-vintago-border px-5 py-3 font-medium disabled:opacity-50">{t("trips.apply")}</button>
            </div>}
          </div>
        </details>
      )}
      <PhotoProcessingState />
    </div>
  );
}
