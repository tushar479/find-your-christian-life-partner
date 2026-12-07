import type { Metadata } from "next";
import {
  PublicLayout,
  SectionHeading,
} from "@/app/_components/public-site";

export const metadata: Metadata = {
  title: "About Us | Find Your Christian Life Partner",
  description:
    "Learn about our marriage-focused mission, values, and commitment to respectful, private connections.",
};

const principles = [
  {
    title: "Marriage with intention",
    text: "The platform is designed for Christians seeking a genuine life partner and a relationship oriented toward marriage.",
  },
  {
    title: "Respect at every step",
    text: "We encourage considerate communication, clear expectations, and care for the dignity of every person.",
  },
  {
    title: "Privacy by design",
    text: "Member profiles are not placed in a public directory. Access to member discovery is reserved for eligible members.",
  },
];

export default function AboutPage() {
  return (
    <PublicLayout>
      <main>
        <section className="bg-[#f8f6f1] px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-4xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#92713a]">
              Our purpose
            </p>
            <h1 className="mt-4 max-w-3xl font-serif text-4xl leading-tight text-[#18314f] sm:text-6xl">
              A thoughtful space for a shared future
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[#4c5865]">
              Find Your Christian Life Partner is a marriage-focused community
              for Christians seeking a genuine relationship grounded in faith,
              commitment, and mutual respect.
            </p>
          </div>
        </section>
        <section className="bg-white px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              description="Our approach keeps the purpose clear and the member journey considered."
              eyebrow="What guides us"
              title="A community built around care"
            />
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {principles.map((principle) => (
                <article
                  className="rounded-2xl border border-[#e7e1d6] bg-[#fbfaf7] p-7"
                  key={principle.title}
                >
                  <h2 className="font-serif text-2xl text-[#18314f]">
                    {principle.title}
                  </h2>
                  <p className="mt-4 text-sm leading-7 text-[#52606d]">
                    {principle.text}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
