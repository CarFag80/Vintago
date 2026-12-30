import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { UploadCloud, ImagePlus, FolderOpen, ArrowRight, CheckCircle2, Map as MapIcon, Check, Home } from "lucide-react";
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
import { collectDirectoryPhotos } from "@/lib/directoryPhotos";
import { loadPhotoDirectoryHandle, savePhotoDirectoryHandle } from "@/lib/directoryHandleStore";
import { uid } from "@/lib/format";

export default function UploadDropzone({ compact = false }) {
  const [isDragging, setIsDragging] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [lastUpload, setLastUpload] = useState(null);
  const [directoryPhotos, setDirectoryPhotos] = useState([]);
  const [directoryName, setDirectoryName] = useState("");
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [savedDirectory, setSavedDirectory] = useState(null);
  const resultRef = useRef(null);
  const originalsRef = useRef(null);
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
  const { state, dispatch } = useJourney();
  const supportsDirectoryPicker = typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
  useEffect(() => {
    if (!supportsDirectoryPicker) return;
    let alive = true;
    loadPhotoDirectoryHandle().then((handle) => { if (alive && handle) setSavedDirectory(handle); });
    return () => { alive = false; };
  }, [supportsDirectoryPicker]);
  useEffect(() => () => {
    directoryPhotos.forEach((item) => { if (item.url) URL.revokeObjectURL(item.url); });
  }, [directoryPhotos]);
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
            const { images } = await extractZipImages(file);
            imageFiles.push(...images);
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

  const openArchivePicker = async () => {
    // Chrome Android 132+ exposes the File System Access picker. Call it
    // with no image-type filter: an image-filtered request can be routed to the
    // Android Photo Picker, which hands the page a GPS-redacted copy.
    // The generic document picker is the closest web equivalent of the
    // native ACTION_OPEN_DOCUMENT path and is our best chance to receive
    // the original DCIM bytes. Fall back to the generic file input.
    if (typeof window.showOpenFilePicker === "function") {
      try {
        const handles = await window.showOpenFilePicker({
          multiple: true,
          excludeAcceptAllOption: false,
        });
        const files = await Promise.all(handles.map((handle) => handle.getFile()));
        if (files.length) handleFiles(files);
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
        // Fall through to the document input below.
      }
    }
    originalsRef.current?.click();
  };

  const showDirectoryPhotos = async (directory) => {
    setDirectoryLoading(true);
    try {
      const files = await collectDirectoryPhotos(directory);
      if (!files.length) {
        toast.warning(t("upload.directory_empty"));
        return;
      }
      setDirectoryName(directory.name || "Camera");
      setDirectoryPhotos(files.map((file, index) => ({
        id: `${file.name}-${file.lastModified}-${file.size}-${index}`,
        file,
        url: URL.createObjectURL(file),
        selected: false,
      })));
    } catch {
      toast.error(t("upload.directory_error"));
    } finally {
      setDirectoryLoading(false);
    }
  };

  const openDirectoryPicker = async () => {
    if (!supportsDirectoryPicker) {
      openArchivePicker();
      return;
    }
    try {
      let directory = savedDirectory;
      if (directory) {
        const permission = typeof directory.queryPermission === "function"
          ? await directory.queryPermission({ mode: "read" })
          : "prompt";
        if (permission !== "granted" && typeof directory.requestPermission === "function") {
          const requested = await directory.requestPermission({ mode: "read" });
          if (requested !== "granted") directory = null;
        }
      }
      if (!directory) {
        directory = await window.showDirectoryPicker({ mode: "read" });
        setSavedDirectory(directory);
        savePhotoDirectoryHandle(directory);
      }
      await showDirectoryPhotos(directory);
    } catch (error) {
      if (error?.name !== "AbortError") toast.error(t("upload.directory_error"));
    }
  };

  const toggleDirectoryPhoto = (id) => {
    setDirectoryPhotos((items) => items.map((item) => (
      item.id === id ? { ...item, selected: !item.selected } : item
    )));
  };

  const importDirectoryPhotos = () => {
    const files = directoryPhotos.filter((item) => item.selected).map((item) => item.file);
    if (!files.length) return;
    setDirectoryPhotos([]);
    handleFiles(files);
  };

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
        ref={originalsRef}
        id={originalsId}
        type="file"
        accept="*/*"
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
    </>
  );

  const archiveLabel = (className, testId, textKey = "upload.archive") => (
    <button type="button" onClick={openArchivePicker} className={className} data-testid={testId}>
      <FolderOpen size={18} className="pointer-events-none" />
      <span className="pointer-events-none">{t(textKey)}</span>
    </button>
  );
  const directoryLabel = (className, testId) => (
    <button type="button" onClick={openDirectoryPicker} disabled={directoryLoading} className={className} data-testid={testId}>
      <FolderOpen size={18} className="pointer-events-none" />
      <span className="pointer-events-none">{directoryLoading ? t("upload.directory_loading") : t(savedDirectory ? "upload.directory_open" : "upload.directory")}</span>
    </button>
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
    if (destination.withoutPlace > 0) return t("upload.indicate_place");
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

  const assignHomeToMissing = () => {
    if (!state.home || !lastUpload?.missingPlacePhotoIds?.length) return;
    dispatch({
      type: "ADD_STOP",
      stop: {
        id: uid("stop"),
        name: state.home.name,
        date: lastUpload.missingPlaceDate || null,
        lat: state.home.lat,
        lng: state.home.lng,
        photoIds: lastUpload.missingPlacePhotoIds,
        locality: state.home.name,
        municipality: state.home.name,
        kind: "locality",
        placeScope: "area",
        source: "manual",
        confirmed: true,
        createdAt: new Date().toISOString(),
      },
    });
    toast.success(t("place.saved", state.home.name));
    setLastUpload((current) => current ? {
      ...current,
      withPlace: current.withPlace + current.withoutPlace,
      withoutPlace: 0,
      missingPlacePhotoIds: [],
      destinations: current.destinations.map((destination) => ({ ...destination, withoutPlace: 0, withPlace: destination.count })),
    } : current);
  };

  const directoryPanel = directoryPhotos.length > 0 && (
    <section className="mb-4 rounded-[2rem] border border-vintago-border bg-white p-4 text-left sm:p-5" data-testid="directory-photo-picker">
      <h2 className="text-lg font-semibold text-vintago-ink">{t("upload.directory_title", directoryName)}</h2>
      <p className="mt-1 text-sm text-vintago-ink-soft">{t("upload.directory_intro")}</p>
      <div className="mt-3 grid max-h-[52dvh] grid-cols-3 gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-4">
        {directoryPhotos.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => toggleDirectoryPhoto(item.id)}
            aria-pressed={item.selected}
            className={`relative aspect-square overflow-hidden rounded-2xl border-4 ${item.selected ? "border-vintago-terracotta" : "border-transparent"}`}
          >
            <img src={item.url} alt="" className="h-full w-full object-cover" loading="lazy" />
            <span className="absolute bottom-1 left-1 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">
              {formatShortDate(new Date(item.file.lastModified).toISOString(), locale)}
            </span>
            {item.selected && (
              <span className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-vintago-terracotta text-white">
                <Check size={17} />
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={importDirectoryPhotos} disabled={!directoryPhotos.some((item) => item.selected)} className="inline-flex min-h-[52px] flex-1 items-center justify-center rounded-full bg-vintago-terracotta px-6 py-3 font-medium text-white disabled:opacity-50">
          {t("upload.directory_import", directoryPhotos.filter((item) => item.selected).length)}
        </button>
        <button type="button" onClick={() => setDirectoryPhotos([])} className="inline-flex min-h-[52px] items-center justify-center rounded-full px-5 py-3 font-medium text-vintago-ink-soft">
          {t("common.cancel")}
        </button>
      </div>
    </section>
  );

  if (compact) {
    return (
      <div className="relative">
      <div className="flex flex-wrap items-center gap-3">
        {inputs}
        {isDesktop ? (
          archiveLabel(
            "inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-vintago-terracotta px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-vintago-terracotta-light",
            "upload-button-compact",
            "upload.choose"
          )
        ) : (
          <>
            {supportsDirectoryPicker ? directoryLabel(
              "inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-vintago-terracotta px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-vintago-terracotta-light disabled:opacity-60",
              "upload-button-compact-directory"
            ) : archiveLabel(
              "inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-vintago-terracotta px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-vintago-terracotta-light",
              "upload-button-compact-archive"
            )}
            {galleryLabel(
              "inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-vintago-border bg-white px-5 py-2.5 text-sm font-medium text-vintago-ink-soft transition-colors hover:bg-vintago-surface-container",
              "upload-button-compact-gallery"
            )}
          </>
        )}
        <DeletePhotosButton />
      </div>
      {directoryPanel}
    </div>
    );
  }

  return (
    <div className="relative">
      {inputs}
      {directoryPanel}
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
            {lastUpload.withoutPlace > 0 && state.home && (
              <button type="button" onClick={assignHomeToMissing} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-6 py-3 font-medium text-vintago-ink-soft">
                <Home size={18} aria-hidden="true" /> {t("upload.is_home", state.home.name)}
              </button>
            )}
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
            {supportsDirectoryPicker ? (
              <>
                <div>
                  {directoryLabel(primaryClass, "upload-button-directory")}
                  <p className="mt-1.5 text-xs text-vintago-ink-soft">{t(savedDirectory ? "upload.directory_open_hint" : "upload.directory_hint")}</p>
                </div>
                <div>
                  {archiveLabel(secondaryClass, "upload-button-archive")}
                  <p className="mt-1.5 text-xs text-vintago-ink-soft">{t("upload.archive_hint")}</p>
                </div>
              </>
            ) : (
              <>
                <div>
                  {archiveLabel(primaryClass, "upload-button-archive")}
                  <p className="mt-1.5 text-xs text-vintago-ink-soft">{t("upload.archive_hint")}</p>
                </div>
                <div>
                  {galleryLabel(secondaryClass, "upload-button-gallery")}
                  <p className="mt-1.5 text-xs text-vintago-ink-soft">{t("upload.gallery_hint")}</p>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <details className="mt-3 rounded-2xl border border-vintago-border/60 bg-vintago-surface px-4 py-2">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-vintago-ink-soft">{t("upload.other_options")}</summary>
        <div className="space-y-3 pb-3 text-sm leading-relaxed text-vintago-ink-soft">
          <p>{t("upload.drop_body")}</p>
          <p className="font-medium text-vintago-ink">{t("permissions.steps")}</p>
          <p>{t("permissions.note_short")}</p>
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
