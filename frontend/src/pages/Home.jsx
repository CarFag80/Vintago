import { Link } from "react-router-dom";
import { ArrowRight, Camera, MapPin, Sparkles, ShieldCheck } from "lucide-react";
import UploadDropzone from "@/components/UploadDropzone";
import PhotoProcessingState from "@/components/PhotoProcessingState";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";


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
  const { t } = useI18n();
  const hasData = state.photos.length > 0;

  return (
    <div data-testid="home-page" className="pb-20">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-vintago-terracotta/10 via-vintago-sand to-vintago-sand" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-20 pb-8 sm:pb-14">
          <div className="grid lg:grid-cols-12 gap-10 items-end">
            <div className="lg:col-span-7 vintago-fade-up">
              <span className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-vintago-terracotta font-semibold bg-vintago-terracotta/10 rounded-full px-3 py-1.5">
                <Sparkles size={12} /> {t("home.eyebrow")}
              </span>
              <h1
                className="text-3xl sm:text-5xl lg:text-6xl text-vintago-ink mt-5 font-medium tracking-tight"
                style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.035em" }}
              >
                {t("home.title")}
              </h1>
              <p className="mt-5 hidden max-w-2xl text-base leading-relaxed text-vintago-ink-soft sm:block sm:text-lg">
                {t("home.lede")}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                {hasData ? (
                  <Link
                    to="/timeline"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-vintago-terracotta hover:bg-vintago-terracotta-light text-white px-6 py-3 font-medium shadow-sm hover:shadow-md transition-all"
                    data-testid="continue-to-timeline"
                  >
                    {t("home.cta_continue")} <ArrowRight size={16} />
                  </Link>
                ) : null}
                <a
                  href="#upload"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-vintago-border bg-transparent hover:bg-vintago-surface-container px-6 py-3 font-medium text-vintago-ink-soft transition-colors"
                  data-testid="scroll-to-upload"
                >
                  {t("home.cta_how")}
                </a>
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
          <aside className="hidden space-y-4 vintago-stagger lg:col-span-4 lg:block">
            <Feature
              icon={Camera}
              title={t("home.feature_exif_title")}
              body={t("home.feature_exif_body")}
            />
            <Feature
              icon={MapPin}
              title={t("home.feature_pin_title")}
              body={t("home.feature_pin_body")}
            />
            <Feature
              icon={ShieldCheck}
              title={t("home.feature_private_title")}
              body={t("home.feature_private_body")}
            />
          </aside>
        </div>
      </section>

      {/* What's next */}
      <section className="mx-auto mt-16 hidden max-w-7xl px-4 sm:block sm:px-6 lg:px-8">
        <div className="grid sm:grid-cols-3 gap-4">
          {[
            { step: "01", title: t("home.step1_title"), body: t("home.step1_body") },
            { step: "02", title: t("home.step2_title"), body: t("home.step2_body") },
            { step: "03", title: t("home.step3_title"), body: t("home.step3_body") },
          ].map((s) => (
            <div key={s.step} className="bg-vintago-surface rounded-3xl p-6 border border-vintago-border/60">
              <div className="text-xs uppercase tracking-[0.18em] text-vintago-terracotta font-semibold">
                {t("home.step_label")} {s.step}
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
