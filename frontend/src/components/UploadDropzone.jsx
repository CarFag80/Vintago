import { useCallback, useRef, useState } from "react";
import { UploadCloud, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { parsePhotosBatch } from "@/lib/exif";

const ACCEPTED = ["image/jpeg", "image/jpg", "image/png"];

export default function UploadDropzone({ compact = false }) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef(null);
  const { state, dispatch } = useJourney();

  const handleFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList).filter((f) => ACCEPTED.includes(f.type));
      const rejected = Array.from(fileList).length - files.length;
      if (rejected > 0) {
        toast.warning(`${rejected} file${rejected === 1 ? "" : "s"} skipped — only JPG and PNG are supported.`);
      }
      if (files.length === 0) return;

      // Filter duplicates by deterministic id
      dispatch({ type: "PROCESSING_START", total: files.length });
      try {
        const { results, errors } = await parsePhotosBatch(files, (current) => {
          dispatch({ type: "PROCESSING_PROGRESS", current });
        });
        const existingIds = new Set(state.photos.map((p) => p.id));
        const fresh = results.filter((p) => !existingIds.has(p.id));
        const dupes = results.length - fresh.length;
        if (fresh.length > 0) {
          dispatch({ type: "ADD_PHOTOS", photos: fresh });
          toast.success(`Imported ${fresh.length} photo${fresh.length === 1 ? "" : "s"}.`);
        }
        if (dupes > 0) {
          toast.info(`${dupes} duplicate${dupes === 1 ? "" : "s"} skipped.`);
        }
        if (errors.length > 0) {
          toast.error(`${errors.length} file${errors.length === 1 ? "" : "s"} couldn't be read.`);
        }
        if (fresh.length === 0 && dupes === 0 && errors.length === 0) {
          toast.info("No new photos added.");
        }
      } catch (e) {
        toast.error("Something went wrong while processing photos.");
        dispatch({ type: "SET_ERROR", error: e?.message || "Unknown error" });
      } finally {
        dispatch({ type: "PROCESSING_END" });
      }
    },
    [dispatch, state.photos]
  );

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (e.dataTransfer?.files?.length) {
        handleFiles(e.dataTransfer.files);
      }
    },
    [handleFiles]
  );

  const onPick = (e) => {
    if (e.target.files?.length) {
      handleFiles(e.target.files);
      e.target.value = "";
    }
  };

  if (compact) {
    return (
      <div className="flex items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          multiple
          className="hidden"
          onChange={onPick}
          data-testid="upload-input-compact"
        />
        <button
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light transition-colors text-white px-5 py-2.5 text-sm font-medium shadow-sm hover:shadow-md"
          data-testid="upload-button-compact"
        >
          <ImagePlus size={16} />
          Add photos
        </button>
      </div>
    );
  }

  return (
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
      onClick={() => inputRef.current?.click()}
      data-testid="upload-dropzone"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
      className={`group cursor-pointer border-2 border-dashed rounded-[2rem] p-10 sm:p-16 text-center transition-all flex flex-col items-center justify-center min-h-[360px] ${
        isDragging
          ? "border-vintago-terracotta bg-vintago-terracotta/5"
          : "border-vintago-border bg-vintago-surface hover:border-vintago-terracotta/50 hover:bg-vintago-terracotta/[0.03]"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        className="hidden"
        onChange={onPick}
        data-testid="upload-input"
      />
      <div className="w-20 h-20 rounded-3xl bg-vintago-terracotta/10 text-vintago-terracotta flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
        <UploadCloud size={36} strokeWidth={1.75} />
      </div>
      <h2
        className="text-2xl sm:text-3xl font-medium tracking-tight text-vintago-ink mb-3"
        style={{ fontFamily: "Outfit, sans-serif" }}
      >
        Drop photos here to begin
      </h2>
      <p className="text-vintago-ink-soft max-w-lg leading-relaxed mb-6">
        Vintago reads EXIF metadata locally in your browser. Your photos never leave your device.
        Supported formats: JPG, PNG.
      </p>
      <div className="flex flex-wrap items-center gap-3 justify-center">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            inputRef.current?.click();
          }}
          className="inline-flex items-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-6 py-3 font-medium shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5"
          data-testid="upload-button"
        >
          <ImagePlus size={18} />
          Choose photos
        </button>
        <span className="text-xs uppercase tracking-[0.18em] text-vintago-ink-soft">
          or drag & drop
        </span>
      </div>
    </div>
  );
}
