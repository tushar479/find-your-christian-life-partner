import {
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js";
import { getCountryOptions } from "@/lib/onboarding/options";

export type PhoneCountryOption = {
  value: string;
  label: string;
  callingCode: string;
};

function getCallingCode(countryIso: string) {
  try {
    return `+${getCountryCallingCode(countryIso as CountryCode)}`;
  } catch {
    return null;
  }
}

export const PHONE_COUNTRY_OPTIONS: readonly PhoneCountryOption[] =
  getCountryOptions().flatMap((option) => {
    const callingCode = getCallingCode(option.value);
    return callingCode
      ? [{ ...option, label: `${option.label} (${callingCode})`, callingCode }]
      : [];
  });

const phoneCountryByIso = new Map(
  PHONE_COUNTRY_OPTIONS.map((option) => [option.value, option]),
);

export function getPhoneCountryCallingCode(countryIso: string) {
  return phoneCountryByIso.get(countryIso)?.callingCode ?? null;
}

export function isSupportedPhoneCountry(countryIso: string) {
  return phoneCountryByIso.has(countryIso);
}
