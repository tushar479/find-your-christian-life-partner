import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import LogoutButton from "./logout-button";

type AccountPageProps = {
  searchParams: Promise<{ emailConfirmed?: string | string[] }>;
};

export default function AccountPage({ searchParams }: AccountPageProps) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12"
        >
          <p role="status">Loading your account...</p>
        </main>
      }
    >
      <AccountPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AccountPageContent({ searchParams }: AccountPageProps) {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || typeof claims?.sub !== "string") {
    redirect("/login");
  }

  const email = typeof claims.email === "string" ? claims.email : null;
  const params = await searchParams;
  let emailConfirmed = params.emailConfirmed === "1";

  if (emailConfirmed) {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    emailConfirmed =
      !userError && typeof userData.user?.email_confirmed_at === "string";
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12">
      <h1 className="text-3xl font-semibold">Your account</h1>
      {emailConfirmed && (
        <section
          aria-labelledby="account-confirmed-heading"
          className="mt-5 space-y-2 rounded-lg border border-green-200 bg-green-50 p-5 text-green-950"
          role="status"
        >
          <h2 className="font-semibold" id="account-confirmed-heading">
            Email confirmed
          </h2>
          <p>Your email address has been verified successfully.</p>
        </section>
      )}
      <p className="mt-4">You are signed in.</p>
      {email && <p className="mt-2 text-sm text-zinc-600">{email}</p>}
      <LogoutButton />
    </main>
  );
}
