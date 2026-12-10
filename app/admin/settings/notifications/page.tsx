import { Suspense } from "react";
import Link from "next/link";
import AdminHeader from "@/app/admin/_components/admin-header";
import { requireAdminPageAccess } from "@/lib/admin/f3-access";

const IN_APP_EVENTS = [
  "interest_received",
  "interest_accepted",
  "new_message",
  "contact_sharing_request",
  "contact_sharing_accepted",
] as const;

export default function AdminNotificationsPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6"><p role="status">Checking administrator access...</p></main>}>
      <AdminNotificationsContent />
    </Suspense>
  );
}

async function AdminNotificationsContent() {
  await requireAdminPageAccess();

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">Administrator settings</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">Notifications</h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Notification capabilities are shown accurately; this page does not send or configure messages.
        </p>
      </header>
      <nav aria-label="Administrator settings" className="flex flex-wrap gap-3">
        <Link className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700" href="/admin/settings/integrations">Integrations</Link>
        <Link className="min-h-11 rounded-lg border border-[#18314f] px-4 py-2 font-semibold text-[#18314f]" href="/admin/settings/notifications" aria-current="page">Notifications</Link>
      </nav>
      <section className="space-y-4 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-[#18314f]">In-app notification events</h2>
        <p className="text-sm leading-6 text-slate-700">F2-B supports these in-app event types:</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {IN_APP_EVENTS.map((event) => (
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-sm" key={event}>{event}</li>
          ))}
        </ul>
      </section>
      <section className="grid gap-5 md:grid-cols-2">
        <article className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="text-xl font-semibold text-amber-950">Email delivery — not configured</h2>
          <p className="mt-3 text-sm leading-6 text-amber-950">
            The repository has no email delivery provider. Email notifications and administrator invitation delivery are not operational.
          </p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="text-xl font-semibold text-amber-950">SMS delivery — not configured</h2>
          <p className="mt-3 text-sm leading-6 text-amber-950">
            Twilio Verify is used for OTP verification only; it is not SMS notification delivery. No outbound notification messages are sent here.
          </p>
        </article>
      </section>
      <p className="rounded-xl border border-blue-200 bg-blue-50 p-5 text-sm leading-6 text-blue-950">
        No live provider switching, outbound email, or outbound SMS controls are available.
      </p>
    </main>
  );
}
