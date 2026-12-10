import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import MemberShell from "@/app/account/_components/member-shell";
import { NotificationReadForm } from "@/app/account/communications/_components/forms";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import { loadMemberNotifications } from "@/lib/member/communications";

const NOTIFICATION_DETAILS = {
  interest_received: {
    label: "You received a new interest.",
    href: "/account/interests/received",
    link: "Review interests",
  },
  interest_accepted: {
    label: "An interest was accepted.",
    href: "/account/connections",
    link: "View connections",
  },
  new_message: {
    label: "You received a new message.",
    href: "/account/messages",
    link: "Open messages",
  },
  contact_sharing_request: {
    label: "You received a contact-sharing request.",
    href: "/account/contact-sharing",
    link: "Review request",
  },
  contact_sharing_accepted: {
    label: "A contact-sharing request was accepted.",
    href: "/account/contact-sharing",
    link: "Manage sharing",
  },
} as const;

export default function MemberNotificationsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading notifications...</p>
        </main>
      }
    >
      <MemberNotificationsPageContent />
    </Suspense>
  );
}

async function MemberNotificationsPageContent() {
  await connection();
  const access = await requireMemberPageAccess();
  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your member access. Refresh the page to try again.
        </p>
      </main>
    );
  }

  const result = await loadMemberNotifications(access.supabase);
  return (
    <MemberShell
      description="Only notifications addressed to your member account are shown. Message and contact details are never included in notification text."
      email={access.email}
      title="Notifications"
    >
      {!result.ok ? (
        <DataError />
      ) : result.value.length ? (
        <ul className="space-y-3">
          {result.value.map((notification) => {
            const details = NOTIFICATION_DETAILS[notification.eventType];
            return (
              <li
                className={`grid gap-3 rounded-xl border border-[#e7e1d6] p-4 sm:grid-cols-[1fr_auto] ${
                  notification.readAt ? "bg-white" : "bg-[#f0f5f8]"
                }`}
                key={notification.notificationId}
              >
                <div>
                  <p className="font-medium">{details.label}</p>
                  <p className="mt-1 text-sm text-slate-600">
                    <time dateTime={notification.createdAt}>
                      {new Date(notification.createdAt).toLocaleString()}
                    </time>
                    {" · "}
                    {notification.readAt ? "Read" : "Unread"}
                  </p>
                  <Link
                    className="mt-2 inline-block text-sm font-semibold underline underline-offset-2"
                    href={details.href}
                  >
                    {details.link}
                  </Link>
                </div>
                {!notification.readAt && (
                  <NotificationReadForm
                    notificationId={notification.notificationId}
                  />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl border border-[#e7e1d6] bg-white p-5 text-sm text-slate-700">
          You have no notifications.
        </p>
      )}
    </MemberShell>
  );
}

function DataError() {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
      Notifications could not be loaded. Refresh the page to try again.
    </p>
  );
}
