import { Suspense } from "react";
import Link from "next/link";
import AdminHeader from "@/app/admin/_components/admin-header";
import {
  AdminDataUnavailable,
  AdminResultNotice,
  formatAdminDate,
  TableEmpty,
  TableFrame,
} from "@/app/admin/_components/f3-ui";
import { requireAdminPageAccess } from "@/lib/admin/f3-access";
import { loadMembers } from "@/lib/admin/f3-data";
import {
  firstParam,
  parseChoice,
  parsePage,
  parseText,
  type SearchParams,
} from "@/lib/admin/f3-validation";

const ACCOUNT_STATUSES = [
  "pending",
  "active",
  "suspended",
  "deletion_requested",
  "deleted",
] as const;
const PROFILE_STATUSES = [
  "draft",
  "incomplete",
  "payment_pending",
  "under_review",
  "changes_required",
  "approved",
  "rejected",
  "suspended",
  "none",
] as const;
const MEMBERSHIP_STATUSES = [
  "active",
  "scheduled",
  "expired",
  "inactive",
  "none",
] as const;

export default function AdminMembersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6"><p role="status">Checking administrator access...</p></main>}>
      <AdminMembersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminMembersContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const access = await requireAdminPageAccess();
  const params = await searchParams;
  const search = parseText(params.search);
  const accountStatus = parseChoice(params.accountStatus, ACCOUNT_STATUSES);
  const profileStatus = parseChoice(params.profileStatus, PROFILE_STATUSES);
  const membershipStatus = parseChoice(params.membershipStatus, MEMBERSHIP_STATUSES);
  const page = parsePage(params.page);
  const members = await loadMembers(access.supabase, {
    search,
    accountStatus,
    profileStatus,
    membershipStatus,
    page,
  });

  if (!members) {
    return (
      <>
        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6"><AdminHeader /></main>
        <AdminDataUnavailable title="Member search unavailable" retryHref="/admin/members" />
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">Administrator</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">Member management</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700">
          Search is bounded to 25 records per page. Member email and contact data are not displayed or returned by this search.
        </p>
      </header>
      <AdminResultNotice entity="Member status" result={firstParam(params.result)} />

      <form action="/admin/members" className="grid gap-4 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Name or member ID search</span>
          <input className="min-h-11 w-full rounded-lg border border-slate-300 px-3" defaultValue={search ?? ""} maxLength={200} name="search" type="search" />
        </label>
        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Account status</span>
          <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={accountStatus ?? ""} name="accountStatus">
            <option value="">All statuses</option>
            {ACCOUNT_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Profile status</span>
          <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={profileStatus ?? ""} name="profileStatus">
            <option value="">All statuses</option>
            {PROFILE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Membership status</span>
          <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={membershipStatus ?? ""} name="membershipStatus">
            <option value="">All statuses</option>
            {MEMBERSHIP_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <button className="min-h-11 self-end rounded-lg bg-[#18314f] px-4 font-semibold text-white" type="submit">Apply filters</button>
      </form>

      <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        Deletion-request information is visibility/status only. This application does not destructively process or delete accounts.
      </p>
      {members.length ? (
        <TableFrame>
          <table className="min-w-full divide-y divide-[#e8e4dc] text-left text-sm">
            <thead className="bg-[#f8f6f1] text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3" scope="col">Member</th>
                <th className="px-4 py-3" scope="col">Account</th>
                <th className="px-4 py-3" scope="col">Profile</th>
                <th className="px-4 py-3" scope="col">Registered</th>
                <th className="px-4 py-3" scope="col">Country</th>
                <th className="px-4 py-3" scope="col">Membership</th>
                <th className="px-4 py-3" scope="col">Membership dates</th>
                <th className="px-4 py-3" scope="col">Deletion request</th>
                <th className="px-4 py-3" scope="col">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e4dc] bg-white">
              {members.map((member) => (
                <tr key={member.id}>
                  <td className="px-4 py-3">
                    <span className="font-medium">{member.firstName ?? "Name unavailable"}</span>
                    <span className="mt-1 block break-all text-xs text-slate-500">{member.id}</span>
                  </td>
                  <td className="px-4 py-3">{member.accountStatus}</td>
                  <td className="px-4 py-3">{member.profileStatus}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatAdminDate(member.createdAt)}</td>
                  <td className="px-4 py-3">{member.countryCode ?? "—"}</td>
                  <td className="px-4 py-3">{member.membershipStatus}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="block">Starts: {formatAdminDate(member.membershipStartsAt)}</span>
                    <span className="mt-1 block">Expires: {formatAdminDate(member.membershipExpiresAt)}</span>
                  </td>
                  <td className="px-4 py-3">{member.deletionRequested ? "Requested" : "No request"}</td>
                  <td className="px-4 py-3">
                    <Link className="font-semibold text-[#18314f] underline" href={`/admin/members/${member.id}`}>View details</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      ) : <TableEmpty>No members matched the selected filters.</TableEmpty>}
      <nav aria-label="Member search pages" className="flex justify-between">
        {page > 1 ? <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`?search=${encodeURIComponent(search ?? "")}&accountStatus=${accountStatus ?? ""}&profileStatus=${profileStatus ?? ""}&membershipStatus=${membershipStatus ?? ""}&page=${page - 1}`}>Previous</Link> : <span />}
        {members.length === 25 && <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`?search=${encodeURIComponent(search ?? "")}&accountStatus=${accountStatus ?? ""}&profileStatus=${profileStatus ?? ""}&membershipStatus=${membershipStatus ?? ""}&page=${page + 1}`}>Next</Link>}
      </nav>
    </main>
  );
}
