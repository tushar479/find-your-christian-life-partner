"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { signUpAction } from "@/app/auth/actions";

type SignupState = Awaited<ReturnType<typeof signUpAction>>;
type SignupActionPayload = FormData | { type: "reset" };

const RESET_ACTION: SignupActionPayload = { type: "reset" };

async function signupActionWithReset(
  previousState: SignupState,
  payload: SignupActionPayload,
): Promise<SignupState> {
  if (!(payload instanceof FormData)) {
    return null;
  }

  return signUpAction(previousState, payload);
}

export default function SignupForm() {
  const [state, formAction, isPending] = useActionState(
    signupActionWithReset,
    null,
  );
  const [email, setEmail] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const isPasswordMismatch =
    state?.status === "error" &&
    state.message === "Your passwords do not match.";

  useEffect(() => {
    if (state?.status !== "error") {
      return;
    }

    if (passwordRef.current) {
      passwordRef.current.value = "";
    }
    if (confirmPasswordRef.current) {
      confirmPasswordRef.current.value = "";
    }
    if (isPasswordMismatch) {
      passwordRef.current?.focus();
    }
  }, [isPasswordMismatch, state]);

  useLayoutEffect(() => {
    const form = formRef.current;

    return () => {
      setEmail("");
      form?.reset();
      startTransition(() => formAction(RESET_ACTION));
    };
  }, [formAction]);

  if (state?.status === "success") {
    return (
      <section
        aria-labelledby="signup-success-heading"
        className="mt-8 space-y-4 rounded-lg border border-green-200 bg-green-50 p-6 text-green-950"
        role="status"
      >
        <h2 className="text-xl font-semibold" id="signup-success-heading">
          Check your email
        </h2>
        <p>
          We&apos;ve sent a confirmation link to{" "}
          <strong>{state.email}</strong>.
        </p>
        <p className="text-sm">
          Open the email and select the confirmation link to verify your
          account.
        </p>
        <p className="text-sm">
          Didn&apos;t receive the email? Check your spam or junk folder.
        </p>
        <Link
          className="inline-flex font-medium text-blue-800 underline"
          href="/login"
        >
          Go to Sign In
        </Link>
      </section>
    );
  }

  if (state?.status === "alreadyRegistered") {
    return (
      <section
        aria-labelledby="signup-registered-heading"
        className="mt-8 space-y-4 rounded-lg border border-amber-200 bg-amber-50 p-6 text-amber-950"
        role="status"
      >
        <h2 className="text-xl font-semibold" id="signup-registered-heading">
          Account already exists
        </h2>
        <p>{state.message}</p>
        <p className="text-sm">
          Please sign in using your email and password.
        </p>
        <Link
          className="inline-flex rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          href="/login"
        >
          Go to Sign In
        </Link>
      </section>
    );
  }

  return (
    <form action={formAction} className="mt-8 space-y-5" ref={formRef}>
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="signup-email">
          Email address
        </label>
        <input
          autoComplete="email"
          className="w-full rounded-md border border-zinc-300 bg-background px-3 py-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          id="signup-email"
          name="email"
          required
          type="email"
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
        />
      </div>

      <div>
        <label
          className="mb-1 block text-sm font-medium"
          htmlFor="signup-password"
        >
          Password
        </label>
        <input
          autoComplete="new-password"
          className="w-full rounded-md border border-zinc-300 bg-background px-3 py-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          id="signup-password"
          minLength={8}
          name="password"
          required
          ref={passwordRef}
          type="password"
        />
      </div>

      <div>
        <label
          className="mb-1 block text-sm font-medium"
          htmlFor="signup-confirm-password"
        >
          Confirm password
        </label>
        <input
          autoComplete="new-password"
          className="w-full rounded-md border border-zinc-300 bg-background px-3 py-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          id="signup-confirm-password"
          minLength={8}
          name="confirmPassword"
          required
          ref={confirmPasswordRef}
          type="password"
        />
      </div>

      {state?.status === "error" && (
        <p
          aria-live="polite"
          className="text-sm text-red-700"
          role="alert"
          id="signup-message"
        >
          {state.message}
        </p>
      )}

      <button
        className="w-full rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creating account..." : "Create account"}
      </button>
    </form>
  );
}
