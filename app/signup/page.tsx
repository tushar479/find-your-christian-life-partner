import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import SignupForm from "./signup-form";

export default function SignupPage() {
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
      <SignupPageContent />
    </Suspense>
  );
}

async function SignupPageContent() {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (typeof data?.claims?.sub === "string") {
    redirect("/account");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12">
      <h1 className="text-3xl font-semibold">Create your account</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Sign up with your email address to get started.
      </p>
      <SignupForm />
      <p className="mt-6 text-sm text-zinc-600">
        Already have an account?{" "}
        <Link className="font-medium text-blue-700 underline" href="/login">
          Sign in
        </Link>
      </p>
    </main>
  );
}
