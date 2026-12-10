import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import AdminHeader from "@/app/admin/_components/admin-header";
import {
  AdminDataUnavailable,
  formatAdminDate,
  TableEmpty,
  TableFrame,
} from "@/app/admin/_components/f3-ui";
import { requireAdminPageAccess } from "@/lib/admin/f3-access";
import { loadPaymentHistory } from "@/lib/admin/f3-data";
import { isUuidString, parsePage, type SearchParams } from "@/lib/admin/f3-validation";

export default function PaymentDetailsPage(props: {
  params: Promise<{ paymentId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6"><p role="status">Checking administrator access...</p></main>}>
      <PaymentDetailsContent {...props} />
    </Suspense>
  );
}

async function PaymentDetailsContent({
  params,
  searchParams,
}: {
  params: Promise<{ paymentId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const access = await requireAdminPageAccess();
  const { paymentId } = await params;
  if (!isUuidString(paymentId)) notFound();

  const query = await searchParams;
  const page = Math.min(parsePage(query.page), 201);
  const history = await loadPaymentHistory(access.supabase, paymentId, page);
  if (!history) {
    return (
      <>
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6"><AdminHeader /></main>
        <AdminDataUnavailable
          title="Payment history unavailable"
          retryHref={`/admin/payments/${paymentId}`}
        />
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <Link className="font-semibold text-[#18314f] underline" href="/admin/payments">Payment search</Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#18314f]">Payment event history</h1>
        <p className="mt-2 break-all text-sm text-slate-600">Payment ID: {paymentId}</p>
        <p className="mt-3 text-sm text-slate-700">
          This history contains recorded payment lifecycle audit events. It does not expose private audit notes or provide payment actions.
        </p>
      </header>

      {history.length ? (
        <TableFrame>
          <table className="min-w-full divide-y divide-[#e8e4dc] text-left text-sm">
            <thead className="bg-[#f8f6f1] text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3" scope="col">Event</th>
                <th className="px-4 py-3" scope="col">Actor</th>
                <th className="px-4 py-3" scope="col">Reason code</th>
                <th className="px-4 py-3" scope="col">Time (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e4dc] bg-white">
              {history.map((event) => (
                <tr key={event.id}>
                  <td className="px-4 py-3">{event.eventType}</td>
                  <td className="px-4 py-3">{event.actorId ?? event.actorKind}</td>
                  <td className="px-4 py-3">{event.reasonCode ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatAdminDate(event.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      ) : <TableEmpty>No payment lifecycle events are recorded on this page.</TableEmpty>}

      <nav aria-label="Payment history pages" className="flex justify-between">
        {page > 1 ? <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`/admin/payments/${paymentId}?page=${page - 1}`}>Previous history</Link> : <span />}
        {history.length === 50 && page < 201 && <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`/admin/payments/${paymentId}?page=${page + 1}`}>Next history</Link>}
      </nav>
    </main>
  );
}
