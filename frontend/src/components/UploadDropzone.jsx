import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { UploadCloud, ImagePlus, FolderOpen, Archive, ArrowRight, CheckCircle2, Map as MapIcon } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { parsePhotosBatch } from "@/lib/exif";
import { IMAGE_KINDS, extractZipImages, readFileKind } from "@/lib/photoFiles";
import DeletePhotosButton from "@/components/DeletePhotosButton";
import { buildUploadSummary } from "@/lib/uploadNextStep";
import { formatShortDate } from "@/lib/format";
import { specialContext } from "@/lib/currentContext";
import { formatTripSubtitle, formatTripTitle } from "@/lib/tripPresentation";

export default function UploadDropzone({ compact = false }) {
  const [isDragging, setIsDragging] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [lastUpload, setLastUpload] = useState(null);
  const resultRef = useRef(null);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px) and (pointer: fine)");
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  const uid = useId().replace(/:/g, "");
  const originalsId = `upload-originals-${uid}`;
  const galleryId = `upload-gallery-${uid}`;
  const zipId = `upload-zip-${uid}`;
  const { state, dispatch } = useJourney();
  const { t, locale } = useI18n();

  const handleFiles = useCallback(
    async (fileList) => {
      const incoming = Array.from(fileList || []);
      if (incoming.length === 0) return;

      // Validate by signature: the generic document picker is what lets
      // original files (with GPS) reach the page on Android.
      const imageFiles = [];
      const rejected = [];
      for (const file of incoming) {
        const kind = await readFileKind(file);
        if (IMAGE_KINDS.includes(kind)) {
          imageFiles.push(file);
        } else if (kind === "zip") {
          try {
            const { images, skipped } = await extractZipImages(file);
            imageFiles.push(...images);
            if (skipped.length > 0) toast.info(t("upload.toast_zip_skipped", skipped.length));
            if (images.length === 0) rejected.push(file.name);
          } catch {
            rejected.push(file.name);
          }
        } else {
          rejected.push(file.name);
        }
      }
      if (rejected.length > 0) {
        toast.warning(t("upload.toast_rejected_names", rejected.join(", ")));
      }
      if (imageFiles.length === 0) return;

      dispatch({ type: "PROCESSING_START", total: imageFiles.length });
      try {
        const { results, errors } = await parsePhotosBatch(imageFiles, (current) => {
          dispatch({ type: "PROCESSING_PROGRESS", current });
        });
        const summary = results.length > 0 ? buildUploadSummary(results, state) : null;
        if (results.length > 0) {
          // Upsert: re-importing a photo refreshes diagnosis/GPS and
          // preserves stop links instead of being skipped as duplicate.
          // Do not change the viewed trip here: the result panel names
          // the destination and its CTA selects it explicitly.
          dispatch({ type: "UPSERT_PHOTOS", photos: results });
          setLastUpload(summary);
        }
        if (summary?.added > 0) toast.success(t("upload.toast_imported", summary.added));
        if (summary?.updated > 0) toast.info(t("upload.toast_updated", summary.updated));
        if (errors.length > 0) toast.error(t("upload.toast_failed", errors.length));
        if (results.length === 0 && errors.length === 0) toast.info(t("upload.toast_no_new"));
      } catch (e) {
        toast.error(t("upload.toast_error"));
        dispatch({ type: "SET_ERROR", error: e?.message || "Unknown error" });
      } finally {
        dispatch({ type: "PROCESSING_END" });
      }
    },
    [dispatch, state, t]
  );

  useEffect(() => {
    if (lastUpload) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [lastUpload]);

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
    },
    [handleFiles]
  );

  const onPick = (e) => {
    const files = e.target.files;
    if (files?.length) handleFiles(files);
    e.target.value = "";
  };

  // Native labels activate the inputs without a JavaScript click. This
  // matters in Android WebViews, where a hidden input opened from script
  // with a mixed MIME/extension accept list may do nothing at all.
  const inputs = (
    <>
      <input
        id={originalsId}
        type="file"
        accept=".jpg,.jpeg,.jfif,.png,.webp,.heic,.heif,.avif"
        multiple
        className="absolute h-px w-px overflow-hidden opacity-0"
        onClick={(e) => { e.currentTarget.value = ""; }}
        onChange={onPick}
        data-testid="upload-input-originals"
      />
      <input
        id={galleryId}
        type="file"
        accept="image/*"
        multiple
        className="absolute h-px w-px overflow-hidden opacity-0"
        onClick={(e) => { e.currentTarget.value = ""; }}
        onChange={onPick}
        data-testid="upload-input-gallery"
      />
      <input
        id={zipId}
        type="file"
        accept=".zip,application/zip"
        className="absolute h-px w-px overflow-hidden opacity-0"
        onClick={(e) => { e.currentTarget.value = ""; }}
        onChange={onPick}
        data-testid="upload-input-zip"
      />
    </>
  );

  const archiveLabel = (className, testId, textKey = "upload.archive") => (
    <label htmlFor={originalsId} className={className} data-testid={testId}>
      <FolderOpen size={18} className="pointer-events-none" />
      <span className="pointer-events-none">{t(textKey)}</span>
    </label>
  );
  const galleryLabel = (className, testId) => (
    <label htmlFor={galleryId} className={className} data-testid={testId}>
      <ImagePlus size={18} className="pointer-events-none" />
      <span className="pointer-events-none">{t("upload.gallery")}</span>
    </label>
  );
  const primaryClass =
    "flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-vintago-terracotta px-5 py-3 font-medium text-white shadow-sm transition-colors hover:bg-vintago-terracotta-light";
  const secondaryClass =
    "flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-5 py-3 font-medium text-vintago-ink-soft transition-colors hover:bg-vintago-surface-container";

  const destinationDate = (destination) => {
    if (!destination?.startAt) return "";
    const start = formatShortDate(destination.startAt, locale);
    const end = destination.endAt && destination.endAt.slice(0, 10) !== destination.startAt.slice(0, 10)
      ? formatShortDate(destination.endAt, locale)
      : "";
    return end ? `${start} – ${end}` : start;
  };
  const destinationName = (destination) => formatTripTitle(destination, t) || destination.title;
  const destinationLine = (destination) => {
    const date = destinationDate(destination);
    if (destination.kind === "inbox") {
      if (destination.freshCount && destination.updatedCount) return t("upload.destination_inbox_mixed", destination.freshCount, destination.updatedCount);
      if (destination.updatedCount) return t("upload.destination_inbox_updated", destination.updatedCount);
      return t("upload.destination_inbox_added", destination.freshCount);
    }
    if (destination.kind === "home") {
      if (destination.freshCount && destination.updatedCount) return t("upload.destination_home_mixed", destination.freshCount, destination.updatedCount);
      if (destination.updatedCount) return t("upload.destination_home_updated", destination.updatedCount);
      return t("upload.destination_home_added", destination.freshCount);
    }
    if (destination.freshCount && destination.updatedCount) return t("upload.destination_trip_mixed", destination.freshCount, destination.updatedCount, destinationName(destination), date);
    if (destination.updatedCount) return t("upload.destination_trip_updated", destination.updatedCount, destinationName(destination), date);
    if (destination.isNewTrip) return t("upload.destination_trip_new", destination.freshCount, destinationName(destination), date);
    return t("upload.destination_trip_added", destination.freshCount, destinationName(destination), date);
  };
  const destinationCta = (destination) => {
    if (destination.count === 1) return t("upload.go_to_photo");
    if (destination.kind === "inbox") return t("upload.see_photos_inbox");
    if (destination.kind === "home") return t("upload.see_photos_home");
    return t("upload.see_photos_in_trip", destinationName(destination));
  };
  const selectDestination = (destination) => {
    if (!destination) return;
    if (destination.tripKey) {
      dispatch({
        type: "SET_CURRENT_CONTEXT",
        context: { kind: "trip", key: destination.tripKey, photoIds: destination.photoIds || [] },
      });
    } else if (destination.kind === "inbox" || destination.kind === "home") {
      dispatch({ type: "SET_CURRENT_CONTEXT", context: specialContext(destination.kind) });
    }
  };

  if (compact) {
    return (
      <div className="relative flex flex-wrap items-center gap-3">
        {inputs}
        {isDesktop ? (
          archiveLabel(
            "inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-vintago-terracotta px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-vintago-terracotta-light",
            "upload-button-compact",
            "upload.choose"
          )
        ) : (
          <>
            {galleryLabel(
              "inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-vintago-terracotta px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-vintago-terracotta-light",
              "upload-button-compact-gallery"
            )}
            {archiveLabel(
              "inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-vintago-border bg-white px-5 py-2.5 text-sm font-medium text-vintago-ink-soft transition-colors hover:bg-vintago-surface-container",
              "upload-button-compact-archive"
            )}
          </>
        )}
        <DeletePhotosButton />
      </div>
    );
  }

  return (
    <div className="relative">
      {inputs}
      {lastUpload && (
        <section ref={resultRef} role="status" data-testid="upload-next-step" className="mb-4 rounded-[2rem] border border-vintago-moss/30 bg-vintago-moss/10 p-5 text-left sm:p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={26} className="mt-0.5 shrink-0 text-vintago-moss" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-vintago-ink">{t("upload.done_title")}</h2>
              <ul className="mt-1 space-y-1 text-base leading-relaxed text-vintago-ink-soft">
                {lastUpload.destinations.map((destination) => (
                  <li key={destination.key}>
                    {destinationLine(destination)}
                    {/* The trip subtitle lists stops already in the trip.
                        Showing it when an imported photo has no saved place
                        makes it look like that photo's place was found. */}
                    {destination.withoutPlace === 0 && formatTripSubtitle(destination, t) && (
                      <span className="block text-sm">{formatTripSubtitle(destination, t)}</span>
                    )}
                  </li>
                ))}
              </ul>
              {lastUpload.withoutPlace > 0 && (
                <p className="mt-2 text-sm leading-relaxed text-vintago-ink-soft">
                  {t("upload.done_missing_place", lastUpload.withPlace, lastUpload.withoutPlace)}
                </p>
              )}
              <p className="mt-1 text-sm text-vintago-ink-soft">
                {lastUpload.withoutPlace > 0
                  ? t("upload.done_next_missing_place", lastUpload.withoutPlace)
                  : t("upload.done_next")}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {lastUpload.destinations.map((destination, index) => (
              <Link
                key={destination.key}
                to={destination.to}
                onClick={() => selectDestination(destination)}
                data-testid={index === 0 ? "upload-next-primary" : `upload-next-destination-${destination.key}`}
                className={index === 0
                  ? "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white hover:bg-vintago-terracotta-light"
                  : "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-6 py-3 font-medium text-vintago-ink-soft"}
              >
                {destinationCta(destination)} <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ))}
            {lastUpload.secondary && (
              <Link to={lastUpload.secondary.to} onClick={() => selectDestination(lastUpload.secondary.destination)} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-6 py-3 font-medium text-vintago-ink-soft">
                <MapIcon size={18} aria-hidden="true" /> {t("upload.next_view_map")}
              </Link>
            )}
            <button type="button" onClick={() => setLastUpload(null)} className="inline-flex min-h-[52px] items-center justify-center rounded-full px-5 py-3 font-medium text-vintago-ink-soft">
              {t("upload.add_more")}
            </button>
          </div>
        </section>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          setIsDragging(false);
        }}
        onDrop={onDrop}
        data-testid="upload-dropzone"
        className={`border-2 border-dashed rounded-[2rem] p-5 sm:p-12 text-center transition-all flex flex-col items-center justify-center ${
          isDragging
            ? "border-vintago-terracotta bg-vintago-terracotta/5"
            : "border-vintago-border bg-vintago-surface"
        }`}
      >
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-3xl bg-vintago-terracotta/10 text-vintago-terracotta">
          <UploadCloud size={30} strokeWidth={1.75} />
        </div>
        <h2
          className="mb-4 text-2xl font-medium tracking-tight text-vintago-ink sm:text-3xl"
          style={{ fontFamily: "Outfit, sans-serif" }}
        >
          {t("upload.drop_title")}
        </h2>
        {isDesktop ? (
          <div className="w-full max-w-md">
            {archiveLabel(primaryClass, "upload-button-originals", "upload.choose")}
            <p className="mt-2 text-sm text-vintago-ink-soft">{t("upload.choose_hint")}</p>
            <p className="mt-3 text-xs uppercase tracking-[0.18em] text-vintago-ink-soft">
              {t("upload.or_drag")}
            </p>
          </div>
        ) : (
          <div className="grid w-full max-w-md gap-3">
            <div>
              {galleryLabel(primaryClass, "upload-button-gallery")}
              <p className="mt-1.5 text-xs text-vintago-ink-soft">{t("upload.gallery_hint")}</p>
            </div>
            <div>
              {archiveLabel(secondaryClass, "upload-button-archive")}
              <p className="mt-1.5 text-xs text-vintago-ink-soft">{t("upload.archive_hint")}</p>
            </div>
          </div>
        )}
      </div>

      <details className="mt-3 rounded-2xl border border-vintago-border/60 bg-vintago-surface px-4 py-2">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">{t("upload.other_options")}</summary>
        <div className="space-y-3 pb-3 text-sm leading-relaxed text-vintago-ink-soft">
          <p>{t("upload.drop_body")}</p>
          <p className="font-medium text-vintago-ink">{t("permissions.steps")}</p>
          <p>{t("permissions.note_short")}</p>
          <div>
            <p>{t("upload.zip_body")}</p>
            <label
              htmlFor={zipId}
              data-testid="upload-button-zip"
              className="mt-2 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-vintago-border bg-white px-5 py-2.5 text-sm font-medium text-vintago-ink-soft hover:bg-vintago-surface-container"
            >
              <Archive size={16} className="pointer-events-none" />
              <span className="pointer-events-none">{t("upload.zip_advanced")}</span>
            </label>
          </div>
        </div>
      </details>
      {state.photos.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-vintago-border/60 bg-vintago-surface px-4 py-3">
          <span className="text-sm font-medium text-vintago-ink">
            {t("photos_admin.loaded", state.photos.length)}
          </span>
          <DeletePhotosButton className="w-full sm:w-auto" />
        </div>
      )}
    </div>
  );
}
