"use client";

import { useActionState } from "react";
import {
  INITIAL_MEMBER_INTERACTION_ACTION_STATE,
  type MemberInteractionActionState,
} from "@/lib/member/interactions-state";

type InteractionAction = (
  previousState: MemberInteractionActionState,
  formData: FormData,
) => Promise<MemberInteractionActionState>;

export default function InteractionActionForm({
  action,
  buttonLabel,
  profileId,
}: {
  action: InteractionAction;
  buttonLabel: string;
  profileId: string;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    INITIAL_MEMBER_INTERACTION_ACTION_STATE,
  );

  return (
    <form action={formAction} className="space-y-2">
      <input name="profileId" type="hidden" value={profileId} />
      <button
        className="inline-flex min-h-10 items-center rounded-lg border border-[#18314f] px-4 py-2 text-sm font-semibold text-[#18314f] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving..." : buttonLabel}
      </button>
      {state.message && (
        <p
          aria-live="polite"
          className={
            state.status === "error" ? "text-sm text-red-700" : "text-sm text-slate-700"
          }
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
