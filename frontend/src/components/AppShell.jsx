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
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-6 pb-28 text-sm text-vintago-ink-soft sm:px-6 lg:px-8 lg:pb-6">
          <span className="font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
            Vintago
          </span>
          <span>{t("footer.tagline")}</span>
        </div>
      </footer>
    </div>
  );
}
