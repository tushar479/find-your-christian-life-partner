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
import { isPlatformOwner, requireAdminPageAccess } from "@/lib/admin/f3-access";
import { loadAdminHistory } from "@/lib/admin/f3-data";
import { isUuidString, parsePage, type SearchParams } from "@/lib/admin/f3-validation";

export default function AdministratorHistoryPage(props: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6"><p role="status">Checking administrator access...</p></main>}>
      <AdministratorHistoryContent {...props} />
    </Suspense>
  );
}

async function AdministratorHistoryContent({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const access = await requireAdminPageAccess();
  if (!(await isPlatformOwner(access.supabase))) notFound();

  const { userId } = await params;
  if (!isUuidString(userId)) notFound();
  const page = parsePage((await searchParams).page);
  const history = await loadAdminHistory(access.supabase, userId, page);
  if (!history) {
    return (
      <>
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6"><AdminHeader /></main>
        <AdminDataUnavailable title="Administrator history unavailable" retryHref={`/admin/users/${userId}`} />
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <Link className="font-semibold text-[#18314f] underline" href="/admin/users">Administrator access</Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#18314f]">Access history</h1>
        <p className="mt-2 break-all text-sm text-slate-600">Administrator user ID: {userId}</p>
      </header>
      {history.length ? (
        <TableFrame>
          <table className="min-w-full divide-y divide-[#e8e4dc] text-left text-sm">
            <thead className="bg-[#f8f6f1] text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3" scope="col">Event</th>
                <th className="px-4 py-3" scope="col">Actor</th>
                <th className="px-4 py-3" scope="col">Target</th>
                <th className="px-4 py-3" scope="col">Invitation</th>
                <th className="px-4 py-3" scope="col">Invited email</th>
                <th className="px-4 py-3" scope="col">Reason</th>
                <th className="px-4 py-3" scope="col">Time (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e4dc] bg-white">
              {history.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-3">{entry.eventType}</td>
                  <td className="break-all px-4 py-3">{entry.actorId ?? "—"}</td>
                  <td className="break-all px-4 py-3">{entry.targetId ?? "—"}</td>
                  <td className="break-all px-4 py-3">{entry.invitationId ?? "—"}</td>
                  <td className="px-4 py-3">{entry.invitedEmail ?? "—"}</td>
                  <td className="px-4 py-3">{entry.reason ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatAdminDate(entry.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      ) : <TableEmpty>No administrator history is available on this page.</TableEmpty>}
      <nav aria-label="Administrator history pages" className="flex justify-between">
        {page > 1 ? <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`?page=${page - 1}`}>Previous</Link> : <span />}
        {history.length === 50 && <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`?page=${page + 1}`}>Next</Link>}
      </nav>
    </main>
  );
}
