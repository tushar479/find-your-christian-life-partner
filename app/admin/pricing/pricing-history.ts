import { isSupportedCountryCode } from "@/lib/onboarding/country-codes";
import {
  buildPricingPreview,
  expectedCurrencyForRegion,
} from "./pricing-validation";

export type PricingHistoryEntry = {
  regionCode: string;
  currency: string;
  termMonths: 12;
  annualPriceMinor: string;
  enabled: boolean;
  effectiveFrom: string;
  effectiveUntil: string | null;
  version: string;
  discountType: "fixed_minor" | "basis_points" | null;
  discountValue: string | null;
  reasonCode: string | null;
  preview: NonNullable<ReturnType<typeof buildPricingPreview>>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integerString(value: unknown, allowZero = false): string | null {
  const text =
    typeof value === "number" && Number.isSafeInteger(value)
      ? String(value)
      : typeof value === "string" && /^\d+$/.test(value)
        ? value
        : null;
  if (text === null) {
    return null;
  }

  try {
    const parsed = BigInt(text);
    const zero = BigInt(0);
    return parsed > zero || (allowZero && parsed === zero) ? text : null;
  } catch {
    return null;
  }
}

function isDateTime(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function parsePricingHistoryRows(
  value: unknown,
  expectedRegion: string,
): PricingHistoryEntry[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const entries: PricingHistoryEntry[] = [];
  for (const candidate of value) {
    if (!isRecord(candidate)) {
      return null;
    }

    const regionCode = candidate.region_code;
    if (
      typeof regionCode !== "string"
      || regionCode !== expectedRegion
      || (
        regionCode !== "DEFAULT"
        && !isSupportedCountryCode(regionCode)
      )
    ) {
      return null;
    }

    const currency = candidate.currency;
    const termMonths = Number(candidate.term_months);
    const annualPriceMinor = integerString(candidate.annual_price_minor);
    const version = integerString(candidate.pricing_version);
    const enabled = candidate.enabled;
    const effectiveFrom = candidate.effective_from;
    const effectiveUntil = candidate.effective_until;
    const rawDiscountType = candidate.discount_type;
    const rawDiscountValue = candidate.discount_value;

    if (
      typeof currency !== "string"
      || currency !== expectedCurrencyForRegion(regionCode)
      || termMonths !== 12
      || annualPriceMinor === null
      || version === null
      || typeof enabled !== "boolean"
      || !isDateTime(effectiveFrom)
      || (
        effectiveUntil !== null
        && !isDateTime(effectiveUntil)
      )
    ) {
      return null;
    }

    let discountType: PricingHistoryEntry["discountType"] = null;
    let discountValue: string | null = null;
    if (rawDiscountType !== null || rawDiscountValue !== null) {
      if (
        (rawDiscountType !== "fixed_minor"
          && rawDiscountType !== "basis_points")
        || typeof rawDiscountValue !== "number"
          && typeof rawDiscountValue !== "string"
      ) {
        return null;
      }

      const parsedDiscount = integerString(rawDiscountValue, true);
      if (parsedDiscount === null) {
        return null;
      }
      discountType = rawDiscountType;
      discountValue = parsedDiscount;
    }

    const preview = buildPricingPreview(
      annualPriceMinor,
      currency,
      discountType,
      discountValue,
    );
    if (!preview) {
      return null;
    }

    entries.push({
      regionCode,
      currency,
      termMonths: 12,
      annualPriceMinor,
      enabled,
      effectiveFrom,
      effectiveUntil,
      version,
      discountType,
      discountValue,
      reasonCode:
        typeof candidate.last_audit_reason === "string"
          ? candidate.last_audit_reason
          : null,
      preview,
    });
  }

  return entries;
}
