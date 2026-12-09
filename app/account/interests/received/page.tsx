import { Suspense } from "react";
import MemberInteractionListPage from "@/app/account/interactions/_components/member-interaction-list-page";

export default function ReceivedInterestsPage() {
  return (
    <Suspense fallback={<p className="p-6" role="status">Loading received interests...</p>}>
      <MemberInteractionListPage view="received" />
    </Suspense>
  );
}
