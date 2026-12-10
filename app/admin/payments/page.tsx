import { Suspense } from "react";
import Link from "next/link";
import AdminHeader from "@/app/admin/_components/admin-header";
import {
  AdminDataUnavailable,
  AdminResultNotice,
  formatAdminDate,
  formatMinorAmount,
  TableEmpty,
  TableFrame,
} from "@/app/admin/_components/f3-ui";
import { requireAdminPageAccess } from "@/lib/admin/f3-access";
import { loadCountryMismatchReviews, loadPayments } from "@/lib/admin/f3-data";
import {
  firstParam,
  isUuidString,
  pageHref,
  parseChoice,
  parsePage,
  parseText,
  parseUtcDate,
  type SearchParams,
} from "@/lib/admin/f3-validation";
import { updateCountryMismatchReviewAction } from "./actions";

const PAYMENT_STATUSES = [
  "created",
  "pending",
  "paid",
  "failed",
  "cancelled",
  "refunded",
  "partially_refunded",
  "disputed",
] as const;
const PAYMENT_TYPES = ["registration", "membership"] as const;
const MEMBERSHIP_STATUSES = ["active", "scheduled", "expired", "inactive", "none"] as const;
const REFUND_STATUSES = ["created", "pending", "succeeded", "failed", "cancelled"] as const;
const DISPUTE_STATUSES = ["open", "won", "lost"] as const;
const REVIEW_STATUSES = ["pending", "additional_info_required", "refund_recommended", "closed"] as const;

function paymentFilter(
  params: SearchParams,
  name: string,
  options: readonly string[],
): string | null {
  return parseChoice(params[name], options);
}

export default function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6"><p role="status">Checking administrator access...</p></main>}>
      <AdminPaymentsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminPaymentsContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const access = await requireAdminPageAccess();
  const params = await searchParams;
  const page = parsePage(params.page);
  const startDate = parseUtcDate(params.startDate);
  const endDate = parseUtcDate(params.endDate, true);
  const memberIdText = firstParam(params.memberId);
  const memberId = isUuidString(memberIdText) ? memberIdText : null;
  const rawCurrency = firstParam(params.currency).trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : null;
  const rawProvider = firstParam(params.provider).trim().toLowerCase();
  const provider = /^[a-z][a-z0-9_-]{0,63}$/.test(rawProvider) ? rawProvider : null;
  const filterArgs = {
    p_status: paymentFilter(params, "status", PAYMENT_STATUSES),
    p_payment_type: paymentFilter(params, "paymentType", PAYMENT_TYPES),
    p_membership_status: paymentFilter(params, "membershipStatus", MEMBERSHIP_STATUSES),
    p_refund_status: paymentFilter(params, "refundStatus", REFUND_STATUSES),
    p_dispute_status: paymentFilter(params, "disputeStatus", DISPUTE_STATUSES),
    p_currency: currency,
    p_provider: provider,
    p_start_date: startDate,
    p_end_date: endDate,
    p_search: parseText(params.search),
    p_member_user_id: memberId,
    p_page: page,
    p_page_size: 25,
  };
  const reviewStatus = paymentFilter(params, "reviewStatus", REVIEW_STATUSES);
  const [payments, reviews] = await Promise.all([
    loadPayments(access.supabase, filterArgs),
    loadCountryMismatchReviews(
      access.supabase,
      reviewStatus,
      parsePage(params.reviewPage),
    ),
  ]);
  if (!payments || !reviews) {
    return (
      <>
        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6"><AdminHeader /></main>
        <AdminDataUnavailable title="Payment operations unavailable" retryHref="/admin/payments" />
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">Administrator</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">Payments and country reviews</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700">
          Search is bounded to 25 payments per page. This page provides review visibility only; it does not refund payments or mutate payment status.
        </p>
      </header>
      <AdminResultNotice entity="Country-mismatch review" result={firstParam(params.result)} />

      <section className="space-y-5 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-[#18314f]">Payment search</h2>
        <form action="/admin/payments" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Payment ID, member ID, checkout or payment reference</span>
            <input className="min-h-11 w-full rounded-lg border border-slate-300 px-3" defaultValue={firstParam(params.search)} maxLength={200} name="search" type="search" />
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Payment status</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={filterArgs.p_status ?? ""} name="status"><option value="">All statuses</option>{PAYMENT_STATUSES.map((v) => <option key={v} value={v}>{v}</option>)}</select>
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Payment type</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={filterArgs.p_payment_type ?? ""} name="paymentType"><option value="">All types</option>{PAYMENT_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}</select>
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Membership status</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={filterArgs.p_membership_status ?? ""} name="membershipStatus"><option value="">All statuses</option>{MEMBERSHIP_STATUSES.map((v) => <option key={v} value={v}>{v}</option>)}</select>
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Refund status</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={filterArgs.p_refund_status ?? ""} name="refundStatus"><option value="">All statuses</option>{REFUND_STATUSES.map((v) => <option key={v} value={v}>{v}</option>)}</select>
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Dispute status</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={filterArgs.p_dispute_status ?? ""} name="disputeStatus"><option value="">All statuses</option>{DISPUTE_STATUSES.map((v) => <option key={v} value={v}>{v}</option>)}</select>
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Currency</span>
            <input className="min-h-11 w-full rounded-lg border border-slate-300 px-3 uppercase" defaultValue={currency ?? ""} maxLength={3} name="currency" pattern="[A-Za-z]{3}" />
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Provider</span>
            <input className="min-h-11 w-full rounded-lg border border-slate-300 px-3" defaultValue={provider ?? ""} maxLength={64} name="provider" />
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Created from (UTC)</span>
            <input className="min-h-11 w-full rounded-lg border border-slate-300 px-3" defaultValue={firstParam(params.startDate)} name="startDate" type="date" />
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Created through (UTC)</span>
            <input className="min-h-11 w-full rounded-lg border border-slate-300 px-3" defaultValue={firstParam(params.endDate)} name="endDate" type="date" />
          </label>
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Member user ID (optional)</span>
            <input className="min-h-11 w-full rounded-lg border border-slate-300 px-3" defaultValue={memberIdText} name="memberId" />
          </label>
          <button className="min-h-11 self-end rounded-lg bg-[#18314f] px-4 font-semibold text-white" type="submit">Search payments</button>
        </form>

        {payments.length ? (
          <TableFrame>
            <table className="min-w-[1500px] divide-y divide-[#e8e4dc] text-left text-sm">
              <thead className="bg-[#f8f6f1] text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3" scope="col">Payment / member</th>
                  <th className="px-4 py-3" scope="col">Provider references</th>
                  <th className="px-4 py-3" scope="col">Type / amount</th>
                  <th className="px-4 py-3" scope="col">Payment status</th>
                  <th className="px-4 py-3" scope="col">Created / paid</th>
                  <th className="px-4 py-3" scope="col">Membership</th>
                  <th className="px-4 py-3" scope="col">Refund</th>
                  <th className="px-4 py-3" scope="col">Dispute</th>
                  <th className="px-4 py-3" scope="col">Country verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e4dc] bg-white">
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="px-4 py-3"><Link className="block break-all font-medium text-[#18314f] underline" href={`/admin/payments/${payment.id}`}>{payment.id}</Link><Link className="mt-1 block break-all text-[#18314f] underline" href={`/admin/members/${payment.memberId}`}>Member {payment.memberId}</Link></td>
                    <td className="max-w-72 px-4 py-3"><span className="block">{payment.provider}</span><span className="mt-1 block break-all">Checkout: {payment.checkoutSessionId ?? "—"}</span><span className="mt-1 block break-all">Payment: {payment.paymentIntentId ?? "—"}</span></td>
                    <td className="px-4 py-3">{payment.paymentType}<span className="mt-1 block font-semibold">{formatMinorAmount(payment.amountMinor, payment.currency)}</span></td>
                    <td className="px-4 py-3">{payment.status}</td>
                    <td className="whitespace-nowrap px-4 py-3"><span className="block">{formatAdminDate(payment.createdAt)}</span><span className="mt-1 block">Paid: {formatAdminDate(payment.paidAt)}</span></td>
                    <td className="px-4 py-3">{payment.membershipStatus}<span className="mt-1 block">Quote country: {payment.quoteCountryCode ?? "—"}</span></td>
                    <td className="px-4 py-3"><span className="block">{formatMinorAmount(payment.refundedAmountMinor, payment.currency)}</span><span className="mt-1 block">{payment.refundStatuses.join(", ") || "No refunds recorded"}</span></td>
                    <td className="px-4 py-3">{payment.disputeStatuses.join(", ") || "No disputes"}</td>
                    <td className="px-4 py-3"><span className="block">Verified country: {payment.verifiedCountryCode ?? "—"}</span><span className="mt-1 block">{formatAdminDate(payment.countryVerifiedAt)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        ) : <TableEmpty>No payments matched the selected filters.</TableEmpty>}
        <nav aria-label="Payment search pages" className="flex justify-between">
          {page > 1 ? <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={pageHref(params, "page", page - 1)}>Previous payments</Link> : <span />}
          {payments.length === 25 && <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={pageHref(params, "page", page + 1)}>Next payments</Link>}
        </nav>
      </section>

      <section className="space-y-5 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <div>
          <h2 className="text-2xl font-semibold text-[#18314f]">Country-mismatch review queue</h2>
          <p className="mt-2 text-sm text-slate-600">Review status controls do not issue refunds or change payment status.</p>
        </div>
        <form action="/admin/payments" className="flex flex-wrap items-end gap-3">
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>Review status</span>
            <select className="min-h-11 rounded-lg border border-slate-300 bg-white px-3" defaultValue={reviewStatus ?? ""} name="reviewStatus"><option value="">All review statuses</option>{REVIEW_STATUSES.map((v) => <option key={v} value={v}>{v}</option>)}</select>
          </label>
          <button className="min-h-11 rounded-lg border border-[#18314f] px-4 font-semibold text-[#18314f]" type="submit">Filter queue</button>
        </form>
        {reviews.length ? (
          <div className="space-y-5">
            {reviews.map((review) => (
              <article className="space-y-4 rounded-xl border border-[#e8e4dc] p-5" key={review.paymentId}>
                <h3 className="break-all text-lg font-semibold text-[#18314f]">Payment {review.paymentId}</h3>
                <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  <div><dt className="text-slate-600">Member</dt><dd className="mt-1 break-all"><Link className="text-[#18314f] underline" href={`/admin/members/${review.memberId}`}>{review.memberId}</Link></dd></div>
                  <div><dt className="text-slate-600">Provider payment reference</dt><dd className="mt-1 break-all">{review.paymentReference ?? "—"}</dd></div>
                  <div><dt className="text-slate-600">Payment status</dt><dd className="mt-1">{review.paymentStatus}</dd></div>
                  <div><dt className="text-slate-600">Quote country / verified country</dt><dd className="mt-1">{review.quoteCountryCode} / {review.verifiedCountryCode}</dd></div>
                  <div><dt className="text-slate-600">Quoted amount</dt><dd className="mt-1">{formatMinorAmount(review.quoteAmountMinor, review.quoteCurrency)}</dd></div>
                  <div><dt className="text-slate-600">Payment amount</dt><dd className="mt-1">{formatMinorAmount(review.amountMinor, review.currency)}</dd></div>
                  <div><dt className="text-slate-600">Country verified</dt><dd className="mt-1">{formatAdminDate(review.countryVerifiedAt)}</dd></div>
                  <div><dt className="text-slate-600">Review status</dt><dd className="mt-1">{review.reviewStatus}</dd></div>
                  <div><dt className="text-slate-600">Last reviewed</dt><dd className="mt-1">{formatAdminDate(review.reviewedAt)}{review.reviewerId ? ` by ${review.reviewerId}` : ""}</dd></div>
                  <div className="sm:col-span-2 lg:col-span-3"><dt className="text-slate-600">Recorded reason</dt><dd className="mt-1">{review.reason ?? "—"}</dd></div>
                </dl>
                <form action={updateCountryMismatchReviewAction} className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-[1fr_2fr_auto]">
                  <input name="paymentId" type="hidden" value={review.paymentId} />
                  <label className="space-y-2 text-sm font-medium text-slate-800">
                    <span>Review status</span>
                    <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={review.reviewStatus} name="reviewStatus">
                      {REVIEW_STATUSES.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </label>
                  <label className="space-y-2 text-sm font-medium text-slate-800">
                    <span>Reason (required)</span>
                    <input className="min-h-11 w-full rounded-lg border border-slate-300 px-3" maxLength={200} minLength={3} name="reason" required />
                  </label>
                  <button className="min-h-11 self-end rounded-lg bg-[#18314f] px-4 font-semibold text-white" type="submit">Save review</button>
                </form>
              </article>
            ))}
          </div>
        ) : <TableEmpty>No country-mismatch reviews matched this status.</TableEmpty>}
        <nav aria-label="Country-mismatch review pages" className="flex justify-between">
          {parsePage(params.reviewPage) > 1 ? <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={pageHref(params, "reviewPage", parsePage(params.reviewPage) - 1)}>Previous reviews</Link> : <span />}
          {reviews.length === 25 && <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={pageHref(params, "reviewPage", parsePage(params.reviewPage) + 1)}>Next reviews</Link>}
        </nav>
      </section>
    </main>
  );
}
