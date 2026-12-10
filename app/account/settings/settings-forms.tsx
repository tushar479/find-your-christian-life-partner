"use client";

import { useActionState } from "react";
import {
  manageProfileVisibilityConsentAction,
  requestAccountDeletionAction,
  updateMemberPasswordAction,
} from "@/app/account/settings/actions";

const inputClassName =
  "mt-1 min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]";
const buttonClassName =
  "mt-4 min-h-11 rounded-md bg-[#18314f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#24466d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60";

type ActionState = {
  status: "success" | "error";
  message: string;
} | null;

function ActionMessage({ state }: { state: ActionState }) {
  if (!state) {
    return null;
  }
  return (
    <p
      aria-live="polite"
      className={`mt-3 text-sm ${state.status === "error" ? "text-red-700" : "text-green-800"}`}
      role={state.status === "error" ? "alert" : "status"}
    >
      {state.message}
    </p>
  );
}

export function ProfileVisibilityConsentForm({
  activeConsentRecordId,
  canAccept,
  documentId,
  documentUrl,
  version,
}: {
  activeConsentRecordId: string | null;
  canAccept: boolean;
  documentId: string;
  documentUrl: string;
  version: string;
}) {
  const [state, formAction, isPending] = useActionState(
    manageProfileVisibilityConsentAction,
    null,
  );
  const safeDocumentUrl = getSafeConsentUrl(documentUrl);

  if (activeConsentRecordId) {
    return (
      <div className="mt-5">
        <p className="text-sm font-semibold text-green-800">
          You have accepted the current visibility consent (version {version}).
        </p>
        <form
          action={formAction}
          className="mt-4"
          onSubmit={(event) => {
            if (
              !window.confirm(
                "Withdrawing this consent removes authorization for profile visibility in discovery. Continue?",
              )
            ) {
              event.preventDefault();
            }
          }}
        >
          <input name="operation" type="hidden" value="withdraw" />
          <input name="documentId" type="hidden" value={documentId} />
          <input
            name="consentRecordId"
            type="hidden"
            value={activeConsentRecordId}
          />
          <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
            <input
              className="mt-1 size-4"
              name="withdrawalConfirmation"
              required
              type="checkbox"
            />
            <span>
              I understand that withdrawing this consent removes this
              authorization for profile visibility in discovery.
            </span>
          </label>
          <button className={buttonClassName} disabled={isPending} type="submit">
            {isPending ? "Updating..." : "Withdraw visibility consent"}
          </button>
        </form>
        <ActionMessage state={state} />
      </div>
    );
  }

  return (
    <div className="mt-5">
      <p className="text-sm text-slate-700">
        You have not accepted the current profile-visibility consent (version{" "}
        {version}).
      </p>
      {safeDocumentUrl ? (
        <p className="mt-2 text-sm">
          <a
            className="font-medium underline"
            href={safeDocumentUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            Read the current profile-visibility consent
          </a>
        </p>
      ) : (
        <p className="mt-2 text-sm text-amber-800" role="alert">
          The current consent document link is unavailable, so it cannot be
          accepted from this page.
        </p>
      )}
      {canAccept && safeDocumentUrl ? (
        <form action={formAction} className="mt-4">
          <input name="operation" type="hidden" value="accept" />
          <input name="documentId" type="hidden" value={documentId} />
          <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
            <input
              className="mt-1 size-4"
              name="acceptance"
              required
              type="checkbox"
            />
            <span>
              I have reviewed the current document and explicitly accept
              profile visibility under its terms.
            </span>
          </label>
          <button className={buttonClassName} disabled={isPending} type="submit">
            {isPending ? "Saving..." : "Accept visibility consent"}
          </button>
        </form>
      ) : !canAccept ? (
        <p className="mt-3 text-sm text-slate-600">
          Consent can be accepted when your account is pending or active.
        </p>
      ) : null}
      <ActionMessage state={state} />
    </div>
  );
}

export function MemberPasswordForm() {
  const [state, formAction, isPending] = useActionState(
    updateMemberPasswordAction,
    null,
  );

  return (
    <form action={formAction} className="mt-5 grid max-w-xl gap-4">
      <label className="text-sm font-medium">
        Current password
        <input
          autoComplete="current-password"
          className={inputClassName}
          name="currentPassword"
          required
          type="password"
        />
      </label>
      <label className="text-sm font-medium">
        New password
        <input
          autoComplete="new-password"
          className={inputClassName}
          maxLength={128}
          minLength={8}
          name="newPassword"
          required
          type="password"
        />
      </label>
      <label className="text-sm font-medium">
        Confirm new password
        <input
          autoComplete="new-password"
          className={inputClassName}
          maxLength={128}
          minLength={8}
          name="confirmPassword"
          required
          type="password"
        />
      </label>
      <div>
        <button className={buttonClassName} disabled={isPending} type="submit">
          {isPending ? "Updating..." : "Update password"}
        </button>
        <ActionMessage state={state} />
      </div>
    </form>
  );
}

export function AccountDeletionRequestForm() {
  const [state, formAction, isPending] = useActionState(
    requestAccountDeletionAction,
    null,
  );

  return (
    <form
      action={formAction}
      className="mt-5 max-w-xl"
      onSubmit={(event) => {
        if (
          !window.confirm(
            "This records a deletion request but does not immediately delete your account or cancel payments. Continue?",
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
        <input
          className="mt-1 size-4"
          name="confirmation"
          required
          type="checkbox"
        />
        <span>
          I understand this records a deletion request but does not immediately
          delete my account or automatically cancel payments or memberships.
        </span>
      </label>
      <label className="mt-4 block text-sm font-medium">
        Current password
        <input
          autoComplete="current-password"
          className={inputClassName}
          name="currentPassword"
          required
          type="password"
        />
      </label>
      <button
        className="mt-4 min-h-11 rounded-md border border-red-700 px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Submitting..." : "Request account deletion"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

function getSafeConsentUrl(value: string) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    ) {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
}
