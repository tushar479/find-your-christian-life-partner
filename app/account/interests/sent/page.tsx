import { Suspense } from "react";
import MemberInteractionListPage from "@/app/account/interactions/_components/member-interaction-list-page";

export default function SentInterestsPage() {
  return (
    <Suspense fallback={<p className="p-6" role="status">Loading sent interests...</p>}>
      <MemberInteractionListPage view="sent" />
    </Suspense>
  );
}
