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
import { buildPlaceProposal, isRealPlaceName } from "@/lib/placeProposal";
import PlaceAssigner from "@/components/PlaceAssigner";
import PlaceProposalCard from "@/components/PlaceProposalCard";
import PlacePropagationOffer from "@/components/PlacePropagationOffer";
import { embedImage, fetchReferenceBlob, loadDinoSession } from "@/lib/dinoModel";
import { nextPhotoToFix } from "@/lib/nextPhotoToFix";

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
  const [selectedAreaSource, setSelectedAreaSource] = useState("searched_area");
  const [localProposal, setLocalProposal] = useState(null);
  const [associatedName, setAssociatedName] = useState(null);
  const [associatedStop, setAssociatedStop] = useState(null);
  const [deferred, setDeferred] = useState(false);
  const [noProposal, setNoProposal] = useState(false);
  const abortRef = useRef(null);
  const resultRef = useRef(null);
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

  // Recognition changes the height of this card and of sibling cards in
  // the same set. Without re-anchoring, the browser keeps the old scroll
  // offset and the user lands at a seemingly random place. Keep the
  // result of the current photo in view when it appears or is saved.
  useEffect(() => {
    if (running || (!localProposal && !noProposal && !associatedName && !deferred)) return undefined;
    const timer = setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => clearTimeout(timer);
  }, [running, localProposal, noProposal, associatedName, deferred]);

  const chooseArea = (area, source = "searched_area") => {
    setSelectedArea(area);
    setSelectedAreaSource(source);
    // Sensible starting point for a city/area: famous central places
    // are usually within a few kilometres of the centre. The user can
    // widen it before recognising; widening is offered again on no match.
    setRadiusKm(5);
    setResults([]);
    setNearbyProposals([]);
    setError(null);
    setLocalProposal(null);
    setAssociatedName(null);
    setDeferred(false);
    setNoProposal(false);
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

  const publishProposal = (ranked, pendingNearby) => {
    const ordered = visibleRecognitionResults({
      running: false,
      results: ranked,
      nearbyProposals: pendingNearby,
      expanded: true,
    });
    const proposal = buildPlaceProposal(
      [...ordered.results, ...ordered.nearbyProposals],
      {
        areaName: selectedArea?.name || null,
        areaLocality: selectedArea?.locality || photo.placeLocality || null,
        areaMunicipality: selectedArea?.municipality || photo.placeMunicipality || null,
        areaSource: selectedAreaSource,
        photoHasGps: Boolean(photo.gps),
      }
    );
    setLocalProposal(proposal);
    setNoProposal(!proposal);
    if (proposal) {
      dispatch({
        type: "SET_PLACE_PROPOSAL",
        photoIds: usableGroup.map((item) => item.id),
        proposal,
      });
    }
    return proposal;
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
    setLocalProposal(null);
    setAssociatedName(null);
    setDeferred(false);
    setNoProposal(false);
    setProgress({ phase: "starting" });
    try {
      const genericFallback = isRealPlaceName(photo.placeMunicipality) ? {
        name: genericNatureLabel(placeType === "beach" ? "beach" : "place", photo.placeMunicipality.trim()),
        locality: photo.placeLocality || photo.placeMunicipality.trim(),
        municipality: photo.placeMunicipality.trim(),
        lat: center.lat, lng: center.lng,
      } : isRealPlaceName(selectedArea?.name) ? {
        // A real area name chosen by the user stays selectable. An
        // unnamed trip-context centre never becomes a fake place name.
        name: selectedArea.name.trim(),
        locality: selectedArea.locality || selectedArea.name.trim(),
        municipality: selectedArea.municipality || selectedArea.locality || selectedArea.name.trim(),
        lat: center.lat, lng: center.lng,
      } : null;
      const candidateSet = await findDinoCandidateSet({
        center, radiusKm, locale, signal: controller.signal, onProgress: setProgress,
        scope: "city",
        area: { center: selectedArea.center, city: isRealPlaceName(selectedArea.name) ? selectedArea.name.trim() : null },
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
        publishProposal([], pendingNearby);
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
        publishProposal([], pendingNearby);
        setProgress({phase:"done"});
        return;
      }
      const ranked = rankCandidates(scored, { photoGps: photo.gps || null });
      setComparedCount(scored.length);
      setResults(ranked);
      setNearbyProposals(pendingNearby);
      setLimitations(pendingLimitations);
      publishProposal(ranked, pendingNearby);
      setProgress({ phase: "done" });
    } catch (runError) {
      setResults([]);
      setNearbyProposals([]);
      setLimitations([]);
      setLocalProposal(null);
      if (runError.name === "AbortError") {
        setProgress(null);
        setError(t("dino.cancelled"));
      } else if (runError.message === "NO_CANDIDATES") {
        setNoProposal(true);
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

  const handleProposalSaved = (candidate) => {
    setAssociatedName(candidate.name);
    setAssociatedStop(candidate?.id && candidate?.lat != null ? candidate : null);
    setLocalProposal(null);
    setDeferred(false);
    setNoProposal(false);
  };

  const handleProposalDeferred = () => {
    setLocalProposal(null);
    setResults([]);
    setNearbyProposals([]);
    setAssociatedName(null);
    setNoProposal(false);
    setDeferred(true);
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
        {isRealPlaceName(proposedArea?.name) && !selectedArea && (
          <p className="mt-1 text-sm text-vintago-ink-soft">{t("dino.area_proposed", proposedArea.name)}</p>
        )}
        {proposedArea?.center && !selectedArea && (
          <button
            type="button"
            onClick={() => chooseArea({ name: isRealPlaceName(proposedArea.name) ? proposedArea.name.trim() : null, locality: proposedArea.locality || null, municipality: proposedArea.municipality || null, center: proposedArea.center }, proposedArea.source || "trip_context")}
            className="mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-vintago-moss bg-white px-5 py-3 font-medium text-vintago-ink"
          >
            <MapPin size={18} className="text-vintago-moss" />
            {isRealPlaceName(proposedArea.name) ? t("dino.use_area", proposedArea.name) : ["photo_place", "linked_place"].includes(proposedArea.source) ? t("dino.use_photo_position") : t("dino.use_context_area")}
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
                    chooseArea({ name: isRealPlaceName(place.name) ? place.name.trim() : null, locality: place.locality || null, municipality: place.municipality || place.locality || null, kind: place.kind || null, center: roundSearchCenter(place) });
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
              <Check size={18} /> {isRealPlaceName(selectedArea.name) ? t("dino.area_selected", selectedArea.name) : ["photo_place", "linked_place"].includes(selectedAreaSource) ? t("dino.area_selected_position") : t("dino.area_selected_context")}
            </p>
            <button
              type="button"
              onClick={() => { setSelectedArea(null); setRadiusKm(null); setResults([]); setNearbyProposals([]); setError(null); setNoProposal(false); }}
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
            {isRealPlaceName(selectedArea.name) ? t("dino.radius_from_center", selectedArea.name) : t("dino.radius_from_there")}
          </p>
          <div
            className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
            role="radiogroup"
            aria-label={isRealPlaceName(selectedArea.name) ? t("dino.radius_from_center", selectedArea.name) : t("dino.radius_from_there")}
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
              {isRealPlaceName(selectedArea.name) ? t("dino.radius_explain", radiusKm, selectedArea.name) : t("dino.radius_explain_there", radiusKm)}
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

      {!running && noProposal && !associatedName && !deferred && (
        <section ref={resultRef} className="mt-4 scroll-mt-24 rounded-2xl border border-vintago-border bg-white p-4" role="status" data-testid={`dino-no-proposal-${photo.id}`}>
          <h3 className="font-semibold text-vintago-ink">{t("dino.no_proposal_title")}</h3>
          <p className="mt-1 text-sm leading-relaxed text-vintago-ink-soft">{t("dino.no_proposal_body")}</p>
          <PlaceAssigner photo={photo} dayPhotos={allPhotos} targetPhotoIds={usableGroup.map((item) => item.id)} onSaved={handleProposalSaved} />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => { setRadiusKm((r) => DINO_RADIUS_OPTIONS_KM.find((option) => option > (r || 0)) || 60); setNoProposal(false); }} className="min-h-[48px] rounded-full border border-vintago-border bg-white px-5 py-3 font-medium">{t("trips.widen")}</button>
            <button type="button" onClick={() => { setSelectedArea(null); setRadiusKm(null); setError(null); setNoProposal(false); }} className="min-h-[48px] rounded-full border border-vintago-border bg-white px-5 py-3 font-medium">{t("trips.change_area")}</button>
          </div>
          <button type="button" onClick={handleProposalDeferred} className="mt-2 min-h-[44px] w-full px-4 py-2 text-sm font-medium text-vintago-ink-soft">{t("proposal.leave_for_now")}</button>
        </section>
      )}

      {!running && localProposal && !associatedName && (
        <div ref={resultRef} className="scroll-mt-24">
        <PlaceProposalCard
          photo={photo}
          proposal={localProposal}
          targetPhotoIds={usableGroup.map((item) => item.id)}
          dayPhotos={usableGroup}
          onSaved={handleProposalSaved}
          onDeferred={handleProposalDeferred}
        />
        </div>
      )}

      {!running && associatedName && (
        <div ref={resultRef} className="mt-4 scroll-mt-24 rounded-2xl border border-vintago-moss/30 bg-vintago-moss/10 p-4" role="status">
          <p className="flex items-center gap-2 font-semibold text-vintago-ink">
            <Check size={20} /> {t("proposal.saved", associatedName)}
          </p>
          {(() => { const next = nextPhotoToFix(allPhotos, photo.id, usableGroup.map((item) => item.id)); return next ? (
            <Link to={`/photos?photo=${encodeURIComponent(next.id)}`} className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-full bg-vintago-terracotta px-5 py-3 font-medium text-white">
              {t("photo.next_to_fix")}
            </Link>
          ) : null; })()}
          <Link to={`/map?photo=${encodeURIComponent(photo.id)}`} className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-full bg-vintago-moss px-5 py-3 font-medium text-white">
            {t("photo.view_map")}
          </Link>
          {associatedStop && <PlacePropagationOffer photo={photo} stop={associatedStop} excludeIds={usableGroup.map((item) => item.id)} />}
          <button type="button" onClick={() => { setAssociatedName(null); setAssociatedStop(null); }} className="mt-2 min-h-[44px] w-full rounded-full px-4 py-2 text-sm font-medium text-vintago-muted underline">
            {t("photo.change_place")}
          </button>
        </div>
      )}

      {!running && deferred && !associatedName && (
        <p ref={resultRef} className="mt-4 scroll-mt-24 rounded-2xl bg-vintago-cream p-4 text-sm text-vintago-muted" role="status">
          {t("proposal.without_place")}
        </p>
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
