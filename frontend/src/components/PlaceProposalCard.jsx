import { useMemo, useState } from "react";
import { Check, HelpCircle, MapPin, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";
import { uid } from "@/lib/format";
import {
  alternativeProposalCandidates,
  isRealPlaceName,
  primaryProposalCandidate,
} from "@/lib/placeProposal";
import PlaceAssigner from "@/components/PlaceAssigner";
import PlacePropagationOffer from "@/components/PlacePropagationOffer";

// The trust moment for a recognition hypothesis: one proposed place,
// one plain-language reason, and correction in one or two taps. The
// proposal is not a saved stop and does not enter the route until the
// user explicitly saves a candidate here.
export default function PlaceProposalCard({
  photo,
  proposal,
  photoIds = null,
  targetPhotoIds: targetPhotoIdsProp = null,
  dayPhotos = [],
  compact = false,
  onSaved = null,
  onDeferred = null,
}) {
  const { dispatch } = useJourney();
  const { t } = useI18n();
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [showAllAlternatives, setShowAllAlternatives] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [savedStop, setSavedStop] = useState(null);

  const primary = useMemo(() => primaryProposalCandidate(proposal), [proposal]);
  const alternatives = useMemo(
    () => alternativeProposalCandidates(proposal),
    [proposal]
  );
  const visibleAlternatives = showAllAlternatives
    ? alternatives
    : alternatives.slice(0, 4);
  const targetPhotoIds = targetPhotoIdsProp?.length ? targetPhotoIdsProp : photoIds?.length ? photoIds : [photo.id];

  if (!primary) return null;

  const saveCandidate = (candidate) => {
    if (!candidate || !isRealPlaceName(candidate.name)) return;
    const stop = {
        id: uid("stop"),
        name: candidate.name,
        date: photo.dateTaken || null,
        lat: candidate.lat,
        lng: candidate.lng,
        photoIds: targetPhotoIds,
        source: candidate.matchBasis === "generic_fallback" ? "generic_fallback" : "dino",
        placeScope: candidate.matchBasis === "generic_fallback" ? "area" : "specific",
        locality: candidate.locality || null,
        municipality: candidate.municipality || candidate.locality || null,
        kind: candidate.kind || null,
        sourceRef: candidate.sourceRef,
        confirmed: true,
        createdAt: new Date().toISOString(),
      };
    dispatch({ type: "ASSOCIATE_STOP", photoIds: targetPhotoIds, stop });
    toast.success(t("proposal.saved", candidate.name));
    setSavedStop(stop);
    onSaved?.(stop);
  };

  const defer = () => {
    dispatch({ type: "CLEAR_PLACE_PROPOSAL", photoIds: targetPhotoIds });
    toast.success(t("proposal.without_place"));
    onDeferred?.();
  };

  if (savedStop) return (
    <section className="mt-3 rounded-2xl border border-vintago-moss/30 bg-vintago-moss/10 p-4" role="status">
      <p className="font-semibold text-vintago-ink">{t("proposal.saved", savedStop.name)}</p>
      <PlacePropagationOffer photo={photo} stop={savedStop} excludeIds={targetPhotoIds} />
    </section>
  );

  return (
    <section
      className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-left sm:p-4"
      data-testid={`place-proposal-${photo.id}`}
      data-compact={compact ? "true" : undefined}
      aria-label={t("proposal.title")}
    >
      <div className="flex items-start gap-3">
        {primary.thumbnailUrl ? (
          <img
            src={primary.thumbnailUrl}
            alt=""
            loading="lazy"
            className="h-20 w-20 shrink-0 rounded-xl object-cover"
          />
        ) : (
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700">
            <HelpCircle size={30} aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
            {t("proposal.title")}
          </p>
          <h3 className="mt-1 break-words text-lg font-semibold leading-snug text-vintago-ink">
            {primary.name}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-vintago-ink-soft">
            {photo.gps ? t("proposal.with_gps_body") : t("proposal.no_gps_body")}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-vintago-ink">
            <strong>{t("proposal.why_label")}</strong>{" "}
            {t(`proposal.reason_${primary.reasonCode || "weak"}`)}
          </p>
          <p className="mt-1 text-xs font-medium text-amber-900">
            {t("proposal.not_in_route")}
          </p>
        </div>
      </div>

      {!showAlternatives && !manualOpen && (
        <div className="mt-4 grid gap-2">
          <button
            type="button"
            onClick={() => saveCandidate(primary)}
            data-testid={`proposal-save-${photo.id}`}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white"
          >
            <Check size={18} aria-hidden="true" />
            {t("proposal.yes_save")}
          </button>
          <button
            type="button"
            onClick={() => setShowAlternatives(true)}
            data-testid={`proposal-not-this-${photo.id}`}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-vintago-ink/20 bg-white px-5 py-3 font-medium text-vintago-ink"
          >
            <X size={18} aria-hidden="true" />
            {t("proposal.not_this")}
          </button>
          <button
            type="button"
            onClick={defer}
            className="min-h-[44px] w-full px-4 py-2 text-sm font-medium text-vintago-ink-soft"
          >
            {t("proposal.leave_for_now")}
          </button>
        </div>
      )}

      {showAlternatives && !manualOpen && (
        <div className="mt-4 space-y-2">
          <h4 className="text-sm font-semibold text-vintago-ink">
            {t("proposal.alternatives_title")}
          </h4>
          {visibleAlternatives.map((candidate) => (
            <article
              key={candidate.id}
              className="flex flex-col gap-3 rounded-2xl border border-vintago-border/70 bg-white p-3 sm:flex-row sm:items-center"
            >
              {candidate.thumbnailUrl && (
                <img
                  src={candidate.thumbnailUrl}
                  alt=""
                  loading="lazy"
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium text-vintago-ink">{candidate.name}</p>
                <p className="mt-0.5 text-sm text-vintago-ink-soft">
                  {t(`proposal.reason_${candidate.reasonCode || "weak"}`)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => saveCandidate(candidate)}
                data-testid={`proposal-use-${photo.id}-${candidate.id}`}
                className="flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-full bg-vintago-moss px-5 py-3 font-medium text-white sm:w-auto"
              >
                <MapPin size={17} aria-hidden="true" />
                {t("proposal.use_this")}
              </button>
            </article>
          ))}
          {alternatives.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllAlternatives((value) => !value)}
              className="min-h-[44px] w-full rounded-full border border-vintago-border bg-white px-5 py-2 text-sm font-medium text-vintago-ink-soft"
            >
              {showAllAlternatives
                ? t("trips.show_less")
                : t("trips.show_more", alternatives.length - 4)}
            </button>
          )}
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            data-testid={`proposal-search-another-${photo.id}`}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-vintago-ink/20 bg-white px-5 py-3 font-medium text-vintago-ink"
          >
            <Search size={18} aria-hidden="true" />
            {t("proposal.search_another")}
          </button>
          <button
            type="button"
            onClick={defer}
            className="min-h-[44px] w-full px-4 py-2 text-sm font-medium text-vintago-ink-soft"
          >
            {t("proposal.leave_for_now")}
          </button>
        </div>
      )}

      {manualOpen && (
        <PlaceAssigner
          photo={photo}
          dayPhotos={dayPhotos}
          targetPhotoIds={targetPhotoIds}
          onSaved={(stop) => onSaved?.(stop)}
          buttonLabel={t("proposal.search_another")}
          defaultOpen
        />
      )}
    </section>
  );
}
