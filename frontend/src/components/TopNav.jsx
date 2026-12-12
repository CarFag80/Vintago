import { NavLink, Link, useLocation } from "react-router-dom";
import { Compass, Map as MapIcon, ImageIcon, BarChart3, Languages, Plus, Home as HomeIcon } from "lucide-react";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";

const buildLinks = (t) => [
  { to: "/", label: t("nav.upload"), icon: HomeIcon, end: true, testId: "nav-upload" },
  { to: "/photos", label: t("nav.timeline"), icon: ImageIcon, testId: "nav-timeline" },
  { to: "/add", label: t("nav.add"), icon: Plus, testId: "nav-add" },
  { to: "/map", label: t("nav.map"), icon: MapIcon, testId: "nav-map" },
  { to: "/summary", label: t("nav.summary"), icon: BarChart3, testId: "nav-summary" },
];

const LOCALE_LABEL = { en: "EN", it: "IT" };

export default function TopNav() {
  const location = useLocation();
  const { state } = useJourney();
  const { t, locale, setLocale, locales } = useI18n();
  const photoCount = state.photos.length;
  const links = buildLinks(t);

  return (
    <header
      className="sticky top-0 z-50 backdrop-blur-xl bg-vintago-sand/80 border-b border-vintago-border/60"
      data-testid="top-nav"
    >
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 group" data-testid="brand-link">
          <div className="w-10 h-10 rounded-2xl bg-vintago-terracotta text-white flex items-center justify-center shadow-sm group-hover:shadow-md transition-shadow">
            <Compass size={20} strokeWidth={2.25} />
          </div>
          <div className="leading-tight">
            <div
              className="text-xl font-semibold text-vintago-ink"
              style={{ fontFamily: "Outfit, sans-serif", letterSpacing: "-0.02em" }}
            >
              Vintago
            </div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-vintago-ink-soft">
              {t("common.brand_tagline")}
            </div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1 bg-vintago-surface/70 rounded-full p-1 border border-vintago-border/50">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              data-testid={l.testId}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  isActive
                    ? "bg-vintago-terracotta text-white shadow-sm"
                    : "text-vintago-ink-soft hover:text-vintago-ink hover:bg-vintago-surface-container"
                }`
              }
            >
              <l.icon size={16} />
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {photoCount > 0 && (
            <div
              className="hidden sm:flex items-center gap-2 text-xs font-medium text-vintago-ink-soft bg-vintago-surface px-3 py-1.5 rounded-full border border-vintago-border/60"
              data-testid="photo-counter"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-vintago-moss" />
              {t("common.photo_count", photoCount)}
            </div>
          )}
          <div
            className="hidden sm:flex items-center gap-1 bg-vintago-surface border border-vintago-border/60 rounded-full p-1"
            role="group"
            aria-label={t("common.language")}
            data-testid="locale-switcher"
          >
            <Languages size={14} className="text-vintago-ink-soft ml-2" />
            {locales.map((l) => (
              <button
                key={l}
                onClick={() => setLocale(l)}
                data-testid={`locale-${l}`}
                aria-pressed={locale === l}
                className={`min-h-[44px] px-3 py-1 rounded-full text-xs font-semibold tracking-wide transition-colors ${
                  locale === l
                    ? "bg-vintago-ink text-white"
                    : "text-vintago-ink-soft hover:text-vintago-ink"
                }`}
              >
                {LOCALE_LABEL[l] || l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-vintago-border/60 bg-vintago-sand/95 backdrop-blur-xl md:hidden" aria-label={t("nav.toggle_nav")}>
        {links.map((l) => {
          const isActive = l.end ? location.pathname === l.to : location.pathname.startsWith(l.to);
          return (
            <NavLink key={l.to} to={l.to} end={l.end} data-testid={`${l.testId}-mobile`}
              className={`flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[11px] font-medium ${isActive ? "text-vintago-terracotta" : "text-vintago-ink-soft"}`}>
              <l.icon size={19} /><span className="max-w-full truncate">{l.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </header>
  );
}
