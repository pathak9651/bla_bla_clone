"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import AuthView from "@/components/AuthView";
import OnboardingView, { LANGUAGE_KEY, loadOnboardingState } from "@/components/OnboardingView";
import { useAuth } from "@/context/AuthContext";

export default function HomePage() {
  const { session, loading, signOut } = useAuth();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState(true);
  const [language, setLanguage] = useState("en");

  useEffect(() => {
    const state = loadOnboardingState();
    setOnboardingComplete(state.complete);
    setLanguage(state.language);
    setOnboardingChecked(true);
  }, []);

  function handleLanguageChange(nextLanguage) {
    setLanguage(nextLanguage);
    try {
      window.localStorage.setItem(LANGUAGE_KEY, nextLanguage);
    } catch (_error) {
      // Ignore storage errors.
    }
  }

  if (loading || !onboardingChecked) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-white">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#e8f1ff] border-t-[#155eef]" />
      </div>
    );
  }

  if (!session?.token && !onboardingComplete) {
    return (
      <OnboardingView
        onComplete={(selectedLanguage) => {
          handleLanguageChange(selectedLanguage);
          setOnboardingComplete(true);
        }}
      />
    );
  }

  if (!session?.token || !session?.user) {
    return <AuthView language={language} />;
  }

  return (
    <AppShell
      language={language}
      onLanguageChange={handleLanguageChange}
      onSignOut={signOut}
      token={session.token}
      user={session.user}
    />
  );
}
