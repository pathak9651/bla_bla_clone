"use client";

import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";

export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    function handleBeforeInstall(event) {
      event.preventDefault();
      setDeferredPrompt(event);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
  }, []);

  if (!deferredPrompt || dismissed) {
    return null;
  }

  async function installApp() {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }

  return (
    <div className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#d6e4ff] bg-[#e8f1ff] px-3.5 py-2.5 text-sm">
      <div className="flex items-center gap-2.5 min-w-0">
        <Download className="h-4 w-4 shrink-0 text-[#155eef]" />
        <p className="truncate font-medium text-[#101828]">Install RideGo app on your phone</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={installApp}
          className="rounded-lg bg-[#155eef] px-3 py-1.5 text-xs font-semibold text-white active:scale-[0.98]"
          type="button"
        >
          Install
        </button>
        <button
          aria-label="Dismiss install banner"
          onClick={() => setDismissed(true)}
          className="rounded-lg p-1 text-[#667085] hover:bg-white/60"
          type="button"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
