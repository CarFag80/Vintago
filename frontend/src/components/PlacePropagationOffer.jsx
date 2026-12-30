import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { nearbyUnplacedPhotos } from "@/lib/placePropagation";
import PhotoPreview from "@/components/PhotoPreview";

export default function PlacePropagationOffer({ photo, stop, excludeIds = [] }) {
  const { state, dispatch } = useJourney();
  const { t } = useI18n();
  const nearby = useMemo(() => nearbyUnplacedPhotos(state.photos, photo, excludeIds, 3, stop), [state.photos, photo, excludeIds, stop]);
  const [excluded, setExcluded] = useState(() => new Set());
  const [done, setDone] = useState(false);
  if (!stop?.name || done || !nearby.length) return null;
  const selected = nearby.filter((p) => !excluded.has(p.id));
  const apply = () => {
    if (!selected.length) return;
    dispatch({ type: "ASSOCIATE_STOP", photoIds: selected.map((p) => p.id), stop: { ...stop, photoIds: Array.from(new Set([...(stop.photoIds || []), ...selected.map((p) => p.id)])) } });
    toast.success(t("proposal.propagated", stop.name, selected.length));
    setDone(true);
  };
  return (
    <section className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-4" role="status" data-testid={`place-propagation-${photo.id}`}>
      <h3 className="font-semibold text-vintago-ink">{t("proposal.propagate_title", nearby.length)}</h3>
      <p className="mt-1 text-sm leading-relaxed text-vintago-ink-soft">{t("proposal.propagate_body", stop.name)}</p>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {nearby.map((p) => (
          <label key={p.id} className={`relative cursor-pointer overflow-hidden rounded-xl border-2 ${excluded.has(p.id) ? "border-transparent opacity-45" : "border-vintago-moss"}`}>
            <PhotoPreview photo={p} className="aspect-square w-full object-cover" />
            <span className="absolute left-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white shadow">
              <input type="checkbox" checked={!excluded.has(p.id)} onChange={() => setExcluded((prev) => { const next = new Set(prev); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next; })} aria-label={p.fileName} />
            </span>
          </label>
        ))}
      </div>
      <button type="button" disabled={!selected.length} onClick={apply} className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white disabled:opacity-50">
        <Check size={18} /> {t("proposal.propagate_apply", selected.length)}
      </button>
      <button type="button" onClick={() => setDone(true)} className="mt-1 min-h-[44px] w-full px-4 py-2 text-sm font-medium text-vintago-ink-soft">{t("proposal.propagate_skip")}</button>
    </section>
  );
}
