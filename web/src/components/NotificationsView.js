"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/api";

export default function NotificationsView({ token, onUnreadChange }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await fetchNotifications(token);
      setItems(data || []);
      if (onUnreadChange) {
        onUnreadChange((data || []).filter((n) => !n.read_at).length);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, onUnreadChange]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRead(id) {
    try {
      await markNotificationRead(token, id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReadAll() {
    try {
      await markAllNotificationsRead(token);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const unreadCount = items.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#101828]">Notifications</h2>
          <p className="text-xs text-[#667085]">{unreadCount} unread updates</p>
        </div>
        {unreadCount > 0 ? (
          <button
            className="flex items-center gap-1.5 rounded-lg bg-[#e8f1ff] px-3 py-2 text-xs font-semibold text-[#155eef]"
            onClick={handleReadAll}
            type="button"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="py-10 text-center text-sm text-[#667085]">Loading notifications...</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-[#eaecf0] bg-white px-4 py-12 text-center">
          <Bell className="mb-2 h-8 w-8 text-[#98a2b3]" />
          <p className="text-sm font-semibold text-[#344054]">No notifications yet</p>
          <p className="mt-1 text-xs text-[#667085]">Booking updates and alerts will appear here.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const unread = !item.read_at;
            return (
              <button
                key={item.id}
                onClick={() => unread && handleRead(item.id)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  unread
                    ? "border-[#d6e4ff] bg-[#f5f9ff]"
                    : "border-[#eaecf0] bg-white"
                }`}
                type="button"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-[#101828]">{item.title}</p>
                  {unread ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#155eef]" /> : null}
                </div>
                <p className="mt-1 text-xs text-[#475467]">{item.message}</p>
                <p className="mt-2 text-[11px] text-[#98a2b3]">
                  {new Date(item.created_at).toLocaleString()}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
