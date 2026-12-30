"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getCurrentUser, login as loginApi, register as registerApi } from "@/lib/api";
import { clearStoredSession, loadStoredSession, saveStoredSession } from "@/lib/session";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const saved = loadStoredSession();
    if (!saved?.token) {
      setLoading(false);
      return undefined;
    }
    getCurrentUser(saved.token)
      .then((user) => {
        if (!active) return;
        const nextSession = { token: saved.token, user };
        setSession(nextSession);
        saveStoredSession(nextSession);
      })
      .catch(() => {
        clearStoredSession();
        if (active) setSession(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const data = await loginApi(email, password);
    setSession(data);
    saveStoredSession(data);
    return data;
  }, []);

  const signUp = useCallback(async ({ name, email, password, role, phone }) => {
    const data = await registerApi(name, email, password, role, phone);
    setSession(data);
    saveStoredSession(data);
    return data;
  }, []);

  const signOut = useCallback(() => {
    setSession(null);
    clearStoredSession();
  }, []);

  const refreshUser = useCallback(async () => {
    if (!session?.token) return null;
    const user = await getCurrentUser(session.token);
    const nextSession = { ...session, user };
    setSession(nextSession);
    saveStoredSession(nextSession);
    return user;
  }, [session]);

  return (
    <AuthContext.Provider value={{ session, loading, signIn, signUp, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
