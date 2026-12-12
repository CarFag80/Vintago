import { useState } from "react";
import { Home, Search } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { searchPlaces } from "@/lib/placeSearch";
import { buildReverseGeocodeUrl, placeLabelFromNominatim } from "@/lib/placeNaming";

const approx = (lat, lng) => ({ lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 });

export default function HomeSettings() {
  const { state, dispatch } = useJourney();
  const { t, locale } = useI18n();
  const [proposal, setProposal] = useState(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [radiusKm, setRadiusKm] = useState(state.home?.radiusKm || 1);
  const [busy, setBusy] = useState(false);

  const useCurrent = () => {
    if (!navigator.geolocation) return toast.error(t("trips.home_error"));
    setBusy(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const coarse = approx(coords.latitude, coords.longitude);
        const response = await fetch(buildReverseGeocodeUrl(coarse, { language: locale, zoom: 10 }));
        const label = placeLabelFromNominatim(await response.json());
        const name = label.municipality || label.locality || label.label;
        if (!name) throw new Error("no locality");
        setProposal({ name, ...coarse });
      } catch { toast.error(t("trips.home_error")); }
      finally { setBusy(false); }
    }, () => { setBusy(false); toast.error(t("trips.home_error")); }, { maximumAge: 300000, timeout: 10000 });
  };

  const search = async (event) => {
    event.preventDefault();
    setBusy(true);
    try { setResults(await searchPlaces(query, locale)); }
    catch { setResults([]); toast.error(t("trips.home_error")); }
    finally { setBusy(false); }
  };

  const save = () => {
    if (!proposal) return;
    dispatch({ type: "SET_HOME", home: { ...proposal, radiusKm } });
    setProposal(null); setResults([]); setQuery("");
    toast.success(t("trips.home_saved", proposal.name));
  };

  return (
    <details className="rounded-3xl border border-vintago-border/60 bg-vintago-surface p-5">
      <summary className="flex min-h-[44px] cursor-pointer items-center gap-2 font-medium text-vintago-ink">
        <Home size={18} /> {state.home ? t("trips.home_saved", state.home.name) : t("trips.home_title")}
      </summary>
      <p className="mt-2 text-sm text-vintago-ink-soft">{t("trips.home_body")}</p>
      {!proposal && (
        <div className="mt-4 space-y-4">
          <button type="button" disabled={busy} onClick={useCurrent} className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-vintago-terracotta px-5 py-3 font-medium text-white disabled:opacity-50">
            {t("trips.home_current")}
          </button>
          <form onSubmit={search} className="flex min-w-0 gap-2">
            <input value={query} onChange={(e) => { setQuery(e.target.value); setResults([]); }} placeholder={t("trips.home_search")} className="min-h-[48px] min-w-0 flex-1 rounded-full border border-vintago-border bg-white px-4" />
            <button disabled={busy || query.trim().length < 2} className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border border-vintago-border disabled:opacity-50" aria-label={t("trips.home_search")}><Search size={18} /></button>
          </form>
          {results.map((result) => (
            <button key={`${result.name}-${result.lat}-${result.lng}`} type="button" onClick={() => setProposal({ name: result.name, ...approx(result.lat, result.lng) })} className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-vintago-border px-4 py-3 text-left">
              <span className="min-w-0"><span className="block truncate font-medium">{result.name}</span><span className="block truncate text-sm text-vintago-ink-soft">{result.detail}</span></span>
            </button>
          ))}
        </div>
      )}
      {proposal && (
        <div className="mt-4 space-y-4">
          <p className="font-medium">{t("trips.home_confirm", proposal.name)}</p>
          <label className="block text-sm">{t("trips.home_radius")}
            <select value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} className="mt-2 min-h-[48px] w-full rounded-2xl border border-vintago-border bg-white px-4">
              <option value={1}>1 km</option><option value={3}>3 km</option>
            </select>
          </label>
          <button type="button" onClick={save} className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-vintago-moss px-5 py-3 font-medium text-white">{t("trips.home_set")}</button>
          <button type="button" onClick={() => setProposal(null)} className="min-h-[44px] w-full text-sm text-vintago-ink-soft">{t("common.cancel")}</button>
        </div>
      )}
      {state.home && !proposal && (
        <button type="button" onClick={() => dispatch({ type: "SET_HOME", home: null })} className="mt-4 min-h-[44px] text-sm text-red-700">{t("trips.home_remove")}</button>
      )}
    </details>
  );
}
