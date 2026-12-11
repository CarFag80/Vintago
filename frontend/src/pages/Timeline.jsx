import { useMemo } from "react";
import { Compass } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import TimelineDayCard from "@/components/TimelineDayCard";
import UploadDropzone from "@/components/UploadDropzone";
import PhotoProcessingState from "@/components/PhotoProcessingState";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";

export default function Timeline() {
  const { state } = useJourney();
  const { t } = useI18n();

  const grouped = useMemo(() => {
    const map = new Map();
    state.photos.forEach((p) => {
      const key = p.dayKey || "unknown";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(p);
    });
    const days = Array.from(map.entries()).map(([dayKey, photos]) => ({
      dayKey,
      photos: [...photos].sort((a, b) => {
        const da = a.dateTaken ? new Date(a.dateTaken).getTime() : 0;
        const db = b.dateTaken ? new Date(b.dateTaken).getTime() : 0;
        return da - db;
      }),
    }));
    days.sort((a, b) => {
      if (a.dayKey === "unknown") return 1;
      if (b.dayKey === "unknown") return -1;
      return a.dayKey.localeCompare(b.dayKey);
    });
    return days;
  }, [state.photos]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12" data-testid="timeline-page">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <div className="text-xs uppercase tracking-[0.22em] text-vintago-terracotta font-semibold">
            {t("timeline.eyebrow")}
          </div>
          <h1
            className="text-3xl sm:text-4xl font-medium tracking-tight text-vintago-ink mt-2"
            style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.03em" }}
          >
            {t("timeline.title")}
          </h1>
          <p className="mt-2 hidden max-w-xl leading-relaxed text-vintago-ink-soft sm:block">
            {t("timeline.subtitle")}
          </p>
        </div>
        {state.photos.length > 0 && <UploadDropzone compact />}
      </div>

      {state.photos.some((p) => !p.gps) && (
        <div className="mb-5 rounded-3xl border border-amber-200 bg-amber-50 p-4 sm:p-5 text-sm leading-relaxed text-amber-900">
          <div className="font-medium">{t("diagnosis.aggregate_title")}</div>
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center font-medium">
              {t("common.why")}
            </summary>
            <p>{t("diagnosis.aggregate_body", state.photos.filter((p) => !p.gps).length)}</p>
            <p className="mt-2">{t("permissions.note_short")}</p>
          </details>
        </div>
      )}

      {state.photos.length === 0 ? (
        <EmptyState
          icon={Compass}
          title={t("timeline.empty_title")}
          description={t("timeline.empty_body")}
          actionLabel={t("timeline.empty_cta")}
          actionTo="/"
          testId="timeline-empty"
        />
      ) : (
        <div className="space-y-5 vintago-stagger">
          {grouped.map((g) => (
            <TimelineDayCard key={g.dayKey} dayKey={g.dayKey} photos={g.photos} />
          ))}
        </div>
      )}

      <PhotoProcessingState />
    </div>
  );
}
