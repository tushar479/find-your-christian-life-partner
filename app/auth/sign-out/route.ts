import { NextResponse } from "next/server";
import { signOutCurrentSession } from "@/lib/auth/sign-out";

function redirectResponse(location: string) {
  return new NextResponse(null, {
    status: 303,
    headers: {
      "Cache-Control": "no-store",
      Location: location,
    },
  });
}

export async function POST() {
  try {
    const { error } = await signOutCurrentSession();
    if (error) {
      console.error("Administrator sign-out failed.", {
        errorName: error.name,
      });
      return redirectResponse("/admin?signOut=failed");
    }
  } catch (error) {
    console.error("Administrator sign-out failed.", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return redirectResponse("/admin?signOut=failed");
  }

  return redirectResponse("/login");
}
