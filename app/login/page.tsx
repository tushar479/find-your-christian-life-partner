import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAdminAccess } from "@/lib/admin/access";
import { createClient } from "@/lib/supabase/server";
import LoginForm from "./login-form";

type LoginPageProps = {
  searchParams: Promise<{
    confirmation?: string | string[];
  }>;
};

const confirmationMessages = {
  "signin-required": {
    heading: "Email confirmation complete",
    message:
      "Thank you for confirming your email address. Please sign in with your email and password to continue.",
  },
  failed: {
    heading: "Confirmation link unavailable",
    message:
      "This confirmation link could not be completed. It may be invalid, expired, or already used. If your email was confirmed, you can still try signing in.",
  },
  unavailable: {
    heading: "Please sign in",
    message:
      "We could not complete automatic confirmation. If you already selected the confirmation link in your email, try signing in below.",
  },
} as const;

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12"
        >
          <p role="status">Checking your sign-in status...</p>
        </main>
      }
    >
      <LoginPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginPageContent({ searchParams }: LoginPageProps) {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (typeof data?.claims?.sub === "string") {
    const access = await getAdminAccess();
    if (access.status === "authorized") {
      redirect("/admin");
    }
    if (access.status !== "unauthenticated") {
      redirect("/account");
    }
  }

  const params = await searchParams;
  const confirmation =
    params.confirmation === "signin-required" ||
    params.confirmation === "failed" ||
    params.confirmation === "unavailable"
      ? confirmationMessages[params.confirmation]
      : null;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12">
      <h1 className="text-3xl font-semibold">Sign in</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Sign in to continue to your account.
      </p>
      {confirmation && (
        <section
          aria-labelledby="login-confirmation-heading"
          className="mt-5 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-5 text-amber-950"
          role="status"
        >
          <h2 className="font-semibold" id="login-confirmation-heading">
            {confirmation.heading}
          </h2>
          <p>{confirmation.message}</p>
        </section>
      )}
      <LoginForm />
      <p className="mt-6 text-sm text-zinc-600">
        Need an account?{" "}
        <Link className="font-medium text-blue-700 underline" href="/signup">
          Sign up
        </Link>
      </p>
    </main>
  );
}
