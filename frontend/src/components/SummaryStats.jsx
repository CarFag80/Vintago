import { Calendar, MapPin, Camera, Compass } from "lucide-react";

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-6 flex items-start gap-4 hover:shadow-md transition-shadow">
      <div
        className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
        style={{ background: `${accent}1a`, color: accent }}
      >
        <Icon size={22} />
      </div>
      <div>
        <div className="text-xs uppercase tracking-[0.18em] text-vintago-ink-soft font-semibold">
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
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      data-testid="summary-stats"
    >
      <StatCard icon={Calendar} label="Days" value={days} accent="#B95C3E" />
      <StatCard icon={MapPin} label="Stops" value={stops} accent="#5E7A5C" />
      <StatCard icon={Camera} label="Photos" value={photos} accent="#8A3D24" />
      <StatCard icon={Compass} label="With GPS" value={withGps} accent="#3B523A" />
    </div>
  );
}
