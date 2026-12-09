import { isSupportedCountryCode } from "@/lib/onboarding/country-codes";

const MAX_BIGINT = BigInt("9223372036854775807");
const ZERO = BigInt(0);
const MINOR_UNIT_SCALE = BigInt(100);
const BASIS_POINT_SCALE = BigInt(10_000);
export const EFFECTIVE_START_BUFFER_MS = 10 * 60 * 1000;

const CURRENCY_MINOR_UNITS: Readonly<Record<string, number>> = {
  CAD: 2,
  INR: 2,
  USD: 2,
};

export type PricingRegionOption = {
  value: string;
  label: string;
  currency: string;
};

export type PricingPreview = {
  annualPrice: string;
  discount: string;
  finalPrice: string;
};

export type ValidatedPricingInput = {
  regionCode: string;
  currency: string;
  annualPriceMinor: string;
  enabled: boolean;
  effectiveFrom: string;
  effectiveUntil: string | null;
  discountType: "fixed_minor" | "basis_points" | null;
  discountValue: string | null;
  reasonCode: string;
  preview: PricingPreview;
};

export type PricingValidationResult =
  | { ok: true; value: ValidatedPricingInput }
  | { ok: false; message: string };

function getText(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  return typeof value === "string" ? value : null;
}

export function expectedCurrencyForRegion(regionCode: string): string {
  if (regionCode === "IN") {
    return "INR";
  }
  if (regionCode === "CA") {
    return "CAD";
  }
  return "USD";
}

function parseMinorUnits(value: string, currency: string): bigint | null {
  const minorUnits = CURRENCY_MINOR_UNITS[currency];
  if (minorUnits === undefined || minorUnits !== 2) {
    return null;
  }

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) {
    return null;
  }

  const major = BigInt(match[1]);
  const fraction = BigInt((match[2] ?? "").padEnd(minorUnits, "0"));
  const amount = major * MINOR_UNIT_SCALE + fraction;
  return amount <= MAX_BIGINT ? amount : null;
}

function parseBasisPoints(value: string): bigint | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) {
    return null;
  }

  const percentage = BigInt(match[1]) * MINOR_UNIT_SCALE
    + BigInt((match[2] ?? "").padEnd(2, "0"));
  return percentage > ZERO && percentage < BASIS_POINT_SCALE
    ? percentage
    : null;
}

function parseUtcDateTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    return null;
  }

  const date = new Date(value);
  if (
    !Number.isFinite(date.getTime())
    || date.toISOString() !== value
  ) {
    return null;
  }
  return date;
}

function formatMinorAmount(amount: bigint, currency: string): string {
  const whole = amount / MINOR_UNIT_SCALE;
  const fraction = String(amount % MINOR_UNIT_SCALE).padStart(2, "0");
  return `${currency} ${new Intl.NumberFormat("en-US").format(whole)}.${fraction}`;
}

function formatBasisPoints(value: bigint): string {
  const whole = value / MINOR_UNIT_SCALE;
  const fraction = String(value % MINOR_UNIT_SCALE)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return `${whole}${fraction ? `.${fraction}` : ""}%`;
}

export function buildPricingPreview(
  annualPriceMinor: string,
  currency: string,
  discountType: "fixed_minor" | "basis_points" | null,
  discountValue: string | null,
): PricingPreview | null {
  let annualPrice: bigint;
  let discountAmount = ZERO;

  try {
    annualPrice = BigInt(annualPriceMinor);
    if (discountValue !== null) {
      const discount = BigInt(discountValue);
      if (discountType === "fixed_minor") {
        discountAmount = discount;
      } else if (discountType === "basis_points") {
        discountAmount = annualPrice * discount / BASIS_POINT_SCALE;
      } else {
        return null;
      }
    } else if (discountType !== null) {
      return null;
    }
  } catch {
    return null;
  }

  const payable = annualPrice - discountAmount;
  if (
    annualPrice <= ZERO
    || discountAmount < ZERO
    || payable <= ZERO
    || CURRENCY_MINOR_UNITS[currency] !== 2
  ) {
    return null;
  }

  let discount = "None";
  if (discountType === "fixed_minor") {
    discount = `${formatMinorAmount(discountAmount, currency)} off`;
  } else if (discountType === "basis_points" && discountValue !== null) {
    discount = `${formatBasisPoints(BigInt(discountValue))} (${formatMinorAmount(discountAmount, currency)} off)`;
  }

  return {
    annualPrice: formatMinorAmount(annualPrice, currency),
    discount,
    finalPrice: formatMinorAmount(payable, currency),
  };
}

export function validatePricingForm(
  formData: FormData,
  now = Date.now(),
  requireConfirmation = false,
): PricingValidationResult {
  const regionCode = getText(formData, "regionCode")?.trim() ?? "";
  if (
    regionCode !== "DEFAULT"
    && !isSupportedCountryCode(regionCode)
  ) {
    return { ok: false, message: "Choose a supported country or DEFAULT region." };
  }

  const currency = getText(formData, "currency")?.trim().toUpperCase() ?? "";
  if (
    !/^[A-Z]{3}$/.test(currency)
    || currency !== expectedCurrencyForRegion(regionCode)
  ) {
    return {
      ok: false,
      message: `Choose ${expectedCurrencyForRegion(regionCode)} for this region.`,
    };
  }

  const annualPriceRaw = getText(formData, "annualPrice") ?? "";
  const annualPrice = parseMinorUnits(annualPriceRaw, currency);
  if (annualPrice === null || annualPrice <= ZERO) {
    return {
      ok: false,
      message: "Enter a positive annual price with no more than two decimal places.",
    };
  }

  const effectiveFromRaw = getText(formData, "effectiveFrom") ?? "";
  const effectiveFromDate = parseUtcDateTime(effectiveFromRaw);
  if (
    !effectiveFromDate
    || effectiveFromDate.getTime() < now + EFFECTIVE_START_BUFFER_MS
  ) {
    return {
      ok: false,
      message: "Choose an effective start at least 10 minutes in the future (UTC).",
    };
  }

  const effectiveUntilRaw = getText(formData, "effectiveUntil") ?? "";
  const effectiveUntilDate = effectiveUntilRaw
    ? parseUtcDateTime(effectiveUntilRaw)
    : null;
  if (
    (effectiveUntilRaw && !effectiveUntilDate)
    || (
      effectiveUntilDate
      && effectiveUntilDate.getTime() <= effectiveFromDate.getTime()
    )
  ) {
    return {
      ok: false,
      message: "The optional effective end must be later than the start (UTC).",
    };
  }

  const discountTypeRaw = getText(formData, "discountType") ?? "none";
  const discountRaw = getText(formData, "discountValue")?.trim() ?? "";
  let discountType: ValidatedPricingInput["discountType"] = null;
  let discountValue: string | null = null;
  let discountAmount = ZERO;

  if (discountTypeRaw === "fixed_minor") {
    const fixedDiscount = parseMinorUnits(discountRaw, currency);
    if (
      fixedDiscount === null
      || fixedDiscount <= ZERO
      || fixedDiscount >= annualPrice
    ) {
      return {
        ok: false,
        message: "The fixed discount must be positive and less than the annual price.",
      };
    }
    discountType = "fixed_minor";
    discountValue = String(fixedDiscount);
    discountAmount = fixedDiscount;
  } else if (discountTypeRaw === "basis_points") {
    const basisPoints = parseBasisPoints(discountRaw);
    if (basisPoints === null) {
      return {
        ok: false,
        message: "Enter a percentage greater than 0% and less than 100%, with up to two decimals.",
      };
    }
    discountType = "basis_points";
    discountValue = String(basisPoints);
    discountAmount = annualPrice * basisPoints / BASIS_POINT_SCALE;
  } else if (discountTypeRaw !== "none" || discountRaw !== "") {
    return { ok: false, message: "Choose a valid discount type and value." };
  }

  if (annualPrice - discountAmount <= ZERO) {
    return {
      ok: false,
      message: "The discount must leave a positive payable amount.",
    };
  }

  const reasonCode = getText(formData, "reasonCode")?.trim() ?? "";
  if (!reasonCode || reasonCode.length > 80) {
    return {
      ok: false,
      message: "Enter an administrative reason code of 1 to 80 characters.",
    };
  }

  if (requireConfirmation && getText(formData, "confirm") !== "on") {
    return {
      ok: false,
      message: "Confirm the new pricing version before saving it.",
    };
  }

  const annualPriceMinor = String(annualPrice);
  const preview = buildPricingPreview(
    annualPriceMinor,
    currency,
    discountType,
    discountValue,
  );
  if (!preview) {
    return { ok: false, message: "The pricing preview could not be calculated." };
  }

  return {
    ok: true,
    value: {
      regionCode,
      currency,
      annualPriceMinor,
      enabled: getText(formData, "enabled") === "on",
      effectiveFrom: effectiveFromDate.toISOString(),
      effectiveUntil: effectiveUntilDate?.toISOString() ?? null,
      discountType,
      discountValue,
      reasonCode,
      preview,
    },
  };
}
