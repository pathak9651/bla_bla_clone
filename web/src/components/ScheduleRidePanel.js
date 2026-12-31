"use client";

import { CalendarClock, Car, CheckCircle2, Clock, Route, Users } from "lucide-react";
import { useEffect, useState } from "react";
import LocationInput from "@/components/LocationInput";
import { createRecurrence, createScheduledRide, createSharedInvite, fetchScheduledAvailability } from "@/lib/api";

function getTodayDateString() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function getMaxDateString(maxAdvanceDays = 30) {
  const max = new Date(Date.now() + maxAdvanceDays * 24 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${max.getFullYear()}-${pad(max.getMonth() + 1)}-${pad(max.getDate())}`;
}

export default function ScheduleRidePanel({ token, onScheduled, onCoordsChange }) {
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupCoords, setPickupCoords] = useState(null);
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [dropoffCoords, setDropoffCoords] = useState(null);
  const [date, setDate] = useState(getTodayDateString());
  const [selectedSlot, setSelectedSlot] = useState("");
  const [vehicleType, setVehicleType] = useState("sedan");
  const [instructions, setInstructions] = useState("");
  const [shareWithFriends, setShareWithFriends] = useState(false);
  const [womenOnly, setWomenOnly] = useState(false);
  const [maxRiders, setMaxRiders] = useState(4);
  const [repeatMode, setRepeatMode] = useState("none");
  const [availability, setAvailability] = useState(null);
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setLoadingAvail(true);
    setError("");
    const tzOffsetMinutes = -new Date().getTimezoneOffset();

    fetchScheduledAvailability(token, {
      date,
      pickupLat: pickupCoords?.latitude,
      pickupLng: pickupCoords?.longitude,
      dropoffLat: dropoffCoords?.latitude,
      dropoffLng: dropoffCoords?.longitude,
      timezoneOffsetMinutes: tzOffsetMinutes,
    })
      .then((data) => {
        if (!active) return;
        setAvailability(data);
        setSelectedSlot((prev) => {
          const validPrev = data.slots?.find((s) => s.iso === prev && s.available);
          if (validPrev) return prev;
          const firstAvail = data.slots?.find((s) => s.available);
          return firstAvail ? firstAvail.iso : "";
        });
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoadingAvail(false);
      });

    return () => {
      active = false;
    };
  }, [token, date, pickupCoords, dropoffCoords]);

  const rules = availability?.rules;
  const availableSlots = (availability?.slots || []).filter((s) => s.available);
  const estimates = availability?.estimates || [];
  const selectedEstimate = estimates.find((e) => e.vehicleType === vehicleType) || estimates[0];

  function handleOpenConfirm(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!pickupAddress.trim() || !pickupCoords) {
      setError("Please select a pickup location from the suggestions list.");
      return;
    }
    if (!dropoffAddress.trim() || !dropoffCoords) {
      setError("Please select a drop-off location from the suggestions list.");
      return;
    }
    if (!selectedSlot) {
      setError("Please choose an available future pickup time slot.");
      return;
    }
    setConfirming(true);
  }

  async function handleConfirmBooking() {
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const result = await createScheduledRide(token, {
        pickupAddress: pickupAddress.trim(),
        pickupLat: pickupCoords.latitude,
        pickupLng: pickupCoords.longitude,
        dropoffAddress: dropoffAddress.trim(),
        dropoffLat: dropoffCoords.latitude,
        dropoffLng: dropoffCoords.longitude,
        scheduledAt: selectedSlot,
        timezone,
        vehicleType,
        driverInstructions: instructions.trim(),
      });
      let extraMsg = "";
      if (shareWithFriends) {
        const invite = await createSharedInvite(token, result.ride.id, {
          maxRiders: Number(maxRiders),
          womenOnly,
        });
        extraMsg += ` Invite link: ${window.location.origin}${invite.joinPath}`;
      }
      if (repeatMode !== "none") {
        const dt = new Date(selectedSlot);
        const pad = (n) => String(n).padStart(2, "0");
        const activeUntil = getMaxDateString(7);
        await createRecurrence(token, {
          frequency: repeatMode,
          daysOfWeek: repeatMode === "weekly" ? [dt.getDay()] : [],
          pickupTimeLocal: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`,
          activeUntil,
          templatePayload: {
            pickupAddress: pickupAddress.trim(),
            pickupLat: pickupCoords.latitude,
            pickupLng: pickupCoords.longitude,
            dropoffAddress: dropoffAddress.trim(),
            dropoffLat: dropoffCoords.latitude,
            dropoffLng: dropoffCoords.longitude,
            vehicleType,
            driverInstructions: instructions.trim(),
            isShared: shareWithFriends,
            womenOnly,
            maxRiders: Number(maxRiders),
          },
        });
        extraMsg += ` Repeating ${repeatMode} for 7 days.`;
      }
      setConfirming(false);
      setNotice(`Ride #${result.ride.id} scheduled! ${result.assignmentMessage}${extraMsg}`);
      setPickupAddress("");
      setPickupCoords(null);
      setDropoffAddress("");
      setDropoffCoords(null);
      setInstructions("");
      onScheduled?.(result.ride);
    } catch (err) {
      setError(err.message);
      setConfirming(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#d6e4ff] bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-[#155eef]" />
          <h2 className="text-base font-bold text-[#101828]">Schedule a ride in advance</h2>
        </div>
        {rules ? (
          <span className="rounded-full bg-[#e8f1ff] px-2.5 py-0.5 text-[10px] font-semibold text-[#155eef]">
            Min {rules.minAdvanceMinutes}m ahead
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">
          {notice}
        </div>
      ) : null}

      {confirming ? (
        <div className="space-y-3 rounded-2xl border border-[#d6e4ff] bg-[#f5f9ff] p-4">
          <p className="text-sm font-bold text-[#101828]">Confirm your scheduled ride</p>
          <div className="space-y-1.5 text-xs text-[#344054]">
            <p><strong>Pickup:</strong> {pickupAddress}</p>
            <p><strong>Drop-off:</strong> {dropoffAddress}</p>
            <p><strong>Date &amp; Time:</strong> {new Date(selectedSlot).toLocaleString()}</p>
            <p><strong>Vehicle:</strong> <span className="capitalize">{vehicleType}</span></p>
            {selectedEstimate?.distanceKm ? (
              <p><strong>Distance / Duration:</strong> {selectedEstimate.distanceKm} km · ~{selectedEstimate.durationMinutes} min</p>
            ) : null}
            <p className="text-sm font-bold text-[#155eef]">
              Estimated Fare: ₹{selectedEstimate?.estimatedFare ?? "—"}
            </p>
            {instructions.trim() ? (
              <p><strong>Driver notes:</strong> {instructions.trim()}</p>
            ) : null}
          </div>
          <div className="flex gap-2 pt-1">
            <button
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#155eef] py-2.5 text-xs font-semibold text-white disabled:opacity-60"
              disabled={submitting}
              onClick={handleConfirmBooking}
              type="button"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? "Booking..." : "Confirm Booking"}
            </button>
            <button
              className="rounded-xl border border-[#d0d5dd] bg-white px-4 py-2.5 text-xs font-semibold text-[#344054]"
              disabled={submitting}
              onClick={() => setConfirming(false)}
              type="button"
            >
              Edit
            </button>
          </div>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={handleOpenConfirm}>
          <LocationInput
            iconColor="text-[#155eef]"
            onChange={(val) => {
              setPickupAddress(val);
              setPickupCoords(null);
            }}
            onSelectLocation={(loc) => {
              setPickupCoords(loc);
              onCoordsChange?.({ latitude: loc.latitude, longitude: loc.longitude, zoomDelta: 0.2 });
            }}
            placeholder="Pickup location (select from suggestions)"
            value={pickupAddress}
          />

          <LocationInput
            iconColor="text-[#12b76a]"
            onChange={(val) => {
              setDropoffAddress(val);
              setDropoffCoords(null);
            }}
            onSelectLocation={(loc) => setDropoffCoords(loc)}
            placeholder="Drop-off location (select from suggestions)"
            value={dropoffAddress}
          />

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#344054]">Pickup date</label>
            <input
              className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
              max={getMaxDateString(rules?.maxAdvanceDays || 30)}
              min={getTodayDateString()}
              onChange={(e) => setDate(e.target.value)}
              type="date"
              value={date}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#344054]">Available pickup slots</label>
              {loadingAvail ? <span className="text-[11px] text-[#667085]">Loading...</span> : null}
            </div>
            {availableSlots.length === 0 ? (
              <p className="rounded-xl bg-[#f8fafc] p-3 text-xs text-[#667085]">
                No available slots remain for this date. Choose a later date.
              </p>
            ) : (
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[#eaecf0] bg-[#f8fafc] p-2">
                {availableSlots.map((slot) => {
                  const active = selectedSlot === slot.iso;
                  return (
                    <button
                      key={slot.iso}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-[#155eef] text-white"
                          : "border border-[#eaecf0] bg-white text-[#344054]"
                      }`}
                      onClick={() => setSelectedSlot(slot.iso)}
                      type="button"
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#344054]">Select vehicle type</label>
            <div className="grid grid-cols-2 gap-2">
              {estimates.map((option) => {
                const active = vehicleType === option.vehicleType;
                return (
                  <button
                    key={option.vehicleType}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-[#155eef] bg-[#e8f1ff]"
                        : "border-[#eaecf0] bg-[#f8fafc]"
                    }`}
                    onClick={() => setVehicleType(option.vehicleType)}
                    type="button"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[#101828]">
                        <Car className="h-3.5 w-3.5 text-[#155eef]" />
                        {option.label}
                      </span>
                      <span className="text-xs font-bold text-[#155eef]">₹{option.estimatedFare}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-[#667085]">
                      <span className="flex items-center gap-0.5"><Users className="h-3 w-3" />{option.seats}</span>
                      {option.distanceKm ? (
                        <span className="flex items-center gap-0.5"><Route className="h-3 w-3" />{option.distanceKm} km</span>
                      ) : null}
                      {option.durationMinutes ? (
                        <span className="flex items-center gap-0.5"><Clock className="h-3 w-3" />{option.durationMinutes}m</span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[10px] font-medium text-[#067647]">
                      {option.availableDrivers} driver{option.availableDrivers === 1 ? "" : "s"} eligible
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <input
            className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3.5 py-2.5 text-xs outline-none focus:border-[#155eef] focus:bg-white"
            maxLength={500}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Optional instructions for driver (e.g. near gate 2)"
            type="text"
            value={instructions}
          />

          <div className="space-y-2 rounded-xl border border-[#eaecf0] bg-[#f8fafc] p-3 text-xs">
            <label className="flex items-center justify-between gap-2 font-semibold text-[#101828]">
              <span>Share with friends &amp; split fare</span>
              <input
                checked={shareWithFriends}
                className="h-4 w-4 accent-[#155eef]"
                onChange={(e) => setShareWithFriends(e.target.checked)}
                type="checkbox"
              />
            </label>
            {shareWithFriends ? (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-1.5 text-[11px] text-[#344054]">
                  <input
                    checked={womenOnly}
                    className="h-3.5 w-3.5 accent-[#155eef]"
                    onChange={(e) => setWomenOnly(e.target.checked)}
                    type="checkbox"
                  />
                  Women-only
                </label>
                <select
                  className="rounded-lg border border-[#d0d5dd] bg-white px-2 py-1 text-[11px]"
                  onChange={(e) => setMaxRiders(Number(e.target.value))}
                  value={maxRiders}
                >
                  <option value={2}>Up to 2 riders</option>
                  <option value={3}>Up to 3 riders</option>
                  <option value={4}>Up to 4 riders</option>
                  <option value={6}>Up to 6 riders</option>
                </select>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-2 border-t border-[#eaecf0] pt-2">
              <span className="font-semibold text-[#344054]">Repeat schedule</span>
              <select
                className="rounded-lg border border-[#d0d5dd] bg-white px-2 py-1 text-[11px]"
                onChange={(e) => setRepeatMode(e.target.value)}
                value={repeatMode}
              >
                <option value="none">One-time</option>
                <option value="daily">Daily (7 days)</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>

          <button
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#155eef] py-3 text-sm font-semibold text-white active:scale-[0.99]"
            type="submit"
          >
            <CalendarClock className="h-4 w-4" />
            Review &amp; Schedule Ride
          </button>
        </form>
      )}
    </div>
  );
}
