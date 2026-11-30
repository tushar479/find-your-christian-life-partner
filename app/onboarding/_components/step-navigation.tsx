"use client";

import Link from "next/link";

type StepNavigationProps = {
  backHref: string;
  pending: boolean;
};

const buttonBase =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60";

export default function StepNavigation({
  backHref,
  pending,
}: StepNavigationProps) {
  return (
    <div className="flex flex-col gap-3 border-t border-[#eeeae2] pt-5 sm:flex-row sm:items-center sm:justify-between">
      <Link
        className={`${buttonBase} border border-slate-300 bg-white text-[#18314f] hover:bg-slate-50`}
        href={backHref}
      >
        Back
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          className={`${buttonBase} bg-[#18314f] text-white hover:bg-[#10253e]`}
          disabled={pending}
          name="intent"
          type="submit"
          value="continue"
        >
          Save &amp; Continue
        </button>
        <button
          className={`${buttonBase} border border-[#d6c49e] bg-[#fbf8f0] text-[#18314f] hover:bg-[#f5efdf]`}
          disabled={pending}
          name="intent"
          type="submit"
          value="exit"
        >
          Save &amp; Exit
        </button>
      </div>
    </div>
  );
}
