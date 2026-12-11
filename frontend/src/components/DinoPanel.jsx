import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Loader2, MapPin, ScanSearch, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { uid } from "@/lib/format";
import { searchPlaces } from "@/lib/placeSearch";
import {
  contextSearchCenter,
  groupPhotosAround,
  rankCandidates,
  roundSearchCenter,
  scoreCandidate,
} from "@/lib/dinoLogic";
import { findDinoCandidates } from "@/lib/dinoCandidates";
import { embedImage, fetchReferenceBlob, loadDinoSession } from "@/lib/dinoModel";

function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DinoPanel({ photo, allPhotos = [] }) {
  const { state, dispatch } = useJourney();
  const { t, locale } = useI18n();
  const testMode = Boolean(photo.gps);
  const group = useMemo(() => groupPhotosAround(photo, allPhotos), [photo, allPhotos]);
  const usableGroup = useMemo(
    () => group.filter((item) => item.previewUrl && item.previewStatus !== "unavailable"),
    [group]
  );
  const contextCenter = useMemo(
    () => (testMode ? null : contextSearchCenter(photo, group, state.stops)),
    [testMode, photo, group, state.stops]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [placeResults, setPlaceResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState("idle");
  const [searchedCenter, setSearchedCenter] = useState(null);
  const [radiusKm, setRadiusKm] = useState(15);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState(null);
  const [results, setResults] = useState([]);
  const [comparedCount, setComparedCount] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [pendingAssociateId, setPendingAssociateId] = useState(null);
  const [associatedName, setAssociatedName] = useState(null);
  const abortRef = useRef(null);
  const startedRef = useRef(null);

  const center = searchedCenter || contextCenter;
  const disabledReason = !usableGroup.length
    ? t("dino.disabled_preview")
    : !center
      ? t("dino.disabled_locality")
      : null;

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedRef.current) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const runPlaceSearch = async (event) => {
    event.preventDefault();
    setSearchStatus("searching");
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
    if (running || disabledReason) return;
    const controller = new AbortController();
    abortRef.current = controller;
    startedRef.current = Date.now();
    setElapsed(0);
    setRunning(true);
    setError(null);
    setResults([]);
    setSelectedId(null);
    setPendingAssociateId(null);
    setAssociatedName(null);
    setProgress({ phase: "starting" });
    try {
      const candidates = await findDinoCandidates({
        center,
        radiusKm,
        locale,
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (!candidates.length) throw new Error("NO_CANDIDATES");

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
      if (!scored.length) throw new Error("NO_REFERENCES");
      const ranked = rankCandidates(scored).slice(0, 5);
      setComparedCount(scored.length);
      setResults(ranked);
      setSelectedId(ranked[0]?.sourceRef || ranked[0]?.id || null);
      setProgress({ phase: "done" });
    } catch (runError) {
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
      photoIds: group.map((item) => item.id),
      stop: {
        id: uid("stop"),
        name: candidate.name,
        date: photo.dateTaken || null,
        lat: candidate.lat,
        lng: candidate.lng,
        photoIds: group.map((item) => item.id),
        source: "dino",
        sourceRef: candidate.sourceRef,
        confirmed: true,
        createdAt: new Date().toISOString(),
      },
    });
    setAssociatedName(candidate.name);
    setPendingAssociateId(null);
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

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid={`dino-open-${photo.id}`}
        className={
          testMode
            ? "mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-4 py-2.5 text-sm font-medium text-vintago-ink-soft"
            : "mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-2.5 text-sm font-medium text-white"
        }
      >
        <ScanSearch size={16} />
        {testMode ? t("dino.test_button") : t("dino.button")}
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
            {testMode ? t("dino.test_title") : t("dino.title")}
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

      {testMode && (
        <span className="mt-2 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">
          {t("dino.test_ignored")}
        </span>
      )}

      <p className="mt-2 text-sm text-vintago-ink-soft">{t("dino.download_note")}</p>
      <details>
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">
          {t("common.why")}
        </summary>
        <p className="pb-2 text-sm leading-relaxed text-vintago-ink-soft">{t("dino.privacy")}</p>
      </details>

      {contextCenter && !searchedCenter ? (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-vintago-ink-soft">
          <MapPin size={15} className="text-vintago-moss" />
          {t("dino.context_area")}
        </p>
      ) : (
        <form onSubmit={runPlaceSearch} className="mt-1">
          <label className="text-sm font-medium text-vintago-ink-soft" htmlFor={`dino-place-${photo.id}`}>
            {t("dino.locality_label")}
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <input
              id={`dino-place-${photo.id}`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("dino.locality_placeholder")}
              className="min-h-[44px] flex-1 rounded-xl border border-vintago-border bg-white px-3 py-2 text-base text-vintago-ink"
            />
            <button
              type="submit"
              disabled={searchStatus === "searching" || query.trim().length < 2}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-vintago-ink px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
            >
              <Search size={16} />
              {searchStatus === "searching" ? t("assign.searching") : t("assign.search_button")}
            </button>
          </div>
          {searchStatus === "empty" && <p className="mt-2 text-sm text-vintago-ink-soft">{t("assign.no_results")}</p>}
          {searchStatus === "error" && <p className="mt-2 text-sm text-red-700">{t("assign.search_error")}</p>}
          {placeResults.length > 0 && (
            <div className="mt-2 space-y-2">
              {placeResults.map((place, index) => (
                <button
                  key={`${place.lat}-${place.lng}-${index}`}
                  type="button"
                  onClick={() => {
                    setSearchedCenter({ ...roundSearchCenter(place), name: place.name });
                    setPlaceResults([]);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2 rounded-xl bg-vintago-surface-container px-3 py-2 text-left text-sm text-vintago-ink"
                >
                  <MapPin size={16} className="shrink-0 text-vintago-terracotta" />
                  <span>
                    <span className="font-medium">{place.name}</span>
                    {place.detail ? <span className="text-vintago-ink-soft"> · {place.detail}</span> : null}
                  </span>
                </button>
              ))}
            </div>
          )}
          {searchedCenter && (
            <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-vintago-moss">
              <Check size={16} /> {searchedCenter.name}
            </p>
          )}
        </form>
      )}

      <div className="mt-3 flex items-center gap-2" role="radiogroup" aria-label={t("dino.radius")}>
        <span className="text-sm text-vintago-ink-soft">{t("dino.radius")}</span>
        {[5, 15, 30].map((radius) => (
          <button
            key={radius}
            type="button"
            role="radio"
            aria-checked={radiusKm === radius}
            onClick={() => setRadiusKm(radius)}
            className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-medium ${
              radiusKm === radius
                ? "bg-vintago-moss text-white"
                : "border border-vintago-border bg-white text-vintago-ink-soft"
            }`}
          >
            {radius} km
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={runRecognition}
        disabled={running || Boolean(disabledReason)}
        data-testid={`dino-run-${photo.id}`}
        className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white disabled:cursor-not-allowed disabled:bg-vintago-border disabled:text-vintago-ink-soft"
      >
        {running ? <Loader2 size={18} className="animate-spin" /> : <ScanSearch size={18} />}
        {running ? t("dino.running") : results.length ? t("dino.retry") : t("dino.run")}
      </button>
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

      {results.length > 0 && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-vintago-ink-soft">
            {t("dino.compared", comparedCount, radiusKm)}
          </p>
          {results.map((candidate) => {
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
                {associatedName === candidate.name ? (
                  <p className="mt-2 flex flex-wrap items-center gap-2 font-medium text-vintago-moss">
                    <Check size={18} /> {t("dino.associated", candidate.name)}
                    <Link to="/map" className="underline">
                      {t("nav.map")}
                    </Link>
                  </p>
                ) : pendingAssociateId === candidateId ? (
                  <div className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                    <p>{t("dino.test_confirm", candidate.name)}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          associate(candidate);
                        }}
                        className="min-h-[44px] rounded-full bg-vintago-moss px-5 py-2.5 font-medium text-white"
                      >
                        {t("dino.associate_confirm")}
                      </button>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setPendingAssociateId(null);
                        }}
                        className="min-h-[44px] rounded-full border border-vintago-border bg-white px-5 py-2.5 font-medium text-vintago-ink-soft"
                      >
                        {t("common.cancel")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedId(candidateId);
                      if (testMode) setPendingAssociateId(candidateId);
                      else associate(candidate);
                    }}
                    data-testid={`dino-associate-${candidateId}`}
                    className="mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white"
                  >
                    <Check size={18} /> {t("dino.associate")}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      <details className="mt-3">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-xs text-vintago-ink-soft">
          {t("dino.credits")}
        </summary>
        <p className="pb-2 text-xs leading-relaxed text-vintago-ink-soft">{t("dino.credits_body")}</p>
      </details>
    </div>
  );
}
