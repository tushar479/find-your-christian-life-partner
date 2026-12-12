import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import MemberShell from "@/app/account/_components/member-shell";
import {
  AccountDeletionRequestForm,
  MemberPasswordForm,
  ProfileVisibilityConsentForm,
} from "@/app/account/settings/settings-forms";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import AutomaticContactForm from "./automatic-contact-form";

const ACCOUNT_STATUSES = new Set([
  "pending",
  "active",
  "suspended",
  "deletion_requested",
  "deleted",
]);

export default function MemberSettingsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading your settings...</p>
        </main>
      }
    >
      <MemberSettingsPageContent />
    </Suspense>
  );
}

async function MemberSettingsPageContent() {
  await connection();
  const access = await requireMemberPageAccess();

  if (access.status === "unavailable") {
    return <SettingsUnavailable />;
  }

  const accountResult = await access.supabase
    .from("users")
    .select("role,account_status,deleted_at")
    .eq("id", access.userId)
    .maybeSingle();

  if (accountResult.error) {
    console.error("Unable to load member settings account.", {
      code: accountResult.error.code,
    });
    return <SettingsUnavailable />;
  }

  const account = accountResult.data;
  if (
    !account ||
    account.role !== "member" ||
    account.deleted_at !== null ||
    account.account_status === "deleted"
  ) {
    notFound();
  }
  if (
    typeof account.account_status !== "string" ||
    !ACCOUNT_STATUSES.has(account.account_status)
  ) {
    console.error("Member settings account returned an invalid status.");
    return <SettingsUnavailable />;
  }

  const documentResult = await access.supabase
    .from("consent_documents")
    .select("id,version,document_url")
    .eq("consent_type", "approved_profile_visibility")
    .eq("is_current", true)
    .lte("effective_at", new Date().toISOString())
    .maybeSingle();

  if (documentResult.error) {
    console.error("Unable to load member visibility consent settings.", {
      code: documentResult.error.code,
    });
    return <SettingsUnavailable />;
  }

  const document = documentResult.data;
  let activeConsentRecordId: string | null = null;
  if (document) {
    const recordResult = await access.supabase
      .from("consent_records")
      .select("id")
      .eq("user_id", access.userId)
      .eq("document_id", document.id)
      .order("accepted_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recordResult.error) {
      console.error("Unable to load member visibility consent settings.", {
        code: recordResult.error.code,
      });
      return <SettingsUnavailable />;
    }

    if (recordResult.data) {
      const withdrawalResult = await access.supabase
        .from("consent_withdrawals")
        .select("id")
        .eq("user_id", access.userId)
        .eq("consent_record_id", recordResult.data.id)
        .maybeSingle();

      if (withdrawalResult.error) {
        console.error("Unable to load member visibility consent settings.", {
          code: withdrawalResult.error.code,
        });
        return <SettingsUnavailable />;
      }

      if (!withdrawalResult.data) {
        activeConsentRecordId = recordResult.data.id;
      }
    }
  }

  const canAcceptVisibilityConsent =
    account.account_status === "pending" ||
    account.account_status === "active";

  const automaticResult = canAcceptVisibilityConsent
    ? await access.supabase.rpc("get_own_automatic_contact_preferences")
    : null;
  const automaticRows: unknown = automaticResult?.data;
  const automaticRow =
    Array.isArray(automaticRows) && automaticRows.length === 1
      ? automaticRows[0] as unknown
      : null;
  if (
    canAcceptVisibilityConsent &&
    (automaticResult?.error || typeof automaticRow !== "object" || automaticRow === null ||
      !("share_email" in automaticRow) || typeof automaticRow.share_email !== "boolean" ||
      !("share_phone" in automaticRow) || typeof automaticRow.share_phone !== "boolean" ||
      !("contact_email" in automaticRow) ||
      (automaticRow.contact_email !== null && typeof automaticRow.contact_email !== "string"))
  ) {
    console.error("Unable to load automatic contact preferences.", { code: automaticResult?.error?.code });
    return <SettingsUnavailable />;
  }

  return (
    <MemberShell
      description="Manage profile visibility consent, account security, and account deletion requests."
      email={access.email}
      title="Settings"
    >
      <div className="grid gap-5">
        <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7">
          <h2 className="font-serif text-2xl font-semibold">Privacy</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Profile visibility consent is separate from partner preferences and
            contact-sharing consent. Existing account, profile approval,
            membership, and safety checks continue to control discovery.
          </p>
          {document ? (
            <ProfileVisibilityConsentForm
              activeConsentRecordId={activeConsentRecordId}
              canAccept={canAcceptVisibilityConsent}
              documentId={document.id}
              documentUrl={document.document_url}
              version={document.version}
            />
          ) : (
            <p className="mt-4 rounded-lg bg-[#f8f6f1] p-4 text-sm text-slate-700">
              No current profile-visibility consent document is available.
              Your profile will not be made visible through this setting.
            </p>
          )}
          {automaticRow !== null && typeof automaticRow === "object" &&
            "share_email" in automaticRow && typeof automaticRow.share_email === "boolean" &&
            "share_phone" in automaticRow && typeof automaticRow.share_phone === "boolean" &&
            "contact_email" in automaticRow &&
            (automaticRow.contact_email === null || typeof automaticRow.contact_email === "string") && (
              <AutomaticContactForm
                shareEmail={automaticRow.share_email}
                sharePhone={automaticRow.share_phone}
                contactEmail={automaticRow.contact_email}
              />
            )}
          <div className="mt-5 rounded-lg bg-[#f8f6f1] p-4">
            <h3 className="font-semibold">Communication preferences</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Member notifications are in-app and event-based. There is no
              email or text-message delivery preference to change here.
            </p>
            <Link
              className="mt-2 inline-block text-sm font-medium underline"
              href="/account/notifications"
            >
              Review in-app notifications
            </Link>
          </div>
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
            <li>
              <Link className="underline" href="/account/preferences">
                Partner preferences
              </Link>
            </li>
            <li>
              <Link className="underline" href="/account/contact-sharing">
                Contact-sharing consent
              </Link>
            </li>
            <li>
              <Link className="underline" href="/account/notifications">
                Notifications
              </Link>
            </li>
          </ul>
        </section>

        <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7">
          <h2 className="font-serif text-2xl font-semibold">Account security</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Change your password by confirming your current password. Your
            credentials remain managed by Supabase Auth.
          </p>
          <MemberPasswordForm />
        </section>

        <section className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="font-serif text-2xl font-semibold">
            Account deletion
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            A deletion request records your intent and restricts member
            interactions. It does not immediately delete your account or
            automatically cancel memberships, payments, or refunds.
          </p>
          {account.account_status === "deletion_requested" ? (
            <p className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-900">
              Your account deletion request has been recorded. No automatic
              deletion has been performed.
            </p>
          ) : (
            <AccountDeletionRequestForm />
          )}
        </section>
      </div>
    </MemberShell>
  );
}

function SettingsUnavailable() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
        We couldn&apos;t verify your settings. Refresh the page to try again.
      </p>
    </main>
  );
}
