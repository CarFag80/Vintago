import { useEffect, useMemo, useState } from "react";
import { MapPin, Save, X, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { uid } from "@/lib/format";
import { toast } from "sonner";

export default function ManualStopForm({ pendingLatLng, onClose, editingStop = null }) {
  const { state, dispatch } = useJourney();
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [selectedPhotoIds, setSelectedPhotoIds] = useState([]);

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
    if (!date) return state.photos;
    return [
      ...state.photos.filter((p) => p.dayKey === date),
      ...state.photos.filter((p) => p.dayKey !== date),
    ];
  }, [state.photos, date]);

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
    if (!trimmedName) {
      toast.error(t("stop_form.err_name"));
      return;
    }
    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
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
      className="bg-vintago-surface rounded-3xl border border-vintago-border/60 shadow-xl p-6 sm:p-7"
    >
      <div className="flex items-center justify-between mb-5">
        <div>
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
            className="w-9 h-9 rounded-full bg-vintago-surface-container hover:bg-vintago-border/60 flex items-center justify-center text-vintago-ink-soft transition-colors"
            data-testid="stop-form-close"
            aria-label={t("common.close")}
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="space-y-4">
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
            className="bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-4 py-3 h-auto"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label htmlFor="stop-date" className="text-sm font-medium text-vintago-ink-soft mb-1.5 block">
              {t("stop_form.date_label")}
            </Label>
            <Input
              id="stop-date"
              data-testid="stop-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-4 py-3 h-auto"
            />
          </div>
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
              className="bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-4 py-3 h-auto font-mono text-sm"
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
              className="bg-vintago-surface-container border-transparent focus-visible:ring-vintago-terracotta rounded-xl px-4 py-3 h-auto font-mono text-sm"
            />
          </div>
        </div>

        {state.photos.length > 0 && (
          <div>
            <Label className="text-sm font-medium text-vintago-ink-soft mb-2 block">
              {t("stop_form.link_photos", selectedPhotoIds.length)}
            </Label>
            <div className="bg-vintago-surface-container rounded-2xl p-3 max-h-56 overflow-y-auto">
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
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
                      <img src={p.previewUrl} alt={p.fileName} className="w-full h-full object-cover" />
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

      <div className="flex flex-wrap items-center justify-end gap-3 mt-6">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-vintago-border bg-transparent hover:bg-vintago-surface-container px-5 py-2.5 font-medium text-vintago-ink-soft transition-colors"
            data-testid="stop-form-cancel"
          >
            {t("common.cancel")}
          </button>
        )}
        <button
          type="submit"
          data-testid="stop-form-submit"
          className="inline-flex items-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-6 py-2.5 font-medium shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5"
        >
          {editingStop ? <Save size={16} /> : <MapPin size={16} />}
          {editingStop ? t("stop_form.submit_edit") : t("stop_form.submit_new")}
        </button>
      </div>
    </form>
  );
}
