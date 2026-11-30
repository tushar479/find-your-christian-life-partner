import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export default function ConfirmedPage() {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12"
        >
          <p role="status">Verifying your email confirmation...</p>
        </main>
      }
    >
      <ConfirmedPageContent />
    </Suspense>
  );
}

async function ConfirmedPageContent() {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user?.email_confirmed_at) {
    redirect("/login?confirmation=signin-required");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12">
      <section
        aria-labelledby="email-confirmed-heading"
        className="space-y-3 rounded-lg border border-green-200 bg-green-50 p-6 text-green-950"
        role="status"
      >
        <h1 className="text-2xl font-semibold" id="email-confirmed-heading">
          Email confirmed
        </h1>
        <p>Your email address has been verified successfully.</p>
        <Link
          className="inline-flex font-medium text-blue-800 underline"
          href="/account"
        >
          Continue to your account
        </Link>
      </section>
    </main>
  );
}
