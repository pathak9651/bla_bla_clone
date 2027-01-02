"use client";

import { ChevronRight, FileText, X } from "lucide-react";
import { useState } from "react";
import useBackClose from "@/lib/useBackClose";

const TERMS_SECTIONS = [
  {
    title: "1. Platform role",
    body: "RideGo is a technology platform that helps users discover rides and communicate with drivers. RideGo does not own, operate, inspect, or control vehicles and is not a transportation provider.",
  },
  {
    title: "2. Travel and accident risk",
    body: "Travel is undertaken at your own risk. RideGo is not responsible for accidents, injuries, death, vehicle damage, delays, route changes, traffic violations, or any loss arising from a vehicle, driver, passenger, or journey. Users must use their own judgment and follow applicable safety and traffic laws.",
  },
  {
    title: "3. Theft, forgery, and unlawful conduct",
    body: "RideGo is not responsible for theft, loss, damage, forgery, identity misuse, false documents, fraud, misrepresentation, or other unlawful acts committed by users, drivers, passengers, or third parties. Do not upload forged documents or use another person's identity. Suspected unlawful activity should be reported to the appropriate authorities and RideGo support.",
  },
  {
    title: "4. User and driver responsibilities",
    body: "Users must provide accurate account information and behave respectfully. Drivers are responsible for having a valid licence, registration, insurance, permits, a safe vehicle, and any legally required approvals. Drivers must not accept passengers when they are impaired, unsafe to drive, or unable to comply with the law.",
  },
  {
    title: "5. Verification limitations",
    body: "Document review and account approval are administrative checks and are not a guarantee of a person's identity, character, driving ability, vehicle condition, or safety. Always verify details independently before travelling.",
  },
  {
    title: "6. Emergency and complaints",
    body: "For an emergency, contact local emergency services first. Use RideGo support for platform complaints, safety reports, or account concerns. RideGo may suspend accounts or cooperate with lawful investigations.",
  },
  {
    title: "7. Acceptance",
    body: "By using RideGo, you confirm that you have read these terms, understand the risks, and agree to use the platform lawfully and responsibly. These terms should be reviewed by qualified legal counsel for the applicable jurisdiction.",
  },
];

export default function TermsModal({ label = "Terms and conditions" }) {
  const [open, setOpen] = useState(false);

  useBackClose(open, () => setOpen(false), "terms-modal");

  return (
    <>
      <button
        className="flex w-full items-center justify-between py-3 text-left"
        onClick={() => setOpen(true)}
        type="button"
      >
        <div className="flex items-center gap-3">
          <FileText className="h-5 w-5 text-[#155eef]" />
          <span className="text-sm font-medium text-[#101828]">{label}</span>
        </div>
        <ChevronRight className="h-4 w-4 text-[#98a2b3]" />
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-[#eaecf0] px-5 py-4">
              <h3 className="text-base font-bold text-[#101828]">RideGo Terms and Conditions</h3>
              <button
                aria-label="Close terms"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#f2f4f7]"
                onClick={() => setOpen(false)}
                type="button"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
              <p className="text-xs text-[#667085]">Effective date: November 2, 2026</p>
              <div className="rounded-xl bg-[#e8f1ff] p-3 text-xs leading-relaxed text-[#101828]">
                Please read these terms carefully before booking, offering, or joining a ride.
              </div>
              {TERMS_SECTIONS.map((section) => (
                <div key={section.title}>
                  <h4 className="font-bold text-[#101828]">{section.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#475467]">{section.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
