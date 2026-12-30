import { useEffect, useMemo, useState } from "react";
import { MapPin, Save, X, Check, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { uid } from "@/lib/format";
import { toast } from "sonner";
import { derivePlaceSearchBias, searchPlaces } from "@/lib/placeSearch";
import { isRealPlaceName } from "@/lib/placeNameValidation";
import PhotoPreview from "@/components/PhotoPreview";
import PlacePreview from "@/components/PlacePreview";

export default function ManualStopForm({ pendingLatLng, onClose, editingStop = null }) {
  const { state, dispatch, activeTrip, currentContextPhotos } = useJourney();
  const { t, locale } = useI18n();
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [selectedPhotoIds, setSelectedPhotoIds] = useState([]);
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeResults, setPlaceResults] = useState([]);
  const [placeStatus, setPlaceStatus] = useState("idle");
  const [selectedPlace, setSelectedPlace] = useState(null);

  const runPlaceSearch = async () => {
    setPlaceStatus("searching");
    setPlaceResults([]);
    try {
      const found = await searchPlaces(placeQuery, locale, fetch, { biasPoints: derivePlaceSearchBias({ point: pendingLatLng || editingStop, photos: currentContextPhotos, stops: state.stops, home: state.home }) });
      setPlaceResults(found);
      setPlaceStatus(found.length ? "idle" : "empty");
    } catch {
      setPlaceResults([]);
      setPlaceStatus("error");
    }
  };

  useEffect(() => {
    if (editingStop) {
      setName(editingStop.name || "");
      setDate(editingStop.date ? editingStop.date.slice(0, 10) : "");
      setLat(editingStop.lat?.toString() || "");
      setLng(editingStop.lng?.toString() || "");
      setSelectedPhotoIds(editingStop.photoIds || []);
    } else if (pendingLatLng) {
      setLat(pendingLatLng.lat.toFixed(6));
      setLng(pendingLatLng.lng.toFixed(6));
    }
  }, [pendingLatLng, editingStop]);

  // Suggest photos from the same date as the stop
  const photoCandidates = useMemo(() => {
    const pool = currentContextPhotos || [];
    if (!date) return pool;
    return [
      ...pool.filter((p) => p.dayKey === date),
      ...pool.filter((p) => p.dayKey !== date),
    ];
  }, [currentContextPhotos, date]);

  const togglePhoto = (id) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    if (!isRealPlaceName(trimmedName)) {
      toast.error(t("stop_form.err_name"));
      return;
    }
    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng) || Math.abs(parsedLat) > 90 || Math.abs(parsedLng) > 180) {
      toast.error(t("stop_form.err_coords"));
      return;
    }

    if (editingStop) {
      const updated = {
        ...editingStop,
        name: trimmedName,
        date: date ? new Date(date).toISOString() : null,
        lat: parsedLat,
        lng: parsedLng,
        photoIds: selectedPhotoIds,
        locality: selectedPlace?.kind === "locality" ? trimmedName : selectedPlace?.locality || editingStop.locality || null,
        municipality: selectedPlace?.municipality || editingStop.municipality || null,
        kind: selectedPlace?.kind || editingStop.kind || null,
        placeScope: selectedPlace ? (selectedPlace.kind === "locality" ? "area" : "specific") : editingStop.placeScope || null,
        confirmed: true,
      };
      dispatch({ type: "UPDATE_STOP", stop: updated });
      toast.success(t("stop_form.toast_updated"));
    } else {
      const stop = {
        id: uid("stop"),
        name: trimmedName,
        date: date ? new Date(date).toISOString() : null,
        lat: parsedLat,
        lng: parsedLng,
        photoIds: selectedPhotoIds,
        locality: selectedPlace?.kind === "locality" ? trimmedName : selectedPlace?.locality || null,
        municipality: selectedPlace?.municipality || selectedPlace?.locality || null,
        kind: selectedPlace?.kind || null,
        placeScope: selectedPlace ? (selectedPlace.kind === "locality" ? "area" : "specific") : null,
        source: "manual",
        confirmed: true,
        createdAt: new Date().toISOString(),
      };
      dispatch({ type: "ADD_STOP", stop });
      toast.success(t("stop_form.toast_saved", trimmedName));
    }
    onClose && onClose();
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="manual-stop-form"
      className="min-w-0 bg-vintago-surface rounded-3xl border border-vintago-border/60 shadow-xl p-5 sm:p-6"
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-[0.18em] text-vintago-terracotta font-semibold">
            {editingStop ? t("stop_form.edit_eyebrow") : t("stop_form.new_eyebrow")}
          </div>
          <h3
            className="text-xl font-medium text-vintago-ink mt-1"
            style={{ fontFamily: "Outfit, sans-serif" }}
          >
            {editingStop ? t("stop_form.edit_title") : t("stop_form.new_title")}
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-vintago-surface-container hover:bg-vintago-border/60 flex items-center justify-center text-vintago-ink-soft transition-colors"
            data-testid="stop-form-close"
            aria-label={t("common.close")}
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <Label htmlFor="stop-place-search" className="text-sm font-medium text-vintago-ink-soft mb-1.5 block">
            {t("assign.search_label")}
          </Label>
          <div className="flex flex-col gap-2 min-[560px]:flex-row">
            <Input
              id="stop-place-search"
              data-testid="stop-place-search-input"
              value={placeQuery}
              onChange={(e) => setPlaceQuery(e.target.value)}
              placeholder={t("assign.search_placeholder")}
              className="min-h-[52px] w-full min-w-0 flex-1 bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-4 py-3 h-auto text-base sm:text-lg"
            />
            <button
              type="button"
              onClick={runPlaceSearch}
              disabled={placeStatus === "searching" || placeQuery.trim().length < 2}
              data-testid="stop-place-search-button"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-vintago-ink px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
            >
              <Search size={16} />
              {placeStatus === "searching" ? t("assign.searching") : t("assign.search_button")}
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-vintago-ink-soft">{t("assign.privacy")}</p>
          {placeStatus === "empty" && (
            <p className="mt-2 text-sm text-vintago-ink-soft">{t("assign.no_results")}</p>
          )}
          {placeStatus === "error" && (
            <p className="mt-2 text-sm text-red-700">{t("assign.search_error")}</p>
          )}
          {placeResults.length > 0 && (
            <div className="mt-3 space-y-2">
              {placeResults.map((r, i) => (
                <button
                  key={`${r.lat}-${r.lng}-${i}`}
                  type="button"
                  onClick={() => {
                    setName(r.name);
                    setSelectedPlace(r);
                    setLat(String(r.lat));
                    setLng(String(r.lng));
                    setPlaceResults([]);
                  }}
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
        </div>
        {selectedPlace && (
          <div className="rounded-2xl bg-vintago-moss/10 p-3"><PlacePreview place={selectedPlace} /></div>
        )}
        <div>
          <Label htmlFor="stop-name" className="text-sm font-medium text-vintago-ink-soft mb-1.5 block">
            {t("stop_form.name_label")}
          </Label>
          <Input
            id="stop-name"
            data-testid="stop-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("stop_form.name_placeholder")}
            className="min-h-[48px] w-full min-w-0 bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-4 py-3 h-auto text-base"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <div className="min-[420px]:col-span-2">
            <Label htmlFor="stop-date" className="text-sm font-medium text-vintago-ink-soft mb-1.5 block">
              {t("stop_form.date_label")}
            </Label>
            <Input
              id="stop-date"
              data-testid="stop-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[48px] w-full min-w-0 bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-4 py-3 h-auto text-base"
            />
          </div>
          <details className="min-[420px]:col-span-2">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">{t("common.details")}</summary>
            <div className="grid grid-cols-1 gap-3 pt-2 min-[420px]:grid-cols-2">
          <div>
            <Label htmlFor="stop-lat" className="text-sm font-medium text-vintago-ink-soft mb-1.5 block">
              {t("stop_form.lat_label")}
            </Label>
            <Input
              id="stop-lat"
              data-testid="stop-lat-input"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="38.7223"
              className="min-h-[48px] w-full min-w-0 bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-3 py-3 h-auto font-mono text-base"
            />
          </div>
          <div>
            <Label htmlFor="stop-lng" className="text-sm font-medium text-vintago-ink-soft mb-1.5 block">
              {t("stop_form.lng_label")}
            </Label>
            <Input
              id="stop-lng"
              data-testid="stop-lng-input"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="-9.1393"
              className="min-h-[48px] w-full min-w-0 bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-3 py-3 h-auto font-mono text-base"
            />
          </div>
            </div>
          </details>
        </div>

        {photoCandidates.length > 0 && (
          <div>
            <Label className="text-sm font-medium text-vintago-ink-soft mb-2 block">
              {t("stop_form.link_photos", selectedPhotoIds.length)}
            </Label>
            <div className="bg-vintago-surface-container rounded-2xl p-3 max-h-56 overflow-y-auto">
              <div className="grid grid-cols-3 gap-2 min-[420px]:grid-cols-4 xl:grid-cols-5">
                {photoCandidates.slice(0, 60).map((p) => {
                  const selected = selectedPhotoIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePhoto(p.id)}
                      data-testid={`stop-photo-toggle-${p.id}`}
                      className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all ${
                        selected
                          ? "border-vintago-terracotta ring-2 ring-vintago-terracotta/30"
                          : "border-transparent hover:border-vintago-border"
                      }`}
                    >
                      <PhotoPreview photo={p} />
                      {selected && (
                        <span className="absolute inset-0 bg-vintago-terracotta/30 flex items-center justify-center">
                          <span className="w-6 h-6 rounded-full bg-vintago-terracotta text-white flex items-center justify-center">
                            <Check size={14} />
                          </span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {photoCandidates.length > 60 && (
                <p className="text-xs text-vintago-ink-soft mt-2">
                  {t("stop_form.filter_note")}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center min-[420px]:justify-end">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-full border border-vintago-border bg-transparent hover:bg-vintago-surface-container px-5 py-2.5 font-medium text-vintago-ink-soft transition-colors"
            data-testid="stop-form-cancel"
          >
            {t("common.cancel")}
          </button>
        )}
        <button
          type="submit"
          disabled={!name.trim() || !Number.isFinite(parseFloat(lat)) || !Number.isFinite(parseFloat(lng)) || Math.abs(parseFloat(lat)) > 90 || Math.abs(parseFloat(lng)) > 180}
          data-testid="stop-form-submit"
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-6 py-3 font-medium shadow-sm hover:shadow-md transition-all disabled:opacity-50"
        >
          {editingStop ? <Save size={16} /> : <MapPin size={16} />}
          {editingStop ? t("stop_form.submit_edit") : t("stop_form.submit_new")}
        </button>
      </div>
    </form>
  );
}
