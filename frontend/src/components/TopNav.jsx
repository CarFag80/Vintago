import { NavLink, Link, useLocation } from "react-router-dom";
import { Compass, Map as MapIcon, ImageIcon, BarChart3, Menu, X } from "lucide-react";
import { useState } from "react";
import { useJourney } from "@/context/JourneyContext";

const links = [
  { to: "/", label: "Upload", icon: ImageIcon, end: true, testId: "nav-upload" },
  { to: "/timeline", label: "Timeline", icon: Compass, testId: "nav-timeline" },
  { to: "/map", label: "Map", icon: MapIcon, testId: "nav-map" },
  { to: "/summary", label: "Summary", icon: BarChart3, testId: "nav-summary" },
];

export default function TopNav() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { state } = useJourney();
  const photoCount = state.photos.length;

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
              Route from memories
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
                `flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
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

        <div className="flex items-center gap-3">
          {photoCount > 0 && (
            <div
              className="hidden sm:flex items-center gap-2 text-xs font-medium text-vintago-ink-soft bg-vintago-surface px-3 py-1.5 rounded-full border border-vintago-border/60"
              data-testid="photo-counter"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-vintago-moss" />
              {photoCount} photo{photoCount === 1 ? "" : "s"}
            </div>
          )}
          <button
            className="md:hidden w-10 h-10 rounded-full bg-vintago-surface border border-vintago-border/60 flex items-center justify-center text-vintago-ink"
            onClick={() => setOpen((v) => !v)}
            data-testid="mobile-menu-toggle"
            aria-label="Toggle navigation"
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
                  className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium ${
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
          </div>
        </div>
      )}
    </header>
  );
}
