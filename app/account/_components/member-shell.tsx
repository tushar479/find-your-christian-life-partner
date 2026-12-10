import Link from "next/link";
import type { ReactNode } from "react";
import LogoutButton from "@/app/account/logout-button";

const activeLinks = [
  { href: "/account", label: "Overview" },
  { href: "/account/profile", label: "My Profile" },
  { href: "/account/profile/edit", label: "Edit Profile" },
  { href: "/onboarding/photos", label: "Manage Photos" },
  { href: "/account/preferences", label: "Partner Preferences" },
  { href: "/account/discover", label: "Search Profiles" },
  { href: "/account/matches", label: "Recommended Matches" },
  { href: "/account/interests/sent", label: "Interests Sent" },
  { href: "/account/interests/received", label: "Interests Received" },
  { href: "/account/connections", label: "Accepted Connections" },
  { href: "/account/messages", label: "Messages" },
  { href: "/account/contact-sharing", label: "Contact Sharing" },
  { href: "/account/notifications", label: "Notifications" },
  { href: "/account/blocked", label: "Blocked Members" },
  { href: "/account/membership", label: "Membership" },
  { href: "/account/settings", label: "Settings" },
];

const futureLinks = ["Favorites"];

type MemberShellProps = {
  title: string;
  description?: string;
  email?: string | null;
  children: ReactNode;
};

export default function MemberShell({
  title,
  description,
  email,
  children,
}: MemberShellProps) {
  return (
    <div className="min-h-screen bg-[#f8f6f1] text-[#18314f]">
      <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:px-8 lg:py-10">
        <aside className="rounded-2xl border border-[#e7e1d6] bg-white p-4 shadow-sm lg:sticky lg:top-6 lg:h-fit">
          <Link className="font-serif text-xl font-semibold" href="/account">
            Member Dashboard
          </Link>
          {email && (
            <p className="mt-2 break-all text-xs text-slate-500">{email}</p>
          )}
          <nav aria-label="Member dashboard" className="mt-5">
            <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
              {activeLinks.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium hover:bg-[#f8f6f1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                    href={href}
                  >
                    {label}
                  </Link>
                </li>
              ))}
              {futureLinks.map((label) => (
                <li key={label}>
                  <span
                    aria-disabled="true"
                    className="flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-500"
                  >
                    {label}
                    <span className="ml-2 text-xs">Coming soon</span>
                  </span>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-4 border-t border-[#e7e1d6] pt-3">
            <LogoutButton />
          </div>
        </aside>

        <main className="min-w-0">
          <header className="mb-6">
            <h1 className="font-serif text-3xl font-semibold sm:text-4xl">
              {title}
            </h1>
            {description && (
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
                {description}
              </p>
            )}
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}
