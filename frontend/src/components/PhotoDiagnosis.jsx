import { AlertCircle } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export function formatFileSize(bytes, locale) {
  if (bytes == null) return null;
  const mb = bytes / (1024 * 1024);
  const value = mb >= 0.1 ? mb : bytes / 1024;
  const unit = mb >= 0.1 ? "MB" : "KB";
  return `${value.toLocaleString(locale || undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${unit}`;
}

export default function PhotoDiagnosis({ photo }) {
  const { t, locale } = useI18n();
  if (photo.gps) return null;

  const title =
    photo.exifStatus === "error"
      ? t("diagnosis.error_title")
      : photo.exifStatus === "no_exif"
        ? t("diagnosis.no_exif_title")
        : t("diagnosis.no_gps_title");
  const readNote =
    photo.dateTaken && photo.cameraModel
      ? t("diagnosis.read_both")
      : photo.dateTaken
        ? t("diagnosis.read_date")
        : photo.cameraModel
          ? t("diagnosis.read_camera")
          : t("diagnosis.read_none");
  const size = formatFileSize(photo.fileSize, locale);
  const dims =
    photo.imageWidth && photo.imageHeight
      ? `${photo.imageWidth}×${photo.imageHeight} px`
      : null;

  return (
    <div
      className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900 leading-relaxed"
      data-testid={`photo-diagnosis-${photo.id}`}
    >
      <div className="flex items-start gap-2 font-medium">
        <AlertCircle size={16} className="mt-0.5 shrink-0" />
        <span>{title}</span>
      </div>
      <p className="mt-1">{readNote}</p>
      {size ? (
        <p className="mt-1 break-words">{t("diagnosis.received", photo.fileName, size, dims)}</p>
      ) : (
        <p className="mt-1">{t("diagnosis.no_size")}</p>
      )}
      <p className="mt-1">{t("diagnosis.compare")}</p>
      <p className="mt-2">{t("permissions.note_detailed")}</p>
    </div>
  );
}
