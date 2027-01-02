"use client";

import { CalendarClock, Clock, Phone, RefreshCw, Users, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import SharedRideDetailsModal from "@/components/SharedRideDetailsModal";
import usePersistedState from "@/lib/usePersistedState";
import { cancelScheduledRide, fetchScheduledRides, updateScheduledRide } from "@/lib/api";

const STATUS_STYLES = {
  scheduled: "bg-[#e8f1ff] text-[#155eef]",
  driver_assigned: "bg-[#eff8ff] text-[#175cd3]",
  driver_confirmed: "bg-[#ecfdf3] text-[#067647]",
  driver_arriving: "bg-[#fffaeb] text-[#b54708]",
  in_progress: "bg-[#f4f3ff] text-[#5925dc]",
  completed: "bg-[#ecfdf3] text-[#067647]",
  cancelled: "bg-[#fef3f2] text-[#b42318]",
};

export default function MyScheduledRides({ token, userId }) {
  const [scope, setScope] = usePersistedState("ridego.scheduled.scope", "upcoming");
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rescheduleId, setRescheduleId] = useState(null);
  const [sharedRideId, setSharedRideId] = useState(null);
  const [newDateTime, setNewDateTime] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchScheduledRides(token, scope);
      setRides(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, scope]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCancel(rideId) {
    setError("");
    setNotice("");
    try {
      await cancelScheduledRide(token, rideId, "Cancelled by passenger");
      setNotice("Scheduled ride cancelled.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReschedule(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!newDateTime) {
      setError("Pick a new future date and time.");
      return;
    }
    try {
      await updateScheduledRide(token, rescheduleId, {
        scheduledAt: new Date(newDateTime).toISOString(),
        driverInstructions: newNotes,
      });
      setRescheduleId(null);
      setNewDateTime("");
      setNewNotes("");
      setNotice("Scheduled ride updated.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5 rounded-xl bg-[#f2f4f7] p-1">
          {["upcoming", "past"].map((key) => (
            <button
              key={key}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                scope === key ? "bg-white text-[#155eef] shadow-sm" : "text-[#667085]"
              }`}
              onClick={() => setScope(key)}
              type="button"
            >
              {key}
            </button>
          ))}
        </div>
        <button
          className="flex items-center gap-1 rounded-lg bg-[#e8f1ff] px-2.5 py-1.5 text-xs font-semibold text-[#155eef]"
          onClick={load}
          type="button"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error ? <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">{notice}</div> : null}

      {loading ? (
        <p className="py-8 text-center text-sm text-[#667085]">Loading scheduled rides...</p>
      ) : rides.length === 0 ? (
        <div className="rounded-2xl border border-[#eaecf0] bg-white p-8 text-center">
          <CalendarClock className="mx-auto mb-2 h-8 w-8 text-[#98a2b3]" />
          <p className="text-sm font-semibold text-[#344054]">No {scope} scheduled rides</p>
          <p className="mt-1 text-xs text-[#667085]">Use Schedule Ride on Search to book in advance.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {rides.map((r) => {
            const canModify = ["scheduled", "driver_assigned", "driver_confirmed"].includes(r.status);
            const isPastDue = canModify && new Date(r.scheduled_at).getTime() <= Date.now();
            return (
              <div key={r.id} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#101828]">
                      {r.pickup_address} → {r.dropoff_address}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#667085]">
                      <Clock className="h-3 w-3" />
                      {new Date(r.scheduled_at).toLocaleString()}
                      {isPastDue ? (
                        <span className="ml-1 rounded bg-[#fef3f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#b42318]">
                          Past due
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize ${
                      STATUS_STYLES[r.status] || "bg-[#f2f4f7] text-[#344054]"
                    }`}
                  >
                    {r.status.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-3 text-xs text-[#475467]">
                  <span className="capitalize"><strong>{r.vehicle_type}</strong></span>
                  <span>{r.distance_km} km · ~{r.duration_minutes} min</span>
                  <span className="font-bold text-[#155eef]">₹{r.estimated_fare}</span>
                </div>

                {r.driver_name ? (
                  <div className="mt-2.5 rounded-xl bg-[#f5f9ff] px-3 py-2 text-xs text-[#344054]">
                    <p className="font-semibold text-[#101828]">Driver: {r.driver_name}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-[#475467]">
                      {r.driver_phone ? (
                        <a className="flex items-center gap-1 text-[#155eef] underline" href={`tel:${r.driver_phone}`}>
                          <Phone className="h-3 w-3" />
                          {r.driver_phone}
                        </a>
                      ) : null}
                      {r.vehicle_number ? <span>{r.vehicle_make} {r.vehicle_model} · {r.vehicle_number}</span> : null}
                    </div>
                  </div>
                ) : null}

                {r.driver_instructions ? (
                  <p className="mt-2 text-xs text-[#667085]">Notes: {r.driver_instructions}</p>
                ) : null}

                {canModify ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="flex items-center justify-center gap-1 rounded-lg bg-[#e8f1ff] px-3 py-1.5 text-xs font-semibold text-[#155eef]"
                      onClick={() => setSharedRideId(r.id)}
                      type="button"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Split / OTP / Safety
                    </button>
                    <button
                      className="flex-1 rounded-lg border border-[#d6e4ff] bg-[#f5f9ff] py-1.5 text-xs font-semibold text-[#155eef]"
                      onClick={() => {
                        setRescheduleId(r.id);
                        setNewNotes(r.driver_instructions || "");
                      }}
                      type="button"
                    >
                      Reschedule
                    </button>
                    <button
                      className="flex items-center justify-center gap-1 rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3 py-1.5 text-xs font-semibold text-[#b42318]"
                      onClick={() => handleCancel(r.id)}
                      type="button"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  </div>
                ) : null}

                {rescheduleId === r.id ? (
                  <form className="mt-3 space-y-2 border-t border-[#eaecf0] pt-3" onSubmit={handleReschedule}>
                    <input
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-xs"
                      onChange={(e) => setNewDateTime(e.target.value)}
                      type="datetime-local"
                      value={newDateTime}
                    />
                    <input
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-xs"
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="Updated instructions for driver"
                      type="text"
                      value={newNotes}
                    />
                    <div className="flex gap-2">
                      <button className="rounded-lg bg-[#155eef] px-3 py-1.5 text-xs font-semibold text-white" type="submit">
                        Save new time
                      </button>
                      <button
                        className="rounded-lg border border-[#eaecf0] px-3 py-1.5 text-xs font-semibold text-[#667085]"
                        onClick={() => setRescheduleId(null)}
                        type="button"
                      >
                        Close
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {sharedRideId ? (
        <SharedRideDetailsModal
          onClose={() => {
            setSharedRideId(null);
            load();
          }}
          rideId={sharedRideId}
          token={token}
          userId={userId}
        />
      ) : null}
    </div>
  );
}
