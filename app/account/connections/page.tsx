import { Suspense } from "react";
import MemberInteractionListPage from "@/app/account/interactions/_components/member-interaction-list-page";

export default function AcceptedConnectionsPage() {
  return (
    <Suspense fallback={<p className="p-6" role="status">Loading accepted connections...</p>}>
      <MemberInteractionListPage view="connections" />
    </Suspense>
  );
}
