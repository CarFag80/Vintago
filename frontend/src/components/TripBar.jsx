import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";

export default function TripBar() {
  const { aggregation, activeTrip, dispatch } = useJourney();
  const { t } = useI18n();
  if (!activeTrip) return null;
  return (
    <div className="mb-4 flex min-w-0 flex-wrap items-center gap-3 rounded-3xl border border-vintago-border/60 bg-vintago-surface p-4">
      <div className="min-w-0 flex-1">
        <div className="break-words font-medium text-vintago-ink">{t("trips.viewing", activeTrip.title)}</div>
        <div className="text-sm text-vintago-ink-soft">{t("common.photo_count", activeTrip.photos.length)}</div>
      </div>
      {aggregation.trips.length > 1 && (
        <label className="min-w-0 text-sm">
          <span className="sr-only">{t("trips.change_trip")}</span>
          <select value={activeTrip.key} onChange={(e) => dispatch({ type: "SET_ACTIVE_TRIP", key: e.target.value })} className="min-h-[48px] w-full max-w-full rounded-full sm:w-auto border border-vintago-border bg-white px-4">
            {aggregation.trips.map((trip) => <option key={trip.key} value={trip.key}>{trip.title}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
