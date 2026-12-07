import Image from "next/image";
import Link from "next/link";
import {
  PrimaryButton,
  PublicLayout,
  SectionHeading,
} from "@/app/_components/public-site";

const steps = [
  "Create your profile",
  "Verify your details",
  "Submit for review",
  "Receive an administrative decision",
  "Complete annual membership payment after approval",
  "Connect with eligible members after activation",
];

const values = [
  {
    number: "01",
    title: "Marriage-minded",
    description:
      "A community for Christians who are intentional about finding a life partner.",
  },
  {
    number: "02",
    title: "Reviewed profiles",
    description:
      "Profiles are submitted for administrative review before membership approval.",
  },
  {
    number: "03",
    title: "Verified details",
    description:
      "Email and phone verification are part of the member application journey.",
  },
  {
    number: "04",
    title: "Privacy-conscious",
    description:
      "There is no public member directory. Member discovery is restricted to eligible members.",
  },
];

export default function Home() {
  return (
    <PublicLayout>
      <main>
        <section className="overflow-hidden bg-[#f8f6f1]">
          <div className="mx-auto grid min-h-[620px] max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-12 lg:py-24">
            <div className="max-w-2xl">
              <p className="mb-6 inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#92713a]">
                <span aria-hidden="true" className="h-px w-8 bg-[#b38a45]" />
                A thoughtful path to marriage
              </p>
              <h1 className="font-serif text-5xl leading-[1.08] tracking-[-0.035em] text-[#18314f] sm:text-6xl lg:text-[4.35rem]">
                Find a meaningful connection{" "}
                <span className="italic text-[#9b783e]">rooted in faith.</span>
              </h1>
              <p className="mt-7 max-w-xl text-lg leading-8 text-[#4c5865] sm:text-xl">
                A marriage-focused community for Christians seeking a genuine
                life partner, built around intention, respect, and care for
                privacy.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <PrimaryButton href="/signup">Begin Your Journey</PrimaryButton>
                <Link
                  className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#c9c1b2] px-6 py-3 text-sm font-semibold text-[#18314f] transition hover:border-[#18314f] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#18314f]"
                  href="/how-it-works"
                >
                  How It Works
                </Link>
              </div>
              <p className="mt-6 text-sm leading-6 text-[#65717d]">
                Your profile is not listed in a public member directory.
              </p>
            </div>
            <div className="relative mx-auto w-full max-w-[540px]">
              <div
                aria-hidden="true"
                className="absolute -inset-4 rounded-[2.5rem] border border-[#d9c9a7] sm:-inset-6"
              />
              <div className="relative overflow-hidden rounded-[2rem] bg-[#e6e1d6] shadow-[0_24px_70px_rgba(24,49,79,0.14)]">
                <Image
                  alt="Illustration of two quiet paths meeting beneath a warm sunrise"
                  className="h-auto w-full"
                  height={860}
                  priority
                  src="/faithful-connection.svg"
                  width={800}
                />
                <div className="absolute bottom-5 left-5 right-5 rounded-2xl border border-white/60 bg-white/90 p-4 shadow-lg backdrop-blur-sm sm:bottom-7 sm:left-7 sm:right-7 sm:p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#92713a]">
                    Built around intention
                  </p>
                  <p className="mt-1 font-serif text-xl text-[#18314f] sm:text-2xl">
                    Faith. Respect. A shared future.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="how-it-works-heading"
          className="bg-white px-5 py-20 sm:px-8 sm:py-24 lg:px-12"
          id="how-it-works"
        >
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              description="A clear process gives members time to build a thoughtful profile and understand what comes next."
              eyebrow="A considered journey"
              title="One step at a time"
            />
            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {steps.map((step, index) => (
                <li
                  className="flex min-h-36 gap-5 rounded-2xl border border-[#e9e4da] bg-[#fbfaf7] p-6"
                  key={step}
                >
                  <span
                    aria-hidden="true"
                    className="font-serif text-3xl text-[#b38a45]"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="pt-1 text-base font-semibold leading-7 text-[#18314f]">
                    {step}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mx-auto mt-8 max-w-3xl text-center text-sm leading-6 text-[#65717d]">
              Administrative approval does not activate membership. Payment
              follows approval, and member discovery is available only after
              verified payment and membership activation.
            </p>
          </div>
        </section>

        <section
          aria-labelledby="why-choose-heading"
          className="bg-[#18314f] px-5 py-20 text-white sm:px-8 sm:py-24 lg:px-12"
        >
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              description="A respectful environment begins with clear expectations and a careful member journey."
              eyebrow="What matters here"
              light
              title="A more intentional way to meet"
            />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {values.map((value) => (
                <article
                  className="rounded-2xl border border-white/15 bg-white/[0.06] p-6"
                  key={value.number}
                >
                  <p className="font-serif text-3xl text-[#d9bd82]">
                    {value.number}
                  </p>
                  <h3 className="mt-7 text-lg font-semibold">{value.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-[#d5dce3]">
                    {value.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#f3efe6] px-5 py-20 sm:px-8 sm:py-24 lg:px-12">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-2 lg:items-center">
            <div>
              <SectionHeading
                align="left"
                eyebrow="Trust and safety"
                title="A private process, with clear boundaries"
              />
              <p className="mt-5 max-w-xl leading-7 text-[#4c5865]">
                Member profiles are not openly browsable. Submitted profiles
                are reviewed by the administration, and discovery is limited
                to eligible members after membership activation.
              </p>
              <p className="mt-4 max-w-xl leading-7 text-[#4c5865]">
                Members are expected to communicate respectfully and to report
                concerning behaviour through the platform&apos;s designated
                reporting option when available.
              </p>
            </div>
            <div className="rounded-3xl border border-[#ded5c4] bg-white p-7 shadow-sm sm:p-9">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#92713a]">
                A few things to know
              </p>
              <ul className="mt-5 space-y-4 text-sm leading-6 text-[#364b61]">
                <li className="flex gap-3">
                  <span aria-hidden="true" className="text-[#9b783e]">
                    ◆
                  </span>
                  No public member directory
                </li>
                <li className="flex gap-3">
                  <span aria-hidden="true" className="text-[#9b783e]">
                    ◆
                  </span>
                  Administrative profile review before approval
                </li>
                <li className="flex gap-3">
                  <span aria-hidden="true" className="text-[#9b783e]">
                    ◆
                  </span>
                  Member discovery only after payment and activation
                </li>
                <li className="flex gap-3">
                  <span aria-hidden="true" className="text-[#9b783e]">
                    ◆
                  </span>
                  Clear expectations for respectful conduct
                </li>
              </ul>
              <Link
                className="mt-7 inline-flex text-sm font-semibold text-[#18314f] underline decoration-[#b38a45] decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#18314f]"
                href="/faq"
              >
                Read trust and safety FAQs
              </Link>
            </div>
          </div>
        </section>

        <section className="bg-white px-5 py-20 sm:px-8 sm:py-24 lg:px-12">
          <div className="mx-auto flex max-w-7xl flex-col gap-8 rounded-[2rem] bg-[#f8f6f1] p-7 sm:p-10 lg:flex-row lg:items-center lg:justify-between lg:p-14">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#92713a]">
                Membership
              </p>
              <h2 className="mt-3 font-serif text-3xl leading-tight text-[#18314f] sm:text-4xl">
                Membership begins after approval
              </h2>
              <p className="mt-4 max-w-xl leading-7 text-[#4c5865]">
                Annual membership is available after administrative approval.
                Prices vary by country, and membership pricing will be
                displayed before payment.
              </p>
            </div>
            <Link
              className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full border border-[#bca36f] px-6 py-3 text-sm font-semibold text-[#18314f] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#18314f]"
              href="/membership"
            >
              Explore Membership
            </Link>
          </div>
        </section>

        <section className="bg-[#18314f] px-5 py-20 text-center text-white sm:px-8 sm:py-24">
          <div className="mx-auto max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d9bd82]">
              Your next chapter starts with intention
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-tight sm:text-5xl">
              Start your journey toward marriage
            </h2>
            <p className="mx-auto mt-5 max-w-xl leading-7 text-[#d5dce3]">
              Create a profile and take the first step at your own pace.
            </p>
            <div className="mt-8">
              <PrimaryButton href="/signup">Get Started</PrimaryButton>
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
