"use client";

import { AlertTriangle, CheckCircle2, Eye, Plus, Search, Trash2, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import usePersistedState from "@/lib/usePersistedState";
import {
  approveDriverDocuments,
  createUser,
  deleteUser,
  fetchDriverDocumentPreview,
  fetchDriverDocumentReviews,
  fetchRideAudit,
  fetchRideReports,
  fetchSosAlerts,
  fetchUsers,
  reviewDriverDocument,
  updateSosAlert,
} from "@/lib/api";

export default function AdminView({ token, activeTab }) {
  const [reports, setReports] = useState(null);
  const [users, setUsers] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [audit, setAudit] = useState([]);
  const [sosAlerts, setSosAlerts] = useState([]);
  const [subTab, setSubTab] = usePersistedState("ridego.admin.subTab", "users");
  const [userSearch, setUserSearch] = usePersistedState("ridego.admin.userSearch", "");
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "" });
  const [rejectionReasons, setRejectionReasons] = useState({});
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [reportsData, usersData, docsData, auditData, sosData] = await Promise.all([
        fetchRideReports(token).catch(() => null),
        fetchUsers(token).catch(() => []),
        fetchDriverDocumentReviews(token).catch(() => []),
        fetchRideAudit(token).catch(() => []),
        fetchSosAlerts(token).catch(() => []),
      ]);
      setReports(reportsData);
      setUsers(usersData || []);
      // Drivers without uploads come back as a row with a null document id.
      setDocuments((docsData || []).filter((doc) => doc.id));
      setAudit(auditData || []);
      setSosAlerts(sosData || []);
    } catch (err) {
      setError(err.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreateUser(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!newUser.name.trim() || !newUser.email.trim() || newUser.password.length < 12) {
      setError("Name, email, and a password of at least 12 characters are required.");
      return;
    }
    try {
      await createUser(token, {
        name: newUser.name.trim(),
        email: newUser.email.trim(),
        password: newUser.password,
      });
      setNewUser({ name: "", email: "", password: "" });
      setShowCreateUser(false);
      setNotice("User created.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteUser(userId) {
    setError("");
    setNotice("");
    try {
      await deleteUser(token, userId);
      setNotice("Account removed.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReviewDoc(docId, status) {
    setError("");
    setNotice("");
    const reason = status === "rejected" ? (rejectionReasons[docId] || "Rejected by admin").trim() : "";
    try {
      await reviewDriverDocument(token, docId, status, reason);
      setNotice(`Document marked ${status}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleApproveDriver(driverId) {
    setError("");
    setNotice("");
    try {
      await approveDriverDocuments(token, driverId);
      setNotice("Driver approved!");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePreview(doc) {
    setError("");
    try {
      const url = await fetchDriverDocumentPreview(token, doc.id, doc.mime_type);
      setPreview({ name: doc.original_name || doc.document_type, url, mimeType: doc.mime_type });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSosUpdate(alertId, status) {
    setError("");
    setNotice("");
    try {
      await updateSosAlert(token, alertId, status);
      setNotice(`SOS #${alertId} ${status}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (activeTab === "users") {
    const filteredUsers = users.filter((u) => {
      const q = userSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.role?.toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f2f4f7] p-1">
          {[
            { id: "users", label: `Users (${users.length})` },
            { id: "docs", label: `Documents (${documents.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                subTab === tab.id ? "bg-white text-[#155eef] shadow-sm" : "text-[#667085]"
              }`}
              onClick={() => setSubTab(tab.id)}
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error ? <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">{error}</div> : null}
        {notice ? <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">{notice}</div> : null}

        {subTab === "users" ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
                <input
                  className="w-full rounded-xl border border-[#d0d5dd] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#155eef]"
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search users or roles..."
                  type="text"
                  value={userSearch}
                />
              </div>
              <button
                className="flex shrink-0 items-center gap-1 rounded-xl bg-[#155eef] px-3 py-2 text-xs font-semibold text-white"
                onClick={() => setShowCreateUser((p) => !p)}
                type="button"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            {showCreateUser ? (
              <form className="space-y-2.5 rounded-2xl border border-[#d6e4ff] bg-[#f5f9ff] p-4" onSubmit={handleCreateUser}>
                <p className="text-xs font-bold text-[#101828]">Create new user</p>
                <input
                  className="w-full rounded-lg border border-[#d0d5dd] bg-white px-3 py-2 text-xs"
                  onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Full name"
                  type="text"
                  value={newUser.name}
                />
                <input
                  className="w-full rounded-lg border border-[#d0d5dd] bg-white px-3 py-2 text-xs"
                  onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
                  placeholder="Email address"
                  type="email"
                  value={newUser.email}
                />
                <input
                  className="w-full rounded-lg border border-[#d0d5dd] bg-white px-3 py-2 text-xs"
                  onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Password (12+ characters)"
                  type="password"
                  value={newUser.password}
                />
                <button className="w-full rounded-lg bg-[#155eef] py-2 text-xs font-semibold text-white" type="submit">
                  Create user
                </button>
              </form>
            ) : null}

            <div className="space-y-2.5">
              {filteredUsers.map((u) => (
                <div key={u.id} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#101828]">{u.name}</p>
                      <p className="truncate text-xs text-[#667085]">{u.email}</p>
                      <p className="mt-1 text-xs text-[#475467]">
                        Role: <strong className="capitalize">{u.role}</strong>
                        {u.role === "driver"
                          ? ` · Docs: ${u.approved_documents || 0}/4 · ${u.driver_approved ? "Approved" : "Pending"}`
                          : ""}
                      </p>
                    </div>
                    {u.role !== "admin" ? (
                      <button
                        aria-label={`Delete ${u.name}`}
                        className="rounded-lg p-2 text-[#b42318] hover:bg-[#fef3f2]"
                        onClick={() => handleDeleteUser(u.id)}
                        type="button"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                  {u.role === "driver" && !u.driver_approved && Number(u.approved_documents) === 4 ? (
                    <button
                      className="mt-3 w-full rounded-xl bg-[#12b76a] py-2 text-xs font-semibold text-white"
                      onClick={() => handleApproveDriver(u.id)}
                      type="button"
                    >
                      Approve Driver Account
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {documents.length === 0 ? (
              <p className="rounded-2xl border border-[#eaecf0] bg-white p-8 text-center text-xs text-[#667085]">
                No driver documents submitted yet.
              </p>
            ) : (
              documents.map((doc) => (
                <div key={doc.id} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#101828]">{doc.name || `Driver #${doc.driver_id}`}</p>
                      <p className="text-xs capitalize text-[#667085]">{doc.document_type.replace(/_/g, " ")}</p>
                    </div>
                    <span className="rounded-full bg-[#e8f1ff] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#155eef]">
                      {doc.status}
                    </span>
                  </div>
                  <input
                    className="mt-2.5 w-full rounded-lg border border-[#d0d5dd] bg-[#f8fafc] px-3 py-1.5 text-xs"
                    onChange={(e) => setRejectionReasons((p) => ({ ...p, [doc.id]: e.target.value }))}
                    placeholder="Optional rejection reason..."
                    type="text"
                    value={rejectionReasons[doc.id] || ""}
                  />
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      className="flex items-center gap-1 rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-xs font-semibold text-[#344054]"
                      onClick={() => handlePreview(doc)}
                      type="button"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    <button
                      className="flex items-center gap-1 rounded-lg bg-[#12b76a] px-3 py-1.5 text-xs font-semibold text-white"
                      onClick={() => handleReviewDoc(doc.id, "approved")}
                      type="button"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      className="flex items-center gap-1 rounded-lg bg-[#fef3f2] px-3 py-1.5 text-xs font-semibold text-[#b42318]"
                      onClick={() => handleReviewDoc(doc.id, "rejected")}
                      type="button"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {preview ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="max-h-[90dvh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="truncate text-sm font-bold text-[#101828]">{preview.name}</p>
                <button
                  className="rounded-lg bg-[#f2f4f7] px-3 py-1 text-xs font-semibold"
                  onClick={() => setPreview(null)}
                  type="button"
                >
                  Close
                </button>
              </div>
              {preview.mimeType?.includes("pdf") ? (
                <iframe className="h-96 w-full rounded-xl border" src={preview.url} title={preview.name} />
              ) : (
                <img alt={preview.name} className="w-full rounded-xl object-contain" src={preview.url} />
              )}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const summary = reports?.summary;
  const daily = reports?.daily || [];
  const maxDaily = Math.max(...daily.map((d) => Number(d.rides) + Number(d.bookings)), 1);

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-[#101828]">Admin Overview</h2>
      {error ? <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] p-3 text-xs text-[#067647]">{notice}</div> : null}

      {sosAlerts.length > 0 ? (
        <div className="space-y-2 rounded-2xl border border-[#fecdca] bg-[#fef3f2] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#b42318]">
            <AlertTriangle className="h-4 w-4" />
            SOS Alerts ({sosAlerts.filter((a) => a.status === "open").length} open)
          </div>
          {sosAlerts.slice(0, 5).map((alert) => (
            <div key={alert.id} className="rounded-xl bg-white p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-[#101828]">{alert.user_name} {alert.user_phone ? `· ${alert.user_phone}` : ""}</p>
                <span className="rounded-full bg-[#fef3f2] px-2 py-0.5 text-[10px] font-bold uppercase text-[#b42318]">
                  {alert.status}
                </span>
              </div>
              {alert.pickup_address ? (
                <p className="mt-0.5 text-[#475467]">{alert.pickup_address} → {alert.dropoff_address}</p>
              ) : null}
              {alert.note ? <p className="mt-0.5 text-[#667085]">{alert.note}</p> : null}
              {alert.status !== "resolved" ? (
                <div className="mt-2 flex gap-2">
                  {alert.status === "open" ? (
                    <button
                      className="rounded-lg bg-[#fffaeb] px-2.5 py-1 text-[11px] font-semibold text-[#b54708]"
                      onClick={() => handleSosUpdate(alert.id, "acknowledged")}
                      type="button"
                    >
                      Acknowledge
                    </button>
                  ) : null}
                  <button
                    className="rounded-lg bg-[#ecfdf3] px-2.5 py-1 text-[11px] font-semibold text-[#067647]"
                    onClick={() => handleSosUpdate(alert.id, "resolved")}
                    type="button"
                  >
                    Resolve
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { label: "Total Rides", value: summary?.total_rides ?? 0 },
          { label: "Total Bookings", value: summary?.total_bookings ?? 0 },
          { label: "Confirmed", value: summary?.confirmed_bookings ?? 0 },
          { label: "Passengers", value: summary?.total_users ?? 0 },
          { label: "Drivers", value: summary?.total_drivers ?? 0 },
          { label: "Revenue", value: `₹${summary?.revenue ?? 0}` },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-2xl border border-[#eaecf0] bg-white p-4">
            <p className="text-xs font-medium text-[#667085]">{label}</p>
            <p className="mt-1 text-xl font-bold text-[#101828]">{value}</p>
          </div>
        ))}
      </div>

      {daily.length > 0 ? (
        <div className="rounded-2xl border border-[#eaecf0] bg-white p-4">
          <h3 className="mb-3 text-sm font-bold text-[#101828]">Last 7 Days Activity</h3>
          <div className="grid grid-cols-7 items-end gap-2 pt-2">
            {daily.map((d) => {
              const total = Number(d.rides) + Number(d.bookings);
              const heightPct = Math.max(Math.round((total / maxDaily) * 100), 6);
              const label = new Date(d.report_date).toLocaleDateString(undefined, { weekday: "short" });
              return (
                <div key={d.report_date} className="flex flex-col items-center gap-1">
                  <span className="text-[10px] font-semibold text-[#155eef]">{total}</span>
                  <div className="flex h-20 w-full items-end overflow-hidden rounded-lg bg-[#f2f4f7]">
                    <div
                      className="w-full rounded-t-lg bg-[#155eef] transition-all"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[#667085]">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="space-y-2.5">
        <h3 className="text-sm font-bold text-[#101828]">Recent Ride Audit</h3>
        {audit.length === 0 ? (
          <p className="rounded-2xl border border-[#eaecf0] bg-white p-6 text-center text-xs text-[#667085]">
            No audit events yet.
          </p>
        ) : (
          audit.slice(0, 15).map((e) => (
            <div key={e.id} className="rounded-2xl border border-[#eaecf0] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold capitalize text-[#155eef]">{e.event_type.replace(/_/g, " ")}</p>
                <p className="text-[10px] text-[#98a2b3]">{new Date(e.created_at).toLocaleString()}</p>
              </div>
              <p className="mt-1 text-xs text-[#344054]">
                {e.actor_name || "System"} · {e.origin ? `${e.origin} → ${e.destination}` : `Ride #${e.ride_id}`}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
