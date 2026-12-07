import type { Metadata } from "next";
import { DraftLegalPage } from "@/app/_components/public-site";

export const metadata: Metadata = {
  title: "Privacy Policy Draft | Find Your Christian Life Partner",
  description:
    "Draft privacy policy placeholder, not effective and pending legal review.",
};

export default function PrivacyPage() {
  return (
    <DraftLegalPage
      sections={[
        "Information handled",
        "How information is used",
        "Access and disclosure",
        "Retention and security",
        "Member choices and requests",
        "Legal and contact details",
      ]}
      title="Privacy Policy"
    />
  );
}
