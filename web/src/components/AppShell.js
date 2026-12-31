"use client";

import { Bell, Car, Home, MessageCircle, User, Users } from "lucide-react";
import { useState } from "react";
import AdminView from "@/components/AdminView";
import DriverView from "@/components/DriverView";
import InstallPrompt from "@/components/InstallPrompt";
import MessagesView from "@/components/MessagesView";
import NotificationsView from "@/components/NotificationsView";
import PassengerView from "@/components/PassengerView";
import ProfileView from "@/components/ProfileView";
import { useTranslation } from "@/lib/i18n";

export default function AppShell({ token, user, onSignOut, language = "en", onLanguageChange }) {
  const [activeTab, setActiveTab] = useState("home");
  const [unreadCount, setUnreadCount] = useState(0);
  const t = useTranslation(language);

  const tabs =
    user.role === "admin"
      ? [
          { id: "home", label: t.overview, Icon: Home },
          { id: "users", label: t.users, Icon: Users },
          { id: "messages", label: t.support, Icon: MessageCircle },
          { id: "notifications", label: t.alerts, Icon: Bell, badge: unreadCount },
          { id: "profile", label: t.profile, Icon: User },
        ]
      : [
          { id: "home", label: user.role === "driver" ? t.publish : t.search, Icon: Home },
          { id: "rides", label: t.rides, Icon: Car },
          { id: "messages", label: t.chat, Icon: MessageCircle },
          { id: "notifications", label: t.alerts, Icon: Bell, badge: unreadCount },
          { id: "profile", label: t.profile, Icon: User },
        ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#f8fafc]">
      <header className="safe-top sticky top-0 z-30 border-b border-[#eaecf0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#155eef] text-white">
              <Car className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold leading-none text-[#101828]">RideGo</p>
              <p className="mt-0.5 text-[10px] font-medium capitalize text-[#667085]">
                {user.role} workspace
              </p>
            </div>
          </div>
          <span className="max-w-[140px] truncate rounded-full bg-[#f2f4f7] px-3 py-1 text-xs font-medium text-[#344054]">
            {user.name}
          </span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl">
        <InstallPrompt />
      </div>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-24 pt-4">
        {activeTab === "messages" ? (
          <MessagesView token={token} user={user} />
        ) : activeTab === "notifications" ? (
          <NotificationsView onUnreadChange={setUnreadCount} token={token} />
        ) : activeTab === "profile" ? (
          <ProfileView
            language={language}
            onLanguageChange={onLanguageChange}
            onSignOut={onSignOut}
            token={token}
            user={user}
          />
        ) : user.role === "admin" ? (
          <AdminView activeTab={activeTab} token={token} />
        ) : user.role === "driver" ? (
          <DriverView activeTab={activeTab} token={token} user={user} />
        ) : (
          <PassengerView
            activeTab={activeTab}
            onNavigate={setActiveTab}
            token={token}
            userId={user.id}
          />
        )}
      </main>

      <nav className="safe-bottom fixed bottom-0 left-0 right-0 z-30 border-t border-[#eaecf0] bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {tabs.map(({ id, label, Icon, badge }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
                  active ? "text-[#155eef]" : "text-[#667085]"
                }`}
                type="button"
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {badge > 0 ? (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#b42318] px-1 text-[9px] font-bold text-white">
                      {badge > 9 ? "9+" : badge}
                    </span>
                  ) : null}
                </div>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
