"use client";

import { Car, Clock, ShieldCheck } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import MapPreview from "@/components/MapPreview";
import { fetchTrackedTrip } from "@/lib/api";

export default function TrackTripPage() {
  const params = useParams();
  const token = String(params?.token || "");
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    fetchTrackedTrip(token)
      .then((data) => setTrip(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#f8fafc]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#e8f1ff] border-t-[#155eef]" />
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-[100dvh] max-w-md space-y-4 bg-white px-5 py-8 sm:my-6 sm:min-h-0 sm:rounded-3xl sm:border sm:border-[#eaecf0] sm:shadow-sm">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#155eef] text-white">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-[#101828]">RideGo Live Trip Share</h1>
          <p className="text-xs text-[#667085]">Read-only safety tracking link</p>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-4 text-xs text-[#b42318]">
          {error}
        </div>
      ) : trip ? (
        <>
          <MapPreview
            heightClass="h-52"
            latitude={trip.last_lat || trip.pickup_lat}
            longitude={trip.last_lng || trip.pickup_lng}
            zoomDelta={0.18}
          />
          <div className="space-y-2 rounded-2xl border border-[#eaecf0] bg-[#f8fafc] p-4 text-xs text-[#344054]">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#101828]">{trip.rider_first_name}&apos;s Ride</span>
              <span className="rounded-full bg-[#e8f1ff] px-2.5 py-0.5 text-[11px] font-bold capitalize text-[#155eef]">
                {trip.status.replace(/_/g, " ")}
              </span>
            </div>
            <p><strong>From:</strong> {trip.pickup_address}</p>
            <p><strong>To:</strong> {trip.dropoff_address}</p>
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#155eef]" />
              {new Date(trip.scheduled_at).toLocaleString()}
            </p>
            {trip.driver_name ? (
              <p className="flex items-center gap-1.5">
                <Car className="h-3.5 w-3.5 text-[#155eef]" />
                Driver: <strong>{trip.driver_name}</strong>
                {trip.vehicle_number ? ` · ${trip.vehicle_make} ${trip.vehicle_model} (${trip.vehicle_number})` : ""}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
