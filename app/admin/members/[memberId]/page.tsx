import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import AdminHeader from "@/app/admin/_components/admin-header";
import {
  AdminDataUnavailable,
  AdminResultNotice,
  formatAdminDate,
  TableEmpty,
  TableFrame,
} from "@/app/admin/_components/f3-ui";
import { requireAdminPageAccess } from "@/lib/admin/f3-access";
import { loadMemberDetails, loadMemberHistory } from "@/lib/admin/f3-data";
import { firstParam, isUuidString, parsePage, type SearchParams } from "@/lib/admin/f3-validation";
import { reactivateMemberAction, suspendMemberAction } from "../actions";

export default function MemberDetailsPage(props: {
  params: Promise<{ memberId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6"><p role="status">Checking administrator access...</p></main>}>
      <MemberDetailsContent {...props} />
    </Suspense>
  );
}

async function MemberDetailsContent({
  params,
  searchParams,
}: {
  params: Promise<{ memberId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const access = await requireAdminPageAccess();
  const { memberId } = await params;
  if (!isUuidString(memberId)) notFound();
  const query = await searchParams;
  const [member, history] = await Promise.all([
    loadMemberDetails(access.supabase, memberId),
    loadMemberHistory(access.supabase, memberId, parsePage(query.page)),
  ]);
  if (!member || !history) {
    return (
      <>
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6"><AdminHeader /></main>
        <AdminDataUnavailable title="Member details unavailable" retryHref={`/admin/members/${memberId}`} />
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <AdminResultNotice entity="Member status" result={firstParam(query.result)} />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <Link className="font-semibold text-[#18314f] underline" href="/admin/members">Member search</Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#18314f]">Member details</h1>
        <p className="mt-2 break-all text-sm text-slate-600">Member ID: {member.id}</p>
        <p className="mt-3 text-sm text-slate-700">Email and contact information are intentionally not displayed.</p>
      </header>

      <section className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-[#18314f]">Account and membership</h2>
        <dl className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="text-sm text-slate-600">Display name</dt><dd className="mt-1 font-semibold">{member.firstName ?? "Name unavailable"}</dd></div>
          <div><dt className="text-sm text-slate-600">Country</dt><dd className="mt-1 font-semibold">{member.countryCode ?? "—"}</dd></div>
          <div><dt className="text-sm text-slate-600">Account status</dt><dd className="mt-1 font-semibold">{member.accountStatus}</dd></div>
          <div><dt className="text-sm text-slate-600">Profile status</dt><dd className="mt-1 font-semibold">{member.profileStatus}</dd></div>
          <div><dt className="text-sm text-slate-600">Registered</dt><dd className="mt-1 font-semibold">{formatAdminDate(member.createdAt)}</dd></div>
          <div><dt className="text-sm text-slate-600">Last updated</dt><dd className="mt-1 font-semibold">{formatAdminDate(member.updatedAt)}</dd></div>
          <div><dt className="text-sm text-slate-600">Membership status</dt><dd className="mt-1 font-semibold">{member.membershipStatus}</dd></div>
          <div><dt className="text-sm text-slate-600">Membership start</dt><dd className="mt-1 font-semibold">{formatAdminDate(member.membershipStartsAt)}</dd></div>
          <div><dt className="text-sm text-slate-600">Membership expiry</dt><dd className="mt-1 font-semibold">{formatAdminDate(member.membershipExpiresAt)}</dd></div>
          <div><dt className="text-sm text-slate-600">Deletion requested</dt><dd className="mt-1 font-semibold">{member.deletionRequested ? "Yes" : "No"}</dd></div>
        </dl>
        <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          Deletion-request visibility is status-only. No destructive deletion or processing action is available here.
        </p>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <form action={suspendMemberAction} className="space-y-3 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-[#18314f]">Suspend member</h2>
          <input name="memberId" type="hidden" value={member.id} />
          <label className="block text-sm font-medium text-slate-800">
            Reason (required)
            <textarea className="mt-2 min-h-24 w-full rounded-lg border border-slate-300 p-3" maxLength={200} minLength={3} name="reason" required />
          </label>
          <button className="min-h-11 rounded-lg border border-red-700 px-4 font-semibold text-red-800 hover:bg-red-50" type="submit">Suspend account</button>
        </form>
        <form action={reactivateMemberAction} className="space-y-3 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-[#18314f]">Reactivate member</h2>
          <input name="memberId" type="hidden" value={member.id} />
          <label className="block text-sm font-medium text-slate-800">
            Reason (required)
            <textarea className="mt-2 min-h-24 w-full rounded-lg border border-slate-300 p-3" maxLength={200} minLength={3} name="reason" required />
          </label>
          <button className="min-h-11 rounded-lg bg-[#18314f] px-4 font-semibold text-white hover:bg-[#10253e]" type="submit">Reactivate account</button>
        </form>
      </section>

      <section className="space-y-5">
        <div>
          <h2 className="text-2xl font-semibold text-[#18314f]">Member status history</h2>
          <p className="mt-2 text-sm text-slate-600">Administrative state changes and their recorded reasons.</p>
        </div>
        {history.length ? (
          <TableFrame>
            <table className="min-w-full divide-y divide-[#e8e4dc] text-left text-sm">
              <thead className="bg-[#f8f6f1] text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3" scope="col">Action</th>
                  <th className="px-4 py-3" scope="col">Previous status</th>
                  <th className="px-4 py-3" scope="col">Resulting status</th>
                  <th className="px-4 py-3" scope="col">Reason</th>
                  <th className="px-4 py-3" scope="col">Actor</th>
                  <th className="px-4 py-3" scope="col">Time (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e4dc] bg-white">
                {history.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3">{entry.actionType}</td>
                    <td className="px-4 py-3">{entry.previousStatus ?? "—"}</td>
                    <td className="px-4 py-3">{entry.resultingStatus ?? "—"}</td>
                    <td className="px-4 py-3">{entry.reason ?? "—"}</td>
                    <td className="break-all px-4 py-3">{entry.actorId ?? "System"}</td>
                    <td className="whitespace-nowrap px-4 py-3">{formatAdminDate(entry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        ) : <TableEmpty>No member history is available on this page.</TableEmpty>}
        <nav aria-label="Member history pages" className="flex justify-between">
          {parsePage(query.page) > 1 ? <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`?page=${parsePage(query.page) - 1}`}>Previous history</Link> : <span />}
          {history.length === 50 && <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`?page=${parsePage(query.page) + 1}`}>Next history</Link>}
        </nav>
      </section>
    </main>
  );
}
