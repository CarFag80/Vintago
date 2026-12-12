import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Loader2, MapPin, ScanSearch, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { uid } from "@/lib/format";
import { searchPlaces } from "@/lib/placeSearch";
import {
  DINO_RADIUS_OPTIONS_KM,
  groupPhotosAround,
  isRecognitionReady,
  rankCandidates,
  recognitionAreaProposal,
  roundSearchCenter,
  scoreCandidate,
} from "@/lib/dinoLogic";
import { findDinoCandidateSet } from "@/lib/dinoCandidates";
import { genericNatureLabel } from "@/lib/placeNaming";
import { visibleRecognitionResults } from "@/lib/recognitionResults";
import { embedImage, fetchReferenceBlob, loadDinoSession } from "@/lib/dinoModel";

function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DinoPanel({ photo, allPhotos = [], buttonLabel = null, secondary = false }) {
  const { state, dispatch } = useJourney();
  const { t, locale } = useI18n();
  const group = useMemo(() => groupPhotosAround(photo, allPhotos), [photo, allPhotos]);
  const usableGroup = useMemo(
    () => group.filter((item) => item.previewUrl && item.previewStatus !== "unavailable"),
    [group]
  );
  const proposedArea = useMemo(
    () => recognitionAreaProposal(photo, group, state.stops),
    [photo, group, state.stops]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(proposedArea?.name || "");
  const [placeResults, setPlaceResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState("idle");
  const [selectedArea, setSelectedArea] = useState(null);
  const [radiusKm, setRadiusKm] = useState(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState(null);
  const [results, setResults] = useState([]);
  const [comparedCount, setComparedCount] = useState(0);
  const [nearbyProposals, setNearbyProposals] = useState([]);
  const [limitations, setLimitations] = useState([]);
  const [placeType, setPlaceType] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [associatedName, setAssociatedName] = useState(null);
  const [showAllResults, setShowAllResults] = useState(false);
  const abortRef = useRef(null);
  const startedRef = useRef(null);

  const center = selectedArea?.center || null;
  const ready = isRecognitionReady(selectedArea, radiusKm);
  const disabledReason = !usableGroup.length
    ? t("dino.disabled_preview")
    : !selectedArea
      ? t("dino.disabled_locality")
      : !radiusKm
        ? t("dino.disabled_radius")
        : null;

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedRef.current) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const chooseArea = (area) => {
    setSelectedArea(area);
    // Sensible starting point for a city/area: famous central places
    // are usually within a few kilometres of the centre. The user can
    // widen it before recognising; widening is offered again on no match.
    setRadiusKm(5);
    setResults([]);
    setNearbyProposals([]);
    setError(null);
    setSelectedId(null);
  };

  const runPlaceSearch = async (event) => {
    event.preventDefault();
    setSearchStatus("searching");
    setPlaceResults([]);
    try {
      const found = await searchPlaces(query, locale);
      setPlaceResults(found);
      setSearchStatus(found.length ? "idle" : "empty");
    } catch {
      setPlaceResults([]);
      setSearchStatus("error");
    }
  };

  const runRecognition = async () => {
    if (running || disabledReason || !ready) return;
    const controller = new AbortController();
    abortRef.current = controller;
    startedRef.current = Date.now();
    setElapsed(0);
    setRunning(true);
    setError(null);
    setResults([]);
    setNearbyProposals([]);
    setLimitations([]);
    setComparedCount(0);
    setShowAllResults(false);
    setSelectedId(null);
    setAssociatedName(null);
    setProgress({ phase: "starting" });
    try {
      const genericFallback = photo.placeMunicipality ? {
        name: genericNatureLabel(placeType === "beach" ? "beach" : "place", photo.placeMunicipality),
        lat: center.lat, lng: center.lng,
      } : selectedArea ? {
        // Even if every candidate source fails, the area the user chose
        // stays selectable by name: never a dead end.
        name: selectedArea.name,
        lat: center.lat, lng: center.lng,
      } : null;
      const candidateSet = await findDinoCandidateSet({
        center, radiusKm, locale, signal: controller.signal, onProgress: setProgress,
        scope: "city",
        area: { center: selectedArea.center, city: selectedArea.name },
        placeType: placeType || undefined, genericFallback,
      });
      const candidates = candidateSet.candidates || [];
      const pendingNearby = [...(candidateSet.nearbyProposals || []), ...(candidateSet.genericFallback ? [candidateSet.genericFallback] : [])];
      const pendingLimitations = candidateSet.limitations || [];
      if (!candidates.length) {
        if (!pendingNearby.length) throw new Error("NO_CANDIDATES");
        setResults([]); setComparedCount(0);
        setNearbyProposals(pendingNearby);
        setLimitations(pendingLimitations);
        setProgress({ phase: "done" });
        return;
      }

      const runtime = await loadDinoSession(controller.signal, setProgress);
      const totalAnalysis =
        usableGroup.length +
        candidates.reduce((sum, candidate) => sum + candidate.references.length, 0);
      let analyzed = 0;
      const reportAnalysis = () => {
        analyzed += 1;
        setProgress({ phase: "analysis", current: analyzed, total: totalAnalysis });
      };

      setProgress({ phase: "analysis", current: 0, total: totalAnalysis });
      const photoEmbeddings = [];
      for (const item of usableGroup) {
        photoEmbeddings.push(await embedImage(runtime, item.previewUrl, controller.signal));
        reportAnalysis();
      }

      const scored = [];
      for (const candidate of candidates) {
        const referenceEmbeddings = [];
        for (const reference of candidate.references) {
          try {
            const blob = await fetchReferenceBlob(reference.url, controller.signal);
            referenceEmbeddings.push(await embedImage(runtime, blob, controller.signal));
          } catch (referenceError) {
            if (referenceError.name === "AbortError") throw referenceError;
            // A single broken reference image must not sink the search.
          }
          reportAnalysis();
        }
        if (referenceEmbeddings.length) {
          scored.push({
            ...candidate,
            referenceCount: referenceEmbeddings.length,
            score: scoreCandidate(photoEmbeddings, referenceEmbeddings),
          });
        }
      }
      if (!scored.length) {
        setResults([]); setComparedCount(0);
        setNearbyProposals(pendingNearby);
        setLimitations(pendingLimitations);
        setProgress({phase:"done"});
        return;
      }
      const ranked = rankCandidates(scored);
      setComparedCount(scored.length);
      setResults(ranked);
      setNearbyProposals(pendingNearby);
      setLimitations(pendingLimitations);
      setSelectedId(null);
      setProgress({ phase: "done" });
    } catch (runError) {
      setResults([]);
      setNearbyProposals([]);
      setLimitations([]);
      setSelectedId(null);
      if (runError.name === "AbortError") {
        setProgress(null);
        setError(t("dino.cancelled"));
      } else if (runError.message === "NO_CANDIDATES") {
        setError(t("dino.error_no_candidates"));
      } else if (runError.message === "NO_REFERENCES") {
        setError(t("dino.error_no_references"));
      } else {
        setError(t("dino.error_generic"));
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  const associate = (candidate) => {
    dispatch({
      type: "ASSOCIATE_STOP",
      photoIds: usableGroup.map((item) => item.id),
      stop: {
        id: uid("stop"),
        name: candidate.name,
        date: photo.dateTaken || null,
        lat: candidate.lat,
        lng: candidate.lng,
        photoIds: usableGroup.map((item) => item.id),
        source: "dino",
        sourceRef: candidate.sourceRef,
        confirmed: true,
        createdAt: new Date().toISOString(),
      },
    });
    setAssociatedName(candidate.name);
    toast.success(t("dino.toast_associated", candidate.name));
  };

  const progressText = () => {
    if (!progress) return "";
    switch (progress.phase) {
      case "starting":
        return t("dino.phase_starting");
      case "candidates":
        return t("dino.phase_candidates");
      case "references":
        return t("dino.phase_references", progress.current || 0, progress.total || 0);
      case "runtime":
        return t("dino.phase_runtime");
      case "model": {
        if (progress.cached) return t("dino.phase_model_cached");
        const loaded = progress.loaded || 0;
        const total = progress.total || 0;
        const percent = total ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
        return t("dino.phase_model", formatMb(loaded), formatMb(total), percent);
      }
      case "prepare":
        return t("dino.phase_prepare");
      case "analysis":
        return t("dino.phase_analysis", progress.current || 0, progress.total || 0);
      case "done":
        return t("dino.phase_done");
      default:
        return "";
    }
  };

  const progressPercent = () => {
    if (!progress) return 0;
    if (progress.phase === "model" && progress.total) {
      return Math.min(100, Math.round(((progress.loaded || 0) / progress.total) * 100));
    }
    if ((progress.phase === "references" || progress.phase === "analysis") && progress.total) {
      return Math.round(((progress.current || 0) / progress.total) * 100);
    }
    if (progress.phase === "done") return 100;
    return 12;
  };

  const visible = visibleRecognitionResults({
    running,
    results,
    nearbyProposals,
    expanded: showAllResults,
  });

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid={`dino-open-${photo.id}`}
        className={secondary
          ? "mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-4 py-2 text-sm font-medium text-vintago-ink-soft"
          : "mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-2.5 text-sm font-medium text-white"}
      >
        <ScanSearch size={16} />
        {buttonLabel || t("dino.button")}
      </button>
    );
  }

  return (
    <div
      className="mt-3 rounded-2xl border border-vintago-border/60 bg-vintago-surface p-3"
      data-testid={`dino-panel-${photo.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-vintago-ink">
            {t("dino.title")}
          </div>
          <div className="mt-0.5 text-xs text-vintago-ink-soft">
            {t("dino.group", group.length)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            abortRef.current?.abort();
            setOpen(false);
          }}
          aria-label={t("common.close")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-vintago-ink-soft"
        >
          <X size={18} />
        </button>
      </div>

      <p className="mt-2 text-sm text-vintago-ink-soft">{t("dino.download_note")}</p>
      <details>
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">
          {t("common.why")}
        </summary>
        <p className="pb-2 text-sm leading-relaxed text-vintago-ink-soft">{t("dino.privacy")}</p>
      </details>

      <div className="mt-2">
        <p className="text-base font-semibold text-vintago-ink">{t("dino.where_search")}</p>
        {proposedArea?.name && !selectedArea && (
          <p className="mt-1 text-sm text-vintago-ink-soft">{t("dino.area_proposed", proposedArea.name)}</p>
        )}
        {proposedArea?.center && !selectedArea && (
          <button
            type="button"
            onClick={() => chooseArea({ name: proposedArea.name || t("dino.photo_area"), center: proposedArea.center })}
            className="mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-vintago-moss bg-white px-5 py-3 font-medium text-vintago-ink"
          >
            <MapPin size={18} className="text-vintago-moss" />
            {proposedArea.name ? t("dino.use_area", proposedArea.name) : t("dino.use_photo_area")}
          </button>
        )}
        {!selectedArea && <form onSubmit={runPlaceSearch} className="mt-3">
          <label className="text-sm font-medium text-vintago-ink-soft" htmlFor={`dino-place-${photo.id}`}>
            {proposedArea?.center ? t("dino.other_area") : t("dino.locality_label")}
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <input
              id={`dino-place-${photo.id}`}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPlaceResults([]);
                setSearchStatus("idle");
                setSelectedArea(null);
              }}
              placeholder={t("dino.locality_placeholder")}
              className="min-h-[52px] flex-1 rounded-xl border border-vintago-border bg-white px-4 py-3 text-base text-vintago-ink"
            />
            <button
              type="submit"
              disabled={searchStatus === "searching" || query.trim().length < 2}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-vintago-ink px-5 py-3 text-sm font-medium text-white disabled:opacity-50"
            >
              <Search size={16} />
              {searchStatus === "searching" ? t("assign.searching") : t("assign.search_button")}
            </button>
          </div>
          <p className="mt-2 text-sm text-vintago-ink-soft">{t("dino.area_privacy")}</p>
          {searchStatus === "empty" && <p className="mt-2 text-sm text-vintago-ink-soft">{t("assign.no_results")}</p>}
          {searchStatus === "error" && <p className="mt-2 text-sm text-red-700">{t("assign.search_error")}</p>}
          {placeResults.length > 0 && (
            <div className="mt-2 space-y-2">
              {placeResults.map((place, index) => (
                <button
                  key={`${place.lat}-${place.lng}-${index}`}
                  type="button"
                  onClick={() => {
                    chooseArea({ name: place.name, center: roundSearchCenter(place) });
                    setQuery(place.name);
                    setPlaceResults([]);
                  }}
                  className="flex min-h-[56px] w-full items-center gap-2 rounded-xl bg-vintago-surface-container px-4 py-3 text-left text-base text-vintago-ink"
                >
                  <MapPin size={18} className="shrink-0 text-vintago-terracotta" />
                  <span>
                    <span className="font-medium">{place.name}</span>
                    {place.detail ? <span className="text-vintago-ink-soft"> · {place.detail}</span> : null}
                  </span>
                </button>
              ))}
            </div>
          )}
        </form>}
        {selectedArea && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-base font-medium text-vintago-moss">
              <Check size={18} /> {t("dino.area_selected", selectedArea.name)}
            </p>
            <button
              type="button"
              onClick={() => { setSelectedArea(null); setRadiusKm(null); setResults([]); setNearbyProposals([]); setError(null); }}
              className="min-h-[44px] rounded-full border border-vintago-border bg-white px-4 py-2 text-sm font-medium text-vintago-ink-soft"
            >
              {t("trips.change_area")}
            </button>
          </div>
        )}
      </div>

      {selectedArea && <details className="mt-3">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft" >{t("trips.other_options")}</summary>
        <label className="mt-2 block text-sm">{t("trips.place_type")}
          <select value={placeType} onChange={(e)=>setPlaceType(e.target.value)} className="mt-1 min-h-[48px] w-full rounded-xl border border-vintago-border bg-white px-3">
            <option value="">{t("trips.type_any")}</option><option value="beach">{t("trips.type_beach")}</option>
            <option value="church">{t("trips.type_church")}</option><option value="museum">{t("trips.type_museum")}</option><option value="theatre">{t("trips.type_theatre")}</option>
          </select></label>
        {placeType === "beach" && <p className="mt-2 text-sm text-vintago-ink-soft">{t("trips.limitation_natural")}</p>}
      </details>}
      {selectedArea && (
        <div className="mt-4">
          <p className="text-base font-semibold text-vintago-ink">
            {t("dino.radius_from_center", selectedArea.name)}
          </p>
          <div
            className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
            role="radiogroup"
            aria-label={t("dino.radius_from_center", selectedArea.name)}
          >
            {DINO_RADIUS_OPTIONS_KM.map((radius) => (
              <button
                key={radius}
                type="button"
                role="radio"
                aria-checked={radiusKm === radius}
                onClick={() => setRadiusKm(radius)}
                className={`min-h-[52px] rounded-full px-4 py-3 text-base font-medium ${
                  radiusKm === radius
                    ? "bg-vintago-moss text-white"
                    : "border border-vintago-border bg-white text-vintago-ink-soft"
                }`}
              >
                {radius} km
              </button>
            ))}
          </div>
          {radiusKm && (
            <p className="mt-2 text-sm text-vintago-ink-soft">
              {t("dino.radius_explain", radiusKm, selectedArea.name)}
            </p>
          )}
        </div>
      )}

      {selectedArea && radiusKm && <button
        type="button"
        onClick={runRecognition}
        disabled={running || Boolean(disabledReason) || !ready}
        data-testid={`dino-run-${photo.id}`}
        className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white disabled:cursor-not-allowed disabled:bg-vintago-border disabled:text-vintago-ink-soft"
      >
        {running ? <Loader2 size={18} className="animate-spin" /> : <ScanSearch size={18} />}
        {running ? t("dino.running") : results.length ? t("dino.retry") : t("dino.run")}
      </button>}
      {disabledReason && !running && (
        <p className="mt-1.5 text-sm text-vintago-ink-soft">{disabledReason}</p>
      )}

      {running && (
        <div className="mt-3" aria-live="polite">
          <div className="flex items-center justify-between gap-2 text-sm text-vintago-ink-soft">
            <span>{progressText()}</span>
            <span>{elapsed}s</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-vintago-surface-container">
            <div
              className="h-full rounded-full bg-vintago-moss transition-all"
              style={{ width: `${progressPercent()}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="mt-2 inline-flex min-h-[44px] items-center rounded-full border border-vintago-border bg-white px-5 py-2.5 text-sm font-medium text-vintago-ink-soft"
          >
            {t("common.cancel")}
          </button>
        </div>
      )}

      {error && !running && (
        <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      )}

      {!running && visible.results.length > 0 && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-vintago-ink-soft">
            {t("dino.compared", comparedCount, radiusKm)}
          </p>
          {visible.results.map((candidate) => {
            const candidateId = candidate.sourceRef || candidate.id;
            const selected = selectedId === candidateId;
            return (
              <article
                key={candidateId}
                onClick={() => setSelectedId(candidateId)}
                className={`rounded-2xl border p-3 ${
                  selected
                    ? "border-vintago-moss bg-vintago-moss/5"
                    : "border-vintago-border/60 bg-white"
                }`}
              >
                <div className="flex gap-3">
                  {candidate.references[0]?.url && (
                    <img
                      src={candidate.references[0].url}
                      alt=""
                      loading="lazy"
                      className="h-20 w-20 shrink-0 rounded-xl object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className="font-semibold leading-snug text-vintago-ink">
                      {candidate.rank}. {candidate.name}
                    </h3>
                    <p className="mt-0.5 text-sm text-vintago-ink-soft">
                      {t(
                        "dino.result_meta",
                        candidate.distanceKm?.toLocaleString(locale, {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        }),
                        candidate.referenceCount,
                        candidate.sources.join(" / ")
                      )}
                    </p>
                    <span
                      className={`mt-1.5 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                        candidate.confidence === "very_similar"
                          ? "bg-vintago-moss/15 text-vintago-moss"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {t(`dino.confidence_${candidate.confidence}`)} ·{" "}
                      {t("dino.similarity", candidate.score.toLocaleString(locale, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      }))}
                      {candidate.margin != null &&
                        ` · ${t("dino.margin", candidate.margin.toLocaleString(locale, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }))}`}
                    </span>
                  </div>
                </div>
                {candidate.referenceCount < 2 && (
                  <details>
                    <summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-vintago-ink-soft">
                      {t("common.details")}
                    </summary>
                    <p className="pb-1 text-sm text-vintago-ink-soft">{t("dino.weak_reference")}</p>
                  </details>
                )}
                {selected && associatedName !== candidate.name && <p className="mt-2 text-sm font-medium text-vintago-ink">{t("trips.selected_not_saved")}</p>}
                {associatedName === candidate.name && <p className="mt-2 flex items-center gap-2 font-medium text-vintago-moss"><Check size={18} /> {t("trips.saved_name", candidate.name)} <Link to="/map" className="underline">{t("nav.map")}</Link></p>}
              </article>
            );
          })}
        </div>
      )}

      {!running && (visible.results.length > 0 || visible.nearbyProposals.length > 0) && !associatedName && (
        <div className="mt-4 space-y-3">
          {visible.nearbyProposals.map((candidate) => {
            const candidateId = candidate.sourceRef || candidate.id || candidate.name;
            const selected = selectedId === candidateId;
            return <button key={candidateId} type="button" onClick={() => setSelectedId(candidateId)} className={`min-h-[52px] w-full rounded-2xl border p-3 text-left ${selected ? "border-vintago-ink bg-vintago-surface-container" : "border-vintago-border bg-white"}`}>
              <span className="block font-medium">{candidate.name}</span>
              <span className="block text-sm text-vintago-ink-soft">{candidate.matchBasis === "generic_fallback" ? t("trips.generic_fallback") : t("trips.nearby_proposal")}{candidate.distanceKm != null ? ` · ${candidate.distanceKm.toFixed(1)} km` : ""}</span>
              {selected && <span className="mt-1 block text-sm font-medium">{t("trips.selected_not_saved")}</span>}
            </button>;
          })}
          {selectedId && <button type="button" onClick={() => { const candidate=[...results,...nearbyProposals].find((c)=>(c.sourceRef||c.id||c.name)===selectedId); if(candidate) associate(candidate); }} className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white"><Check size={18} /> {t("trips.save_stop_name")}</button>}
          {(visible.hiddenCount > 0 || showAllResults) && visible.total > 5 && (
            <button type="button" onClick={() => setShowAllResults((value) => !value)} className="min-h-[44px] w-full rounded-full border border-vintago-border bg-white px-5 py-2 text-sm font-medium text-vintago-ink-soft">
              {showAllResults ? t("trips.show_less") : t("trips.show_more", visible.hiddenCount)}
            </button>
          )}
          <button type="button" onClick={() => { setResults([]); setNearbyProposals([]); setSelectedId(null); setError(t("trips.no_result")); }} className="min-h-[44px] w-full text-sm text-vintago-ink-soft">{t("trips.none_of_these")}</button>
        </div>
      )}
      {error && !running && !results.length && !nearbyProposals.length && (
        <div className="mt-3 grid gap-2">
          <button type="button" onClick={() => setRadiusKm((r)=>DINO_RADIUS_OPTIONS_KM.find((option)=>option>(r||0)) || 60)} className="min-h-[48px] rounded-full border border-vintago-border bg-white px-5 py-3 font-medium">{t("trips.widen")}</button>
          <button type="button" onClick={() => { setSelectedArea(null); setRadiusKm(null); setError(null); }} className="min-h-[48px] rounded-full border border-vintago-border bg-white px-5 py-3 font-medium">{t("trips.change_area")}</button>
        </div>
      )}
      {!running && limitations.length > 0 && <details className="mt-3"><summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-vintago-ink-soft">{t("common.details")}</summary><p className="text-sm text-vintago-ink-soft">{t("trips.limitation_plain")}</p></details>}
      <details className="mt-3">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-xs text-vintago-ink-soft">
          {t("dino.credits")}
        </summary>
        <p className="pb-2 text-xs leading-relaxed text-vintago-ink-soft">{t("dino.credits_body")}</p>
      </details>
    </div>
  );
}
