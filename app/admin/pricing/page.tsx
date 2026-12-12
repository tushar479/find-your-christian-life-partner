import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getAdminAccess } from "@/lib/admin/access";
import AdminHeader from "@/app/admin/_components/admin-header";
import { getCountryOptions } from "@/lib/onboarding/options";
import PricingForm from "./_components/pricing-form";
import PaymentSettings from "./_components/payment-settings";
import { loadMatchmakingSettings } from "@/lib/member/matchmaking-settings";
import {
  parsePricingHistoryRows,
  type PricingHistoryEntry,
} from "./pricing-history";
import type { PricingRegionOption } from "./pricing-validation";

const HISTORY_PAGE_SIZE = 25;
const DEFAULT_REGION = "IN";
const MAX_PAGE_NUMBER = 10_000;

type PricingSearchParams = {
  region?: string | string[];
  page?: string | string[];
  saved?: string | string[];
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function safeDatabaseCode(code: unknown): string {
  return typeof code === "string" && /^[0-9A-Z]{5}$/i.test(code)
    ? code.toUpperCase()
    : "unknown";
}

function formatUtcDate(value: string): string {
  return `${new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value))} UTC`;
}

function AdminPricingUnavailable({
  message,
}: {
  message: string;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <section
        className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm"
        role="alert"
      >
        <h1 className="text-2xl font-semibold text-[#18314f]">
          Pricing management unavailable
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-700">{message}</p>
        <Link
          className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-4 py-2.5 font-semibold text-white hover:bg-[#10253e]"
          href="/admin/pricing"
        >
          Try again
        </Link>
      </section>
    </main>
  );
}

function PricingVersionSummary({
  entry,
  regionName,
}: {
  entry: PricingHistoryEntry;
  regionName: string;
}) {
  return (
    <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div>
        <dt className="text-sm text-slate-600">Region</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">{regionName}</dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Currency</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">{entry.currency}</dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Annual price</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">
          {entry.preview.annualPrice}
        </dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Discount</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">
          {entry.preview.discount}
        </dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Final payable amount</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">
          {entry.preview.finalPrice}
        </dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Membership term</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">12 months</dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Pricing version</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">{entry.version}</dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Effective start</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">
          {formatUtcDate(entry.effectiveFrom)}
        </dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Effective end</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">
          {entry.effectiveUntil
            ? formatUtcDate(entry.effectiveUntil)
            : "No scheduled end"}
        </dd>
      </div>
      <div>
        <dt className="text-sm text-slate-600">Status</dt>
        <dd className="mt-1 font-semibold text-[#18314f]">
          {entry.enabled ? "Enabled" : "Disabled"}
        </dd>
      </div>
    </dl>
  );
}

function PricingHistoryTable({
  entries,
}: {
  entries: PricingHistoryEntry[];
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#e8e4dc]">
      <table className="min-w-full divide-y divide-[#e8e4dc] text-left text-sm">
        <thead className="bg-[#f8f6f1] text-xs uppercase tracking-wide text-slate-600">
          <tr>
            <th className="px-4 py-3" scope="col">Version</th>
            <th className="px-4 py-3" scope="col">Region</th>
            <th className="px-4 py-3" scope="col">Currency</th>
            <th className="px-4 py-3" scope="col">Annual price</th>
            <th className="px-4 py-3" scope="col">Discount</th>
            <th className="px-4 py-3" scope="col">Final price</th>
            <th className="px-4 py-3" scope="col">Effective start (UTC)</th>
            <th className="px-4 py-3" scope="col">Effective end (UTC)</th>
            <th className="px-4 py-3" scope="col">Status</th>
            <th className="px-4 py-3" scope="col">Reason code</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e8e4dc] bg-white">
          {entries.map((entry) => (
            <tr key={`${entry.regionCode}-${entry.version}`}>
              <td className="whitespace-nowrap px-4 py-3 font-semibold">
                {entry.version}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {entry.regionCode}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {entry.currency}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {entry.preview.annualPrice}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {entry.preview.discount}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {entry.preview.finalPrice}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {formatUtcDate(entry.effectiveFrom)}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {entry.effectiveUntil
                  ? formatUtcDate(entry.effectiveUntil)
                  : "No scheduled end"}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {entry.enabled ? "Enabled" : "Disabled"}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {entry.reasonCode ?? "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminPricingPage({
  searchParams,
}: {
  searchParams: Promise<PricingSearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
          <p role="status">Loading membership pricing...</p>
        </main>
      }
    >
      <AdminPricingContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminPricingContent({
  searchParams,
}: {
  searchParams: Promise<PricingSearchParams>;
}) {
  await connection();
  const access = await getAdminAccess();

  if (access.status === "unauthenticated") {
    redirect("/login");
  }
  if (access.status === "email-unconfirmed") {
    redirect("/account");
  }
  if (access.status === "forbidden") {
    notFound();
  }
  if (access.status !== "authorized") {
    return (
      <AdminPricingUnavailable
        message="Administrator access could not be verified. Refresh the page to try again."
      />
    );
  }

  const params = await searchParams;
  const settings = await loadMatchmakingSettings(access.supabase);
  if (!settings) {
    return <AdminPricingUnavailable message="Payment settings could not be loaded. Try again." />;
  }
  const countryOptions = getCountryOptions();
  const regionOptions: PricingRegionOption[] = [
    {
      value: "DEFAULT",
      label: "DEFAULT — fallback for eligible countries",
      currency: "USD",
    },
    ...countryOptions.map(({ value, label }) => ({
      value,
      label: `${label} (${value})`,
      currency:
        value === "IN" ? "INR" : value === "CA" ? "CAD" : "USD",
    })),
  ];

  const requestedRegion = firstParam(params.region) ?? DEFAULT_REGION;
  const selectedRegion = regionOptions.some(
    (option) => option.value === requestedRegion,
  )
    ? requestedRegion
    : DEFAULT_REGION;
  const requestedPage = Number(firstParam(params.page) ?? "1");
  const pageNumber =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, MAX_PAGE_NUMBER)
      : 1;
  const start = (pageNumber - 1) * HISTORY_PAGE_SIZE;
  const now = new Date().toISOString();

  const lookup = await (async () => {
    try {
      return {
        results: await Promise.all([
          access.supabase
            .rpc("admin_list_membership_pricing_history", {
              p_region_code: selectedRegion,
            })
            .lte("effective_from", now)
            .or(`effective_until.is.null,effective_until.gt.${now}`)
            .range(0, 0),
          access.supabase
            .rpc("admin_list_membership_pricing_history", {
              p_region_code: selectedRegion,
            })
            .range(start, start + HISTORY_PAGE_SIZE),
        ]),
      };
    } catch {
      return null;
    }
  })();

  if (!lookup) {
    console.error("Administrator pricing history lookup failed.");
    return (
      <AdminPricingUnavailable
        message="Pricing history could not be loaded. Try again."
      />
    );
  }

  const [currentResult, historyResult] = lookup.results;
  if (currentResult.error || historyResult.error) {
    console.error("Administrator pricing history lookup failed.", {
      code: safeDatabaseCode(
        currentResult.error?.code ?? historyResult.error?.code,
      ),
    });
    return (
      <AdminPricingUnavailable
        message="Pricing history could not be loaded. Try again."
      />
    );
  }

  const currentRows = parsePricingHistoryRows(
    currentResult.data,
    selectedRegion,
  );
  const requestedRows = parsePricingHistoryRows(
    historyResult.data,
    selectedRegion,
  );
  if (!currentRows || !requestedRows) {
    console.error("Administrator pricing history response was invalid.");
    return (
      <AdminPricingUnavailable
        message="Pricing history could not be verified. Try again."
      />
    );
  }

  const currentPricing = currentRows[0] ?? null;
  const hasNextPage = requestedRows.length > HISTORY_PAGE_SIZE;
  const historyEntries = requestedRows.slice(0, HISTORY_PAGE_SIZE);
  const hasPricingVersions =
    currentPricing !== null || requestedRows.length > 0 || pageNumber > 1;
  const selectedRegionName =
    regionOptions.find((option) => option.value === selectedRegion)?.label
    ?? selectedRegion;
  const saved = firstParam(params.saved) === "1";

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">
              Administrator
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">
              Membership pricing management
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700">
              Create append-only annual pricing versions. The 12-month term is
              fixed. Member checkout quotes continue to be calculated by the
              authenticated Supabase pricing RPC.
            </p>
          </div>
          <Link
            className="inline-flex min-h-11 items-center rounded-lg border border-[#18314f] px-4 py-2.5 font-semibold text-[#18314f] hover:bg-slate-50"
            href="/admin/review"
          >
            Profile review queue
          </Link>
        </div>
      </header>

      {saved && (
        <p
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-900"
          role="status"
        >
          Pricing version saved successfully. Previous versions remain in the
          history below.
        </p>
      )}

      <PaymentSettings
        paymentsEnabled={settings.paymentsEnabled}
        temporaryFreeAccessEnabled={settings.temporaryFreeAccessEnabled}
      />

      <section className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <h2 className="text-2xl font-semibold text-[#18314f]">
              Current pricing overview
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Review one country or region and its version history at a time.
            </p>
          </div>
          <form action="/admin/pricing" className="flex flex-wrap items-end gap-3">
            <label className="space-y-2 text-sm font-medium text-slate-800">
              <span>Pricing region</span>
              <select
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
                defaultValue={selectedRegion}
                name="region"
              >
                {regionOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="inline-flex min-h-11 items-center rounded-lg border border-[#18314f] px-4 py-2.5 font-semibold text-[#18314f] hover:bg-slate-50"
              type="submit"
            >
              View region
            </button>
          </form>
        </div>

        {currentPricing ? (
          <PricingVersionSummary
            entry={currentPricing}
            regionName={selectedRegionName}
          />
        ) : !hasPricingVersions ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">
            <p className="font-semibold text-[#18314f]">
              No membership pricing has been configured.
            </p>
            <p className="mt-1 text-sm text-slate-600">
              No version exists for the selected region.
            </p>
          </div>
        ) : (
          <p className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-700">
            No pricing version is effective at the current time. Review the
            history below for scheduled or expired versions.
          </p>
        )}
      </section>

      <section
        aria-labelledby="create-pricing-heading"
        className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm sm:p-8"
      >
        <h2
          className="text-2xl font-semibold text-[#18314f]"
          id="create-pricing-heading"
        >
          Create a pricing version
        </h2>
        <p className="mb-6 mt-2 text-sm leading-6 text-slate-600">
          India development example: INR 100.00 annually, no discount. The form
          is preselected for India, but no price is saved until an administrator
          previews and confirms it.
        </p>
        <PricingForm
          key={selectedRegion}
          hasPricingVersions={hasPricingVersions}
          initialRegion={selectedRegion}
          regionOptions={regionOptions}
        />
      </section>

      <section
        aria-labelledby="pricing-history-heading"
        className="space-y-5 rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              className="text-2xl font-semibold text-[#18314f]"
              id="pricing-history-heading"
            >
              Pricing history
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Showing up to {HISTORY_PAGE_SIZE} versions for {selectedRegionName}.
            </p>
          </div>
          <p className="text-sm text-slate-600">
            Page {pageNumber}
          </p>
        </div>

        {historyEntries.length ? (
          <PricingHistoryTable entries={historyEntries} />
        ) : (
          <p className="rounded-xl border border-[#e8e4dc] bg-[#fbfaf7] p-5 text-sm text-slate-700">
            No pricing versions are on this page.
          </p>
        )}

        <nav aria-label="Pricing history pages" className="flex justify-between">
          {pageNumber > 1 ? (
            <Link
              className="inline-flex min-h-11 items-center rounded-lg border border-[#18314f] px-4 py-2.5 font-semibold text-[#18314f] hover:bg-slate-50"
              href={`/admin/pricing?region=${encodeURIComponent(selectedRegion)}&page=${pageNumber - 1}`}
            >
              Previous
            </Link>
          ) : (
            <span />
          )}
          {hasNextPage && (
            <Link
              className="inline-flex min-h-11 items-center rounded-lg border border-[#18314f] px-4 py-2.5 font-semibold text-[#18314f] hover:bg-slate-50"
              href={`/admin/pricing?region=${encodeURIComponent(selectedRegion)}&page=${pageNumber + 1}`}
            >
              Next
            </Link>
          )}
        </nav>
      </section>
    </main>
  );
}
