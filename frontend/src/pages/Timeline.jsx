import { useMemo } from "react";
import { Compass } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import TimelineDayCard from "@/components/TimelineDayCard";
import UploadDropzone from "@/components/UploadDropzone";
import PhotoProcessingState from "@/components/PhotoProcessingState";
import { useJourney } from "@/context/JourneyContext";

export default function Timeline() {
  const { state } = useJourney();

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
            Your trip in motion
          </div>
          <h1
            className="text-3xl sm:text-4xl font-medium tracking-tight text-vintago-ink mt-2"
            style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.03em" }}
          >
            Timeline
          </h1>
          <p className="text-vintago-ink-soft mt-2 max-w-xl leading-relaxed">
            Photos grouped by the day they were taken. Expand a day to review thumbnails and remove
            anything that doesn't belong.
          </p>
        </div>
        {state.photos.length > 0 && <UploadDropzone compact />}
      </div>

      {state.photos.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="Nothing on the timeline yet"
          description="Upload some photos and Vintago will sort them by day for you."
          actionLabel="Go to upload"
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
