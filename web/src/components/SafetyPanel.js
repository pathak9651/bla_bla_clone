"use client";

import { AlertTriangle, Phone, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  addEmergencyContact,
  deleteEmergencyContact,
  fetchEmergencyContacts,
  triggerSosAlert,
  updateSafetyProfile,
} from "@/lib/api";

export default function SafetyPanel({ token, initialGender = "" }) {
  const [contacts, setContacts] = useState([]);
  const [gender, setGender] = useState(initialGender || "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relationship, setRelationship] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setContacts((await fetchEmergencyContacts(token)) || []);
    } catch (err) {
      setError(err.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleGenderChange(value) {
    setError("");
    setNotice("");
    try {
      await updateSafetyProfile(token, value || null);
      setGender(value);
      setNotice("Safety profile updated.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddContact(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!name.trim() || !phone.trim()) {
      setError("Name and phone number are required.");
      return;
    }
    try {
      await addEmergencyContact(token, { name, phone, relationship });
      setName("");
      setPhone("");
      setRelationship("");
      setNotice("Emergency contact saved.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteEmergencyContact(token, id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSos() {
    setError("");
    setNotice("");
    try {
      await triggerSosAlert(token, { note: "Triggered from Safety Center" });
      setNotice("SOS Alert sent to RideGo Admin. Call 112 for immediate emergency help.");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[#eaecf0] bg-white p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold text-[#101828]">
          <ShieldCheck className="h-4 w-4 text-[#155eef]" />
          Safety &amp; Emergency
        </div>
        <a
          className="inline-flex items-center gap-1 rounded-lg bg-[#fef3f2] px-2.5 py-1 text-xs font-bold text-[#b42318]"
          href="tel:112"
        >
          <Phone className="h-3 w-3" />
          Call 112
        </a>
      </div>

      {error ? <p className="rounded-xl bg-[#fef3f2] p-2.5 text-xs text-[#b42318]">{error}</p> : null}
      {notice ? <p className="rounded-xl bg-[#ecfdf3] p-2.5 text-xs text-[#067647]">{notice}</p> : null}

      <button
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#b42318] py-2.5 text-xs font-bold text-white active:scale-[0.99]"
        onClick={handleSos}
        type="button"
      >
        <AlertTriangle className="h-4 w-4" />
        Send Emergency SOS Alert
      </button>

      <div className="space-y-1">
        <label className="text-xs font-semibold text-[#344054]">
          Gender (for Women-only shared rides)
        </label>
        <select
          className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3 py-2 text-xs"
          onChange={(e) => handleGenderChange(e.target.value)}
          value={gender}
        >
          <option value="">Not specified</option>
          <option value="female">Female</option>
          <option value="male">Male</option>
          <option value="other">Other</option>
          <option value="prefer_not_to_say">Prefer not to say</option>
        </select>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold text-[#344054]">Emergency Contacts ({contacts.length})</p>
        {contacts.map((c) => (
          <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#eaecf0] bg-[#f8fafc] px-3 py-2">
            <div className="text-xs">
              <p className="font-semibold text-[#101828]">{c.name} {c.relationship ? `(${c.relationship})` : ""}</p>
              <p className="text-[#667085]">{c.phone}</p>
            </div>
            <button
              aria-label={`Delete ${c.name}`}
              className="p-1.5 text-[#b42318]"
              onClick={() => handleDelete(c.id)}
              type="button"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        <form className="grid grid-cols-2 gap-2 pt-1" onSubmit={handleAddContact}>
          <input
            className="rounded-lg border border-[#d0d5dd] px-2.5 py-2 text-xs"
            onChange={(e) => setName(e.target.value)}
            placeholder="Contact name"
            value={name}
          />
          <input
            className="rounded-lg border border-[#d0d5dd] px-2.5 py-2 text-xs"
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone number"
            value={phone}
          />
          <input
            className="col-span-2 rounded-lg border border-[#d0d5dd] px-2.5 py-2 text-xs"
            onChange={(e) => setRelationship(e.target.value)}
            placeholder="Relationship (e.g. Mom, Friend)"
            value={relationship}
          />
          <button
            className="col-span-2 flex items-center justify-center gap-1 rounded-lg bg-[#e8f1ff] py-2 text-xs font-semibold text-[#155eef]"
            type="submit"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Emergency Contact
          </button>
        </form>
      </div>
    </div>
  );
}
