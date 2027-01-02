"use client";

import {
  Calendar,
  CalendarCheck,
  Car,
  CheckCircle2,
  Leaf,
  MessageCircle,
  PlusCircle,
  Search,
  ShieldCheck,
  Star,
  Users,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import LocationInput from "@/components/LocationInput";
import MapPreview from "@/components/MapPreview";
import MyScheduledRides from "@/components/MyScheduledRides";
import ScheduleRidePanel from "@/components/ScheduleRidePanel";
import usePersistedState from "@/lib/usePersistedState";
import {
  bookRide,
  cancelBooking,
  completeBooking,
  createRide,
  fetchMyRides,
  fetchRides,
  reviewRide,
} from "@/lib/api";

function toLocalDateTimeInput(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function PassengerView({ token, userId, activeTab, onNavigate }) {
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState("");
  const [seats, setSeats] = useState("1");
  const [rides, setRides] = useState([]);
  const [myRides, setMyRides] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [bookingSeats, setBookingSeats] = useState({});
  const [coords, setCoords] = useState({ latitude: 20.5937, longitude: 78.9629, zoomDelta: 12 });
  const [reviewDraft, setReviewDraft] = useState({ rideId: null, rating: 5, comment: "" });
  const [showRouteForm, setShowRouteForm] = useState(false);
  const [routeOrigin, setRouteOrigin] = useState("");
  const [routeDestination, setRouteDestination] = useState("");
  const [routeDate, setRouteDate] = useState("");
  const [bookingMode, setBookingMode] = usePersistedState("ridego.passenger.bookingMode", "now");
  const [ridesSubTab, setRidesSubTab] = usePersistedState("ridego.passenger.ridesSubTab", "booked");

  const search = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchRides(token, { origin, destination, date, seats });
      setRides(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, origin, destination, date, seats]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchMyRides(token);
      setMyRides(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (activeTab === "home") {
      search();
    } else if (activeTab === "rides") {
      loadBookings();
    }
  }, [activeTab, search, loadBookings]);

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            zoomDelta: 0.25,
          });
        },
        () => {}
      );
    }
  }, []);

  function applyQuickRouteTime(preset) {
    const next = new Date();
    if (preset === "twoHours") {
      next.setHours(next.getHours() + 2, 0, 0, 0);
    } else if (preset === "today") {
      next.setHours(Math.max(next.getHours() + 1, 18), 0, 0, 0);
    } else {
      next.setDate(next.getDate() + 1);
      next.setHours(9, 0, 0, 0);
    }
    setRouteDate(toLocalDateTimeInput(next));
  }

  async function handleBook(ride) {
    setError("");
    setNotice("");
    const maxSeats = Math.max(Number(ride.available_seats) || 1, 1);
    const rawCount = Number(bookingSeats[ride.id] ?? 1);
    const count = Math.min(Math.max(Number.isInteger(rawCount) ? rawCount : 1, 1), maxSeats);
    try {
      await bookRide(token, ride.id, count);
      setNotice(`Booking request sent for ${count} seat${count === 1 ? "" : "s"}.`);
      setBookingSeats((prev) => ({ ...prev, [ride.id]: 1 }));
      await search();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCancel(bookingId) {
    setError("");
    setNotice("");
    try {
      await cancelBooking(token, bookingId);
      setNotice("Booking cancelled.");
      await loadBookings();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleComplete(bookingId) {
    setError("");
    setNotice("");
    try {
      await completeBooking(token, bookingId);
      setNotice("Ride marked as completed.");
      await loadBookings();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReviewSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      await reviewRide(token, reviewDraft.rideId, Number(reviewDraft.rating), reviewDraft.comment.trim());
      setReviewDraft({ rideId: null, rating: 5, comment: "" });
      setNotice("Thanks for your review!");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePostRouteRequest(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!routeOrigin.trim() || !routeDestination.trim() || !routeDate) {
      setError("Enter origin, destination, and future departure time.");
      return;
    }
    try {
      await createRide(token, {
        origin: routeOrigin.trim(),
        destination: routeDestination.trim(),
        departureTime: new Date(routeDate).toISOString(),
      });
      setRouteOrigin("");
      setRouteDestination("");
      setRouteDate("");
      setShowRouteForm(false);
      setNotice("Route group posted! Open Chat → Groups to coordinate.");
    } catch (err) {
      setError(err.message);
    }
  }

  if (activeTab === "rides") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f2f4f7] p-1">
          {[
            { id: "booked", label: "Booked Rides" },
            { id: "scheduled", label: "My Scheduled Rides" },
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
          <MyScheduledRides token={token} userId={userId} />
        ) : (
        <>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#101828]">My Rides</h2>
            <p className="text-xs text-[#667085]">Track bookings, complete trips, and rate drivers</p>
          </div>
          <button
            className="rounded-lg bg-[#e8f1ff] px-3 py-1.5 text-xs font-semibold text-[#155eef]"
            onClick={loadBookings}
            type="button"
          >
            Refresh
          </button>
        </div>

        {error ? <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">{error}</div> : null}
        {notice ? <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">{notice}</div> : null}

        {loading ? (
          <p className="py-10 text-center text-sm text-[#667085]">Loading bookings...</p>
        ) : myRides.length === 0 ? (
          <div className="rounded-2xl border border-[#eaecf0] bg-white p-10 text-center">
            <p className="text-sm font-semibold text-[#344054]">No booked rides yet</p>
            <p className="mt-1 text-xs text-[#667085]">Search for a ride from the Search tab.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {myRides.map((b) => {
              const canCancel = ["requested", "confirmed"].includes(b.booking_status) && new Date(b.departure_time) > new Date();
              const canComplete = b.booking_status === "confirmed" && new Date(b.departure_time) <= new Date();
              const canReview = b.booking_status === "completed";
              return (
                <div key={b.booking_id} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#101828]">
                        {b.origin} → {b.destination}
                      </p>
                      <p className="mt-0.5 text-xs text-[#667085]">
                        {new Date(b.departure_time).toLocaleString()}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#e8f1ff] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#155eef]">
                      {b.booking_status}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-[#475467]">
                    <span>Driver: <strong>{b.driver_name}</strong></span>
                    {b.driver_phone ? <span>Phone: <strong>{b.driver_phone}</strong></span> : null}
                    <span>Seats: <strong>{b.booked_seats}</strong></span>
                    <span>₹{Number(b.price) * Number(b.booked_seats)}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canCancel ? (
                      <button
                        className="flex items-center gap-1 rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3 py-1.5 text-xs font-semibold text-[#b42318]"
                        onClick={() => handleCancel(b.booking_id)}
                        type="button"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    ) : null}
                    {canComplete ? (
                      <button
                        className="flex items-center gap-1 rounded-lg bg-[#12b76a] px-3 py-1.5 text-xs font-semibold text-white"
                        onClick={() => handleComplete(b.booking_id)}
                        type="button"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark completed
                      </button>
                    ) : null}
                    {canReview ? (
                      <button
                        className="flex items-center gap-1 rounded-lg bg-[#e8f1ff] px-3 py-1.5 text-xs font-semibold text-[#155eef]"
                        onClick={() => setReviewDraft({ rideId: b.id, rating: 5, comment: "" })}
                        type="button"
                      >
                        <Star className="h-3.5 w-3.5" />
                        Rate driver
                      </button>
                    ) : null}
                  </div>
                  {reviewDraft.rideId === b.id ? (
                    <form className="mt-3 space-y-2 border-t border-[#eaecf0] pt-3" onSubmit={handleReviewSubmit}>
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-semibold text-[#344054]">Rating (1-5):</label>
                        <input
                          className="w-16 rounded-lg border border-[#d0d5dd] px-2 py-1 text-xs"
                          max={5}
                          min={1}
                          onChange={(e) => setReviewDraft((p) => ({ ...p, rating: e.target.value }))}
                          type="number"
                          value={reviewDraft.rating}
                        />
                      </div>
                      <input
                        className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-xs"
                        onChange={(e) => setReviewDraft((p) => ({ ...p, comment: e.target.value }))}
                        placeholder="Optional comment..."
                        type="text"
                        value={reviewDraft.comment}
                      />
                      <div className="flex gap-2">
                        <button className="rounded-lg bg-[#155eef] px-3 py-1.5 text-xs font-semibold text-white" type="submit">
                          Submit review
                        </button>
                        <button
                          className="rounded-lg border border-[#eaecf0] px-3 py-1.5 text-xs font-semibold text-[#667085]"
                          onClick={() => setReviewDraft({ rideId: null, rating: 5, comment: "" })}
                          type="button"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
        </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f2f4f7] p-1">
        {[
          { id: "now", label: "Book Now" },
          { id: "schedule", label: "Schedule Ride" },
        ].map((mode) => (
          <button
            key={mode.id}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              bookingMode === mode.id ? "bg-[#155eef] text-white shadow-sm" : "text-[#475467]"
            }`}
            onClick={() => setBookingMode(mode.id)}
            type="button"
          >
            {mode.label}
          </button>
        ))}
      </div>

      <MapPreview
        heightClass="h-40 sm:h-48"
        latitude={coords.latitude}
        longitude={coords.longitude}
        zoomDelta={coords.zoomDelta}
      />

      {bookingMode === "schedule" ? (
        <ScheduleRidePanel
          onCoordsChange={setCoords}
          onScheduled={() => {
            setRidesSubTab("scheduled");
            onNavigate?.("rides");
          }}
          token={token}
        />
      ) : (
      <>

      <form
        className="space-y-2.5 rounded-2xl border border-[#d6e4ff] bg-white p-4 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#101828]">Find a ride</h2>
          <button
            className="flex items-center gap-1 text-xs font-semibold text-[#155eef]"
            onClick={() => setShowRouteForm((prev) => !prev)}
            type="button"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Post route chat
          </button>
        </div>

        <LocationInput
          iconColor="text-[#155eef]"
          onChange={setOrigin}
          onSelectLocation={(loc) => setCoords({ latitude: loc.latitude, longitude: loc.longitude, zoomDelta: 0.35 })}
          placeholder="Leaving from (e.g. Delhi)"
          value={origin}
        />

        <LocationInput
          iconColor="text-[#12b76a]"
          onChange={setDestination}
          placeholder="Going to (e.g. Noida)"
          value={destination}
        />

        <div className="grid grid-cols-2 gap-2.5">
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
            <input
              className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] py-2.5 pl-9 pr-2 text-xs outline-none focus:border-[#155eef] focus:bg-white"
              onChange={(e) => setDate(e.target.value)}
              type="date"
              value={date}
            />
          </div>
          <div className="relative">
            <Users className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
            <input
              className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#155eef] focus:bg-white"
              min={1}
              onChange={(e) => setSeats(e.target.value)}
              placeholder="Seats"
              type="number"
              value={seats}
            />
          </div>
        </div>

        <button
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#155eef] px-4 py-3 text-sm font-semibold text-white active:scale-[0.99]"
          type="submit"
        >
          <Search className="h-4 w-4" />
          Search rides
        </button>
      </form>

      {showRouteForm ? (
        <form className="space-y-2.5 rounded-2xl border border-[#d6e4ff] bg-[#f5f9ff] p-4" onSubmit={handlePostRouteRequest}>
          <p className="text-xs font-bold text-[#101828]">Post a shared route request (group chat)</p>
          <LocationInput onChange={setRouteOrigin} placeholder="Origin" value={routeOrigin} />
          <LocationInput iconColor="text-[#12b76a]" onChange={setRouteDestination} placeholder="Destination" value={routeDestination} />
          <input
            className="w-full rounded-xl border border-[#d0d5dd] bg-white px-3 py-2 text-sm"
            onChange={(e) => setRouteDate(e.target.value)}
            type="datetime-local"
            value={routeDate}
          />
          <div className="flex flex-wrap gap-2">
            {[
              { id: "twoHours", label: "In 2 hours" },
              { id: "today", label: "Today" },
              { id: "tomorrow", label: "Tomorrow" },
            ].map((chip) => (
              <button
                key={chip.id}
                className="rounded-full border border-[#d6e4ff] bg-white px-3 py-1 text-xs font-semibold text-[#155eef]"
                onClick={() => applyQuickRouteTime(chip.id)}
                type="button"
              >
                {chip.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#475467]">
            No vehicle, seats, or price are required. People join this room to coordinate a shared vehicle together.
          </p>
          <button className="w-full rounded-xl bg-[#155eef] py-2.5 text-xs font-semibold text-white" type="submit">
            Post route and open chat
          </button>
        </form>
      ) : null}

      {error ? <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">{notice}</div> : null}

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-[#101828]">
          Available rides {rides.length > 0 ? `(${rides.length})` : ""}
        </h3>
        {loading ? (
          <p className="py-6 text-center text-sm text-[#667085]">Searching rides...</p>
        ) : rides.length === 0 ? (
          <div className="rounded-2xl border border-[#eaecf0] bg-white p-8 text-center">
            <p className="text-sm font-semibold text-[#344054]">No rides match your search</p>
            <p className="mt-1 text-xs text-[#667085]">Try clearing filters or post a route chat above.</p>
          </div>
        ) : (
          rides.map((ride) => (
            <div key={ride.id} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#101828]">
                    {ride.origin} → {ride.destination}
                  </p>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    {new Date(ride.departure_time).toLocaleString()}
                  </p>
                  <p className="mt-1 text-xs text-[#475467]">
                    Driver: <strong>{ride.driver_name}</strong> · {ride.available_seats} seat
                    {ride.available_seats === 1 ? "" : "s"} left
                  </p>
                </div>
                <p className="shrink-0 text-base font-bold text-[#155eef]">₹{ride.price}</p>
              </div>
              <div className="mt-3 flex items-center gap-2">
                {(() => {
                  const maxSeats = Math.max(Number(ride.available_seats) || 1, 1);
                  const selectedSeats = Math.min(
                    Math.max(Number(bookingSeats[ride.id] ?? 1), 1),
                    maxSeats
                  );
                  const totalPrice = Number(ride.price) * selectedSeats;
                  return (
                    <>
                      <div className="flex items-center overflow-hidden rounded-xl border border-[#d0d5dd] bg-[#f8fafc]">
                        <button
                          aria-label="Decrease seats"
                          className="flex h-9 w-9 items-center justify-center text-base font-bold text-[#344054] transition hover:bg-[#e8f1ff] hover:text-[#155eef] disabled:opacity-40"
                          disabled={selectedSeats <= 1}
                          onClick={() =>
                            setBookingSeats((prev) => ({
                              ...prev,
                              [ride.id]: Math.max(selectedSeats - 1, 1),
                            }))
                          }
                          type="button"
                        >
                          −
                        </button>
                        <span
                          aria-label="Selected seats"
                          className="min-w-[2rem] px-1 text-center text-xs font-bold text-[#101828]"
                        >
                          {selectedSeats}
                        </span>
                        <button
                          aria-label="Increase seats"
                          className="flex h-9 w-9 items-center justify-center text-base font-bold text-[#344054] transition hover:bg-[#e8f1ff] hover:text-[#155eef] disabled:opacity-40"
                          disabled={selectedSeats >= maxSeats}
                          onClick={() =>
                            setBookingSeats((prev) => ({
                              ...prev,
                              [ride.id]: Math.min(selectedSeats + 1, maxSeats),
                            }))
                          }
                          type="button"
                        >
                          +
                        </button>
                      </div>
                      <button
                        className="flex-1 rounded-xl bg-[#155eef] py-2.5 text-xs font-semibold text-white active:scale-[0.99]"
                        onClick={() => handleBook(ride)}
                        type="button"
                      >
                        Request booking {selectedSeats > 1 ? `(₹${totalPrice})` : ""}
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          ))
        )}
      </div>
      </>
      )}

      <section className="space-y-2.5 pt-1">
        <h3 className="text-sm font-bold text-[#101828]">Quick actions</h3>
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: "Offer Ride", Icon: Car, action: () => setShowRouteForm(true) },
            { label: "Find Ride", Icon: Users, action: () => window.scrollTo({ top: 0, behavior: "smooth" }) },
            { label: "My Rides", Icon: CalendarCheck, action: () => onNavigate?.("rides") },
            { label: "Favorites", Icon: Star, action: () => onNavigate?.("rides") },
          ].map(({ label, Icon, action }) => (
            <button
              key={label}
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#eaecf0] bg-white px-2 py-3 text-center transition hover:border-[#d6e4ff] active:scale-[0.98]"
              onClick={action}
              type="button"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e8f1ff] text-[#155eef]">
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold leading-tight text-[#101828]">{label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#101828]">Ride with confidence</h3>
          <ShieldCheck className="h-5 w-5 text-[#155eef]" />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-[#eaecf0] bg-white p-4">
            <Users className="h-6 w-6 text-[#155eef]" />
            <p className="mt-2 text-sm font-bold text-[#101828]">Share the ride</p>
            <p className="mt-0.5 text-xs text-[#667085]">Save money with carpooling.</p>
          </div>
          <div className="rounded-2xl border border-[#eaecf0] bg-white p-4">
            <ShieldCheck className="h-6 w-6 text-[#155eef]" />
            <p className="mt-2 text-sm font-bold text-[#101828]">Travel safely</p>
            <p className="mt-0.5 text-xs text-[#667085]">Verified drivers and riders.</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0f6b47] px-4 py-4 text-white">
          <div>
            <p className="text-sm font-bold">Carpool, Save &amp; Reduce Emissions</p>
            <p className="mt-0.5 text-xs text-[#d1fadf]">A smarter and greener way to travel.</p>
          </div>
          <Leaf className="h-11 w-11 shrink-0 text-[#b7f7cb]" />
        </div>
      </section>

      <section className="space-y-2.5 rounded-2xl border border-[#d6e4ff] bg-[#f5f9ff] p-4">
        <h3 className="text-sm font-bold text-[#101828]">Share a route with nearby riders</h3>
        <p className="text-xs text-[#475467]">
          Post your route, discuss the details, and agree before booking.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#155eef] px-3 py-2.5 text-xs font-semibold text-white active:scale-[0.99]"
            onClick={() => {
              setShowRouteForm(true);
              window.scrollTo({ top: 180, behavior: "smooth" });
            }}
            type="button"
          >
            <PlusCircle className="h-4 w-4" />
            Post a route
          </button>
          <button
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#d6e4ff] bg-white px-3 py-2.5 text-xs font-semibold text-[#155eef] active:scale-[0.99]"
            onClick={() => onNavigate?.("messages")}
            type="button"
          >
            <MessageCircle className="h-4 w-4" />
            Open route chats
          </button>
        </div>
      </section>
    </div>
  );
}
