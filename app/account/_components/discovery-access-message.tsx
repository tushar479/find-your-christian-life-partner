import Link from "next/link";
import type { DashboardState } from "@/lib/member/dashboard";

const stateMessages: Record<
  Exclude<DashboardState, "active" | "temporary_access">,
  { title: string; description: string; href?: string; link?: string }
> = {
  incomplete: {
    title: "Complete your profile first",
    description:
      "Member discovery is available after your profile is approved and your membership is active.",
    href: "/account",
    link: "Return to overview",
  },
  under_review: {
    title: "Profile review is in progress",
    description:
      "Discovery becomes available after approval and an active paid membership.",
  },
  changes_required: {
    title: "Profile updates are required",
    description:
      "Complete the requested changes and resubmit your profile before using discovery.",
    href: "/onboarding/review",
    link: "Review requested changes",
  },
  membership_payment_required: {
    title: "Membership activation is required",
    description:
      "Your profile is approved, but discovery remains locked until the annual membership is activated.",
    href: "/account/membership",
    link: "View membership",
  },
  expired: {
    title: "Membership renewal is required",
    description:
      "Your paid membership has expired. Renewal is not available in this phase.",
  },
  scheduled: {
    title: "Your membership period has not started",
    description:
      "Discovery will become available when your membership entitlement is active.",
  },
  membership_inactive: {
    title: "An active paid membership is required",
    description:
      "Member discovery is available only to approved members with an active paid membership.",
    href: "/account/membership",
    link: "View membership",
  },
  suspended: {
    title: "Your account is suspended",
    description: "Member discovery is unavailable while your account is suspended.",
  },
  restricted: {
    title: "Member discovery is unavailable",
    description:
      "This account status does not currently allow member discovery.",
  },
};

export default function DiscoveryAccessMessage({
  state,
}: {
  state: DashboardState;
}) {
  if (state === "active" || state === "temporary_access") {
    return null;
  }

  const message = stateMessages[state];
  return (
    <section
      aria-labelledby="discovery-access-heading"
      className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7"
    >
      <h2
        className="font-serif text-2xl font-semibold"
        id="discovery-access-heading"
      >
        {message.title}
      </h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
        {message.description}
      </p>
      {message.href && message.link && (
        <Link
          className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-[#d6c49e] px-4 py-2 text-sm font-semibold hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
          href={message.href}
        >
          {message.link}
        </Link>
      )}
    </section>
  );
}
