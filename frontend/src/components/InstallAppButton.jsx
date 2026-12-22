import { useEffect, useRef, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { isIosSafari, isStandalone } from "@/lib/pwa";

const IOS_HINT_DISMISSED_KEY = "vintago-install-hint-dismissed";

// Quiet install affordance in the header. Chromium/Android/desktop only:
// a real "Install app" button, shown after the browser fires
// beforeinstallprompt, hidden once installed or already standalone.
export default function InstallAppButton() {
  const { t } = useI18n();
  const promptRef = useRef(null);
  const [canInstall, setCanInstall] = useState(false);
  const [installed, setInstalled] = useState(() => isStandalone());

  useEffect(() => {
    const onBeforeInstallPrompt = (event) => {
      event.preventDefault();
      promptRef.current = event;
      setCanInstall(true);
    };
    const onAppInstalled = () => {
      promptRef.current = null;
      setCanInstall(false);
      setInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (installed || !canInstall) return null;

  const install = async () => {
    const prompt = promptRef.current;
    if (!prompt) return;
    promptRef.current = null;
    setCanInstall(false);
    await prompt.prompt();
    const choice = await prompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") setInstalled(true);
  };

  return (
    <button
      type="button"
      onClick={install}
      data-testid="install-app-button"
      className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-vintago-border/60 bg-vintago-surface px-3 py-1 text-xs font-semibold text-vintago-ink transition-colors hover:bg-vintago-surface-container"
    >
      <Download size={14} aria-hidden="true" />
      {t("install.button")}
    </button>
  );
}

// iOS Safari has no install prompt, so instead of a fake button show one
// slim, dismissible hint with the manual steps. Hidden when already
// installed (standalone) or after the user dismisses it.
export function IosInstallHint() {
  const { t } = useI18n();
  const [visible, setVisible] = useState(() => {
    if (isStandalone() || !isIosSafari()) return false;
    try {
      return window.localStorage.getItem(IOS_HINT_DISMISSED_KEY) !== "1";
    } catch {
      return true;
    }
  });

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(IOS_HINT_DISMISSED_KEY, "1");
    } catch {
      // Storage unavailable: the hint simply returns next visit.
    }
  };

  return (
    <div
      data-testid="install-ios-hint"
      className="border-b border-vintago-border/60 bg-vintago-surface/80"
    >
      <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-2 text-xs text-vintago-ink-soft sm:px-6 lg:px-8">
        <Share size={14} aria-hidden="true" className="shrink-0" />
        <span className="min-w-0 flex-1">{t("install.ios_hint")}</span>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("common.close")}
          data-testid="install-ios-hint-dismiss"
          className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-full hover:bg-vintago-surface-container"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
