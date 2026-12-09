import { isSupportedCountryCode } from "@/lib/onboarding/country-codes";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type MembershipCheckoutQuote = {
  quoteId: string;
  countryCode: string;
  currency: string;
  termMonths: number;
  baseAmountMinor: number;
  discountAmountMinor: number;
  payableAmountMinor: number;
  expiresAt: string;
};

export type MembershipCheckoutQuoteResult =
  | { status: "ready"; quote: MembershipCheckoutQuote }
  | { status: "expired" }
  | { status: "invalid" };

function parseNonNegativeSafeInteger(value: unknown): number | null {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : Number.NaN;

  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parsePositiveSafeInteger(value: unknown): number | null {
  const parsed = parseNonNegativeSafeInteger(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

export function getMembershipCountryCode(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const countryCode = value.trim().toUpperCase();
  return isSupportedCountryCode(countryCode) ? countryCode : null;
}

export function parseMembershipCheckoutQuote(
  value: unknown,
  expectedCountryCode: string,
  now = Date.now(),
): MembershipCheckoutQuoteResult {
  const rows = Array.isArray(value) ? value : value === null ? [] : [value];
  if (rows.length !== 1 || typeof rows[0] !== "object" || rows[0] === null) {
    return { status: "invalid" };
  }

  const row = rows[0] as Record<string, unknown>;
  const termMonths = parsePositiveSafeInteger(row.term_months);
  const baseAmountMinor = parsePositiveSafeInteger(row.base_amount_minor);
  const discountAmountMinor = parseNonNegativeSafeInteger(
    row.discount_amount_minor,
  );
  const payableAmountMinor = parsePositiveSafeInteger(
    row.payable_amount_minor,
  );

  if (
    typeof row.quote_id !== "string"
    || !UUID_PATTERN.test(row.quote_id)
    || row.country_code !== expectedCountryCode
    || typeof row.currency !== "string"
    || !/^[A-Z]{3}$/.test(row.currency)
    || row.country_verified !== false
    || typeof row.expires_at !== "string"
    || termMonths !== 12
    || baseAmountMinor === null
    || discountAmountMinor === null
    || payableAmountMinor === null
  ) {
    return { status: "invalid" };
  }

  const expiryTime = Date.parse(row.expires_at);
  if (!Number.isFinite(expiryTime)) {
    return { status: "invalid" };
  }
  if (expiryTime <= now) {
    return { status: "expired" };
  }

  return {
    status: "ready",
    quote: {
      quoteId: row.quote_id,
      countryCode: row.country_code,
      currency: row.currency,
      termMonths,
      baseAmountMinor,
      discountAmountMinor,
      payableAmountMinor,
      expiresAt: row.expires_at,
    },
  };
}

export function formatMinorAmount(amountMinor: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

export function formatQuoteExpiry(value: string) {
  return `${new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value))} UTC`;
}
