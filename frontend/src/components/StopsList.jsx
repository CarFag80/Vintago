import { MapPin, Pencil, Trash2, Camera } from "lucide-react";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatShortDate } from "@/lib/format";
import PhotoPreview from "@/components/PhotoPreview";
import { photosForContext, proposalPointsForActiveTrip, stopsForContext } from "@/lib/activeTripMap";
import PlaceProposalCard from "@/components/PlaceProposalCard";

export default function StopsList({ onEdit, onFocus, compact = false }) {
  const { state, dispatch, aggregation, currentContext } = useJourney();
  const { t, locale } = useI18n();
  const stops = [...stopsForContext(state.stops, state.photos, currentContext, aggregation)].sort((a, b) => {
    const da = a.date ? new Date(a.date).getTime() : 0;
    const db = b.date ? new Date(b.date).getTime() : 0;
    return da - db;
  });

  const tripPhotos = photosForContext(state.photos, currentContext, aggregation);
  const proposals = proposalPointsForActiveTrip(tripPhotos);

  if (stops.length === 0 && proposals.length === 0) {
    return (
      <div
        className="bg-vintago-surface border border-dashed border-vintago-border rounded-3xl p-8 text-center text-sm text-vintago-ink-soft"
        data-testid="stops-empty"
      >
        {t("stops.empty")}
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="stops-list">
      {proposals.length > 0 && (
        <section aria-label={t("map.proposals_to_confirm")} className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-amber-800">
            {t("map.proposals_to_confirm")}
          </h3>
          {proposals.map((point) => {
            const photo = tripPhotos.find((item) => item.id === point.photoIds[0]);
            if (!photo) return null;
            return (
              <PlaceProposalCard
                key={point.id}
                photo={photo}
                proposal={point.proposal}
                targetPhotoIds={point.photoIds}
                compact
              />
            );
          })}
        </section>
      )}
      {stops.map((stop, idx) => (
        <div
          key={stop.id}
          className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-4 sm:p-5 flex items-start gap-4 group hover:shadow-md transition-shadow"
          data-testid={`stop-item-${stop.id}`}
        >
          <div className="shrink-0 w-10 h-10 rounded-2xl bg-vintago-terracotta text-white flex items-center justify-center font-semibold text-sm">
            {idx + 1}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div
                  className="text-base sm:text-lg font-medium text-vintago-ink break-words"
                  style={{ fontFamily: "Outfit, sans-serif" }}
                >
                  {stop.name}
                </div>
                <div className="text-xs text-vintago-ink-soft mt-0.5">
                  {formatShortDate(stop.date, locale)}{stop.photoIds?.length ? ` · ${t("common.photo_count", stop.photoIds.length)}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {onFocus && (
                  <button
                    onClick={() => onFocus(stop)}
                    title={t("stops.focus")}
                    data-testid={`stop-focus-${stop.id}`}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-vintago-surface-container hover:bg-vintago-border/60 flex items-center justify-center text-vintago-ink-soft transition-colors"
                  >
                    <MapPin size={14} />
                  </button>
                )}
                {onEdit && (
                  <button
                    onClick={() => onEdit(stop)}
                    title={t("stops.edit")}
                    data-testid={`stop-edit-${stop.id}`}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-vintago-surface-container hover:bg-vintago-border/60 flex items-center justify-center text-vintago-ink-soft transition-colors"
                  >
                    <Pencil size={14} />
                  </button>
                )}
                <button
                  onClick={() => dispatch({ type: "DELETE_STOP", id: stop.id })}
                  title={t("stops.delete")}
                  data-testid={`stop-delete-${stop.id}`}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-vintago-surface-container hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-vintago-ink-soft transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            {!compact && stop.photoIds && stop.photoIds.length > 0 && (
              <div className="mt-3 flex items-center gap-2">
                <Camera size={12} className="text-vintago-ink-soft" />
                <div className="flex -space-x-2">
                  {stop.photoIds.slice(0, 5).map((pid) => {
                    const ph = state.photos.find((p) => p.id === pid);
                    if (!ph) return null;
                    return (
                      <span key={pid} className="block h-7 w-7 overflow-hidden rounded-full border-2 border-vintago-surface">
                        <PhotoPreview photo={ph} />
                      </span>
                    );
                  })}
                </div>
                {stop.photoIds.length > 5 && (
                  <span className="text-xs text-vintago-ink-soft">+{stop.photoIds.length - 5} more</span>
                )}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
