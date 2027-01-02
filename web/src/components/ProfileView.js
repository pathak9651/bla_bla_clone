"use client";

import {
  Bell,
  Camera,
  ChevronRight,
  Download,
  KeyRound,
  Languages,
  LogOut,
  MapPin,
  ShieldCheck,
  User,
} from "lucide-react";
import { useEffect, useState } from "react";
import { usePwaInstall } from "@/components/InstallPrompt";
import SafetyPanel from "@/components/SafetyPanel";
import TermsModal from "@/components/TermsModal";
import { changePassword, fetchProfilePicture, uploadProfilePicture } from "@/lib/api";
import { useTranslation } from "@/lib/i18n";
import { compressImageTo30KB, formatFileSize } from "@/lib/imageCompress";

const DEFAULT_PREFS = {
  notificationsEnabled: true,
  locationEnabled: true,
};

export default function ProfileView({
  token,
  user,
  onSignOut,
  language = "en",
  onLanguageChange,
}) {
  const t = useTranslation(language);
  const { canPrompt, isInstalled, triggerInstall } = usePwaInstall();
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchProfilePicture(token)
      .then((data) => {
        if (active && data?.base64) {
          setAvatarUrl(`data:${data.mimeType || "image/jpeg"};base64,${data.base64}`);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`ridego.web.preferences.${user.id}`);
      if (saved) {
        setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(saved) });
      }
    } catch (_error) {
      // Ignore storage errors.
    }
  }, [user.id]);

  function togglePref(key) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      window.localStorage.setItem(`ridego.web.preferences.${user.id}`, JSON.stringify(next));
    } catch (_error) {
      // Ignore storage errors.
    }
  }

  function handleLanguageToggle() {
    const nextLang = language === "en" ? "hi" : "en";
    onLanguageChange?.(nextLang);
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setMessage("");
    setUploading(true);
    try {
      const compressed = await compressImageTo30KB(file);
      await uploadProfilePicture(token, compressed.file);
      const data = await fetchProfilePicture(token);
      if (data?.base64) {
        setAvatarUrl(`data:${data.mimeType || "image/jpeg"};base64,${data.base64}`);
      }
      setMessage(
        `Profile picture updated (${formatFileSize(compressed.originalSizeBytes)} → ${formatFileSize(compressed.compressedSizeBytes)}).`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!currentPassword || newPassword.length < 12) {
      setError("Enter your current password and a new password of at least 12 characters.");
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword(token, currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setMessage("Password changed successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#eaecf0] bg-white p-5">
        <div className="flex items-center gap-4">
          <div className="relative">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#d6e4ff] bg-[#e8f1ff]">
              {avatarUrl ? (
                <img alt={user.name} className="h-full w-full object-cover" src={avatarUrl} />
              ) : (
                <User className="h-7 w-7 text-[#155eef]" />
              )}
            </div>
            <label
              aria-label="Upload profile picture"
              className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#155eef] text-white shadow"
            >
              <Camera className="h-3.5 w-3.5" />
              <input
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={handleAvatarChange}
                type="file"
              />
            </label>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-bold text-[#101828]">{user.name}</h2>
            <p className="truncate text-xs text-[#667085]">{user.email}</p>
            {user.phone ? <p className="text-xs text-[#667085]">{user.phone}</p> : null}
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#e8f1ff] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#155eef]">
              <ShieldCheck className="h-3 w-3" />
              {user.role === "driver"
                ? user.driver_approved
                  ? "Approved Driver"
                  : "Driver (Pending approval)"
                : user.role}
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318]">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] px-3.5 py-2.5 text-xs text-[#067647]">
          {message}
        </div>
      ) : null}

      <div className="rounded-2xl border border-[#eaecf0] bg-white px-5 py-2">
        <p className="pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-[#667085]">
          {t.preferences}
        </p>

        <div className="flex items-center justify-between border-b border-[#eaecf0] py-3">
          <div className="flex items-center gap-3">
            <Bell className="h-5 w-5 text-[#155eef]" />
            <span className="text-sm font-medium text-[#101828]">{t.notifications}</span>
          </div>
          <button
            aria-label="Toggle notifications"
            className={`relative h-6 w-11 rounded-full transition ${
              prefs.notificationsEnabled ? "bg-[#155eef]" : "bg-[#d0d5dd]"
            }`}
            onClick={() => togglePref("notificationsEnabled")}
            type="button"
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                prefs.notificationsEnabled ? "left-5" : "left-0.5"
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-[#eaecf0] py-3">
          <div className="flex items-center gap-3">
            <MapPin className="h-5 w-5 text-[#155eef]" />
            <span className="text-sm font-medium text-[#101828]">{t.locationServices}</span>
          </div>
          <button
            aria-label="Toggle location services"
            className={`relative h-6 w-11 rounded-full transition ${
              prefs.locationEnabled ? "bg-[#155eef]" : "bg-[#d0d5dd]"
            }`}
            onClick={() => togglePref("locationEnabled")}
            type="button"
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                prefs.locationEnabled ? "left-5" : "left-0.5"
              }`}
            />
          </button>
        </div>

        <button
          className="flex w-full items-center justify-between border-b border-[#eaecf0] py-3 text-left"
          onClick={handleLanguageToggle}
          type="button"
        >
          <div className="flex items-center gap-3">
            <Languages className="h-5 w-5 text-[#155eef]" />
            <span className="text-sm font-medium text-[#101828]">{t.language}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#667085]">
            <span>{language === "hi" ? "हिन्दी" : "English"}</span>
            <ChevronRight className="h-4 w-4 text-[#98a2b3]" />
          </div>
        </button>

        <TermsModal label={t.terms} />

        {!isInstalled && user.role !== "admin" ? (
          <button
            className="flex w-full items-center justify-between border-t border-[#eaecf0] py-3 text-left"
            onClick={async () => {
              const outcome = await triggerInstall();
              if (outcome === "manual") {
                setMessage("Open browser menu (⋮) → Install app / Add to Home screen to install RideGo.");
              }
            }}
            type="button"
          >
            <div className="flex items-center gap-3">
              <Download className="h-5 w-5 text-[#155eef]" />
              <span className="text-sm font-medium text-[#101828]">
                {canPrompt ? "Install RideGo App" : "Add RideGo to Home Screen"}
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-[#98a2b3]" />
          </button>
        ) : null}
      </div>

      <SafetyPanel initialGender={user.gender} token={token} />

      <form
        className="space-y-3 rounded-2xl border border-[#eaecf0] bg-white p-5"
        onSubmit={handlePasswordSubmit}
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#101828]">
          <KeyRound className="h-4 w-4 text-[#155eef]" />
          {t.passwordSecurity}
        </div>
        <input
          className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="Current password"
          type="password"
          value={currentPassword}
        />
        <input
          className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-3.5 py-2.5 text-sm outline-none focus:border-[#155eef] focus:bg-white"
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="New password (min 12 chars)"
          type="password"
          value={newPassword}
        />
        <button
          className="w-full rounded-xl bg-[#155eef] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          disabled={savingPassword}
          type="submit"
        >
          {savingPassword ? "Updating..." : "Update password"}
        </button>
      </form>

      <button
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#fecdca] bg-[#fef3f2] px-4 py-3 text-sm font-semibold text-[#b42318]"
        onClick={onSignOut}
        type="button"
      >
        <LogOut className="h-4 w-4" />
        {t.signOut}
      </button>
    </div>
  );
}
