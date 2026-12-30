import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { searchPlaces } from "@/lib/placeSearch";
import { uid } from "@/lib/format";
import PlacePropagationOffer from "@/components/PlacePropagationOffer";

// Assign a place by name to one photo without GPS, or to every
// no-location photo of the same day. Only the typed name leaves the
// device (Photon / OpenStreetMap search).
export default function PlaceAssigner({ photo, dayPhotos = [], buttonLabel = null, secondary = false, defaultOpen = false, targetPhotoIds = null, onSaved = null }) {
  const { state, dispatch } = useJourney();
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("idle"); // idle|searching|empty|error
  const [chosen, setChosen] = useState(null);
  const [scopeDay, setScopeDay] = useState(false);
  const [savedStop, setSavedStop] = useState(null);
  const resultRef = useRef(null);
  const inputRef = useRef(null);
  const panelRef = useRef(null);

  const sameDayNoLocation = useMemo(
    () =>
      photo.dayKey && photo.dayKey !== "unknown"
        ? dayPhotos.filter((p) => !p.gps && !(p.linkedStopIds || []).length)
        : [photo],
    [dayPhotos, photo]
  );
  const existingStops = useMemo(() => {
    const dayIds = new Set(dayPhotos.map((p) => p.id));
    return state.stops
      .filter((stop) => !(stop.photoIds || []).length || (stop.photoIds || []).some((id) => dayIds.has(id)))
      .slice(0, 8);
  }, [state.stops, dayPhotos]);
  const fixedTargetPhotos = targetPhotoIds?.length
    ? state.photos.filter((item) => targetPhotoIds.includes(item.id))
    : null;
  const targetPhotos = fixedTargetPhotos?.length
    ? fixedTargetPhotos
    : scopeDay && sameDayNoLocation.length > 1 ? sameDayNoLocation : [photo];

  useEffect(() => {
    if (!open) return undefined;
    const focusSearch = () => {
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      inputRef.current?.focus({ preventScroll: true });
    };
    const timers = [setTimeout(focusSearch, 60), setTimeout(focusSearch, 380)];
    return () => timers.forEach(clearTimeout);
  }, [open]);

  useEffect(() => {
    if (!results.length && !chosen) return undefined;
    const timer = setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
    return () => clearTimeout(timer);
  }, [results, chosen]);

  const anchorCurrentPhoto = () => setTimeout(() => {
    document.getElementById(`timeline-photo-${photo.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 80);

  const runSearch = async (e) => {
    e.preventDefault();
    setStatus("searching");
    setResults([]);
    setChosen(null);
    try {
      const found = await searchPlaces(query, locale);
      setResults(found);
      setStatus(found.length ? "idle" : "empty");
    } catch {
      setResults([]);
      setStatus("error");
    }
  };

  const assignStop = (stop) => {
    dispatch({ type: "ADD_STOP", stop });
    toast.success(t("assign.toast_saved", stop.name, stop.photoIds.length));
    setSavedStop(stop);
    anchorCurrentPhoto();
    onSaved?.(stop);
    setChosen(null);
    setResults([]);
    setQuery("");
  };

  const saveChosen = () => {
    if (!chosen) return;
    assignStop({
      id: uid("stop"),
      name: chosen.name,
      date: photo.dateTaken || null,
      lat: chosen.lat,
      lng: chosen.lng,
      photoIds: targetPhotos.map((p) => p.id),
      locality: chosen.locality || null,
      municipality: chosen.municipality || chosen.locality || null,
      kind: chosen.kind || null,
      placeScope: chosen.kind === "locality" ? "area" : "specific",
      source: "manual",
      confirmed: true,
      createdAt: new Date().toISOString(),
    });
  };

  const reuseStop = (stop) => {
    const photoIds = Array.from(
      new Set([...(stop.photoIds || []), ...targetPhotos.map((p) => p.id)])
    );
    dispatch({ type: "UPDATE_STOP", stop: { ...stop, photoIds } });
    toast.success(t("assign.toast_saved", stop.name, targetPhotos.length));
    setSavedStop({ ...stop, photoIds });
    anchorCurrentPhoto();
    onSaved?.({ ...stop, photoIds });
  };

  if (savedStop) {
    return (
      <div className="mt-3 rounded-2xl border border-vintago-moss/30 bg-vintago-moss/10 p-4" role="status">
        <p className="font-semibold text-vintago-ink">{t("proposal.saved", savedStop.name)}</p>
        <PlacePropagationOffer photo={photo} stop={savedStop} excludeIds={savedStop.photoIds || []} />
      </div>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid={`assign-place-${photo.id}`}
        className={secondary
          ? "mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-4 py-2 text-sm font-medium text-vintago-ink-soft"
          : "mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-terracotta px-5 py-3 text-sm font-medium text-white hover:bg-vintago-terracotta-light transition-colors"}
      >
        <MapPin size={16} />
        {buttonLabel || t("assign.button")}
      </button>
    );
  }

  return (
    <div
      ref={panelRef}
      className="mt-3 scroll-mt-20 rounded-2xl border border-vintago-border/60 bg-vintago-surface p-4 sm:p-5"
      data-testid={`place-assigner-${photo.id}`}
    >
      <div className="text-lg font-semibold text-vintago-ink">{t("assign.title")}</div>
      <p className="mt-1 text-sm leading-relaxed text-vintago-ink-soft">{t("assign.intro")}</p>

      {!fixedTargetPhotos && sameDayNoLocation.length > 1 && (
        <div className="mt-3 grid grid-cols-1 gap-2" role="radiogroup">
          <label className="flex min-h-[44px] items-center gap-2 rounded-xl bg-vintago-surface-container px-3 py-2 text-sm text-vintago-ink">
            <input
              type="radio"
              name={`scope-${photo.id}`}
              checked={!scopeDay}
              onChange={() => setScopeDay(false)}
            />
            {t("assign.scope_one")}
          </label>
          <label className="flex min-h-[44px] items-center gap-2 rounded-xl bg-vintago-surface-container px-3 py-2 text-sm text-vintago-ink">
            <input
              type="radio"
              name={`scope-${photo.id}`}
              checked={scopeDay}
              onChange={() => setScopeDay(true)}
            />
            {t("assign.scope_day", sameDayNoLocation.length)}
          </label>
        </div>
      )}

      <form onSubmit={runSearch} className="mt-3">
        <label className="block text-sm font-medium text-vintago-ink-soft" htmlFor={`place-q-${photo.id}`}>
          {t("assign.search_label")}
        </label>
        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
          <input
            ref={inputRef}
            autoFocus
            id={`place-q-${photo.id}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("assign.search_placeholder")}
            className="min-h-[52px] w-full min-w-0 flex-1 rounded-xl border border-vintago-border bg-white px-4 py-3 text-base text-vintago-ink sm:text-lg"
          />
          <button
            type="submit"
            disabled={status === "searching" || query.trim().length < 2}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-vintago-ink px-6 py-3 text-base font-medium text-white disabled:opacity-50"
          >
            <Search size={16} />
            {status === "searching" ? t("assign.searching") : t("assign.search_button")}
          </button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-vintago-ink-soft">{t("assign.privacy")}</p>
      </form>

      {status === "empty" && <p className="mt-2 text-sm text-vintago-ink-soft">{t("assign.no_results")}</p>}
      {status === "error" && <p className="mt-2 text-sm text-red-700">{t("assign.search_error")}</p>}

      {results.length > 0 && !chosen && (
        <div ref={resultRef} className="mt-3 scroll-mt-24 space-y-2">
          {results.map((r, i) => (
            <button
              key={`${r.lat}-${r.lng}-${i}`}
              type="button"
              onClick={() => setChosen(r)}
              className="flex min-h-[56px] w-full items-center gap-3 rounded-xl bg-vintago-surface-container px-4 py-3 text-left text-base text-vintago-ink hover:bg-vintago-border/40"
            >
              <MapPin size={16} className="shrink-0 text-vintago-terracotta" />
              <span>
                <span className="font-medium">{r.name}</span>
                {r.detail ? <span className="text-vintago-ink-soft"> · {r.detail}</span> : null}
              </span>
            </button>
          ))}
        </div>
      )}

      {chosen && (
        <div ref={resultRef} className="mt-3 scroll-mt-24 rounded-xl bg-vintago-moss/10 p-3 text-sm text-vintago-ink">
          <div className="text-xs uppercase tracking-wide text-vintago-ink-soft">{t("assign.chosen")}</div>
          <div className="mt-0.5 font-medium">
            {chosen.name}
            {chosen.detail ? <span className="font-normal text-vintago-ink-soft"> · {chosen.detail}</span> : null}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={saveChosen}
              data-testid={`assign-save-${photo.id}`}
              className="inline-flex min-h-[44px] items-center rounded-full bg-vintago-moss px-5 py-2.5 text-sm font-medium text-white"
            >
              {t("assign.save")}
            </button>
            <button
              type="button"
              onClick={() => setChosen(null)}
              className="inline-flex min-h-[44px] items-center rounded-full border border-vintago-border px-5 py-2.5 text-sm font-medium text-vintago-ink-soft"
            >
              {t("assign.change")}
            </button>
          </div>
        </div>
      )}

      {existingStops.length > 0 && (
        <details className="mt-4">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">{t("assign.existing")}</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {existingStops.map((stop) => (
              <button
                key={stop.id}
                type="button"
                onClick={() => reuseStop(stop)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-vintago-surface-container px-4 py-2 text-sm text-vintago-ink hover:bg-vintago-border/40"
              >
                <MapPin size={14} className="text-vintago-terracotta" />
                {stop.name}
              </button>
            ))}
          </div>
        </details>
      )}

      <button
        type="button"
        onClick={() => setOpen(false)}
        className="mt-3 inline-flex min-h-[44px] items-center rounded-full px-4 py-2 text-sm font-medium text-vintago-ink-soft"
      >
        {t("common.cancel")}
      </button>
    </div>
  );
}
