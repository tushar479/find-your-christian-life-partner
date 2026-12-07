import Link from "next/link";
import type { ReactNode } from "react";

const navigationLinks = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/membership", label: "Membership" },
  { href: "/faq", label: "FAQs" },
  { href: "/contact", label: "Contact" },
];

const legalLinks = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/marriage-declaration", label: "Marriage Declaration" },
];

const focusClasses =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9bd82]";

export function PublicHeader() {
  return (
    <header className="relative z-20 border-b border-white/10 bg-[#18314f] text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 py-4 sm:px-8 lg:px-12">
        <Link
          className={`flex min-w-0 items-center gap-3 rounded-sm ${focusClasses}`}
          href="/"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#d9bd82] font-serif text-lg text-[#e2cb9a]"
          >
            F
          </span>
          <span className="max-w-52 font-serif text-base leading-5 sm:max-w-none sm:text-lg">
            Find Your Christian Life Partner
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-5 xl:flex"
        >
          {navigationLinks.map((link) => (
            <Link
              className={`rounded-sm text-sm text-[#e8edf2] transition hover:text-[#e2cb9a] ${focusClasses}`}
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-4 xl:flex">
          <Link
            className={`rounded-sm text-sm font-medium text-white hover:text-[#e2cb9a] ${focusClasses}`}
            href="/login"
          >
            Sign In
          </Link>
          <Link
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#d9bd82] px-5 text-sm font-semibold text-[#18314f] transition hover:bg-[#ead9b2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            href="/signup"
          >
            Get Started
          </Link>
        </div>

        <details className="relative xl:hidden">
          <summary
            aria-label="Open or close main navigation"
            className={`flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border border-white/30 px-4 text-sm font-semibold marker:content-none ${focusClasses}`}
          >
            Menu
            <span aria-hidden="true" className="text-[#e2cb9a]">
              +
            </span>
          </summary>
          <nav
            aria-label="Mobile navigation"
            className="absolute right-0 top-[calc(100%+0.75rem)] z-30 w-[min(19rem,calc(100vw-2.5rem))] rounded-2xl border border-[#e4dfd5] bg-white p-3 text-[#18314f] shadow-xl"
          >
            {navigationLinks.map((link) => (
              <Link
                className={`block rounded-lg px-4 py-3 text-sm font-medium hover:bg-[#f8f6f1] ${focusClasses}`}
                href={link.href}
                key={link.href}
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#e9e4da] pt-3">
              <Link
                className={`rounded-lg px-4 py-3 text-center text-sm font-semibold hover:bg-[#f8f6f1] ${focusClasses}`}
                href="/login"
              >
                Sign In
              </Link>
              <Link
                className="rounded-lg bg-[#18314f] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#294865] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                href="/signup"
              >
                Get Started
              </Link>
            </div>
          </nav>
        </details>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="bg-[#10253e] px-5 py-12 text-white sm:px-8 lg:px-12">
      <div className="mx-auto grid max-w-7xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Link
            className={`inline-flex rounded-sm font-serif text-xl ${focusClasses}`}
            href="/"
          >
            Find Your Christian Life Partner
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-[#c8d1da]">
            A marriage-focused community for Christians seeking a genuine life
            partner.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[#d9bd82]">
            Explore
          </h2>
          <ul className="mt-4 space-y-3">
            {navigationLinks.map((link) => (
              <li key={link.href}>
                <Link
                  className={`rounded-sm text-sm text-[#d5dce3] hover:text-white ${focusClasses}`}
                  href={link.href}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[#d9bd82]">
            Information
          </h2>
          <ul className="mt-4 space-y-3">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link
                  className={`rounded-sm text-sm text-[#d5dce3] hover:text-white ${focusClasses}`}
                  href={link.href}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                className={`rounded-sm text-sm text-[#d5dce3] hover:text-white ${focusClasses}`}
                href="/contact"
              >
                Contact support
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="mx-auto mt-10 max-w-7xl border-t border-white/15 pt-5 text-xs leading-5 text-[#b7c1cc]">
        <p>
          Legal pages currently contain drafts for review and are not effective.
          Membership access is subject to approval, payment, and activation.
        </p>
        <p className="mt-3">
          Find Your Christian Life Partner
        </p>
      </div>
    </footer>
  );
}

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f8f6f1] text-[#18314f]">
      <PublicHeader />
      <div className="flex-1">{children}</div>
      <PublicFooter />
    </div>
  );
}

export function PrimaryButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#d9bd82] px-6 py-3 text-sm font-semibold text-[#18314f] transition hover:bg-[#ead9b2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#18314f]"
      href={href}
    >
      {children}
    </Link>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  light = false,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  light?: boolean;
}) {
  return (
    <div className={`${align === "center" ? "mx-auto text-center" : ""} max-w-3xl`}>
      <p
        className={`text-xs font-semibold uppercase tracking-[0.2em] ${
          light ? "text-[#d9bd82]" : "text-[#92713a]"
        }`}
      >
        {eyebrow}
      </p>
      <h2
        className={`mt-3 font-serif text-3xl leading-tight tracking-[-0.02em] sm:text-4xl ${
          light ? "text-white" : "text-[#18314f]"
        }`}
      >
        {title}
      </h2>
      {description && (
        <p
          className={`mt-4 text-base leading-7 ${
            light ? "text-[#d5dce3]" : "text-[#5d6975]"
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}

export function FAQAccordion({
  items,
}: {
  items: Array<{ question: string; answer: string }>;
}) {
  return (
    <div className="divide-y divide-[#e7e1d6] border-y border-[#e7e1d6]">
      {items.map((item) => (
        <details className="group py-1" key={item.question}>
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 py-4 text-left font-semibold text-[#18314f] marker:content-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] [&::-webkit-details-marker]:hidden">
            <span>{item.question}</span>
            <span
              aria-hidden="true"
              className="shrink-0 font-normal text-[#92713a] transition-transform group-open:rotate-45"
            >
              +
            </span>
          </summary>
          <p className="max-w-3xl pb-5 pr-8 text-sm leading-7 text-[#52606d]">
            {item.answer}
          </p>
        </details>
      ))}
    </div>
  );
}

export function DraftLegalPage({
  title,
  sections,
}: {
  title: string;
  sections: string[];
}) {
  return (
    <PublicLayout>
      <main className="px-5 py-12 sm:px-8 sm:py-16 lg:px-12">
        <article className="mx-auto max-w-4xl">
          <div
            className="rounded-xl border border-[#b84a3d] bg-[#fff4f1] px-5 py-4 text-sm font-bold tracking-[0.08em] text-[#842e25] sm:text-base"
            role="note"
          >
            DRAFT - FOR LEGAL REVIEW - NOT EFFECTIVE
          </div>
          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-[#92713a]">
            Version 0.1 · Content pending legal review
          </p>
          <h1 className="mt-3 font-serif text-4xl leading-tight text-[#18314f] sm:text-5xl">
            {title}
          </h1>
          <p className="mt-5 max-w-3xl rounded-2xl border border-[#e7dfd0] bg-white p-5 text-sm leading-7 text-[#4c5865] sm:p-6">
            The prepared Draft v0.1 text was not available in the project
            workspace. This page is a placeholder for that document. It is not
            effective, and it does not request or record consent.
          </p>
          <div className="mt-10 space-y-8">
            {sections.map((section, index) => (
              <section key={section}>
                <h2 className="font-serif text-2xl text-[#18314f]">
                  {index + 1}. {section}
                </h2>
                <p className="mt-3 leading-7 text-[#5d6975]">
                  Placeholder: insert the corresponding text from the
                  legally-reviewed document before publication.
                </p>
              </section>
            ))}
          </div>
        </article>
      </main>
    </PublicLayout>
  );
}
