"use client";

import { useActionState } from "react";
import { signInAction } from "@/app/auth/actions";

export default function LoginForm() {
  const [state, formAction, isPending] = useActionState(signInAction, null);

  return (
    <form action={formAction} className="mt-8 space-y-5">
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="login-email">
          Email address
        </label>
        <input
          autoComplete="email"
          className="w-full rounded-md border border-zinc-300 bg-background px-3 py-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          id="login-email"
          name="email"
          required
          type="email"
        />
      </div>

      <div>
        <label
          className="mb-1 block text-sm font-medium"
          htmlFor="login-password"
        >
          Password
        </label>
        <input
          autoComplete="current-password"
          className="w-full rounded-md border border-zinc-300 bg-background px-3 py-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          id="login-password"
          name="password"
          required
          type="password"
        />
      </div>

      {state?.status === "error" && (
        <div aria-live="polite" className="text-sm text-red-700" role="alert">
          {state.code === "invalidCredentials" ? (
            <>
              <p className="font-medium">Incorrect email or password</p>
              <p>
                Please check your email address and password and try again.
              </p>
            </>
          ) : (
            <p>{state.message}</p>
          )}
        </div>
      )}

      <button
        className="w-full rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
