import Link from "next/link";

export default function OnboardingDataMessage({
  title,
  message,
  retryHref,
}: {
  title: string;
  message: string;
  retryHref: string;
}) {
  return (
    <section
      aria-labelledby="onboarding-data-message-heading"
      className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-8"
      role="alert"
    >
      <h2
        className="text-xl font-semibold text-[#18314f]"
        id="onboarding-data-message-heading"
      >
        {title}
      </h2>
      <p className="mt-2 leading-6 text-slate-700">{message}</p>
      <Link
        className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-4 py-2.5 font-semibold text-white hover:bg-[#10253e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
        href={retryHref}
      >
        Try again
      </Link>
    </section>
  );
}
