"use client";

import { useEffect } from "react";

export default function SwRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    function handleBeforeInstall(event) {
      event.preventDefault();
      window.__ridegoDeferredPrompt = event;
      window.dispatchEvent(new CustomEvent("ridego-install-ready"));
    }

    function handleAppInstalled() {
      window.__ridegoDeferredPrompt = null;
      window.dispatchEvent(new CustomEvent("ridego-app-installed"));
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  return null;
}
