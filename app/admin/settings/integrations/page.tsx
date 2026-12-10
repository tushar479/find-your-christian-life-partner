import { Suspense } from "react";
import Link from "next/link";
import AdminHeader from "@/app/admin/_components/admin-header";
import { getIntegrationStatuses } from "@/lib/admin/integration-status";
import { requireAdminPageAccess } from "@/lib/admin/f3-access";

export default function AdminIntegrationsPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6"><p role="status">Checking administrator access...</p></main>}>
      <AdminIntegrationsContent />
    </Suspense>
  );
}

async function AdminIntegrationsContent() {
  await requireAdminPageAccess();
  const integrations = getIntegrationStatuses(process.env);

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">Administrator settings</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">Integrations</h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          This page reports environment configuration only. A present environment value is never proof of a working or verified connection.
        </p>
      </header>
      <nav aria-label="Administrator settings" className="flex flex-wrap gap-3">
        <Link className="min-h-11 rounded-lg border border-[#18314f] px-4 py-2 font-semibold text-[#18314f]" href="/admin/settings/integrations" aria-current="page">Integrations</Link>
        <Link className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700" href="/admin/settings/notifications">Notifications</Link>
      </nav>
      <section className="grid gap-5 md:grid-cols-2" aria-label="Integration configuration statuses">
        {integrations.map((integration) => (
          <article className="space-y-4 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm" key={integration.name}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="text-xl font-semibold text-[#18314f]">{integration.name}</h2>
              <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-sm font-medium text-amber-950">{integration.status}</span>
            </div>
            <ul className="list-inside list-disc space-y-2 text-sm leading-6 text-slate-700">
              {integration.details.map((detail) => <li key={detail}>{detail}</li>)}
            </ul>
            {integration.name === "Stripe" && (
              <p className="text-sm text-slate-600">Secret keys and webhook signing secrets are never displayed.</p>
            )}
            {integration.name === "Twilio Verify" && (
              <p className="text-sm text-slate-600">Tokens and API secrets are never displayed; SID values above are masked.</p>
            )}
          </article>
        ))}
      </section>
      <p className="rounded-xl border border-blue-200 bg-blue-50 p-5 text-sm leading-6 text-blue-950">
        Live provider switching and external messages are not available from this panel. Test a provider only through its separately approved workflow.
      </p>
    </main>
  );
}
