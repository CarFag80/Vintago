import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

export default function ExportActions() {
  const { state, clearAll, aggregation } = useJourney();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const handleExport = () => {
    try {
      setBusy(true);
      // Strip large dataURL previews from export to keep file lean
      const exportData = {
        photos: state.photos.map(({ previewUrl, ...rest }) => rest),
        stops: state.stops,
        trips: aggregation.trips.map(({ photos, ...trip }) => ({ ...trip, photoIds: photos.map((photo) => photo.id) })),
        homePhotos: aggregation.home.photoIds,
        inbox: aggregation.inbox.photoIds,
        corrections: state.corrections,
        titles: state.titles,
        // Home coordinates are deliberately excluded from the standard export.
        createdAt: state.createdAt,
        updatedAt: state.updatedAt,
        exportedAt: new Date().toISOString(),
        version: "vintago_journey_v2",
      };
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `journey-${stamp}.json`;
      const content = JSON.stringify(exportData, null, 2);
      // Android WebView has no browser download manager for blob URLs.
      // The native bridge opens Android's create-document picker and
      // writes the JSON to the destination chosen by the user.
      if (window.VintagoAndroid?.saveTextFile) {
        const started = window.VintagoAndroid.saveTextFile(filename, "application/json", content);
        if (!started) throw new Error("native export unavailable");
        toast.success(t("export.toast_export_choose"));
        return;
      }
      const blob = new Blob([content], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t("export.toast_exported"));
    } catch (e) {
      toast.error(t("export.toast_export_err"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="export-actions">
      <div className="flex flex-wrap items-center gap-3">
      <button
        onClick={handleExport}
        disabled={busy || state.photos.length === 0}
        data-testid="export-json-button"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-vintago-moss hover:bg-[#839E81] disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2.5 font-medium shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5"
      >
        <Download size={16} />
        {t("export.export")}
      </button>
      <p className="text-sm text-vintago-ink-soft">{t("export.scope")}</p>
      </div>
      <details className="mt-4 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-4">
        <summary className="flex min-h-[44px] cursor-pointer items-center font-medium text-vintago-ink">{t("trips.other_options")}</summary>
        <p className="mt-2 text-sm leading-relaxed text-vintago-ink-soft">{t("export.confirm_body")}</p>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <button
            data-testid="clear-all-button"
            disabled={state.photos.length === 0 && state.stops.length === 0}
            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-transparent border border-vintago-border hover:bg-vintago-surface-container disabled:opacity-50 disabled:cursor-not-allowed text-vintago-ink-soft px-6 py-2.5 font-medium transition-colors"
          >
            <Trash2 size={16} />
            {t("export.clear")}
          </button>
        </AlertDialogTrigger>
        <AlertDialogContent
          className="bg-vintago-sand border border-vintago-border rounded-3xl"
          data-testid="clear-confirm-dialog"
        >
          <AlertDialogHeader>
            <AlertDialogTitle
              className="text-vintago-ink"
              style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.02em" }}
            >
              {t("export.confirm_title")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-vintago-ink-soft leading-relaxed">
              {t("export.confirm_body")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="min-h-[44px] rounded-full border-vintago-border bg-transparent hover:bg-vintago-surface-container text-vintago-ink-soft"
              data-testid="clear-cancel"
            >
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                clearAll();
                toast.success(t("export.toast_cleared"));
              }}
              data-testid="clear-confirm"
              className="min-h-[44px] rounded-full bg-red-600 hover:bg-red-700 text-white"
            >
              {t("export.confirm_yes")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </details>
    </div>
  );
}
