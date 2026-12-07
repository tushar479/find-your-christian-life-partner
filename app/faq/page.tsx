import type { Metadata } from "next";
import {
  FAQAccordion,
  PublicLayout,
  SectionHeading,
} from "@/app/_components/public-site";

export const metadata: Metadata = {
  title: "FAQs | Find Your Christian Life Partner",
  description:
    "Answers about registration, profile review, annual membership, privacy, and support.",
};

const questions = [
  {
    question: "Who can register?",
    answer:
      "The platform is for Christians seeking a genuine life partner and a marriage-oriented relationship. Any additional eligibility requirements will be shown during registration when finalized.",
  },
  {
    question: "Is registration free?",
    answer:
      "You can create an account, complete your profile, and submit it for review without paying. Annual membership payment is requested only after administrative approval.",
  },
  {
    question: "When do I pay?",
    answer:
      "Payment follows administrative approval. Membership pricing will be displayed before payment and varies by country.",
  },
  {
    question: "Why is administrative approval required?",
    answer:
      "Profiles are reviewed before membership approval to support a thoughtful, marriage-focused community. Approval does not guarantee a particular outcome or activate membership.",
  },
  {
    question: "Can I browse members before payment?",
    answer:
      "No. There is no public member directory. Member discovery is available only after verified payment and membership activation.",
  },
  {
    question: "How are profile photos reviewed?",
    answer:
      "Photos submitted with your profile are part of the administrative review process. Photos are not displayed in a public member directory.",
  },
  {
    question: "How is my personal information protected?",
    answer:
      "Member profiles are not publicly browsable, and member discovery is restricted. The privacy document on this site is a draft and is not effective; please do not treat it as the final privacy notice.",
  },
  {
    question: "Can I report suspicious behaviour?",
    answer:
      "Use the platform's designated reporting option when it is available. Reporting and support contact details are still being finalized. Do not share passwords, verification codes, or financial account details with another member.",
  },
  {
    question: "What happens when membership expires?",
    answer:
      "Membership is annual. The expiry date and any renewal choices will be shown before payment; member discovery requires an active membership.",
  },
  {
    question: "How do I contact support?",
    answer:
      "A verified support contact channel has not yet been published. Please check the Contact page for updates; no support email or phone number is currently provided.",
  },
];

export default function FAQPage() {
  return (
    <PublicLayout>
      <main>
        <section className="bg-[#f8f6f1] px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-4xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#92713a]">
              Frequently asked questions
            </p>
            <h1 className="mt-4 font-serif text-4xl leading-tight text-[#18314f] sm:text-6xl">
              Helpful answers, before you begin
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[#4c5865]">
              Learn about the profile journey, membership timing, and how
              privacy works on the platform.
            </p>
          </div>
        </section>
        <section className="bg-white px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-4xl">
            <SectionHeading
              align="left"
              eyebrow="Your questions"
              title="The details that matter"
            />
            <div className="mt-9">
              <FAQAccordion items={questions} />
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
