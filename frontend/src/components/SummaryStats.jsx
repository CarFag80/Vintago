import { Calendar, MapPin, Camera, Compass } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 flex min-w-0 items-start gap-3 p-5 sm:gap-4 sm:p-6 hover:shadow-md transition-shadow">
      <div
        className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
        style={{ background: `${accent}1a`, color: accent }}
      >
        <Icon size={22} />
      </div>
      <div className="min-w-0">
        <div className="break-words text-xs uppercase tracking-[0.18em] text-vintago-ink-soft font-semibold">
          {label}
        </div>
        <div
          className="text-4xl font-medium text-vintago-ink mt-1 tabular-nums"
          style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.02em" }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

export default function SummaryStats({ days, stops, photos, withGps }) {
  const { t } = useI18n();
  return (
    <div
      className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 xl:grid-cols-4"
      data-testid="summary-stats"
    >
      <StatCard icon={Calendar} label={t("summary.stats_days")} value={days} accent="#B95C3E" />
      <StatCard icon={MapPin} label={t("summary.stats_stops")} value={stops} accent="#5E7A5C" />
      <StatCard icon={Camera} label={t("summary.stats_photos")} value={photos} accent="#8A3D24" />
      <StatCard icon={Compass} label={t("summary.stats_with_gps")} value={withGps} accent="#3B523A" />
    </div>
  );
}
