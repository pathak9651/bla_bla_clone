"use client";

import { AlertTriangle, CheckCircle2, Copy, Link2, Share2, Users, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  confirmSharedMemberShare,
  createSharedInvite,
  createTripShareLink,
  fetchSharedRideDetails,
  paySharedMemberShare,
  triggerSosAlert,
} from "@/lib/api";
import useBackClose from "@/lib/useBackClose";

export default function SharedRideDetailsModal({ token, rideId, userId, onClose }) {
  const [data, setData] = useState(null);
  const [inviteUrl, setInviteUrl] = useState("");
  const [trackUrl, setTrackUrl] = useState("");
  const [payMethod, setPayMethod] = useState("upi");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useBackClose(true, onClose, "shared-ride-modal");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetchSharedRideDetails(token, rideId);
      setData(res);
      if (res.invite?.code && typeof window !== "undefined") {
        setInviteUrl(`${window.location.origin}/join/${res.invite.code}`);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [token, rideId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleEnableShare() {
    setError("");
    try {
      const res = await createSharedInvite(token, rideId, { maxRiders: 4 });
      const url = `${window.location.origin}${res.joinPath}`;
      setInviteUrl(url);
      setNotice("Invite link ready! Share it with friends.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleShareLiveTrip() {
    setError("");
    try {
      const res = await createTripShareLink(token, rideId);
      const url = `${window.location.origin}${res.trackPath}`;
      setTrackUrl(url);
      navigator.clipboard?.writeText(url).catch(() => {});
      setNotice("Live trip tracking link copied for family!");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleConfirmShare(memberId) {
    setError("");
    try {
      await confirmSharedMemberShare(token, rideId, memberId);
      setNotice("Your fare share is confirmed.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePay(memberId) {
    setError("");
    try {
      await paySharedMemberShare(token, rideId, memberId, payMethod);
      setNotice(`Payment marked as paid via ${payMethod.toUpperCase()}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSos() {
    try {
      await triggerSosAlert(token, { scheduledRideId: rideId, note: "SOS from shared ride" });
      setNotice("SOS alert sent to RideGo Admin!");
    } catch (err) {
      setError(err.message);
    }
  }

  const members = data?.members || [];
  const ride = data?.ride;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#eaecf0] px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#155eef]" />
            <h3 className="text-base font-bold text-[#101828]">Shared Ride &amp; Split</h3>
          </div>
          <button aria-label="Close" className="rounded-lg p-1.5 hover:bg-[#f2f4f7]" onClick={onClose} type="button">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs">
          {error ? <p className="rounded-xl bg-[#fef3f2] p-3 text-[#b42318]">{error}</p> : null}
          {notice ? <p className="rounded-xl bg-[#ecfdf3] p-3 text-[#067647]">{notice}</p> : null}

          {!inviteUrl ? (
            <button
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#155eef] py-2.5 text-xs font-semibold text-white"
              onClick={handleEnableShare}
              type="button"
            >
              <Link2 className="h-4 w-4" />
              Create Invite Link for Friends
            </button>
          ) : (
            <div className="space-y-1.5 rounded-xl border border-[#d6e4ff] bg-[#f5f9ff] p-3">
              <p className="font-bold text-[#101828]">Invite link</p>
              <div className="flex items-center gap-2">
                <input className="flex-1 rounded-lg border bg-white px-2.5 py-1.5 text-[11px]" readOnly value={inviteUrl} />
                <button
                  className="flex items-center gap-1 rounded-lg bg-[#155eef] px-3 py-1.5 text-white"
                  onClick={() => {
                    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
                    setNotice("Invite link copied!");
                  }}
                  type="button"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
            </div>
          )}

          {ride?.backup_driver_name ? (
            <p className="rounded-xl bg-[#ecfdf3] px-3 py-2 text-[11px] font-medium text-[#067647]">
              Backup driver standby: <strong>{ride.backup_driver_name}</strong>
            </p>
          ) : null}

          <div className="space-y-2">
            <p className="font-bold text-[#101828]">Riders &amp; Fare Split ({members.length})</p>
            {members.map((m) => {
              const isMe = Number(m.user_id) === Number(userId);
              return (
                <div key={m.id} className="space-y-1.5 rounded-xl border border-[#eaecf0] bg-[#f8fafc] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#101828]">
                      #{m.pickup_order} {m.user_name} {isMe ? "(You)" : ""}
                    </span>
                    <span className="rounded-full bg-[#e8f1ff] px-2 py-0.5 text-[10px] font-semibold capitalize text-[#155eef]">
                      {m.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-[#475467]">{m.pickup_address} → {m.dropoff_address}</p>
                  <div className="flex items-center justify-between font-semibold">
                    <span>{m.distance_km} km</span>
                    <span className="text-[#155eef]">Share: ₹{m.fare_share} ({m.payment_status})</span>
                  </div>
                  {m.boarding_otp ? (
                    <div className="rounded-lg border border-[#d6e4ff] bg-white px-3 py-1.5 text-center">
                      <span className="text-[10px] text-[#667085]">Your Boarding OTP: </span>
                      <span className="text-sm font-extrabold tracking-widest text-[#155eef]">{m.boarding_otp}</span>
                    </div>
                  ) : null}
                  {isMe && m.status === "pending_confirm" ? (
                    <button
                      className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#12b76a] py-1.5 font-semibold text-white"
                      onClick={() => handleConfirmShare(m.id)}
                      type="button"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm my ₹{m.fare_share} share
                    </button>
                  ) : null}
                  {isMe && m.payment_status !== "paid" && m.status !== "cancelled" ? (
                    <div className="flex gap-2 pt-1">
                      <select
                        className="rounded-lg border border-[#d0d5dd] bg-white px-2 py-1 text-[11px]"
                        onChange={(e) => setPayMethod(e.target.value)}
                        value={payMethod}
                      >
                        <option value="upi">UPI</option>
                        <option value="card">Card</option>
                        <option value="cash">Cash</option>
                      </select>
                      <button
                        className="flex-1 rounded-lg bg-[#155eef] py-1.5 font-semibold text-white"
                        onClick={() => handlePay(m.id)}
                        type="button"
                      >
                        Pay my share
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              className="flex items-center justify-center gap-1 rounded-xl border border-[#d6e4ff] bg-[#f5f9ff] py-2.5 font-semibold text-[#155eef]"
              onClick={handleShareLiveTrip}
              type="button"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share Live Trip
            </button>
            <button
              className="flex items-center justify-center gap-1 rounded-xl bg-[#b42318] py-2.5 font-semibold text-white"
              onClick={handleSos}
              type="button"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              SOS
            </button>
          </div>
          {trackUrl ? (
            <p className="break-all rounded-lg bg-[#f8fafc] p-2 text-[10px] text-[#475467]">
              Tracking link: {trackUrl}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
