"use client";

import { useEffect, useRef } from "react";

export default function useBackClose(isOpen, onClose, key = "modal") {
  const pushedRef = useRef(false);
  const closedByPopRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") {
      if (pushedRef.current && !closedByPopRef.current) {
        pushedRef.current = false;
        window.history.back();
      }
      closedByPopRef.current = false;
      return undefined;
    }

    closedByPopRef.current = false;
    pushedRef.current = true;
    const marker = `${key}-${Date.now()}`;
    window.history.pushState({ ...(window.history.state || {}), ridegoOverlay: marker }, "");

    function handlePopState(event) {
      if (event.state?.ridegoOverlay === marker) {
        return;
      }
      if (pushedRef.current) {
        pushedRef.current = false;
        closedByPopRef.current = true;
        onCloseRef.current?.();
      }
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isOpen, key]);
}
