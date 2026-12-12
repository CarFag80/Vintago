import TopNav from "@/components/TopNav";
import { useI18n } from "@/i18n/I18nContext";

export default function AppShell({ children }) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-vintago-sand text-vintago-ink flex flex-col">
      <TopNav />
      <main className="flex-1 w-full" data-testid="app-main">
        {children}
      </main>
      <footer className="border-t border-vintago-border/60 mt-12">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-6 text-sm text-vintago-ink-soft flex items-center justify-between">
          <span className="font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
            Vintago
          </span>
          <span>{t("footer.tagline")}</span>
        </div>
      </footer>
    </div>
  );
}
