"use client";

import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";

export default function LocationInput({
  value,
  onChange,
  placeholder,
  iconColor = "text-[#155eef]",
  onSelectLocation,
}) {
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);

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

  return (
    <div className="relative">
      <MapPin className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${iconColor}`} />
      <input
        className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] py-2.5 pl-9 pr-3 text-sm text-[#101828] outline-none transition focus:border-[#155eef] focus:bg-white focus:ring-2 focus:ring-[#155eef]/15"
        onBlur={() => setTimeout(() => setFocused(false), 180)}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        placeholder={placeholder}
        type="text"
        value={value}
      />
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
                  onChange(item.display_name);
                  setSuggestions([]);
                  setFocused(false);
                  onSelectLocation?.({
                    latitude: Number(item.lat),
                    longitude: Number(item.lon),
                    label: item.display_name,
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
