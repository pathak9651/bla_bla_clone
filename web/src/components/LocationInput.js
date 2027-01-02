"use client";

import { Loader2, LocateFixed, MapPin } from "lucide-react";
import { useEffect, useState } from "react";

function extractCity(address) {
  return (
    address?.city ||
    address?.town ||
    address?.village ||
    address?.county ||
    address?.state_district ||
    address?.state ||
    ""
  );
}

export default function LocationInput({
  value,
  onChange,
  placeholder,
  iconColor = "text-[#155eef]",
  onSelectLocation,
  enableGps = false,
}) {
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState("");

  useEffect(() => {
    const query = value.trim();
    if (!focused || query.length < 3) {
      setSuggestions([]);
      return undefined;
    }
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setLoading(true);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=in&accept-language=en&q=${encodeURIComponent(query)}`;
        const response = await fetch(url, {
          headers: { Accept: "application/json", "Accept-Language": "en" },
          signal: controller.signal,
        });
        if (!response.ok) return;
        const results = await response.json();
        setSuggestions(results.filter((item) => item.address?.country_code === "in"));
      } catch (_error) {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 400);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [value, focused]);

  async function handleGpsLocate() {
    setGpsError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("GPS location is not supported on this device.");
      return;
    }
    setLocating(true);
    try {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 30000,
        });
      });
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=en&lat=${latitude}&lon=${longitude}`;
      const response = await fetch(url, {
        headers: { Accept: "application/json", "Accept-Language": "en" },
      });
      if (!response.ok) {
        throw new Error("Unable to fetch address for current location.");
      }
      const result = await response.json();
      const label = result.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      const city = extractCity(result.address);
      onChange(label);
      setSuggestions([]);
      setFocused(false);
      onSelectLocation?.({ latitude, longitude, label, city });
    } catch (error) {
      setGpsError(
        error?.code === 1
          ? "Location permission denied. Please allow location access."
          : "Unable to fetch current address. Please type it manually."
      );
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="relative">
      <MapPin className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${iconColor}`} />
      <input
        className={`w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] py-2.5 pl-9 text-sm text-[#101828] outline-none transition focus:border-[#155eef] focus:bg-white focus:ring-2 focus:ring-[#155eef]/15 ${
          enableGps ? "pr-10" : "pr-3"
        }`}
        onBlur={() => setTimeout(() => setFocused(false), 180)}
        onChange={(e) => {
          setGpsError("");
          onChange(e.target.value);
        }}
        onFocus={() => setFocused(true)}
        placeholder={placeholder}
        type="text"
        value={value}
      />
      {enableGps ? (
        <button
          aria-label="Fetch current location"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#155eef] transition hover:bg-[#e8f1ff] disabled:opacity-60"
          disabled={locating}
          onClick={handleGpsLocate}
          title="Use current GPS location"
          type="button"
        >
          {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
        </button>
      ) : null}
      {gpsError ? <p className="mt-1 text-[11px] text-[#b42318]">{gpsError}</p> : null}
      {focused && (loading || suggestions.length > 0) ? (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-[#d6e4ff] bg-white shadow-lg">
          {loading ? (
            <p className="px-3 py-2 text-xs text-[#667085]">Searching locations...</p>
          ) : (
            suggestions.map((item) => (
              <button
                key={item.place_id}
                className="flex w-full items-start gap-2 border-b border-[#f2f4f7] px-3 py-2.5 text-left text-xs text-[#101828] last:border-b-0 hover:bg-[#f5f9ff]"
                onMouseDown={(e) => {
                  e.preventDefault();
                  const city = extractCity(item.address);
                  onChange(item.display_name);
                  setSuggestions([]);
                  setFocused(false);
                  onSelectLocation?.({
                    latitude: Number(item.lat),
                    longitude: Number(item.lon),
                    label: item.display_name,
                    city,
                  });
                }}
                type="button"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#155eef]" />
                <span className="line-clamp-2">{item.display_name}</span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
