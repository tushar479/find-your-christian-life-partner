"use server";

import { revalidatePath } from "next/cache";
import { getAdminAccess } from "@/lib/admin/access";
import {
  type PricingPreview,
  validatePricingForm,
} from "./pricing-validation";

type PricingActionError = { status: "error"; message: string };

export type PricingPreviewActionResult =
  | { status: "success"; preview: PricingPreview }
  | PricingActionError;

export type CreatePricingActionResult =
  | {
      status: "success";
      pricingVersion: number;
      message: string;
    }
  | PricingActionError;

function accessError(status: string): string {
  switch (status) {
    case "unauthenticated":
      return "Sign in with an administrator account to continue.";
    case "email-unconfirmed":
      return "Confirm your email before managing membership pricing.";
    case "forbidden":
      return "Administrator access is required.";
    default:
      return "Administrator access could not be verified. Try again.";
  }
}

function logPricingFailure(operation: string, code: unknown) {
  const normalizedCode =
    typeof code === "string" && /^[0-9A-Z]{5}$/.test(code.toUpperCase())
      ? code.toUpperCase()
      : "unknown";
  console.error("Administrator pricing action failed.", {
    operation,
    code: normalizedCode,
  });
}

function databaseErrorMessage(message: string): string {
  switch (message) {
    case "admin_required":
      return "Administrator access is required.";
    case "membership_pricing_region_invalid":
      return "Choose a supported country or DEFAULT region.";
    case "membership_currency_country_mismatch":
      return "The selected currency is not valid for this region.";
    case "membership_price_invalid":
      return "Enter a positive annual membership price.";
    case "membership_discount_invalid":
      return "The discount is invalid or would make membership free.";
    case "membership_pricing_reason_invalid":
      return "Enter a valid administrative reason code.";
    case "membership_pricing_version_not_chronological":
      return "The new version must start after the previous version. Choose a later UTC time.";
    case "membership_pricing_windows_must_be_contiguous":
      return "The new start must match the end of the previous scheduled version.";
    case "membership_pricing_window_invalid":
      return "The effective window was rejected. Choose a start safely in the future and an end later than the start.";
    default:
      return "The pricing version could not be saved. Try again.";
  }
}

function getPricingVersion(value: unknown): number | null {
  const rows = Array.isArray(value) ? value : value === null ? [] : [value];
  if (rows.length !== 1 || typeof rows[0] !== "object" || rows[0] === null) {
    return null;
  }

  const rawVersion = (rows[0] as Record<string, unknown>).pricing_version;
  const version =
    typeof rawVersion === "number"
      ? rawVersion
      : typeof rawVersion === "string" && /^\d+$/.test(rawVersion)
        ? Number(rawVersion)
        : Number.NaN;
  return Number.isSafeInteger(version) && version > 0 ? version : null;
}

export async function previewMembershipPricingAction(
  formData: FormData,
): Promise<PricingPreviewActionResult> {
  const access = await getAdminAccess();
  if (access.status !== "authorized") {
    return { status: "error", message: accessError(access.status) };
  }

  const validation = validatePricingForm(formData);
  if (!validation.ok) {
    return { status: "error", message: validation.message };
  }

  return { status: "success", preview: validation.value.preview };
}

export async function createMembershipPricingVersionAction(
  formData: FormData,
): Promise<CreatePricingActionResult> {
  const access = await getAdminAccess();
  if (access.status !== "authorized") {
    return { status: "error", message: accessError(access.status) };
  }

  const validation = validatePricingForm(formData, Date.now(), true);
  if (!validation.ok) {
    return { status: "error", message: validation.message };
  }

  const pricing = validation.value;
  try {
    const { data, error } = await access.supabase.rpc(
      "admin_create_membership_pricing_version",
      {
        p_region_code: pricing.regionCode,
        p_currency: pricing.currency,
        p_annual_price_minor: pricing.annualPriceMinor,
        p_enabled: pricing.enabled,
        p_effective_from: pricing.effectiveFrom,
        p_effective_until: pricing.effectiveUntil,
        p_discount_type: pricing.discountType,
        p_discount_value: pricing.discountValue,
        p_reason_code: pricing.reasonCode,
      },
    );

    if (error) {
      logPricingFailure("create_version", error.code);
      return {
        status: "error",
        message: databaseErrorMessage(error.message),
      };
    }

    const pricingVersion = getPricingVersion(data);
    if (pricingVersion === null) {
      logPricingFailure("create_version", "invalid_result");
      return {
        status: "error",
        message: "The pricing version could not be confirmed. Refresh before retrying.",
      };
    }

    revalidatePath("/admin/pricing");
    return {
      status: "success",
      pricingVersion,
      message: `Pricing version ${pricingVersion} created. Previous versions remain in history.`,
    };
  } catch {
    console.error("Administrator pricing version creation was unavailable.");
    return {
      status: "error",
      message: "The pricing version could not be saved. Try again.",
    };
  }
}
