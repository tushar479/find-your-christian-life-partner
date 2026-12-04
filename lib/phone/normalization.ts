import {
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import { isSupportedPhoneCountry } from "@/lib/phone/countries";

export type NormalizedPhone = {
  phone_country_iso: string;
  phone_country_code: string;
  phone_number: string;
  phone_e164: string;
};

export type NormalizationResult =
  | { ok: true; value: NormalizedPhone }
  | { ok: false; errors: Record<string, string> };

export function normalizeInternationalPhone(
  countryIso: string,
  nationalNumber: string,
): NormalizationResult {
  const iso = countryIso.trim().toUpperCase();
  const national = nationalNumber.replace(/[\s()-]/g, "").trim();

  if (!iso) {
    return {
      ok: false,
      errors: { phone_country_iso: "Choose a mobile country." },
    };
  }

  if (!isSupportedPhoneCountry(iso)) {
    return {
      ok: false,
      errors: { phone_country_iso: "Choose a supported country." },
    };
  }

  if (!national || !/^[0-9]{4,14}$/.test(national)) {
    return {
      ok: false,
      errors: { phone_number: "Enter a valid national mobile number." },
    };
  }

  const country = iso as CountryCode;
  const parsed = parsePhoneNumberFromString(national, country);

  if (!parsed?.isValid() || parsed.country !== country) {
    return {
      ok: false,
      errors: { phone_number: "Enter a valid mobile number for the selected country." },
    };
  }

  const countryCode = `+${getCountryCallingCode(country)}`;
  const nationalDigits = parsed.nationalNumber;

  return {
    ok: true,
    value: {
      phone_country_iso: iso,
      phone_country_code: countryCode,
      phone_number: nationalDigits,
      phone_e164: parsed.number,
    },
  };
}

