"use client";

import { Car, CheckCircle2, FileUp, PlusCircle, ShieldAlert, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import DriverScheduledRides from "@/components/DriverScheduledRides";
import LocationInput from "@/components/LocationInput";
import {
  confirmBooking,
  createRide,
  fetchDriverBookings,
  fetchDriverProfile,
  fetchDriverRides,
  fetchDriverVerification,
  uploadDriverProfile,
} from "@/lib/api";

export default function DriverView({ token, user, activeTab }) {
  const [rides, setRides] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [verification, setVerification] = useState(null);
  const [driverProfile, setDriverProfile] = useState(null);
  const [lockSeats, setLockSeats] = useState({});
  const [ridesSubTab, setRidesSubTab] = useState("scheduled");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departureTime, setDepartureTime] = useState("");
  const [availableSeats, setAvailableSeats] = useState("3");
  const [price, setPrice] = useState("250");

  const [vehicleMake, setVehicleMake] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [files, setFiles] = useState({
    profile_image: null,
    driving_license: null,
    vehicle_document: null,
    insurance_document: null,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ridesData, bookingsData, verifyData, profileData] = await Promise.all([
        fetchDriverRides(token),
        fetchDriverBookings(token),
        fetchDriverVerification(token).catch(() => null),
        fetchDriverProfile(token).catch(() => null),
      ]);
      setRides(ridesData || []);
      setBookings(bookingsData || []);
      setVerification(verifyData);
      setDriverProfile(profileData);
      if (profileData?.profile) {
        setVehicleMake((p) => p || profileData.profile.vehicle_make || "");
        setVehicleModel((p) => p || profileData.profile.vehicle_model || "");
        setVehicleNumber((p) => p || profileData.profile.vehicle_number || "");
        setAddress((p) => p || profileData.profile.address || "");
        setCity((p) => p || profileData.profile.city || "");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handlePublishRide(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!origin.trim() || !destination.trim() || !departureTime) {
      setError("Origin, destination, and future departure time are required.");
      return;
    }
    try {
      await createRide(token, {
        origin: origin.trim(),
        destination: destination.trim(),
        departureTime: new Date(departureTime).toISOString(),
        availableSeats: Number(availableSeats),
        price: Number(price),
      });
      setOrigin("");
      setDestination("");
      setDepartureTime("");
      setNotice("Ride published successfully!");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleConfirmBooking(bookingId, maxSeats) {
    setError("");
    setNotice("");
    const seatsToLock = Math.min(Math.max(Number(lockSeats[bookingId] || maxSeats), 1), maxSeats);
    try {
      await confirmBooking(token, bookingId, seatsToLock);
      setNotice(`Booking confirmed and ${seatsToLock} seat${seatsToLock === 1 ? "" : "s"} locked.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUploadDocs(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      await uploadDriverProfile(
        token,
        { vehicleMake, vehicleModel, vehicleNumber, address, city },
        files
      );
      setNotice("Driver documents submitted for admin review.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  const score = Number(verification?.score ?? (user.driver_approved ? 40 : 0));

  if (activeTab === "rides") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f2f4f7] p-1">
          {[
            { id: "scheduled", label: "Scheduled Rides" },
            { id: "carpool", label: "Carpool & Requests" },
          ].map((tab) => (
            <button
              key={tab.id}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                ridesSubTab === tab.id ? "bg-white text-[#155eef] shadow-sm" : "text-[#667085]"
              }`}
              onClick={() => setRidesSubTab(tab.id)}
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>

        {ridesSubTab === "scheduled" ? (
          <DriverScheduledRides token={token} />
        ) : (
        <>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#101828]">My Rides & Requests</h2>
            <p className="text-xs text-[#667085]">Confirm passenger seats and manage trips</p>
          </div>
          <button
            className="rounded-lg bg-[#e8f1ff] px-3 py-1.5 text-xs font-semibold text-[#155eef]"
            onClick={loadData}
            type="button"
          >
            Refresh
          </button>
        </div>

        {error ? <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">{error}</div> : null}
        {notice ? <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">{notice}</div> : null}

        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#667085]">Passenger Requests</h3>
          {bookings.length === 0 ? (
            <p className="rounded-2xl border border-[#eaecf0] bg-white p-6 text-center text-xs text-[#667085]">
              No booking requests yet.
            </p>
          ) : (
            bookings.map((b) => (
              <div key={b.booking_id} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#101828]">
                      {b.origin} → {b.destination}
                    </p>
                    <p className="mt-0.5 text-xs text-[#475467]">
                      {b.passenger_name} · {b.passenger_phone || b.passenger_email}
                    </p>
                    <p className="mt-0.5 text-xs text-[#667085]">
                      Requested: {b.seats} seat{b.seats === 1 ? "" : "s"} · {new Date(b.departure_time).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#e8f1ff] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#155eef]">
                    {b.booking_status}
                  </span>
                </div>
                {b.booking_status === "requested" ? (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      aria-label="Seats to lock"
                      className="w-16 rounded-lg border border-[#d0d5dd] bg-[#f8fafc] px-2 py-2 text-center text-xs font-semibold"
                      max={b.seats}
                      min={1}
                      onChange={(e) => setLockSeats((p) => ({ ...p, [b.booking_id]: e.target.value }))}
                      type="number"
                      value={lockSeats[b.booking_id] ?? b.seats}
                    />
                    <button
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#12b76a] py-2 text-xs font-semibold text-white"
                      onClick={() => handleConfirmBooking(b.booking_id, b.seats)}
                      type="button"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm & lock seats
                    </button>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#667085]">Published Rides</h3>
          {rides.length === 0 ? (
            <p className="rounded-2xl border border-[#eaecf0] bg-white p-6 text-center text-xs text-[#667085]">
              You haven&apos;t published any rides yet.
            </p>
          ) : (
            rides.map((r) => (
              <div key={r.id} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#101828]">
                      {r.origin} → {r.destination}
                    </p>
                    <p className="mt-0.5 text-xs text-[#667085]">
                      {new Date(r.departure_time).toLocaleString()}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-[#155eef]">₹{r.price}</p>
                </div>
                <p className="mt-2 text-xs text-[#475467]">
                  Seats left: <strong>{r.available_seats}</strong> · Status: <span className="capitalize">{r.status}</span>
                </p>
              </div>
            ))
          )}
        </div>
        </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        className={`rounded-2xl border p-4 ${
          user.driver_approved
            ? "border-[#abefc6] bg-[#ecfdf3]"
            : "border-[#fedf89] bg-[#fffaeb]"
        }`}
      >
        <div className="flex items-center gap-2.5">
          {user.driver_approved ? (
            <ShieldCheck className="h-5 w-5 text-[#067647]" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-[#b54708]" />
          )}
          <div className="flex-1">
            <p className="text-sm font-bold text-[#101828]">
              {user.driver_approved ? "Verified Driver" : "Approval Pending"}
            </p>
            <p className="text-xs text-[#475467]">
              {user.driver_approved
                ? `Verification score: ${score}% (40% approval + docs + reviews)`
                : "Submit all 4 required documents below for admin approval."}
            </p>
          </div>
        </div>
        {user.driver_approved ? (
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/70">
            <div
              className="h-full rounded-full bg-[#12b76a] transition-all"
              style={{ width: `${Math.min(Math.max(score, 0), 100)}%` }}
            />
          </div>
        ) : null}
      </div>

      {error ? <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">{notice}</div> : null}

      {user.driver_approved ? (
        <form className="space-y-3 rounded-2xl border border-[#d6e4ff] bg-white p-4 shadow-sm" onSubmit={handlePublishRide}>
          <div className="flex items-center gap-2 text-sm font-bold text-[#101828]">
            <PlusCircle className="h-4 w-4 text-[#155eef]" />
            Publish a ride
          </div>
          <LocationInput onChange={setOrigin} placeholder="Origin (e.g. Delhi)" value={origin} />
          <LocationInput iconColor="text-[#12b76a]" onChange={setDestination} placeholder="Destination (e.g. Noida)" value={destination} />
          <input
            className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
            onChange={(e) => setDepartureTime(e.target.value)}
            type="datetime-local"
            value={departureTime}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
              min={1}
              onChange={(e) => setAvailableSeats(e.target.value)}
              placeholder="Seats"
              type="number"
              value={availableSeats}
            />
            <input
              className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
              min={0}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Price (₹)"
              type="number"
              value={price}
            />
          </div>
          <button
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#155eef] py-3 text-sm font-semibold text-white"
            type="submit"
          >
            <Car className="h-4 w-4" />
            Publish Ride
          </button>
        </form>
      ) : null}

      <form className="space-y-3 rounded-2xl border border-[#eaecf0] bg-white p-4" onSubmit={handleUploadDocs}>
        <div className="flex items-center gap-2 text-sm font-bold text-[#101828]">
          <FileUp className="h-4 w-4 text-[#155eef]" />
          Driver Documents & Vehicle Details
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input className="rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2 text-sm" onChange={(e) => setVehicleMake(e.target.value)} placeholder="Vehicle make" value={vehicleMake} />
          <input className="rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2 text-sm" onChange={(e) => setVehicleModel(e.target.value)} placeholder="Vehicle model" value={vehicleModel} />
          <input className="rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2 text-sm" onChange={(e) => setVehicleNumber(e.target.value)} placeholder="Vehicle number" value={vehicleNumber} />
          <input className="rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2 text-sm" onChange={(e) => setCity(e.target.value)} placeholder="City" value={city} />
        </div>
        <input className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2 text-sm" onChange={(e) => setAddress(e.target.value)} placeholder="Address" value={address} />

        {[
          { key: "profile_image", label: "Profile Photo" },
          { key: "driving_license", label: "Driving Licence" },
          { key: "vehicle_document", label: "Vehicle Document (RC)" },
          { key: "insurance_document", label: "Insurance Document" },
        ].map(({ key, label }) => {
          const existing = driverProfile?.documents?.find((d) => d.document_type === key);
          return (
            <div key={key} className="rounded-xl border border-[#eaecf0] bg-[#f8fafc] p-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#344054]">{label}</span>
                {existing ? (
                  <span className="text-[11px] font-semibold capitalize text-[#155eef]">{existing.status}</span>
                ) : null}
              </div>
              {existing?.rejection_reason ? (
                <p className="mb-1.5 text-[11px] text-[#b42318]">Reason: {existing.rejection_reason}</p>
              ) : null}
              <input
                accept="image/jpeg,image/png,application/pdf"
                className="w-full text-xs text-[#667085]"
                onChange={(e) => setFiles((p) => ({ ...p, [key]: e.target.files?.[0] || null }))}
                type="file"
              />
            </div>
          );
        })}

        <button
          className="w-full rounded-xl bg-[#155eef] py-2.5 text-sm font-semibold text-white"
          disabled={loading}
          type="submit"
        >
          Submit documents
        </button>
      </form>
    </div>
  );
}
