"use client";

import { Download, Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";

const DISMISS_KEY = "ridego.web.install.dismissed";

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent || "";
    setIsIos(/iPad|iPhone|iPod/.test(ua) && !window.MSStream);

    if (window.__ridegoDeferredPrompt) {
      setDeferredPrompt(window.__ridegoDeferredPrompt);
    }

    function onReady() {
      setDeferredPrompt(window.__ridegoDeferredPrompt || null);
    }

    function onInstalled() {
      setDeferredPrompt(null);
      setIsInstalled(true);
    }

    window.addEventListener("ridego-install-ready", onReady);
    window.addEventListener("ridego-app-installed", onInstalled);
    return () => {
      window.removeEventListener("ridego-install-ready", onReady);
      window.removeEventListener("ridego-app-installed", onInstalled);
    };
  }, []);

  async function triggerInstall() {
    const promptEvent = deferredPrompt || (typeof window !== "undefined" ? window.__ridegoDeferredPrompt : null);
    if (!promptEvent) {
      return "manual";
    }
    promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    window.__ridegoDeferredPrompt = null;
    setDeferredPrompt(null);
    return choice?.outcome || "dismissed";
  }

  return { canPrompt: Boolean(deferredPrompt), isInstalled, isIos, triggerInstall };
}

export default function InstallPrompt() {
  const { canPrompt, isInstalled, isIos, triggerInstall } = usePwaInstall();
  const [dismissed, setDismissed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "true") {
        setDismissed(true);
      }
    } catch (_error) {
      // Ignore storage errors.
    }
  }, []);

  if (isInstalled || dismissed) {
    return null;
  }

  async function handleInstallClick() {
    const result = await triggerInstall();
    if (result === "manual") {
      setShowGuide(true);
    }
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "true");
    } catch (_error) {
      // Ignore storage errors.
    }
  }

  return (
    <>
      <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#d6e4ff] bg-[#e8f1ff] px-3.5 py-2.5 text-sm">
        <div className="flex min-w-0 items-center gap-2.5">
          <Download className="h-4 w-4 shrink-0 text-[#155eef]" />
          <p className="truncate text-xs font-semibold text-[#101828] sm:text-sm">
            Install RideGo App (PWA)
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            className="rounded-lg bg-[#155eef] px-3 py-1.5 text-xs font-semibold text-white active:scale-[0.98]"
            onClick={handleInstallClick}
            type="button"
          >
            {canPrompt ? "Install" : "Get App"}
          </button>
          <button
            aria-label="Dismiss install banner"
            className="rounded-lg p-1 text-[#667085] hover:bg-white/60"
            onClick={handleDismiss}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showGuide ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="w-full max-w-sm space-y-3 rounded-t-3xl bg-white p-5 sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101828]">
                <Smartphone className="h-4 w-4 text-[#155eef]" />
                Install RideGo on your device
              </div>
              <button
                aria-label="Close install guide"
                className="rounded-lg p-1 text-[#667085] hover:bg-[#f2f4f7]"
                onClick={() => setShowGuide(false)}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {isIos ? (
              <ol className="list-decimal space-y-1.5 pl-4 text-xs text-[#344054]">
                <li>Tap the <strong>Share</strong> icon in Safari toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to install RideGo.</li>
              </ol>
            ) : (
              <ol className="list-decimal space-y-1.5 pl-4 text-xs text-[#344054]">
                <li>Open the browser menu (<strong>⋮</strong> in Chrome/Edge).</li>
                <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>Confirm to launch RideGo in full-screen app mode.</li>
              </ol>
            )}
            <p className="rounded-lg bg-[#f8fafc] p-2.5 text-[11px] text-[#667085]">
              Note: One-tap install prompt requires <strong>HTTPS</strong> (or <strong>localhost</strong>).
            </p>
            <button
              className="w-full rounded-xl bg-[#155eef] py-2.5 text-xs font-semibold text-white"
              onClick={() => setShowGuide(false)}
              type="button"
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
