import { ImageOff } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export default function PhotoPreview({ photo, className = "h-full w-full object-cover" }) {
  const { t } = useI18n();
  if (photo?.previewUrl && photo.previewStatus !== "unavailable") {
    return <img src={photo.previewUrl} alt={photo.fileName || ""} loading="lazy" className={className} />;
  }
  const format = (photo?.fileKind || photo?.fileName?.split(".").pop() || "").toUpperCase();
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-2 bg-vintago-surface-container p-3 text-center text-vintago-ink-soft"
      data-testid={`preview-unavailable-${photo?.id || "photo"}`}
    >
      <ImageOff size={24} aria-hidden="true" />
      <span className="text-xs font-medium leading-snug">{t("photo.preview_unavailable")}</span>
      {(photo?.fileName || format) && (
        <span className="max-w-full break-words text-[11px] leading-snug">
          {photo.fileName}{format ? ` · ${format}` : ""}
        </span>
      )}
    </div>
  );
}
