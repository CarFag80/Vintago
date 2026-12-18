import { useState } from "react";
import { CalendarDays, Check, Luggage } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { movePhotoToTrip } from "@/lib/aggregation";
import { buildManualPhotoDate } from "@/lib/datelessPhoto";
import { tripContext } from "@/lib/currentContext";
import { formatTripSubtitle, formatTripTitle } from "@/lib/tripPresentation";

// One explicit correction for a dateless photo: choose its trip, set
// its date, or consciously leave it in "Da sistemare". Nothing is
// assigned automatically.
export default function DatelessPhotoActions({ photo, primary = true }) {
  const { state, dispatch, aggregation } = useJourney();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(aggregation.trips.length ? "trip" : "date");
  const [tripKey, setTripKey] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [dateError, setDateError] = useState(false);

  const saveInTrip = () => {
    const trip = aggregation.trips.find((item) => item.key === tripKey);
    if (!trip) return;
    dispatch({
      type: "SET_CORRECTIONS",
      corrections: movePhotoToTrip(state.corrections, photo.id, trip.key),
    });
    dispatch({ type: "SET_CURRENT_CONTEXT", context: tripContext(trip) });
    toast.success(t("photo.saved_in_trip", formatTripTitle(trip, t)));
    setOpen(false);
  };

  const saveDate = () => {
    const manualDate = buildManualPhotoDate(date, time);
    if (!manualDate) {
      setDateError(true);
      return;
    }
    dispatch({ type: "UPDATE_PHOTO_DATE", id: photo.id, date: manualDate });
    toast.success(t("photo.date_saved"));
    setOpen(false);
  };

  const leave = () => {
    toast.success(t("photo.left_to_sort"));
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid={`dateless-open-${photo.id}`}
        className={primary
          ? "mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-terracotta px-5 py-3 font-medium text-white"
          : "mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-vintago-border bg-white px-5 py-3 font-medium text-vintago-ink"}
      >
        <Luggage size={18} aria-hidden="true" />
        {t("photo.put_in_trip")}
      </button>
    );
  }

  return (
    <section
      className="mt-3 rounded-2xl border border-vintago-border/70 bg-vintago-surface p-4 text-left"
      data-testid={`dateless-panel-${photo.id}`}
      aria-label={t("photo.put_in_trip_title")}
    >
      <h3 className="text-base font-semibold text-vintago-ink">{t("photo.put_in_trip_title")}</h3>
      <p className="mt-1 text-sm leading-relaxed text-vintago-ink-soft">{t("photo.put_in_trip_body")}</p>

      <div className="mt-4 grid gap-2" role="radiogroup" aria-label={t("photo.put_in_trip_title")}>
        <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl bg-vintago-surface-container px-4 py-3 font-medium text-vintago-ink">
          <input
            type="radio"
            name={`dateless-mode-${photo.id}`}
            checked={mode === "trip"}
            onChange={() => setMode("trip")}
            disabled={!aggregation.trips.length}
          />
          <Luggage size={18} aria-hidden="true" />
          {t("photo.choose_existing_trip")}
        </label>
        <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl bg-vintago-surface-container px-4 py-3 font-medium text-vintago-ink">
          <input
            type="radio"
            name={`dateless-mode-${photo.id}`}
            checked={mode === "date"}
            onChange={() => setMode("date")}
          />
          <CalendarDays size={18} aria-hidden="true" />
          {t("photo.set_date")}
        </label>
      </div>

      {mode === "trip" && (
        <div className="mt-4">
          {aggregation.trips.length ? (
            <>
              <label className="text-sm font-medium text-vintago-ink-soft" htmlFor={`dateless-trip-${photo.id}`}>
                {t("trips.choose_trip")}
              </label>
              <select
                id={`dateless-trip-${photo.id}`}
                value={tripKey}
                onChange={(event) => setTripKey(event.target.value)}
                className="mt-1.5 min-h-[52px] w-full rounded-xl border border-vintago-border bg-white px-4 py-3 text-base text-vintago-ink"
              >
                <option value="">{t("trips.choose_trip")}</option>
                {aggregation.trips.map((trip) => (
                  <option key={trip.key} value={trip.key}>{formatTripTitle(trip, t)}{formatTripSubtitle(trip, t) ? ` · ${formatTripSubtitle(trip, t)}` : ""}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={!tripKey}
                onClick={saveInTrip}
                data-testid={`dateless-save-trip-${photo.id}`}
                className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white disabled:opacity-50"
              >
                <Check size={18} aria-hidden="true" />
                {t("photo.save_in_trip")}
              </button>
            </>
          ) : (
            <p className="text-sm text-vintago-ink-soft">{t("photo.no_trips_yet")}</p>
          )}
        </div>
      )}

      {mode === "date" && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-vintago-ink-soft">
            {t("photo.date_label")}
            <input
              type="date"
              value={date}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => { setDate(event.target.value); setDateError(false); }}
              data-testid={`dateless-date-${photo.id}`}
              className="mt-1.5 min-h-[52px] w-full rounded-xl border border-vintago-border bg-white px-4 py-3 text-base text-vintago-ink"
            />
          </label>
          <label className="text-sm font-medium text-vintago-ink-soft">
            {t("photo.time_label")}
            <input
              type="time"
              value={time}
              onChange={(event) => { setTime(event.target.value); setDateError(false); }}
              data-testid={`dateless-time-${photo.id}`}
              className="mt-1.5 min-h-[52px] w-full rounded-xl border border-vintago-border bg-white px-4 py-3 text-base text-vintago-ink"
            />
          </label>
          {dateError && <p className="text-sm text-red-700 sm:col-span-2" role="alert">{t("photo.date_invalid")}</p>}
          <button
            type="button"
            disabled={!date}
            onClick={saveDate}
            data-testid={`dateless-save-date-${photo.id}`}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white disabled:opacity-50 sm:col-span-2"
          >
            <Check size={18} aria-hidden="true" />
            {t("photo.save_date")}
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={leave}
        className="mt-2 min-h-[44px] w-full px-4 py-2 text-sm font-medium text-vintago-ink-soft"
      >
        {t("photo.leave_to_sort")}
      </button>
    </section>
  );
}
