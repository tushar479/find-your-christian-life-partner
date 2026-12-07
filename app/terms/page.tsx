import type { Metadata } from "next";
import { DraftLegalPage } from "@/app/_components/public-site";

export const metadata: Metadata = {
  title: "Terms of Service Draft | Find Your Christian Life Partner",
  description:
    "Draft terms of service placeholder, not effective and pending legal review.",
};

export default function TermsPage() {
  return (
    <DraftLegalPage
      sections={[
        "Service and eligibility",
        "Accounts and profile information",
        "Membership and payment",
        "Member conduct",
        "Membership duration and expiry",
        "Legal and contact details",
      ]}
      title="Terms of Service"
    />
  );
}
