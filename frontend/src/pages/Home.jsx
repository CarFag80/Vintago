import { Link } from "react-router-dom";
import { ArrowRight, Camera, MapPin, Sparkles, ShieldCheck } from "lucide-react";
import UploadDropzone from "@/components/UploadDropzone";
import PhotoProcessingState from "@/components/PhotoProcessingState";
import { useJourney } from "@/context/JourneyContext";

const HERO_BG =
  "https://static.prod-images.emergentagent.com/jobs/8786fb92-8fb4-42dc-97cb-62338f6391d7/images/62d1b794ed1e3f4dcb0a21322096d97c0234bba5503fb7308fba99c9f6922e30.png";
const EMPTY_ILLUSTRATION =
  "https://static.prod-images.emergentagent.com/jobs/8786fb92-8fb4-42dc-97cb-62338f6391d7/images/b9594c15a98b9bf962e0818bc345a1dd0a253e40d239369ca4576ff79036950a.png";

function Feature({ icon: Icon, title, body }) {
  return (
    <div className="bg-vintago-surface rounded-3xl border border-vintago-border/60 p-6 hover:shadow-md transition-shadow">
      <div className="w-11 h-11 rounded-2xl bg-vintago-terracotta/10 text-vintago-terracotta flex items-center justify-center mb-4">
        <Icon size={20} />
      </div>
      <h3
        className="text-lg font-medium text-vintago-ink mb-1.5"
        style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.01em" }}
      >
        {title}
      </h3>
      <p className="text-sm text-vintago-ink-soft leading-relaxed">{body}</p>
    </div>
  );
}

export default function Home() {
  const { state } = useJourney();
  const hasData = state.photos.length > 0;

  return (
    <div data-testid="home-page" className="pb-20">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <img
            src={HERO_BG}
            alt=""
            className="w-full h-full object-cover opacity-[0.18]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-vintago-sand/40 via-vintago-sand/85 to-vintago-sand" />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-20 pb-10 sm:pb-14">
          <div className="grid lg:grid-cols-12 gap-10 items-end">
            <div className="lg:col-span-7 vintago-fade-up">
              <span className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-vintago-terracotta font-semibold bg-vintago-terracotta/10 rounded-full px-3 py-1.5">
                <Sparkles size={12} /> Rebuild routes from memory
              </span>
              <h1
                className="text-4xl sm:text-5xl lg:text-6xl text-vintago-ink mt-5 font-medium tracking-tight"
                style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.035em" }}
              >
                Turn old photos into a journey you can revisit.
              </h1>
              <p className="text-base sm:text-lg text-vintago-ink-soft mt-5 leading-relaxed max-w-2xl">
                Vintago reads EXIF data from your photo library — dates, GPS, and camera — then
                reconstructs your trip as a timeline and an interactive map. Everything happens
                locally in your browser.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                {hasData ? (
                  <Link
                    to="/timeline"
                    className="inline-flex items-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-6 py-3 font-medium shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5"
                    data-testid="continue-to-timeline"
                  >
                    Continue to timeline <ArrowRight size={16} />
                  </Link>
                ) : null}
                <a
                  href="#upload"
                  className="inline-flex items-center gap-2 rounded-full border border-vintago-border bg-transparent hover:bg-vintago-surface-container px-6 py-3 font-medium text-vintago-ink-soft transition-colors"
                  data-testid="scroll-to-upload"
                >
                  How it works
                </a>
              </div>
            </div>
            <div className="lg:col-span-5 hidden lg:block">
              <div className="relative">
                <div className="absolute -inset-6 bg-vintago-terracotta/10 rounded-[3rem] blur-2xl" />
                <img
                  src={EMPTY_ILLUSTRATION}
                  alt="Vintage camera resting on a topographical map"
                  className="relative w-full h-auto rounded-[2.5rem] shadow-xl border border-vintago-border/60"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Upload */}
      <section id="upload" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-2">
        <div className="grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8">
            <UploadDropzone />
          </div>
          <aside className="lg:col-span-4 space-y-4 vintago-stagger">
            <Feature
              icon={Camera}
              title="EXIF in the browser"
              body="Dates, GPS, and camera model are extracted locally with exifr — nothing is uploaded."
            />
            <Feature
              icon={MapPin}
              title="Pin missing locations"
              body="Drop manual stops to fill the gaps when photos don't carry GPS coordinates."
            />
            <Feature
              icon={ShieldCheck}
              title="Private by default"
              body="Your journey is stored in localStorage and can be exported as a single JSON file."
            />
          </aside>
        </div>
      </section>

      {/* What's next */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16">
        <div className="grid sm:grid-cols-3 gap-4">
          {[
            { step: "01", title: "Drop photos", body: "JPG and PNG work best. Bring as many as you want." },
            { step: "02", title: "Review the timeline", body: "Photos are grouped by the date they were taken." },
            { step: "03", title: "Map your stops", body: "Click the map to confirm where each chapter happened." },
          ].map((s) => (
            <div
              key={s.step}
              className="bg-vintago-surface rounded-3xl p-6 border border-vintago-border/60"
            >
              <div className="text-xs uppercase tracking-[0.18em] text-vintago-terracotta font-semibold">
                Step {s.step}
              </div>
              <h4
                className="text-xl font-medium text-vintago-ink mt-2"
                style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.01em" }}
              >
                {s.title}
              </h4>
              <p className="text-sm text-vintago-ink-soft mt-2 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <PhotoProcessingState />
    </div>
  );
}
