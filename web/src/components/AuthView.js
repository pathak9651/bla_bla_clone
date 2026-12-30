"use client";

import { ArrowRight, Car, Eye, EyeOff, User } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { requestPasswordReset, resetPassword } from "@/lib/api";
import { useTranslation } from "@/lib/i18n";

export default function AuthView({ language = "en" }) {
  const t = useTranslation(language);
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("user");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (mode === "signin") {
      if (!email.trim() || !password) {
        setError("Email and password are required.");
        return;
      }
      setSubmitting(true);
      try {
        await signIn(email.trim(), password);
      } catch (err) {
        setError(err.message);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === "signup") {
      if (!name.trim() || !email.trim() || !phone.trim() || password.length < 12) {
        setError("Name, email, phone, and a password of at least 12 characters are required.");
        return;
      }
      setSubmitting(true);
      try {
        await signUp({ name: name.trim(), email: email.trim(), password, role, phone: phone.trim() });
      } catch (err) {
        setError(err.message);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === "reset") {
      if (!/^\d{6}$/.test(otp) || password.length < 12) {
        setError("Enter the 6-digit OTP and a password of at least 12 characters.");
        return;
      }
      setSubmitting(true);
      try {
        await resetPassword(email.trim(), otp.trim(), password);
        setPassword("");
        setOtp("");
        setMode("signin");
        setNotice("Password reset successfully. You can now sign in.");
      } catch (err) {
        setError(err.message);
      } finally {
        setSubmitting(false);
      }
    }
  }

  async function handleForgotPassword() {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      setMode("reset");
      setNotice("OTP sent to your email address.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-white px-5 py-8 sm:bg-[#f8fafc]">
      <div className="w-full max-w-md sm:rounded-3xl sm:border sm:border-[#eaecf0] sm:bg-white sm:p-8 sm:shadow-sm">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#155eef] text-white shadow-md shadow-[#155eef]/20">
            <Car className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[#101828]">RideGo</h1>
          <p className="mt-1.5 text-sm text-[#667085]">
            {mode === "signup"
              ? "Create your passenger or driver account"
              : mode === "reset"
                ? "Enter the 6-digit code sent to your email"
                : "Share the journey. Go farther together."}
          </p>
        </div>

        <form className="space-y-3.5" onSubmit={handleSubmit}>
          {mode === "signup" ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#344054]">Full name</label>
                <input
                  autoComplete="name"
                  className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-4 py-3 text-sm text-[#101828] outline-none transition focus:border-[#155eef] focus:bg-white focus:ring-2 focus:ring-[#155eef]/15"
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  type="text"
                  value={name}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#344054]">Mobile number</label>
                <input
                  autoComplete="tel"
                  className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-4 py-3 text-sm text-[#101828] outline-none transition focus:border-[#155eef] focus:bg-white focus:ring-2 focus:ring-[#155eef]/15"
                  inputMode="tel"
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  type="tel"
                  value={phone}
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#344054]">Register as</span>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { value: "user", label: "Passenger", Icon: User },
                    { value: "driver", label: "Driver", Icon: Car },
                  ].map(({ value, label, Icon }) => {
                    const active = role === value;
                    return (
                      <button
                        key={value}
                        onClick={() => setRole(value)}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition ${
                          active
                            ? "border-[#155eef] bg-[#e8f1ff] text-[#155eef]"
                            : "border-[#eaecf0] bg-[#f8fafc] text-[#667085]"
                        }`}
                        type="button"
                      >
                        <Icon className="h-4 w-4" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#344054]">Email address</label>
            <input
              autoComplete="email"
              className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-4 py-3 text-sm text-[#101828] outline-none transition focus:border-[#155eef] focus:bg-white focus:ring-2 focus:ring-[#155eef]/15"
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              type="email"
              value={email}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#344054]">
              {mode === "reset" ? "New password (12+ chars)" : "Password"}
            </label>
            <div className="relative">
              <input
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-4 py-3 pr-11 text-sm text-[#101828] outline-none transition focus:border-[#155eef] focus:bg-white focus:ring-2 focus:ring-[#155eef]/15"
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signin" ? "Enter password" : "At least 12 characters"}
                type={showPassword ? "text" : "password"}
                value={password}
              />
              <button
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085]"
                onClick={() => setShowPassword((prev) => !prev)}
                type="button"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === "reset" ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#344054]">6-digit OTP</label>
              <input
                className="w-full rounded-xl border border-[#d0d5dd] bg-[#f8fafc] px-4 py-3 text-sm tracking-widest text-[#101828] outline-none transition focus:border-[#155eef] focus:bg-white focus:ring-2 focus:ring-[#155eef]/15"
                inputMode="numeric"
                maxLength={6}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                type="text"
                value={otp}
              />
            </div>
          ) : null}

          {error ? (
            <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] px-3.5 py-2.5 text-xs font-medium text-[#b42318]">
              {error}
            </div>
          ) : null}

          {notice ? (
            <div className="rounded-xl border border-[#abefc6] bg-[#ecfdf3] px-3.5 py-2.5 text-xs font-medium text-[#067647]">
              {notice}
            </div>
          ) : null}

          <button
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#155eef] px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#004eeb] active:scale-[0.99] disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting
              ? "Please wait..."
              : mode === "signup"
                ? "Create account"
                : mode === "reset"
                  ? "Reset password"
                  : "Sign in"}
            {!submitting ? <ArrowRight className="h-4 w-4" /> : null}
          </button>
        </form>

        <div className="mt-5 flex flex-col items-center gap-3">
          {mode === "signin" ? (
            <button
              className="text-xs font-semibold text-[#155eef] hover:underline"
              onClick={handleForgotPassword}
              type="button"
            >
              Forgot password?
            </button>
          ) : null}

          <button
            className="w-full rounded-xl border border-[#d6e4ff] bg-[#f5f9ff] px-4 py-2.5 text-sm font-semibold text-[#155eef] transition hover:bg-[#e8f1ff]"
            onClick={() => {
              setError("");
              setNotice("");
              setMode((prev) => (prev === "signup" ? "signin" : "signup"));
            }}
            type="button"
          >
            {mode === "signup" ? "Already have an account? Sign in" : "New to RideGo? Create account"}
          </button>
        </div>
      </div>
    </div>
  );
}
