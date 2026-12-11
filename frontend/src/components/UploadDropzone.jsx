import { useCallback, useRef, useState } from "react";
import { UploadCloud, ImagePlus, FolderOpen, Archive } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { parsePhotosBatch } from "@/lib/exif";
import { IMAGE_KINDS, extractZipImages, readFileKind } from "@/lib/photoFiles";
import DeletePhotosButton from "@/components/DeletePhotosButton";

export default function UploadDropzone({ compact = false }) {
  const [isDragging, setIsDragging] = useState(false);
  const originalsRef = useRef(null);
  const galleryRef = useRef(null);
  const zipRef = useRef(null);
  const { state, dispatch } = useJourney();
  const { t } = useI18n();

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
        const existingIds = new Set(state.photos.map((p) => p.id));
        const fresh = results.filter((p) => !existingIds.has(p.id));
        const updated = results.length - fresh.length;
        if (results.length > 0) {
          // Upsert: re-importing a photo refreshes diagnosis/GPS and
          // preserves stop links instead of being skipped as duplicate.
          dispatch({ type: "UPSERT_PHOTOS", photos: results });
        }
        if (fresh.length > 0) toast.success(t("upload.toast_imported", fresh.length));
        if (updated > 0) toast.info(t("upload.toast_updated", updated));
        if (errors.length > 0) toast.error(t("upload.toast_failed", errors.length));
        if (results.length === 0 && errors.length === 0) toast.info(t("upload.toast_no_new"));
      } catch (e) {
        toast.error(t("upload.toast_error"));
        dispatch({ type: "SET_ERROR", error: e?.message || "Unknown error" });
      } finally {
        dispatch({ type: "PROCESSING_END" });
      }
    },
    [dispatch, state.photos, t]
  );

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
    if (e.target.files?.length) {
      handleFiles(e.target.files);
      e.target.value = "";
    }
  };

  const inputs = (
    <>
      {/* Generic document picker: forces Android Files/SAF instead of
          the photo picker that removes GPS location. */}
      <input
        ref={originalsRef}
        type="file"
        accept="*/*"
        multiple
        className="hidden"
        onChange={onPick}
        data-testid="upload-input-originals"
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif,image/webp"
        multiple
        className="hidden"
        onChange={onPick}
        data-testid="upload-input-gallery"
      />
      <input
        ref={zipRef}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        onChange={onPick}
        data-testid="upload-input-zip"
      />
    </>
  );

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        {inputs}
        <button
          onClick={() => originalsRef.current?.click()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light transition-colors text-white px-5 py-2.5 text-sm font-medium shadow-sm hover:shadow-md"
          data-testid="upload-button-compact"
        >
          <FolderOpen size={16} />
          {t("upload.add_originals")}
        </button>
        <DeletePhotosButton />
      </div>
    );
  }

  return (
    <div>
      {state.photos.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-vintago-border/60 bg-vintago-surface px-4 py-3">
          <span className="text-sm font-medium text-vintago-ink">
            {t("photos_admin.loaded", state.photos.length)}
          </span>
          <DeletePhotosButton className="w-full sm:w-auto" />
        </div>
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
        onClick={() => originalsRef.current?.click()}
        data-testid="upload-dropzone"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && originalsRef.current?.click()}
        className={`group cursor-pointer border-2 border-dashed rounded-[2rem] p-6 sm:p-16 text-center transition-all flex flex-col items-center justify-center min-h-[320px] sm:min-h-[360px] ${
          isDragging
            ? "border-vintago-terracotta bg-vintago-terracotta/5"
            : "border-vintago-border bg-vintago-surface hover:border-vintago-terracotta/50 hover:bg-vintago-terracotta/[0.03]"
        }`}
      >
        {inputs}
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-vintago-terracotta/10 text-vintago-terracotta flex items-center justify-center mb-5 sm:mb-6 group-hover:scale-105 transition-transform">
          <UploadCloud size={34} strokeWidth={1.75} />
        </div>
        <h2
          className="text-2xl sm:text-3xl font-medium tracking-tight text-vintago-ink mb-3"
          style={{ fontFamily: "Outfit, sans-serif" }}
        >
          {t("upload.drop_title")}
        </h2>
        <p className="text-vintago-ink-soft max-w-lg leading-relaxed mb-6">
          {t("upload.drop_body")}
        </p>
        <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center sm:justify-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              originalsRef.current?.click();
            }}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-6 py-3 font-medium shadow-sm hover:shadow-md transition-all"
            data-testid="upload-button-originals"
          >
            <FolderOpen size={18} />
            {t("upload.originals")}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              galleryRef.current?.click();
            }}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-6 py-3 font-medium text-vintago-ink-soft hover:bg-vintago-surface-container transition-colors"
            data-testid="upload-button-gallery"
          >
            <ImagePlus size={18} />
            {t("upload.gallery")}
          </button>
        </div>
        <p className="mt-3 text-xs text-vintago-ink-soft">{t("upload.gallery_warning")}</p>
        <p className="mt-1 hidden text-xs uppercase tracking-[0.18em] text-vintago-ink-soft sm:block">
          {t("upload.or_drag")}
        </p>
      </div>

      <p className="mt-4 rounded-2xl bg-vintago-surface border border-vintago-border/60 p-4 text-sm leading-relaxed text-vintago-ink-soft">
        <span className="font-medium text-vintago-ink">{t("permissions.steps")}</span>
        <br />
        {t("permissions.note_short")}
      </p>

      <details className="mt-3 rounded-2xl border border-vintago-border/60 bg-vintago-surface p-4">
        <summary className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-vintago-ink-soft">
          <Archive size={16} />
          {t("upload.zip_advanced")}
        </summary>
        <p className="mt-2 text-sm leading-relaxed text-vintago-ink-soft">{t("upload.zip_body")}</p>
        <button
          type="button"
          onClick={() => zipRef.current?.click()}
          data-testid="upload-button-zip"
          className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-vintago-border bg-white px-5 py-2.5 text-sm font-medium text-vintago-ink-soft hover:bg-vintago-surface-container"
        >
          <Archive size={16} />
          ZIP
        </button>
      </details>
    </div>
  );
}
