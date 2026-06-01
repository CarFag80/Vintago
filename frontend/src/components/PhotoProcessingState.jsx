import { Loader2 } from "lucide-react";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";

export default function PhotoProcessingState() {
  const { state } = useJourney();
  const { t } = useI18n();
  if (!state.isProcessing) return null;
  const { current, total } = state.processingProgress;
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[1100] bg-vintago-ink text-white rounded-2xl shadow-xl px-5 py-4 flex items-center gap-4 min-w-[300px]"
      data-testid="processing-state"
    >
      <Loader2 size={18} className="animate-spin text-vintago-terracotta-light" />
      <div className="flex-1">
        <div className="text-sm font-medium">{t("upload.processing")}</div>
        <div className="mt-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
          <div
            className="h-full bg-vintago-terracotta-light transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="text-xs tabular-nums text-white/70">
        {current}/{total}
      </div>
    </div>
  );
}
