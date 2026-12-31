"use client";

import { Car, CheckCircle2, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import AuthView from "@/components/AuthView";
import LocationInput from "@/components/LocationInput";
import { useAuth } from "@/context/AuthContext";
import { fetchInvitePreview, joinSharedInvite } from "@/lib/api";

export default function JoinInvitePage() {
  const params = useParams();
  const code = String(params?.code || "").toUpperCase();
  const { session, loading: authLoading } = useAuth();
  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupCoords, setPickupCoords] = useState(null);
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [dropoffCoords, setDropoffCoords] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    fetchInvitePreview(code)
      .then((data) => setInvite(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [code]);

  async function handleJoin(event) {
    event.preventDefault();
    setError("");
    if (!pickupCoords || !dropoffCoords) {
      setError("Please select both pickup and drop-off from suggestions.");
      return;
    }
    setSubmitting(true);
    try {
      await joinSharedInvite(session.token, code, {
        pickupAddress,
        pickupLat: pickupCoords.latitude,
        pickupLng: pickupCoords.longitude,
        dropoffAddress,
        dropoffLat: dropoffCoords.latitude,
        dropoffLng: dropoffCoords.longitude,
      });
      setJoined(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#f8fafc]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#e8f1ff] border-t-[#155eef]" />
      </div>
    );
  }

  if (!session?.token) {
    return <AuthView />;
  }

  return (
    <div className="mx-auto min-h-[100dvh] max-w-md bg-white px-5 py-8 sm:my-6 sm:min-h-0 sm:rounded-3xl sm:border sm:border-[#eaecf0] sm:shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#155eef] text-white">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-[#101828]">Join Shared Ride</h1>
          <p className="text-xs text-[#667085]">Invite code: {code}</p>
        </div>
      </div>

      {error ? (
        <div className="mb-4 rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">
          {error}
        </div>
      ) : null}

      {joined ? (
        <div className="space-y-3 rounded-2xl border border-[#abefc6] bg-[#ecfdf3] p-5 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#067647]" />
          <h2 className="text-base font-bold text-[#101828]">You&apos;re in the ride!</h2>
          <p className="text-xs text-[#475467]">
            Your pickup stop, distance-based fare share, and boarding OTP are now ready in My Scheduled Rides.
          </p>
          <Link
            className="inline-flex items-center justify-center rounded-xl bg-[#155eef] px-5 py-2.5 text-sm font-semibold text-white"
            href="/"
          >
            Open RideGo
          </Link>
        </div>
      ) : invite ? (
        <div className="space-y-4">
          <div className="space-y-1.5 rounded-2xl border border-[#d6e4ff] bg-[#f5f9ff] p-4 text-xs text-[#344054]">
            <p className="text-sm font-bold text-[#101828]">
              {invite.pickup_address} → {invite.dropoff_address}
            </p>
            <p>Host: <strong>{invite.host_name}</strong></p>
            <p>Time: <strong>{new Date(invite.scheduled_at).toLocaleString()}</strong></p>
            <p className="flex items-center gap-1.5">
              <Car className="h-3.5 w-3.5 text-[#155eef]" />
              <span className="capitalize">{invite.vehicle_type}</span> · {invite.current_riders}/{invite.max_riders} riders joined
            </p>
            {invite.women_only ? (
              <p className="inline-flex items-center gap-1 rounded-full bg-pink-100 px-2.5 py-0.5 text-[11px] font-semibold text-pink-800">
                <ShieldCheck className="h-3 w-3" />
                Women-only shared ride
              </p>
            ) : null}
          </div>

          <form className="space-y-3" onSubmit={handleJoin}>
            <LocationInput
              iconColor="text-[#155eef]"
              onChange={(val) => {
                setPickupAddress(val);
                setPickupCoords(null);
              }}
              onSelectLocation={setPickupCoords}
              placeholder="Your pickup point"
              value={pickupAddress}
            />
            <LocationInput
              iconColor="text-[#12b76a]"
              onChange={(val) => {
                setDropoffAddress(val);
                setDropoffCoords(null);
              }}
              onSelectLocation={setDropoffCoords}
              placeholder="Your drop-off point"
              value={dropoffAddress}
            />
            <button
              className="w-full rounded-xl bg-[#155eef] py-3 text-sm font-semibold text-white disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting ? "Joining..." : "Add my stop & join ride"}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
