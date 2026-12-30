import { Check } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatShortDate, formatTime, uid } from "@/lib/format";
import { stopFromPhoto } from "@/lib/journeyReducer";
import PhotoPreview from "@/components/PhotoPreview";
import { photosForContext } from "@/lib/activeTripMap";

// Photos whose GPS pin is still grey, with a one-tap confirmation that
// does not depend on precisely tapping the pin on the map.
export default function ConfirmStopsList() {
  const { state, dispatch, aggregation, currentContext } = useJourney();
  const { t, locale } = useI18n();
  const pending = photosForContext(state.photos, currentContext, aggregation).filter(
    (p) => p.gps && !(p.linkedStopIds || []).length
  );
  if (pending.length === 0) return null;

  const confirm = (photo) => {
    const dateLabel = formatShortDate(photo.dateTaken, locale);
    dispatch({
      type: "ADD_STOP",
      stop: stopFromPhoto(photo, t("confirm_stop.default_name", dateLabel), uid),
    });
    toast.success(t("confirm_stop.toast"));
  };

  return (
    <section
      className="mt-5 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-4 sm:p-5"
      data-testid="confirm-stops-list"
    >
      <h2 className="text-lg font-medium text-vintago-ink" style={{ fontFamily: "Outfit, sans-serif" }}>
        {t("confirm_stop.list_title", pending.length)}
      </h2>
      <p className="mt-1 text-sm text-vintago-ink-soft">{t("confirm_stop.list_hint")}</p>
      <div className="mt-4 space-y-3">
        {pending.map((photo) => (
          <div
            key={photo.id}
            className="flex flex-col gap-3 rounded-2xl bg-vintago-surface-container p-3 sm:flex-row sm:items-center"
            data-testid={`pending-photo-${photo.id}`}
          >
            <span className="block h-16 w-16 shrink-0 overflow-hidden rounded-xl">
              <PhotoPreview photo={photo} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="break-words text-sm font-medium text-vintago-ink">
                {photo.placeName || formatShortDate(photo.dateTaken, locale)}
              </div>
              <div className="truncate text-xs text-vintago-ink-soft" title={photo.fileName}>
                {photo.fileName}
              </div>
              <div className="mt-0.5 text-xs text-vintago-ink-soft">
                {formatShortDate(photo.dateTaken, locale)} {formatTime(photo.dateTaken, locale)}{photo.placeName ? ` · ${photo.placeName}` : ""}
              </div>
            </div>
            <button
              type="button"
              onClick={() => confirm(photo)}
              data-testid={`confirm-stop-${photo.id}`}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 sm:w-auto"
            >
              <Check size={16} />
              {t("confirm_stop.button")}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
