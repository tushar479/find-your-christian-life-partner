import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

function getSiteOrigin() {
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
  const isLocalHttp =
    siteUrl.protocol === "http:" && localHttpHosts.has(siteUrl.hostname);

  if (
    (siteUrl.protocol !== "https:" && !isLocalHttp) ||
    siteUrl.username ||
    siteUrl.password ||
    siteUrl.pathname !== "/" ||
    siteUrl.search ||
    siteUrl.hash
  ) {
    return null;
  }

  return siteUrl.origin;
}

function redirectToPath(path: string) {
  const siteOrigin = getSiteOrigin();

  if (!siteOrigin) {
    return new NextResponse(null, { status: 500 });
  }

  const response = NextResponse.redirect(new URL(path, siteOrigin));
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function redirectToLogin(confirmation: "failed" | "signin-required" | "unavailable") {
  return redirectToPath(`/login?confirmation=${confirmation}`);
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const providerReportedFailure = [
    "error",
    "error_code",
    "error_description",
  ].some((parameter) => searchParams.has(parameter));

  if (providerReportedFailure) {
    return redirectToLogin("failed");
  }

  const code = searchParams.get("code");

  if (!code) {
    return redirectToLogin("unavailable");
  }

  try {
    const supabase = await createClient();
    const { error: exchangeError } =
      await supabase.auth.exchangeCodeForSession(code);

    if (exchangeError) {
      return redirectToLogin("signin-required");
    }

    const { data, error: userError } = await supabase.auth.getUser();

    if (userError || !data.user?.email_confirmed_at) {
      return redirectToLogin("signin-required");
    }

    return redirectToPath("/auth/confirmed");
  } catch {
    return redirectToLogin("signin-required");
  }
}
