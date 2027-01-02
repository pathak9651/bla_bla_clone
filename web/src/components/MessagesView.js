"use client";

import { ArrowLeft, Headphones, MessageCircle, Send, Users } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  discoverRideChatRooms,
  fetchChatConversations,
  fetchChatMessages,
  fetchRideChatMessages,
  fetchRideChatRooms,
  fetchSupportConversations,
  fetchSupportMessages,
  joinRideChatRoom,
  sendChatMessage,
  sendRideChatMessage,
  sendSupportMessage,
} from "@/lib/api";
import { SOCKET_URL } from "@/lib/config";
import useBackClose from "@/lib/useBackClose";
import usePersistedState from "@/lib/usePersistedState";

export default function MessagesView({ token, user }) {
  const [channel, setChannel] = usePersistedState("ridego.messages.channel", "bookings");
  const [bookings, setBookings] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [discoveries, setDiscoveries] = useState([]);
  const [supportThreads, setSupportThreads] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const socketRef = useRef(null);
  const endRef = useRef(null);

  useBackClose(Boolean(active), () => setActive(null), "chat-thread");

  const loadLists = useCallback(async () => {
    setError("");
    try {
      if (channel === "bookings") {
        setBookings((await fetchChatConversations(token)) || []);
      } else if (channel === "groups") {
        const [joined, available] = await Promise.all([
          fetchRideChatRooms(token),
          discoverRideChatRooms(token),
        ]);
        setRooms(joined || []);
        setDiscoveries(available || []);
      } else {
        setSupportThreads((await fetchSupportConversations(token)) || []);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [channel, token]);

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: { token }, autoConnect: true });
    socketRef.current = socket;

    socket.on("new_message", (msg) => {
      if (active?.type === "bookings" && active.id === msg.conversation_id) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    });
    socket.on("new_ride_chat_message", (msg) => {
      if (active?.type === "groups" && active.id === msg.room_id) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    });
    socket.on("new_support_message", (msg) => {
      if (active?.type === "support" && active.id === msg.conversation_id) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [token, active?.id, active?.type]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function openThread(type, item) {
    setError("");
    setActive({ type, id: item.id, title: item.title });
    setMessages([]);
    try {
      if (type === "bookings") {
        socketRef.current?.emit("join_conversation", item.id);
        setMessages((await fetchChatMessages(token, item.id)) || []);
      } else if (type === "groups") {
        socketRef.current?.emit("join_ride_chat", item.id);
        setMessages((await fetchRideChatMessages(token, item.id)) || []);
      } else {
        socketRef.current?.emit("join_support", item.id);
        setMessages((await fetchSupportMessages(token, item.id)) || []);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleJoinRoom(room) {
    setError("");
    try {
      await joinRideChatRoom(token, room.id);
      await loadLists();
      await openThread("groups", { id: room.id, title: `${room.origin} → ${room.destination}` });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSend(event) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !active) return;
    setSending(true);
    setError("");
    try {
      let sent;
      if (active.type === "bookings") {
        sent = await sendChatMessage(token, active.id, trimmed);
      } else if (active.type === "groups") {
        sent = await sendRideChatMessage(token, active.id, trimmed);
      } else {
        sent = await sendSupportMessage(token, active.id, trimmed);
      }
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setText("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  if (active) {
    return (
      <div className="flex h-[calc(100dvh-11rem)] flex-col overflow-hidden rounded-2xl border border-[#eaecf0] bg-white">
        <div className="flex items-center gap-2.5 border-b border-[#eaecf0] px-4 py-3">
          <button
            aria-label="Back to conversations"
            className="rounded-lg p-1.5 text-[#344054] hover:bg-[#f2f4f7]"
            onClick={() => setActive(null)}
            type="button"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <p className="truncate text-sm font-bold text-[#101828]">{active.title}</p>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#f8fafc] p-4">
          {messages.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#667085]">No messages yet. Say hello!</p>
          ) : (
            messages.map((msg) => {
              const mine = Number(msg.sender_id) === Number(user.id);
              return (
                <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm ${
                      mine
                        ? "rounded-br-sm bg-[#155eef] text-white"
                        : "rounded-bl-sm border border-[#eaecf0] bg-white text-[#101828]"
                    }`}
                  >
                    {!mine && msg.sender_name ? (
                      <p className="mb-0.5 text-[10px] font-semibold text-[#155eef]">{msg.sender_name}</p>
                    ) : null}
                    <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                    <p className={`mt-1 text-[10px] ${mine ? "text-blue-100" : "text-[#98a2b3]"}`}>
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {error ? <p className="bg-[#fef3f2] px-3 py-1.5 text-xs text-[#b42318]">{error}</p> : null}

        <form className="flex items-center gap-2 border-t border-[#eaecf0] bg-white p-2.5" onSubmit={handleSend}>
          <input
            className="flex-1 rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a message..."
            type="text"
            value={text}
          />
          <button
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#155eef] text-white disabled:opacity-50"
            disabled={sending || !text.trim()}
            type="submit"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#f2f4f7] p-1">
        {[
          { key: "bookings", label: "Rides", Icon: MessageCircle },
          { key: "groups", label: "Groups", Icon: Users },
          { key: "support", label: "Support", Icon: Headphones },
        ].map(({ key, label, Icon }) => (
          <button
            key={key}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              channel === key ? "bg-white text-[#155eef] shadow-sm" : "text-[#667085]"
            }`}
            onClick={() => setChannel(key)}
            type="button"
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">
          {error}
        </div>
      ) : null}

      {channel === "bookings" ? (
        bookings.length === 0 ? (
          <p className="rounded-2xl border border-[#eaecf0] bg-white p-8 text-center text-xs text-[#667085]">
            No active booking chats yet. Book or receive a ride request to start chatting.
          </p>
        ) : (
          <div className="space-y-2.5">
            {bookings.map((c) => {
              const title = `${c.origin} → ${c.destination}`;
              const peer = user.role === "driver" ? c.passenger_name : c.driver_name;
              return (
                <button
                  key={c.id}
                  onClick={() => openThread("bookings", { id: c.id, title })}
                  className="w-full rounded-2xl border border-[#eaecf0] bg-white p-4 text-left transition hover:border-[#d6e4ff]"
                  type="button"
                >
                  <p className="text-sm font-semibold text-[#101828]">{title}</p>
                  <p className="mt-0.5 text-xs text-[#155eef]">{peer}</p>
                  {c.last_message ? (
                    <p className="mt-1 truncate text-xs text-[#667085]">{c.last_message}</p>
                  ) : null}
                </button>
              );
            })}
          </div>
        )
      ) : null}

      {channel === "groups" ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#667085]">Your group chats</h3>
            {rooms.length === 0 ? (
              <p className="rounded-2xl border border-[#eaecf0] bg-white p-5 text-center text-xs text-[#667085]">
                No joined group chats yet.
              </p>
            ) : (
              rooms.map((room) => (
                <button
                  key={room.id}
                  onClick={() => openThread("groups", { id: room.id, title: `${room.origin} → ${room.destination}` })}
                  className="w-full rounded-2xl border border-[#eaecf0] bg-white p-4 text-left hover:border-[#d6e4ff]"
                  type="button"
                >
                  <p className="text-sm font-semibold text-[#101828]">
                    {room.origin} → {room.destination}
                  </p>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    {room.last_message || "Tap to open conversation"}
                  </p>
                </button>
              ))
            )}
          </div>

          {discoveries.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#667085]">Discover route chats</h3>
              {discoveries.map((room) => (
                <div
                  key={room.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#eaecf0] bg-white p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#101828]">
                      {room.origin} → {room.destination}
                    </p>
                    <p className="text-xs text-[#667085]">
                      {room.owner_name} · {new Date(room.departure_time).toLocaleString()}
                    </p>
                  </div>
                  <button
                    className="shrink-0 rounded-lg bg-[#e8f1ff] px-3 py-1.5 text-xs font-semibold text-[#155eef]"
                    onClick={() => handleJoinRoom(room)}
                    type="button"
                  >
                    Join
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {channel === "support" ? (
        supportThreads.length === 0 ? (
          <p className="rounded-2xl border border-[#eaecf0] bg-white p-8 text-center text-xs text-[#667085]">
            No support conversations available.
          </p>
        ) : (
          <div className="space-y-2.5">
            {supportThreads.map((t) => (
              <button
                key={t.id}
                onClick={() =>
                  openThread("support", {
                    id: t.id,
                    title: user.role === "admin" ? t.requester_name || "Support chat" : "RideGo Support",
                  })
                }
                className="w-full rounded-2xl border border-[#eaecf0] bg-white p-4 text-left hover:border-[#d6e4ff]"
                type="button"
              >
                <p className="text-sm font-semibold text-[#101828]">
                  {user.role === "admin" ? t.requester_name || t.user_name || "Support thread" : "RideGo Support"}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#667085]">
                  {t.last_message || "Tap to message RideGo support"}
                </p>
              </button>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
