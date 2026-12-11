import { NavLink, Link, useLocation } from "react-router-dom";
import { Compass, Map as MapIcon, ImageIcon, BarChart3, Menu, X, Languages } from "lucide-react";
import { useState } from "react";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";

const buildLinks = (t) => [
  { to: "/", label: t("nav.upload"), icon: ImageIcon, end: true, testId: "nav-upload" },
  { to: "/timeline", label: t("nav.timeline"), icon: Compass, testId: "nav-timeline" },
  { to: "/map", label: t("nav.map"), icon: MapIcon, testId: "nav-map" },
  { to: "/summary", label: t("nav.summary"), icon: BarChart3, testId: "nav-summary" },
];

const LOCALE_LABEL = { en: "EN", it: "IT" };

export default function TopNav() {
  const [open, setOpen] = useState(false);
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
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
          <button
            className="md:hidden w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-vintago-surface border border-vintago-border/60 flex items-center justify-center text-vintago-ink"
            onClick={() => setOpen((v) => !v)}
            data-testid="mobile-menu-toggle"
            aria-label={t("nav.toggle_nav")}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-vintago-border/50 bg-vintago-sand/95 backdrop-blur-xl">
          <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col gap-1">
            {links.map((l) => {
              const isActive = l.end ? location.pathname === l.to : location.pathname.startsWith(l.to);
              return (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end={l.end}
                  onClick={() => setOpen(false)}
                  data-testid={`${l.testId}-mobile`}
                  className={`flex min-h-[44px] items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium ${
                    isActive
                      ? "bg-vintago-terracotta text-white"
                      : "text-vintago-ink hover:bg-vintago-surface"
                  }`}
                >
                  <l.icon size={18} />
                  {l.label}
                </NavLink>
              );
            })}
            <div className="flex items-center gap-1 mt-2 sm:hidden border-t border-vintago-border/40 pt-3">
              <Languages size={14} className="text-vintago-ink-soft ml-2 mr-1" />
              {locales.map((l) => (
                <button
                  key={l}
                  onClick={() => setLocale(l)}
                  data-testid={`locale-${l}-mobile`}
                  aria-pressed={locale === l}
                  className={`min-h-[44px] px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    locale === l
                      ? "bg-vintago-ink text-white"
                      : "text-vintago-ink-soft bg-vintago-surface"
                  }`}
                >
                  {LOCALE_LABEL[l] || l.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
