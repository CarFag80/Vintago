import { useLocation } from "react-router-dom";
import TopNav from "@/components/TopNav";
import { IosInstallHint } from "@/components/InstallAppButton";
import { useJourney } from "@/context/JourneyContext";
import { useI18n } from "@/i18n/I18nContext";

export default function AppShell({ children }) {
  const { t } = useI18n();
  const { state } = useJourney();
  const location = useLocation();
  // The tagline footer only closes the marketing home shown before
  // any photo exists. On the operative screens it repeated the
  // top bar and, pushed to the viewport bottom, created a long
  // empty tail after the last useful content.
  const showFooter = location.pathname === "/" && state.photos.length === 0;
  return (
    <div className="bg-vintago-sand text-vintago-ink">
      <TopNav />
      <IosInstallHint />
      <main className="app-main w-full" data-testid="app-main">
        {children}
        {showFooter && (
          <footer className="mt-8 border-t border-vintago-border/60" data-testid="app-footer">
            <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-vintago-ink-soft sm:px-6 lg:px-8">
              <span className="font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
                Vintago
              </span>
              <span>{t("footer.tagline")}</span>
            </div>
          </footer>
        )}
      </main>
    </div>
  );
}
