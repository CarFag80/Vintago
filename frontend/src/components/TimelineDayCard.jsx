import { useEffect, useMemo, useState } from "react";
import { ChevronDown, MapPin, Camera, AlertCircle, Trash2, Check } from "lucide-react";
import { Link } from "react-router-dom";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { formatDayKey, formatShortDate, formatTime } from "@/lib/format";
import PhotoDiagnosis from "@/components/PhotoDiagnosis";
import PlaceAssigner from "@/components/PlaceAssigner";
import PlacePropagationOffer from "@/components/PlacePropagationOffer";
import PhotoPreview from "@/components/PhotoPreview";
import DatelessPhotoActions from "@/components/DatelessPhotoActions";
import { isDatelessPhoto } from "@/lib/datelessPhoto";
import { photoPlaceState } from "@/lib/photoPlaceActions";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function TimelineDayCard({ dayKey, photos, defaultOpen = true, focusedPhotoId = null }) {
  const [open, setOpen] = useState(defaultOpen);
  const [savedPlace, setSavedPlace] = useState(null);
  const { state, dispatch } = useJourney();
  const { t, locale } = useI18n();

  const containsFocusedPhoto = Boolean(focusedPhotoId && photos.some((photo) => photo.id === focusedPhotoId));
  useEffect(() => {
    if (containsFocusedPhoto) setOpen(true);
  }, [containsFocusedPhoto]);

  const stats = useMemo(() => {
    let gps = 0;
    let confirmed = 0;
    photos.forEach((p) => {
      if (p.gps || (p.linkedStopIds || []).length > 0) gps += 1;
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
              className="break-words text-lg font-medium leading-tight text-vintago-ink sm:text-xl"
              style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.01em" }}
            >
              {formatDayKey(dayKey, locale, t("timeline.unknown_date_label"))}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm text-vintago-ink-soft">
              <span>{t("common.photo_count", photos.length)}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} className="text-vintago-moss" /> {t("timeline.with_gps", stats.gps)}
              </span>
              {dayKey === "unknown" ? (
                <span className="inline-flex items-center gap-1 text-amber-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-600" /> {t("photo.date_to_sort")}
                </span>
              ) : stats.confirmed > 0 && (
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
          <div className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),24rem))] lg:justify-start lg:gap-5">
            {photos.map((p) => {
              const placeState = photoPlaceState(p, state.stops);
              return (
              <div
                key={p.id}
                id={`timeline-photo-${p.id}`}
                aria-current={p.id === focusedPhotoId ? "true" : undefined}
                data-focused={p.id === focusedPhotoId ? "true" : undefined}
                className={`group relative scroll-mt-24 bg-vintago-surface-container rounded-2xl overflow-hidden border ${p.id === focusedPhotoId ? "border-vintago-moss ring-4 ring-vintago-moss/30" : "border-vintago-border/40"}`}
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
                  <AlertDialogContent className="z-[1200] w-[calc(100vw-2rem)] max-w-md min-w-0 overflow-x-hidden overflow-y-auto [grid-template-columns:minmax(0,1fr)] bg-vintago-sand border border-vintago-border rounded-3xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-vintago-ink break-words">
                        {t("photos_admin.delete_one_title")}
                      </AlertDialogTitle>
                      <AlertDialogDescription className="min-w-0 text-vintago-ink-soft leading-relaxed">
                        <span className="block font-medium text-vintago-ink">{t("photos_admin.delete_one_details", formatShortDate(p.dateTaken, locale), placeState.placeName)}</span>
                        <span className="mt-2 block">{t("photos_admin.delete_one_body")}</span>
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
                    {placeState.kind === "missing" ? (
                      <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">
                        {t("photo.unknown_place")}
                      </span>
                    ) : (
                      <span className={`inline-flex max-w-full break-words rounded-full px-2.5 py-1 text-xs font-medium ${placeState.kind === "proposed" || placeState.kind === "saved_area" ? "bg-amber-100 text-amber-900" : "bg-vintago-moss/15 text-vintago-moss"}`}>
                        {placeState.kind === "saved_area"
                          ? t("photo.saved_area", placeState.placeName)
                          : placeState.kind === "proposed"
                            ? t("photo.proposed_place", placeState.placeName)
                            : placeState.kind === "saved"
                              ? t("photo.saved_specific", placeState.placeName)
                              : t("photo.place", placeState.placeName)}
                      </span>
                    )}
                  </div>
                  {!p.gps && placeState.kind === "missing" && <PhotoDiagnosis photo={p} />}
                  {/* Date first, right under the photo: burying it below
                      the manual place search made "Data sconosciuta"
                      look like a dead end with no way to type a date. */}
                  {isDatelessPhoto(p) && <DatelessPhotoActions photo={p} primary />}
                  {placeState.hasValidPosition && (placeState.primary === "view_map" || placeState.secondary === "view_map") && (
                    <Link
                      to={`/map?photo=${encodeURIComponent(p.id)}`}
                      data-testid={`photo-view-map-${p.id}`}
                      className={isDatelessPhoto(p) || placeState.kind === "saved_area"
                        ? "mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-5 py-3 text-sm font-medium text-vintago-ink"
                        : "mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 text-sm font-medium text-white"}
                    >
                      <MapPin size={16} />
                      {t("photo.view_map")}
                    </Link>
                  )}
                  {!placeState.hasValidPosition && (placeState.kind === "saved" || placeState.kind === "saved_area") && (
                    <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("map.focused_no_position_body")}</p>
                  )}
                  {placeState.primary === "confirm_place" && placeState.stop && (
                    <button
                      type="button"
                      data-testid={`photo-confirm-place-${p.id}`}
                      onClick={() => dispatch({ type: "UPDATE_STOP", stop: { ...placeState.stop, confirmed: true } })}
                      className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 text-sm font-medium text-white"
                    >
                      <Check size={16} />
                      {t("photo.confirm_place")}
                    </button>
                  )}
                  {placeState.kind === "missing" ? (
                    <>
                      <p className="mt-2 text-sm leading-relaxed text-vintago-ink-soft">{t("photo.manual_first")}</p>
                      <PlaceAssigner photo={p} dayPhotos={photos} onSaved={(stop) => setSavedPlace({ photoId: p.id, stop })} />
                    </>
                  ) : (
                    <details className="mt-1">
                      <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">
                        {t("photo.change_place")}
                      </summary>
                      <div className="pb-1">
                        <PlaceAssigner photo={p} dayPhotos={photos} secondary buttonLabel={t("photo.indicate_another")} onSaved={(stop) => setSavedPlace({ photoId: p.id, stop })} />
                      </div>
                    </details>
                  )}
                  {savedPlace?.photoId === p.id && (
                    <div className="mt-3 rounded-2xl border border-vintago-moss/30 bg-vintago-moss/10 p-4" role="status">
                      <p className="font-semibold text-vintago-ink">{t("place.saved", savedPlace.stop.name)}</p>
                      <PlacePropagationOffer photo={p} stop={savedPlace.stop} excludeIds={savedPlace.stop.photoIds || [p.id]} />
                    </div>
                  )}
                  <details className="mt-1">
                    <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">
                      {t("photo.details")}
                    </summary>
                    <div className="space-y-1 break-words pb-1 text-sm text-vintago-ink-soft">
                      <p className="truncate" title={p.fileName}>{p.fileName}</p>
                      {p.cameraModel && <p>{p.cameraModel}</p>}
                    </div>
                  </details>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
