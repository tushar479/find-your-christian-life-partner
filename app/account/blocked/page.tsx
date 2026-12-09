import { Suspense } from "react";
import MemberInteractionListPage from "@/app/account/interactions/_components/member-interaction-list-page";

export default function BlockedMembersPage() {
  return (
    <Suspense fallback={<p className="p-6" role="status">Loading blocked members...</p>}>
      <MemberInteractionListPage view="blocked" />
    </Suspense>
  );
}
