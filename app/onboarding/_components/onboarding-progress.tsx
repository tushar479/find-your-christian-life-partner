"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ONBOARDING_STEPS,
  getStepPath,
  isImplementedOnboardingStep,
} from "@/lib/onboarding/config";

export default function OnboardingProgress() {
  const pathname = usePathname();
  const currentSlug = pathname.split("/").filter(Boolean).at(-1);
  const isProfileSummary = pathname === "/onboarding/review";
  const isPhotoManagement = pathname === "/onboarding/photos";
  const matchedIndex = ONBOARDING_STEPS.findIndex(
    (step) => step.slug === currentSlug,
  );
  const currentIndex = Math.max(0, matchedIndex);
  const currentStep = ONBOARDING_STEPS[currentIndex];
  const progress = ((currentIndex + 1) / ONBOARDING_STEPS.length) * 100;
  const showStepProgress = !isProfileSummary && !isPhotoManagement;

  return (
    <nav
      aria-label="Profile setup progress"
      className="mt-8 rounded-2xl border border-[#e8e4dc] bg-white p-4 shadow-sm sm:p-6"
    >
      {showStepProgress && (
        <>
          <div className="mb-4 flex items-baseline justify-between gap-3 sm:hidden">
            <p className="text-sm font-medium text-[#18314f]">
              Step {currentIndex + 1} of {ONBOARDING_STEPS.length}
            </p>
            <p className="text-right text-sm text-slate-600">
              {currentStep.label}
            </p>
          </div>
          <div
            aria-label={`Step ${currentIndex + 1} of ${ONBOARDING_STEPS.length}`}
            aria-valuemax={ONBOARDING_STEPS.length}
            aria-valuemin={1}
            aria-valuenow={currentIndex + 1}
            className="mb-5 h-2 overflow-hidden rounded-full bg-[#ece9e2] sm:hidden"
            role="progressbar"
          >
            <div
              className="h-full rounded-full bg-[#18314f] transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </>
      )}

      <ol className="hidden grid-cols-7 gap-2 sm:grid">
        {ONBOARDING_STEPS.map((step, index) => {
          const isCurrent = showStepProgress && index === currentIndex;
          const isImplemented = isImplementedOnboardingStep(step.slug);
          const itemClass = isCurrent
            ? "border-[#18314f] bg-[#f1f4f7] text-[#18314f]"
            : isImplemented
              ? "border-[#e8e4dc] bg-white text-slate-700 hover:border-[#c8a562]"
              : "border-[#eeece7] bg-[#faf9f7] text-slate-400";
          const numberClass = isCurrent
            ? "bg-[#18314f] text-white"
            : "bg-[#f0ede6] text-slate-600";
          const contents = (
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${numberClass}`}
              >
                {index + 1}
              </span>
              <span className="text-xs font-medium leading-4">
                {step.shortLabel}
              </span>
            </span>
          );

          return (
            <li
              aria-current={isCurrent ? "step" : undefined}
              className={`rounded-xl border p-2.5 ${itemClass}`}
              key={step.slug}
            >
              {isImplemented && !isCurrent ? (
                <Link
                  aria-label={`Go to ${step.label}`}
                  className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                  href={getStepPath(step.slug)}
                >
                  {contents}
                </Link>
              ) : (
                <span
                  aria-label={
                    isCurrent
                      ? `Current step: ${step.label}`
                      : `${step.label}, not available yet`
                  }
                  className="flex min-h-7 items-center"
                >
                  {contents}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {isProfileSummary && (
        <p
          aria-current="page"
          className="mt-1 rounded-xl border border-[#c8a562] bg-[#fbf8f0] px-3 py-2.5 text-sm font-semibold text-[#18314f] sm:mt-4"
        >
          Profile Summary
        </p>
      )}
      {isPhotoManagement && (
        <p
          aria-current="page"
          className="mt-1 rounded-xl border border-[#c8a562] bg-[#fbf8f0] px-3 py-2.5 text-sm font-semibold text-[#18314f] sm:mt-4"
        >
          Your Profile Photos
        </p>
      )}
    </nav>
  );
}
