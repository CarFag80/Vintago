import { useMemo, useState } from "react";
import { ChevronDown, MapPin, Camera, AlertCircle, Trash2 } from "lucide-react";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatDayKey, formatTime } from "@/lib/format";
import PhotoDiagnosis from "@/components/PhotoDiagnosis";
import PlaceAssigner from "@/components/PlaceAssigner";
import DinoPanel from "@/components/DinoPanel";
import PhotoPreview from "@/components/PhotoPreview";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function StatusDot({ status, t }) {
  if (status === "confirmed") {
    return (
      <span
        className="inline-flex items-center gap-1 text-xs font-medium text-vintago-moss"
        title={t("timeline.status_confirmed")}
      >
        <span className="w-2 h-2 rounded-full bg-vintago-moss" />
        {t("timeline.status_confirmed")}
      </span>
    );
  }
  if (status === "unknown_location") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-vintago-ink-soft">
        <span className="w-2 h-2 rounded-full bg-vintago-ink-soft/60" />
        {t("timeline.status_unknown_location")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8c8985]">
      <span className="w-2 h-2 rounded-full bg-[#8c8985]" />
      {t("timeline.status_needs_confirmation")}
    </span>
  );
}

export default function TimelineDayCard({ dayKey, photos, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  const { state, dispatch } = useJourney();
  const { t, locale } = useI18n();

  const stats = useMemo(() => {
    let gps = 0;
    let confirmed = 0;
    photos.forEach((p) => {
      if (p.gps) gps += 1;
      if (p.status === "confirmed") confirmed += 1;
    });
    return { gps, confirmed };
  }, [photos]);

  return (
    <div
      className="bg-vintago-surface rounded-3xl border border-vintago-border/60 shadow-sm overflow-hidden transition-shadow hover:shadow-md"
      data-testid="timeline-day-card"
    >
      <button
        className="w-full flex items-center justify-between gap-4 p-5 sm:p-6 text-left"
        onClick={() => setOpen((v) => !v)}
        data-testid={`day-toggle-${dayKey}`}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-vintago-terracotta/10 text-vintago-terracotta flex items-center justify-center shrink-0">
            <Camera size={20} />
          </div>
          <div className="min-w-0">
            <div
              className="text-lg sm:text-xl font-medium text-vintago-ink truncate"
              style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.01em" }}
            >
              {formatDayKey(dayKey, locale, t("timeline.unknown_date_label"))}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm text-vintago-ink-soft">
              <span>{t("common.photo_count", photos.length)}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} className="text-vintago-moss" /> {t("timeline.with_gps", stats.gps)}
              </span>
              {stats.confirmed > 0 && (
                <span className="inline-flex items-center gap-1 text-vintago-moss">
                  <span className="w-1.5 h-1.5 rounded-full bg-vintago-moss" /> {t("timeline.confirmed", stats.confirmed)}
                </span>
              )}
            </div>
          </div>
        </div>
        <ChevronDown
          size={20}
          className={`text-vintago-ink-soft shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="px-4 sm:px-6 pb-6">
          {dayKey === "unknown" && (
            <div className="flex items-start gap-3 bg-vintago-surface-container border border-vintago-border/60 rounded-2xl p-4 mb-5 text-sm text-vintago-ink-soft">
              <AlertCircle size={16} className="text-vintago-terracotta mt-0.5" />
              <p>
                {t("timeline.unknown_date_note")}
              </p>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] lg:gap-5">
            {photos.map((p) => (
              <div
                key={p.id}
                className="group relative bg-vintago-surface-container rounded-2xl overflow-hidden border border-vintago-border/40"
                data-testid="timeline-photo-thumb"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-vintago-surface-container">
                  <PhotoPreview
                    photo={p}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                </div>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button
                      type="button"
                      className="absolute top-2 right-2 w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white text-red-600 shadow-md flex items-center justify-center"
                      title={t("photos_admin.delete_one")}
                      aria-label={t("photos_admin.delete_one")}
                      data-testid={`remove-photo-${p.id}`}
                    >
                      <Trash2 size={18} />
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="bg-vintago-sand border border-vintago-border rounded-3xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-vintago-ink break-words">
                        {t("photos_admin.delete_one_title", p.fileName)}
                      </AlertDialogTitle>
                      <AlertDialogDescription className="text-vintago-ink-soft leading-relaxed">
                        {t("photos_admin.delete_one_body")}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="min-h-[44px] rounded-full border-vintago-border bg-transparent text-vintago-ink-soft">
                        {t("common.cancel")}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        data-testid={`remove-photo-confirm-${p.id}`}
                        className="min-h-[44px] rounded-full bg-red-600 hover:bg-red-700 text-white"
                        onClick={() => dispatch({ type: "REMOVE_PHOTO", id: p.id })}
                      >
                        {t("photos_admin.confirm_delete")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <div className="p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-vintago-ink">
                      {formatTime(p.dateTaken, locale)}
                    </span>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                        p.gps
                          ? "bg-vintago-moss/15 text-vintago-moss"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {p.gps ? t("photo.gps_found") : t("photo.no_gps")}
                    </span>
                    {(p.linkedStopIds || []).length > 0 && (
                      <span className="inline-flex rounded-full bg-vintago-moss/15 px-2.5 py-1 text-xs font-medium text-vintago-moss">
                        {state.stops.find((stop) => (p.linkedStopIds || []).includes(stop.id))?.name ||
                          t("timeline.status_confirmed")}
                      </span>
                    )}
                  </div>
                  <div className="mt-1">
                    <StatusDot status={p.status} t={t} />
                  </div>
                  {p.gps && p.placeName && <p className="mt-2 text-sm text-vintago-ink-soft">{t("trips.gps_position", p.placeName)}</p>}
                  {!(p.linkedStopIds || []).length && <p className="mt-1 text-sm text-vintago-ink-soft">{t("trips.place_unknown")}</p>}
                  {!p.gps && <PhotoDiagnosis photo={p} />}
                  {!(p.linkedStopIds || []).length ? (
                    <DinoPanel photo={p} allPhotos={state.photos} />
                  ) : (
                    <details className="mt-2"><summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">{t("trips.other_options")}</summary><DinoPanel photo={p} allPhotos={state.photos} /></details>
                  )}
                  <details className="mt-1"><summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">{t("trips.manual")}</summary><PlaceAssigner photo={p} dayPhotos={photos} /></details>
                  <details className="mt-1">
                    <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">
                      {t("photo.details")}
                    </summary>
                    <div className="space-y-1 break-words pb-1 text-sm text-vintago-ink-soft">
                      <p>{p.fileName}</p>
                      {p.cameraModel && <p>{p.cameraModel}</p>}
                    </div>
                  </details>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
