import Link from "next/link";
import OnboardingProgress from "@/app/onboarding/_components/onboarding-progress";

type OnboardingShellProps = {
  children: React.ReactNode;
};

export default function OnboardingShell({
  children,
}: OnboardingShellProps) {
  return (
    <main className="min-h-screen bg-[#f8f6f1] px-4 py-6 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-5xl">
        <header className="flex flex-col gap-1 border-b border-[#e7e2d8] pb-5 sm:flex-row sm:items-center sm:justify-between">
          <Link
            className="w-fit rounded-sm text-base font-semibold tracking-tight text-[#18314f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] sm:text-lg"
            href="/"
          >
            Find Your Christian Life Partner
          </Link>
          <p className="text-sm text-slate-600">Private profile setup</p>
        </header>

        <section className="mt-7">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">
                Complete Your Profile
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#18314f] sm:text-3xl">
                Take it one step at a time
              </h1>
            </div>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-600 sm:mt-0 sm:text-right">
              Your draft is private. You can save your progress and return
              whenever you are ready.
            </p>
          </div>
          <OnboardingProgress />
        </section>

        <div className="pb-10 pt-6">{children}</div>

        <footer className="border-t border-[#e7e2d8] py-5 text-center text-xs leading-5 text-slate-500">
          Your individual profile is not publicly viewable.
        </footer>
      </div>
    </main>
  );
}
