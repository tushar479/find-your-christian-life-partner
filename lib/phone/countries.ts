import {
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js";
import { SUPPORTED_COUNTRY_CODES } from "@/lib/onboarding/country-codes";
import { PHONE_COUNTRY_NAMES } from "@/lib/phone/country-names";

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
  SUPPORTED_COUNTRY_CODES.flatMap((value) => {
    const name = PHONE_COUNTRY_NAMES[value];
    const callingCode = getCallingCode(value);
    return name && callingCode
      ? [{ value, label: `${name} (${callingCode})`, callingCode }]
      : [];
  }).sort((left, right) => {
    if (left.label === right.label) {
      return left.value < right.value ? -1 : left.value > right.value ? 1 : 0;
    }
    return left.label < right.label ? -1 : 1;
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
