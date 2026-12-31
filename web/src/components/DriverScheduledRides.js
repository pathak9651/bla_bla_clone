"use client";

import { CalendarClock, CheckCircle2, Navigation, Phone, RefreshCw, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  acceptScheduledRide,
  fetchScheduledRides,
  fetchSharedRideDetails,
  markMemberNoShow,
  reconfirmScheduledRide,
  rejectScheduledRide,
  updateDriverAvailability,
  updateScheduledRideStatus,
  verifyBoardingOtp,
} from "@/lib/api";

export default function DriverScheduledRides({ token }) {
  const [rides, setRides] = useState([]);
  const [vehicleType, setVehicleType] = useState("sedan");
  const [isAvailable, setIsAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [membersByRide, setMembersByRide] = useState({});
  const [otpInputs, setOtpInputs] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchScheduledRides(token, "upcoming");
      setRides(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveAvailability(nextVehicle, nextAvail) {
    setError("");
    setNotice("");
    try {
      await updateDriverAvailability(token, {
        vehicleType: nextVehicle,
        isAvailable: nextAvail,
      });
      setVehicleType(nextVehicle);
      setIsAvailable(nextAvail);
      setNotice("Driver availability updated.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAccept(rideId) {
    setError("");
    setNotice("");
    try {
      await acceptScheduledRide(token, rideId);
      setNotice("Scheduled ride confirmed!");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReject(rideId) {
    setError("");
    setNotice("");
    try {
      const res = await rejectScheduledRide(token, rideId);
      setNotice(res.reassigned ? "Ride declined and reassigned." : "Ride declined.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleStatus(rideId, nextStatus) {
    setError("");
    setNotice("");
    try {
      await updateScheduledRideStatus(token, rideId, nextStatus);
      setNotice(`Ride status updated to ${nextStatus.replace(/_/g, " ")}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReconfirm(rideId) {
    setError("");
    setNotice("");
    try {
      const res = await reconfirmScheduledRide(token, rideId);
      setNotice(res.backupAssigned ? "Ride reconfirmed! Backup driver on standby." : "Ride reconfirmed!");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadStops(rideId) {
    setError("");
    try {
      const details = await fetchSharedRideDetails(token, rideId);
      setMembersByRide((prev) => ({ ...prev, [rideId]: details.members || [] }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleVerifyOtp(rideId, memberId) {
    setError("");
    setNotice("");
    try {
      await verifyBoardingOtp(token, rideId, memberId, otpInputs[memberId] || "");
      setNotice("Rider boarding OTP verified!");
      await loadStops(rideId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleNoShow(rideId, memberId) {
    setError("");
    setNotice("");
    try {
      await markMemberNoShow(token, rideId, memberId);
      setNotice("Rider marked no-show and fare recalculated.");
      await loadStops(rideId);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-[#d6e4ff] bg-[#f5f9ff] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <select
              className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#101828]"
              onChange={(e) => saveAvailability(e.target.value, isAvailable)}
              value={vehicleType}
            >
              <option value="bike">Bike</option>
              <option value="auto">Auto</option>
              <option value="sedan">Sedan</option>
              <option value="suv">SUV</option>
            </select>
            <button
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                isAvailable ? "bg-[#12b76a] text-white" : "bg-[#f2f4f7] text-[#344054]"
              }`}
              onClick={() => saveAvailability(vehicleType, !isAvailable)}
              type="button"
            >
              {isAvailable ? "Available" : "Unavailable"}
            </button>
          </div>
          <button
            className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#155eef]"
            onClick={load}
            type="button"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error ? <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">{notice}</div> : null}

      {loading ? (
        <p className="py-6 text-center text-sm text-[#667085]">Loading assigned scheduled rides...</p>
      ) : rides.length === 0 ? (
        <div className="rounded-2xl border border-[#eaecf0] bg-white p-6 text-center">
          <CalendarClock className="mx-auto mb-2 h-7 w-7 text-[#98a2b3]" />
          <p className="text-xs font-semibold text-[#344054]">No upcoming scheduled rides assigned</p>
        </div>
      ) : (
        rides.map((r) => {
          const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${r.pickup_lat},${r.pickup_lng}`;
          return (
            <div key={r.id} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#101828]">
                    {r.pickup_address} → {r.dropoff_address}
                  </p>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    {new Date(r.scheduled_at).toLocaleString()}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#e8f1ff] px-2.5 py-0.5 text-[10px] font-bold capitalize text-[#155eef]">
                  {r.status.replace(/_/g, " ")}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-3 text-xs text-[#475467]">
                <span className="capitalize">{r.vehicle_type}</span>
                <span>{r.distance_km} km</span>
                <span className="font-bold text-[#155eef]">₹{r.estimated_fare}</span>
              </div>

              <div className="mt-2 rounded-xl bg-[#f8fafc] px-3 py-2 text-xs text-[#344054]">
                <p className="font-semibold">Customer: {r.customer_name}</p>
                {r.customer_phone ? (
                  <a className="mt-0.5 inline-flex items-center gap-1 text-[#155eef] underline" href={`tel:${r.customer_phone}`}>
                    <Phone className="h-3 w-3" />
                    {r.customer_phone}
                  </a>
                ) : null}
                {r.driver_instructions ? (
                  <p className="mt-1 text-[11px] text-[#667085]">Note: {r.driver_instructions}</p>
                ) : null}
              </div>

              <a
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#155eef] hover:underline"
                href={mapsUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <Navigation className="h-3.5 w-3.5" />
                Navigate to pickup
              </a>

              <div className="mt-3 flex flex-wrap gap-2">
                {r.status === "driver_assigned" ? (
                  <>
                    <button
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#12b76a] py-2 text-xs font-semibold text-white"
                      onClick={() => handleAccept(r.id)}
                      type="button"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Accept
                    </button>
                    <button
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#fecdca] bg-[#fef3f2] py-2 text-xs font-semibold text-[#b42318]"
                      onClick={() => handleReject(r.id)}
                      type="button"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </>
                ) : null}

                {r.status === "driver_confirmed" ? (
                  <>
                    {!r.driver_reconfirmed_at ? (
                      <button
                        className="w-full rounded-xl bg-[#067647] py-2 text-xs font-semibold text-white"
                        onClick={() => handleReconfirm(r.id)}
                        type="button"
                      >
                        Reconfirm Ride (Lock Backup Driver)
                      </button>
                    ) : null}
                    <button
                      className="w-full rounded-xl bg-[#155eef] py-2 text-xs font-semibold text-white"
                      onClick={() => handleStatus(r.id, "driver_arriving")}
                      type="button"
                    >
                      Mark Driver Arriving
                    </button>
                  </>
                ) : null}

                {r.is_shared ? (
                  <button
                    className="w-full rounded-xl border border-[#d6e4ff] bg-[#f5f9ff] py-2 text-xs font-semibold text-[#155eef]"
                    onClick={() => loadStops(r.id)}
                    type="button"
                  >
                    View Multi-Stop Riders &amp; Verify OTPs
                  </button>
                ) : null}

                {membersByRide[r.id]?.length ? (
                  <div className="w-full space-y-2 rounded-xl border border-[#eaecf0] bg-[#f8fafc] p-3">
                    {membersByRide[r.id].map((m) => (
                      <div key={m.id} className="space-y-1.5 border-b border-[#eaecf0] pb-2 text-xs last:border-b-0 last:pb-0">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">#{m.pickup_order} {m.user_name}</span>
                          <span className="capitalize text-[#155eef]">{m.status.replace(/_/g, " ")}</span>
                        </div>
                        <p className="text-[11px] text-[#475467]">{m.pickup_address} → {m.dropoff_address}</p>
                        {["confirmed", "pending_confirm"].includes(m.status) ? (
                          <div className="flex gap-1.5">
                            <input
                              className="w-24 rounded-lg border bg-white px-2 py-1 text-xs"
                              maxLength={6}
                              onChange={(e) => setOtpInputs((p) => ({ ...p, [m.id]: e.target.value }))}
                              placeholder="OTP"
                              value={otpInputs[m.id] || ""}
                            />
                            <button
                              className="flex-1 rounded-lg bg-[#12b76a] py-1 text-[11px] font-semibold text-white"
                              onClick={() => handleVerifyOtp(r.id, m.id)}
                              type="button"
                            >
                              Verify OTP
                            </button>
                            <button
                              className="rounded-lg bg-[#fef3f2] px-2 py-1 text-[11px] font-semibold text-[#b42318]"
                              onClick={() => handleNoShow(r.id, m.id)}
                              type="button"
                            >
                              No-show
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                {r.status === "driver_arriving" ? (
                  <button
                    className="w-full rounded-xl bg-[#5925dc] py-2 text-xs font-semibold text-white"
                    onClick={() => handleStatus(r.id, "in_progress")}
                    type="button"
                  >
                    Start Ride
                  </button>
                ) : null}

                {r.status === "in_progress" ? (
                  <button
                    className="w-full rounded-xl bg-[#12b76a] py-2 text-xs font-semibold text-white"
                    onClick={() => handleStatus(r.id, "completed")}
                    type="button"
                  >
                    Complete Ride
                  </button>
                ) : null}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
