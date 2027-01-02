"use client";

import {
  Car,
  CheckCircle2,
  Clock,
  FileUp,
  ImageDown,
  Pencil,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import DriverScheduledRides from "@/components/DriverScheduledRides";
import LocationInput from "@/components/LocationInput";
import usePersistedState from "@/lib/usePersistedState";
import {
  confirmBooking,
  createRide,
  fetchDriverBookings,
  fetchDriverProfile,
  fetchDriverRides,
  fetchDriverVerification,
  uploadDriverProfile,
} from "@/lib/api";
import { CAR_CATALOG, CAR_NAMES, COMMON_CITIES } from "@/lib/cars";
import { compressImageTo30KB, formatFileSize } from "@/lib/imageCompress";

const DOC_TYPES = [
  { key: "profile_image", label: "Profile Photo", accept: "image/jpeg,image/png,image/webp" },
  { key: "driving_license", label: "Driving Licence", accept: "image/jpeg,image/png,image/webp,application/pdf" },
  { key: "vehicle_document", label: "Vehicle Document (RC)", accept: "image/jpeg,image/png,image/webp,application/pdf" },
  { key: "insurance_document", label: "Insurance Document", accept: "image/jpeg,image/png,image/webp,application/pdf" },
];

export default function DriverView({ token, user, activeTab }) {
  const [rides, setRides] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [verification, setVerification] = useState(null);
  const [driverProfile, setDriverProfile] = useState(null);
  const [lockSeats, setLockSeats] = useState({});
  const [ridesSubTab, setRidesSubTab] = usePersistedState("ridego.driver.ridesSubTab", "scheduled");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [compressingKey, setCompressingKey] = useState(null);
  const [editingDocs, setEditingDocs] = useState(false);

  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departureTime, setDepartureTime] = useState("");
  const [availableSeats, setAvailableSeats] = useState("3");
  const [price, setPrice] = useState("250");

  const [selectedCarName, setSelectedCarName] = useState("");
  const [customCarName, setCustomCarName] = useState("");
  const [selectedCarModel, setSelectedCarModel] = useState("");
  const [customCarModel, setCustomCarModel] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [files, setFiles] = useState({
    profile_image: null,
    driving_license: null,
    vehicle_document: null,
    insurance_document: null,
  });
  const [fileStats, setFileStats] = useState({});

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
        const make = profileData.profile.vehicle_make || "";
        const model = profileData.profile.vehicle_model || "";
        if (make) {
          if (CAR_CATALOG[make]) {
            setSelectedCarName((p) => p || make);
            if (model) {
              if (CAR_CATALOG[make].includes(model)) {
                setSelectedCarModel((p) => p || model);
              } else {
                setSelectedCarModel((p) => p || "Other");
                setCustomCarModel((p) => p || model);
              }
            }
          } else {
            setSelectedCarName((p) => p || "Other");
            setCustomCarName((p) => p || make);
            setSelectedCarModel((p) => p || "Other");
            setCustomCarModel((p) => p || model);
          }
        }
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

  const docsList = driverProfile?.documents || [];
  const allDocsSubmitted =
    docsList.length > 0 &&
    DOC_TYPES.every(({ key }) => {
      const doc = docsList.find((d) => d.document_type === key);
      return doc && (doc.status === "pending" || doc.status === "approved");
    });
  const hasRejectedDoc = docsList.some((d) => d.status === "rejected");
  const showUploadForm = !allDocsSubmitted || hasRejectedDoc || editingDocs;

  const availableModels =
    selectedCarName && selectedCarName !== "Other"
      ? [...(CAR_CATALOG[selectedCarName] || []), "Other"]
      : ["Other"];

  const effectiveCarName =
    selectedCarName === "Other" ? customCarName.trim() : selectedCarName.trim();
  const effectiveCarModel =
    selectedCarModel === "Other" || selectedCarName === "Other"
      ? customCarModel.trim()
      : selectedCarModel.trim();

  async function handleFileSelect(key, rawFile) {
    if (!rawFile) {
      setFiles((prev) => ({ ...prev, [key]: null }));
      setFileStats((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }

    setError("");
    setCompressingKey(key);
    try {
      const result = await compressImageTo30KB(rawFile);
      setFiles((prev) => ({ ...prev, [key]: result.file }));
      setFileStats((prev) => ({
        ...prev,
        [key]: {
          original: formatFileSize(result.originalSizeBytes),
          compressed: formatFileSize(result.compressedSizeBytes),
          wasCompressed: result.wasCompressed,
          name: result.file.name,
        },
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setCompressingKey(null);
    }
  }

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

    if (!effectiveCarName || !effectiveCarModel || !vehicleNumber.trim() || !address.trim() || !city.trim()) {
      setError("Please select car name, model, enter vehicle number, address, and city.");
      return;
    }

    const missingKeys = DOC_TYPES.filter(({ key }) => {
      const existing = docsList.find((d) => d.document_type === key);
      return !files[key] && (!existing || existing.status === "missing");
    });
    if (missingKeys.length > 0) {
      setError(`Please upload: ${missingKeys.map((m) => m.label).join(", ")}`);
      return;
    }

    setUploading(true);
    try {
      await uploadDriverProfile(
        token,
        {
          vehicleMake: effectiveCarName,
          vehicleModel: effectiveCarModel,
          vehicleNumber: vehicleNumber.trim().toUpperCase(),
          address: address.trim(),
          city: city.trim(),
        },
        files
      );
      setFiles({
        profile_image: null,
        driving_license: null,
        vehicle_document: null,
        insurance_document: null,
      });
      setFileStats({});
      setEditingDocs(false);
      setNotice("Documents uploaded (images compressed to ≤ 30 KB) and sent for admin review!");
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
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
            <h2 className="text-lg font-bold text-[#101828]">My Rides &amp; Requests</h2>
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
                      Confirm &amp; lock seats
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
                : allDocsSubmitted
                  ? "All 4 documents uploaded! Waiting for admin verification."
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
          <LocationInput enableGps onChange={setOrigin} placeholder="Origin (e.g. Delhi)" value={origin} />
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

      {!showUploadForm ? (
        <div className="space-y-3 rounded-2xl border border-[#eaecf0] bg-white p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#101828]">
              <CheckCircle2 className="h-4 w-4 text-[#12b76a]" />
              Documents Submitted
            </div>
            <button
              className="flex items-center gap-1 rounded-lg bg-[#e8f1ff] px-2.5 py-1.5 text-xs font-semibold text-[#155eef]"
              onClick={() => setEditingDocs(true)}
              type="button"
            >
              <Pencil className="h-3.5 w-3.5" />
              Update
            </button>
          </div>

          {driverProfile?.profile?.vehicle_make ? (
            <div className="rounded-xl border border-[#d6e4ff] bg-[#f5f9ff] p-3 text-xs text-[#344054]">
              <p className="font-bold text-[#101828]">
                {driverProfile.profile.vehicle_make} {driverProfile.profile.vehicle_model} · {driverProfile.profile.vehicle_number}
              </p>
              <p className="mt-0.5 text-[#475467]">
                {driverProfile.profile.address}, {driverProfile.profile.city}
              </p>
            </div>
          ) : null}

          <div className="space-y-2">
            {DOC_TYPES.map(({ key, label }) => {
              const doc = docsList.find((d) => d.document_type === key);
              const status = doc?.status || "pending";
              return (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-[#eaecf0] bg-[#f8fafc] px-3 py-2.5 text-xs"
                >
                  <span className="font-semibold text-[#101828]">{label}</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                      status === "approved"
                        ? "bg-[#ecfdf3] text-[#067647]"
                        : status === "rejected"
                          ? "bg-[#fef3f2] text-[#b42318]"
                          : "bg-[#fffaeb] text-[#b54708]"
                    }`}
                  >
                    {status === "approved" ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : status === "rejected" ? (
                      <XCircle className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )}
                    {status === "pending" ? "Pending review" : status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <form className="space-y-3 rounded-2xl border border-[#eaecf0] bg-white p-4" onSubmit={handleUploadDocs}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#101828]">
              <FileUp className="h-4 w-4 text-[#155eef]" />
              Driver Documents &amp; Car Details
            </div>
            {allDocsSubmitted && !hasRejectedDoc ? (
              <button
                className="text-xs font-semibold text-[#667085]"
                onClick={() => setEditingDocs(false)}
                type="button"
              >
                Cancel
              </button>
            ) : null}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#d6e4ff] bg-[#e8f1ff] p-3 text-xs text-[#101828]">
            <ImageDown className="mt-0.5 h-4 w-4 shrink-0 text-[#155eef]" />
            <div>
              <p className="font-semibold">Image size limit: ≤ 30 KB (auto-compressed)</p>
              <p className="text-[11px] text-[#475467]">
                Accepted: JPG, PNG, WebP (max 8 MB input, compressed to ≤ 30 KB automatically) or PDF (max 8 MB).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#344054]">Car name</label>
              <select
                className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedCarName(val);
                  setSelectedCarModel("");
                  setCustomCarModel("");
                }}
                value={selectedCarName}
              >
                <option value="">Select car name</option>
                {CAR_NAMES.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>
              {selectedCarName === "Other" ? (
                <input
                  className="mt-2 w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2 text-sm outline-none focus:border-[#155eef] focus:bg-white"
                  onChange={(e) => setCustomCarName(e.target.value)}
                  placeholder="Enter car name"
                  type="text"
                  value={customCarName}
                />
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#344054]">Car model</label>
              {selectedCarName === "Other" ? (
                <input
                  className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
                  onChange={(e) => setCustomCarModel(e.target.value)}
                  placeholder="Enter car model"
                  type="text"
                  value={customCarModel}
                />
              ) : (
                <>
                  <select
                    className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white disabled:opacity-60"
                    disabled={!selectedCarName}
                    onChange={(e) => setSelectedCarModel(e.target.value)}
                    value={selectedCarModel}
                  >
                    <option value="">Select model</option>
                    {availableModels.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                  {selectedCarModel === "Other" ? (
                    <input
                      className="mt-2 w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2 text-sm outline-none focus:border-[#155eef] focus:bg-white"
                      onChange={(e) => setCustomCarModel(e.target.value)}
                      placeholder="Enter model name"
                      type="text"
                      value={customCarModel}
                    />
                  ) : null}
                </>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#344054]">Vehicle number</label>
              <input
                className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2.5 text-sm uppercase outline-none focus:border-[#155eef] focus:bg-white"
                onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                placeholder="DL 01 AB 1234"
                type="text"
                value={vehicleNumber}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#344054]">City</label>
              <input
                className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
                list="ridego-common-cities"
                onChange={(e) => setCity(e.target.value)}
                placeholder="Select or type city"
                type="text"
                value={city}
              />
              <datalist id="ridego-common-cities">
                {COMMON_CITIES.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#344054]">
              Address (search dropdown or tap GPS icon)
            </label>
            <LocationInput
              enableGps
              onChange={setAddress}
              onSelectLocation={(loc) => {
                if (loc?.city) {
                  setCity(loc.city);
                }
              }}
              placeholder="Search address or tap locate icon"
              value={address}
            />
          </div>

          {DOC_TYPES.map(({ key, label, accept }) => {
            const existing = docsList.find((d) => d.document_type === key);
            const stat = fileStats[key];
            return (
              <div key={key} className="rounded-xl border border-[#eaecf0] bg-[#f8fafc] p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#344054]">{label}</span>
                  <span className="text-[10px] font-medium text-[#667085]">
                    {existing && existing.status !== "missing" ? (
                      <span className="capitalize text-[#155eef]">{existing.status}</span>
                    ) : key === "profile_image" ? (
                      "JPG/PNG • ≤ 30 KB"
                    ) : (
                      "Image ≤ 30 KB / PDF ≤ 8 MB"
                    )}
                  </span>
                </div>
                {existing?.rejection_reason ? (
                  <p className="mb-1.5 text-[11px] font-medium text-[#b42318]">
                    Rejected: {existing.rejection_reason}
                  </p>
                ) : null}
                <input
                  accept={accept}
                  className="w-full text-xs text-[#667085]"
                  disabled={compressingKey === key || uploading}
                  onChange={(e) => handleFileSelect(key, e.target.files?.[0] || null)}
                  type="file"
                />
                {compressingKey === key ? (
                  <p className="mt-1 text-[11px] text-[#155eef]">Compressing image to ≤ 30 KB...</p>
                ) : stat ? (
                  <p className="mt-1 text-[11px] font-medium text-[#067647]">
                    {stat.wasCompressed
                      ? `Compressed: ${stat.original} → ${stat.compressed}`
                      : `Ready: ${stat.compressed}`}
                  </p>
                ) : null}
              </div>
            );
          })}

          <button
            className="w-full rounded-xl bg-[#155eef] py-3 text-sm font-semibold text-white disabled:opacity-60"
            disabled={loading || uploading || Boolean(compressingKey)}
            type="submit"
          >
            {uploading ? "Uploading documents..." : "Submit documents"}
          </button>
        </form>
      )}
    </div>
  );
}
