"use client";

import { useActionState } from "react";
import { signOutAction } from "@/app/auth/actions";

export default function LogoutButton({
  className = "mt-8",
}: {
  className?: string;
}) {
  const [state, formAction, isPending] = useActionState(signOutAction, null);

  return (
    <form action={formAction} className={className}>
      {state?.status === "error" && (
        <p aria-live="polite" className="mb-4 text-sm text-red-700" role="alert">
          {state.message}
        </p>
      )}
      <button
        className="rounded-md border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Signing out..." : "Sign out"}
      </button>
    </form>
  );
}
