"use client";

import { ArrowRight, Car, CheckCircle2, Languages } from "lucide-react";
import { useState } from "react";
import { LANGUAGES, useTranslation } from "@/lib/i18n";

export const ONBOARDING_COMPLETE_KEY = "ridego.web.onboarding.complete";
export const LANGUAGE_KEY = "ridego.web.language";

export function loadOnboardingState() {
  if (typeof window === "undefined") {
    return { complete: true, language: "en" };
  }
  try {
    return {
      complete: window.localStorage.getItem(ONBOARDING_COMPLETE_KEY) === "true",
      language: window.localStorage.getItem(LANGUAGE_KEY) || "en",
    };
  } catch (_error) {
    return { complete: false, language: "en" };
  }
}

export default function OnboardingView({ onComplete }) {
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState("en");
  const t = useTranslation(language);

  function finish() {
    try {
      window.localStorage.setItem(LANGUAGE_KEY, language);
      window.localStorage.setItem(ONBOARDING_COMPLETE_KEY, "true");
    } catch (_error) {
      // Ignore storage errors.
    }
    onComplete(language);
  }

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-white px-6 py-10 sm:mx-auto sm:max-w-md sm:border-x sm:border-[#eaecf0]">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        {step < 2 ? (
          <>
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#155eef] text-white shadow-lg shadow-[#155eef]/25">
              <Car className="h-14 w-14" />
            </div>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-[#155eef]">RideGo</h1>
            <h2 className="mt-6 text-2xl font-extrabold text-[#101828]">
              {step === 0 ? t.welcome : t.aboutTitle}
            </h2>
            <p className="mt-2.5 max-w-xs text-sm leading-relaxed text-[#667085]">
              {step === 0 ? t.welcomeSubtitle : t.aboutBody}
            </p>
          </>
        ) : (
          <div className="w-full">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#e8f1ff] text-[#155eef]">
              <Languages className="h-8 w-8" />
            </div>
            <h2 className="mt-5 text-2xl font-extrabold text-[#101828]">{t.chooseLanguage}</h2>
            <p className="mt-1.5 text-sm text-[#667085]">{t.languageSubtitle}</p>
            <div className="mt-6 space-y-2.5">
              {LANGUAGES.map((option) => {
                const selected = language === option.code;
                return (
                  <button
                    key={option.code}
                    onClick={() => setLanguage(option.code)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-4 text-left transition ${
                      selected
                        ? "border-[#155eef] bg-[#e8f1ff]"
                        : "border-[#d6e4ff] bg-white"
                    }`}
                    type="button"
                  >
                    <div>
                      <p className="text-base font-bold text-[#101828]">{option.nativeLabel}</p>
                      <p className="text-xs text-[#667085]">{option.label}</p>
                    </div>
                    {selected ? <CheckCircle2 className="h-5 w-5 text-[#155eef]" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="safe-bottom space-y-4">
        <div className="flex items-center justify-center gap-2">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className={`h-2 rounded-full transition-all ${
                index === step ? "w-6 bg-[#155eef]" : "w-2 bg-[#d6e4ff]"
              }`}
            />
          ))}
        </div>
        <button
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#155eef] py-3.5 text-base font-bold text-white shadow-sm active:scale-[0.99]"
          onClick={() => (step === 2 ? finish() : setStep(step + 1))}
          type="button"
        >
          {step === 0 ? t.next : step === 1 ? t.getStarted : t.continue}
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
