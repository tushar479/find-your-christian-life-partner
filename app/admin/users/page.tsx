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
import { requireAdminPageAccess, isPlatformOwner } from "@/lib/admin/f3-access";
import {
  loadAdministrators,
  loadInvitations,
} from "@/lib/admin/f3-data";
import {
  firstParam,
  parsePage,
  parseText,
  type SearchParams,
} from "@/lib/admin/f3-validation";
import {
  revokeAdministratorAction,
  revokeAdminInvitationAction,
} from "./actions";

type Props = { searchParams: Promise<SearchParams> };

export default function AdminUsersPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6"><p role="status">Checking administrator access...</p></main>}>
      <AdminUsersPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminUsersPageContent({ searchParams }: Props) {
  const access = await requireAdminPageAccess();
  const params = await searchParams;
  const owner = await isPlatformOwner(access.supabase);
  const result = firstParam(params.result);
  const search = parseText(params.search, 200);
  const page = parsePage(params.page);

  let administrators = null;
  let invitations = null;
  if (owner) {
    [administrators, invitations] = await Promise.all([
      loadAdministrators(access.supabase, search, page),
      loadInvitations(access.supabase, parsePage(params.invitationPage)),
    ]);
  }

  if (owner && (!administrators || !invitations)) {
    return (
      <>
        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
          <AdminHeader />
        </main>
        <AdminDataUnavailable
          title="Administrator management unavailable"
          retryHref="/admin/users"
        />
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">
          Administrator
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">
          Administrator access
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Search administrators, review access history, and manage invitations.
          Revocations require a recorded reason.
        </p>
      </header>

      <AdminResultNotice entity="Administrator access" result={result} />

      {!owner ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950" role="status">
          Platform-owner access is required. Owner-only controls are unavailable.
        </p>
      ) : (
        <>
          <section className="space-y-5 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-2xl font-semibold text-[#18314f]">Administrators</h2>
              <p className="mt-2 text-sm text-slate-600">
                Role and account status are shown separately. Administrator email is visible only in this owner-only section.
              </p>
            </div>
            <form action="/admin/users" className="flex flex-wrap items-end gap-3">
              <label className="space-y-2 text-sm font-medium text-slate-800">
                <span>Search administrators</span>
                <input
                  className="min-h-11 rounded-lg border border-slate-300 px-3"
                  defaultValue={search ?? ""}
                  maxLength={200}
                  name="search"
                  type="search"
                />
              </label>
              <button className="min-h-11 rounded-lg bg-[#18314f] px-4 font-semibold text-white" type="submit">
                Search
              </button>
            </form>

            {administrators!.length ? (
              <TableFrame>
                <table className="min-w-full divide-y divide-[#e8e4dc] text-left text-sm">
                  <thead className="bg-[#f8f6f1] text-xs uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3" scope="col">Administrator</th>
                      <th className="px-4 py-3" scope="col">Role</th>
                      <th className="px-4 py-3" scope="col">Account status</th>
                      <th className="px-4 py-3" scope="col">Created</th>
                      <th className="px-4 py-3" scope="col">Last login</th>
                      <th className="px-4 py-3" scope="col">Access history</th>
                      <th className="px-4 py-3" scope="col">Revoke</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8e4dc] bg-white">
                    {administrators!.map((administrator) => (
                      <tr key={administrator.id}>
                        <td className="px-4 py-3">
                          <span className="block font-medium">{administrator.email}</span>
                          <span className="mt-1 block break-all text-xs text-slate-500">{administrator.id}</span>
                        </td>
                        <td className="px-4 py-3">Administrator</td>
                        <td className="px-4 py-3">{administrator.accountStatus}</td>
                        <td className="whitespace-nowrap px-4 py-3">{formatAdminDate(administrator.createdAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3">{formatAdminDate(administrator.lastSignInAt)}</td>
                        <td className="px-4 py-3">
                          <Link className="font-semibold text-[#18314f] underline" href={`/admin/users/${administrator.id}`}>
                            View history
                          </Link>
                        </td>
                        <td className="min-w-64 px-4 py-3">
                          <form action={revokeAdministratorAction} className="space-y-2">
                            <input name="adminUserId" type="hidden" value={administrator.id} />
                            <label className="block text-xs font-medium text-slate-700">
                              Reason (required)
                              <input className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-2" maxLength={200} minLength={3} name="reason" required />
                            </label>
                            <button className="min-h-10 rounded-lg border border-red-700 px-3 font-semibold text-red-800 hover:bg-red-50" type="submit">
                              Revoke administrator
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableFrame>
            ) : (
              <TableEmpty>No administrators matched this search.</TableEmpty>
            )}
            <nav aria-label="Administrator pages" className="flex justify-between">
              {page > 1 ? (
                <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`/admin/users?search=${encodeURIComponent(search ?? "")}&page=${page - 1}`}>
                  Previous administrators
                </Link>
              ) : <span />}
              {administrators!.length === 50 && (
                <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`/admin/users?search=${encodeURIComponent(search ?? "")}&page=${page + 1}`}>
                  Next administrators
                </Link>
              )}
            </nav>
          </section>

          <section className="space-y-5 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-2xl font-semibold text-[#18314f]">Administrator invitations</h2>
              <p className="mt-2 text-sm text-slate-600">
                Invitation records never expose verification hashes or tokens.
              </p>
            </div>
            {invitations!.length ? (
              <TableFrame>
                <table className="min-w-full divide-y divide-[#e8e4dc] text-left text-sm">
                  <thead className="bg-[#f8f6f1] text-xs uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3" scope="col">Email</th>
                      <th className="px-4 py-3" scope="col">Status</th>
                      <th className="px-4 py-3" scope="col">Created</th>
                      <th className="px-4 py-3" scope="col">Expires</th>
                      <th className="px-4 py-3" scope="col">Accepted / revoked</th>
                      <th className="px-4 py-3" scope="col">Revoke</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8e4dc] bg-white">
                    {invitations!.map((invitation) => (
                      <tr key={invitation.id}>
                        <td className="px-4 py-3">
                          <span className="block">{invitation.email}</span>
                          <span className="mt-1 block break-all text-xs text-slate-500">{invitation.id}</span>
                        </td>
                        <td className="px-4 py-3">{invitation.status}</td>
                        <td className="whitespace-nowrap px-4 py-3">{formatAdminDate(invitation.createdAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3">{formatAdminDate(invitation.expiresAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {invitation.acceptedAt ? `Accepted ${formatAdminDate(invitation.acceptedAt)}` : invitation.revokedAt ? `Revoked ${formatAdminDate(invitation.revokedAt)}` : "—"}
                        </td>
                        <td className="min-w-64 px-4 py-3">
                          <form action={revokeAdminInvitationAction} className="space-y-2">
                            <input name="invitationId" type="hidden" value={invitation.id} />
                            <label className="block text-xs font-medium text-slate-700">
                              Reason (required)
                              <input className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-2" maxLength={200} minLength={3} name="reason" required />
                            </label>
                            <button className="min-h-10 rounded-lg border border-red-700 px-3 font-semibold text-red-800 hover:bg-red-50" type="submit">
                              Revoke invitation
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableFrame>
            ) : (
              <TableEmpty>No administrator invitations are on this page.</TableEmpty>
            )}
            <nav aria-label="Invitation pages" className="flex justify-between">
              {parsePage(params.invitationPage) > 1 ? (
                <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`/admin/users?invitationPage=${parsePage(params.invitationPage) - 1}`}>
                  Previous invitations
                </Link>
              ) : <span />}
              {invitations!.length === 50 && (
                <Link className="min-h-11 rounded-lg border px-4 py-2 font-semibold" href={`/admin/users?invitationPage=${parsePage(params.invitationPage) + 1}`}>
                  Next invitations
                </Link>
              )}
            </nav>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
              <h3 className="font-semibold text-amber-950">Inviting an administrator is unavailable</h3>
              <p className="mt-2 text-sm leading-6 text-amber-950">
                No verified email provider or delivery workflow exists. This disabled form does not create an invitation, generate a token, or send messages.
              </p>
              <fieldset className="mt-4 flex flex-wrap items-end gap-3 opacity-60" disabled>
                <label className="space-y-2 text-sm font-medium">
                  <span>Administrator email</span>
                  <input className="min-h-11 rounded-lg border border-slate-300 px-3" type="email" />
                </label>
                <button className="min-h-11 rounded-lg bg-slate-500 px-4 font-semibold text-white" type="button">
                  Invite administrator (disabled)
                </button>
              </fieldset>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
