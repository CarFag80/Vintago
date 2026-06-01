import TopNav from "@/components/TopNav";

export default function AppShell({ children }) {
  return (
    <div className="min-h-screen bg-vintago-sand text-vintago-ink flex flex-col">
      <TopNav />
      <main className="flex-1 w-full" data-testid="app-main">
        {children}
      </main>
      <footer className="border-t border-vintago-border/60 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-sm text-vintago-ink-soft flex items-center justify-between">
          <span className="font-medium" style={{ fontFamily: "Outfit, sans-serif" }}>
            Vintago
          </span>
          <span>Rebuild your route from memories. Stored privately in your browser.</span>
        </div>
      </footer>
    </div>
  );
}
