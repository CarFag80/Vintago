import { Calendar, MapPin, Camera, Compass, Map as MapIcon } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 flex min-w-0 items-start gap-3 p-4 sm:gap-4 sm:p-6 hover:shadow-md transition-shadow">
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

export default function SummaryStats({ days, stops, photos, withGps, trips, places }) {
  const { t } = useI18n();
  const overview = trips != null;
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      data-testid={overview ? "all-trips-stats" : "summary-stats"}
    >
      {overview ? (
        <>
          <StatCard icon={MapIcon} label={t("summary.stats_trips")} value={trips} accent="#B95C3E" />
          <StatCard icon={Camera} label={t("summary.stats_photos")} value={photos} accent="#8A3D24" />
          <StatCard icon={MapPin} label={t("summary.stats_trip_stops")} value={stops} accent="#5E7A5C" />
          <StatCard icon={Compass} label={t("summary.stats_places")} value={places} accent="#3B523A" />
        </>
      ) : (
        <>
          <StatCard icon={Calendar} label={t("summary.stats_days")} value={days} accent="#B95C3E" />
          <StatCard icon={MapPin} label={t("summary.stats_stops")} value={stops} accent="#5E7A5C" />
          <StatCard icon={Camera} label={t("summary.stats_photos")} value={photos} accent="#8A3D24" />
          <StatCard icon={Compass} label={t("summary.stats_with_gps")} value={withGps} accent="#3B523A" />
        </>
      )}
    </div>
  );
}
