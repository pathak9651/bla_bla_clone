"use client";

export default function MapPreview({
  latitude = 20.5937,
  longitude = 78.9629,
  zoomDelta = 10,
  heightClass = "h-44",
}) {
  const minLon = (longitude - zoomDelta / 2).toFixed(4);
  const minLat = (latitude - zoomDelta / 2).toFixed(4);
  const maxLon = (longitude + zoomDelta / 2).toFixed(4);
  const maxLat = (latitude + zoomDelta / 2).toFixed(4);
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${latitude}%2C${longitude}`;

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-[#eaecf0] bg-[#e6f0f8] ${heightClass}`}>
      <iframe
        className="h-full w-full border-0"
        loading="lazy"
        src={src}
        title="RideGo route map"
      />
    </div>
  );
}
