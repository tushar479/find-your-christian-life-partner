"use server";

import { getAdminAccess } from "@/lib/admin/access";
import { signOutCurrentSession } from "@/lib/auth/sign-out";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

type ActionState =
  | { status: "error"; message: string; code?: "invalidCredentials" }
  | { status: "success"; message: string; email: string }
  | { status: "alreadyRegistered"; message: string }
  | null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SIGNUP_CONFIRMATION_MESSAGE =
  "Check your email to confirm your account before signing in.";
const SIGNUP_ALREADY_REGISTERED_MESSAGE =
  "An account already exists for this email address.";
const SIGNUP_FAILURE_MESSAGE =
  "Unable to start signup right now. Please try again later.";
const LOGIN_FAILURE_MESSAGE = "Incorrect email or password.";
const LOGOUT_FAILURE_MESSAGE = "Unable to sign out. Please try again.";

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function getConfirmationRedirectUrl() {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  if (!configuredSiteUrl) {
    return null;
  }

  let siteUrl: URL;

  try {
    siteUrl = new URL(configuredSiteUrl);
  } catch {
    return null;
  }

  const localHttpHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
  const isAllowedProtocol =
    siteUrl.protocol === "https:" || siteUrl.protocol === "http:";
  const isLocalHttp =
    siteUrl.protocol === "http:" && localHttpHosts.has(siteUrl.hostname);

  if (
    !isAllowedProtocol ||
    (siteUrl.protocol === "http:" && !isLocalHttp) ||
    siteUrl.username ||
    siteUrl.password ||
    siteUrl.pathname !== "/" ||
    siteUrl.search ||
    siteUrl.hash
  ) {
    return null;
  }

  return `${siteUrl.origin}/auth/confirm`;
}

export async function signUpAction(
  previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  void previousState;

  const email = normalizeEmail(getString(formData, "email"));
  const password = getString(formData, "password");
  const confirmPassword = getString(formData, "confirmPassword");

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  if (!password) {
    return { status: "error", message: "Enter a password." };
  }

  if (!confirmPassword) {
    return { status: "error", message: "Confirm your password." };
  }

  if (password.length < 8) {
    return {
      status: "error",
      message: "Your password must be at least 8 characters long.",
    };
  }

  if (password !== confirmPassword) {
    return { status: "error", message: "Your passwords do not match." };
  }

  const emailRedirectTo = getConfirmationRedirectUrl();

  if (!emailRedirectTo) {
    return {
      status: "error",
      message: "Signup is temporarily unavailable. Please try again later.",
    };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo },
    });

    if (
      error?.code === "user_already_exists" ||
      error?.code === "email_exists"
    ) {
      return {
        status: "alreadyRegistered",
        message: SIGNUP_ALREADY_REGISTERED_MESSAGE,
      };
    }

    if (error) {
      return { status: "error", message: SIGNUP_FAILURE_MESSAGE };
    }

    // Supabase intentionally obfuscates existing-account responses when email
    // confirmation is enabled. Keep that response indistinguishable from signup.
    return {
      status: "success",
      message: SIGNUP_CONFIRMATION_MESSAGE,
      email,
    };
  } catch {
    return { status: "error", message: SIGNUP_FAILURE_MESSAGE };
  }
}

export async function signInAction(
  previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  void previousState;

  const email = normalizeEmail(getString(formData, "email"));
  const password = getString(formData, "password");

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  if (!password) {
    return { status: "error", message: "Enter your password." };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return {
        status: "error",
        message: LOGIN_FAILURE_MESSAGE,
        code: "invalidCredentials",
      };
    }
  } catch {
    return {
      status: "error",
      message: LOGIN_FAILURE_MESSAGE,
      code: "invalidCredentials",
    };
  }

  const access = await getAdminAccess();
  if (access.status === "authorized") {
    redirect("/admin");
  }
  if (access.status === "unauthenticated") {
    redirect("/login");
  }
  redirect("/account");
}

export async function signOutAction(
  previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  void previousState;
  void formData;

  try {
    const { error } = await signOutCurrentSession();

    if (error) {
      return { status: "error", message: LOGOUT_FAILURE_MESSAGE };
    }
  } catch {
    return { status: "error", message: LOGOUT_FAILURE_MESSAGE };
  }

  redirect("/login");
}
