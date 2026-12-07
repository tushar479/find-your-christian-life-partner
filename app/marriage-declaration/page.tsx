import type { Metadata } from "next";
import { DraftLegalPage } from "@/app/_components/public-site";

export const metadata: Metadata = {
  title: "Marriage Declaration Draft | Find Your Christian Life Partner",
  description:
    "Draft marriage declaration placeholder, not effective and pending legal review.",
};

export default function MarriageDeclarationPage() {
  return (
    <DraftLegalPage
      sections={[
        "Declaration text",
        "Purpose and scope",
        "Acknowledgement",
        "Version and effective date",
      ]}
      title="Marriage-Oriented Declaration"
    />
  );
}
