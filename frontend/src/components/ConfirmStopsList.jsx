import { useLayoutEffect, useRef, useState } from "react";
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
  const sectionRef = useRef(null);
  const anchorRef = useRef(null);
  const [justConfirmed, setJustConfirmed] = useState(null);

  // Confirming removes the card (and, for the last one, used to remove
  // the whole section): the page collapsed and WebView jumped back up.
  // Anchor the section top across the state change and keep a compact
  // success row in place, so the user stays where they were and can
  // keep scrolling down.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || !sectionRef.current) return;
    anchorRef.current = null;
    const delta = sectionRef.current.getBoundingClientRect().top - anchor.top;
    if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "auto" });
  }, [pending.length, justConfirmed]);

  if (pending.length === 0 && !justConfirmed) return null;

  const confirm = (photo, event) => {
    anchorRef.current = {
      top: sectionRef.current?.getBoundingClientRect().top ?? 0,
      scrollY: window.scrollY,
    };
    event?.currentTarget?.blur?.();
    const dateLabel = formatShortDate(photo.dateTaken, locale);
    const stop = stopFromPhoto(photo, t("confirm_stop.default_name", dateLabel), uid);
    dispatch({ type: "ADD_STOP", stop });
    setJustConfirmed(stop.name);
    toast.success(t("confirm_stop.toast"));
  };

  return (
    <section
      ref={sectionRef}
      className="mt-5 scroll-mt-24 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-4 sm:p-5"
      data-testid="confirm-stops-list"
    >
      <h2 className="text-lg font-medium text-vintago-ink" style={{ fontFamily: "Outfit, sans-serif" }}>
        {t("confirm_stop.list_title", pending.length)}
      </h2>
      <p className="mt-1 text-sm text-vintago-ink-soft">{t("confirm_stop.list_hint")}</p>
      {justConfirmed && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-vintago-moss/15 px-3 py-1.5 text-sm font-medium text-vintago-moss" role="status">
          <Check size={15} /> {justConfirmed}
        </p>
      )}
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
              <div className="mt-0.5 text-xs text-vintago-ink-soft">
                {formatShortDate(photo.dateTaken, locale)} {formatTime(photo.dateTaken, locale)}
              </div>
            </div>
            <button
              type="button"
              onClick={(event) => confirm(photo, event)}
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
