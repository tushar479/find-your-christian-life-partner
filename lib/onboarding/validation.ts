import { isSupportedCountryCode } from "@/lib/onboarding/country-codes";

export interface BasicFormValues {
  legal_first_name: string;
  legal_middle_name: string;
  legal_last_name: string;
  display_first_name: string;
  date_of_birth: string;
  gender: string;
  height_cm: string;
  marital_status: string;
  phone_country_code: string;
  phone_number: string;
}

export interface LocationFormValues {
  country_code: string;
  state_province: string;
  city: string;
  is_of_indian_origin: string;
  indian_state_or_region: string;
  indian_city_or_region_of_origin: string;
}

export interface BasicProfileFields {
  display_first_name: string | null;
  date_of_birth: string | null;
  gender: "male" | "female" | null;
  height_cm: number | null;
  marital_status: "never_married" | "divorced" | "widowed" | "annulled" | null;
}

export interface BasicContactFields {
  legal_first_name: string | null;
  legal_middle_name: string | null;
  legal_last_name: string | null;
  phone_country_code: string | null;
  phone_number: string | null;
}

export interface LocationProfileFields {
  country_code: string | null;
  state_province: string | null;
  city: string | null;
  is_of_indian_origin: boolean | null;
  indian_state_or_region: string | null;
  indian_city_or_region_of_origin: string | null;
}

type Gender = "male" | "female";
type MaritalStatus = "never_married" | "divorced" | "widowed" | "annulled";

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Record<string, string> };

export type OnboardingActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      message: string;
      fieldErrors?: Record<string, string>;
    };

export const INITIAL_ACTION_STATE: OnboardingActionState = { status: "idle" };

export const EMPTY_BASIC_FORM: BasicFormValues = {
  legal_first_name: "",
  legal_middle_name: "",
  legal_last_name: "",
  display_first_name: "",
  date_of_birth: "",
  gender: "",
  height_cm: "",
  marital_status: "",
  phone_country_code: "",
  phone_number: "",
};

export const EMPTY_LOCATION_FORM: LocationFormValues = {
  country_code: "",
  state_province: "",
  city: "",
  is_of_indian_origin: "",
  indian_state_or_region: "",
  indian_city_or_region_of_origin: "",
};

function isGender(value: string): value is Gender {
  return value === "male" || value === "female";
}

function isMaritalStatus(value: string): value is MaritalStatus {
  return (
    value === "never_married" ||
    value === "divorced" ||
    value === "widowed" ||
    value === "annulled"
  );
}

function trimmed(value: string) {
  return value.trim();
}

function optionalText(value: string) {
  return trimmed(value) || null;
}

function isValidDateOfBirth(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isCalendarDate =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;

  if (!isCalendarDate || year < 1900) {
    return false;
  }

  const today = new Date();
  const todayYear = today.getUTCFullYear();
  const todayMonth = today.getUTCMonth() + 1;
  const todayDay = today.getUTCDate();

  if (
    year > todayYear ||
    (year === todayYear && month > todayMonth) ||
    (year === todayYear && month === todayMonth && day > todayDay)
  ) {
    return false;
  }

  const age =
    todayYear -
    year -
    (todayMonth < month || (todayMonth === month && todayDay < day) ? 1 : 0);

  return age >= 18;
}

function validateOptionalText(
  errors: Record<string, string>,
  field: string,
  value: string,
  maximumLength: number,
) {
  const normalized = trimmed(value);
  if (normalized && normalized.length > maximumLength) {
    errors[field] = `Use no more than ${maximumLength} characters.`;
  }
}

export function validateBasicForm(
  values: BasicFormValues,
): ValidationResult<{
  profile: BasicProfileFields;
  contact: BasicContactFields;
}> {
  const errors: Record<string, string> = {};

  validateOptionalText(errors, "legal_first_name", values.legal_first_name, 100);
  validateOptionalText(
    errors,
    "legal_middle_name",
    values.legal_middle_name,
    100,
  );
  validateOptionalText(errors, "legal_last_name", values.legal_last_name, 100);
  validateOptionalText(errors, "display_first_name", values.display_first_name, 80);

  const dateOfBirth = trimmed(values.date_of_birth);
  if (dateOfBirth && !isValidDateOfBirth(dateOfBirth)) {
    errors.date_of_birth =
      "Enter a valid date of birth showing that you are at least 18 years old.";
  }

  const gender = trimmed(values.gender);
  const validGender: Gender | null = isGender(gender) ? gender : null;
  if (gender && !validGender) {
    errors.gender = "Choose Male or Female.";
  }

  const height = trimmed(values.height_cm);
  let heightCm: number | null = null;
  if (height) {
    if (!/^\d+$/.test(height) || Number(height) < 100 || Number(height) > 250) {
      errors.height_cm = "Enter a whole number from 100 to 250 cm.";
    } else {
      heightCm = Number(height);
    }
  }

  const maritalStatus = trimmed(values.marital_status);
  const validMaritalStatus: MaritalStatus | null = isMaritalStatus(maritalStatus)
    ? maritalStatus
    : null;
  if (maritalStatus && !validMaritalStatus) {
    errors.marital_status = "Choose a listed marital status.";
  }

  const phoneCountryCode = trimmed(values.phone_country_code);
  const phoneInput = trimmed(values.phone_number);
  const phoneNumber = phoneInput.replace(/[\s()-]/g, "");

  if (Boolean(phoneCountryCode) !== Boolean(phoneInput)) {
    errors.phone_number =
      "Enter both the mobile country code and number, or leave both blank.";
  } else if (phoneCountryCode && !/^\+[1-9][0-9]{0,2}$/.test(phoneCountryCode)) {
    errors.phone_country_code = "Use a country calling code such as +1 or +91.";
  }

  if (phoneInput && !/^[0-9]{4,14}$/.test(phoneNumber)) {
    errors.phone_number = "Use 4 to 14 digits for the mobile number.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      profile: {
        display_first_name: optionalText(values.display_first_name),
        date_of_birth: dateOfBirth || null,
        gender: validGender,
        height_cm: heightCm,
        marital_status: validMaritalStatus,
      },
      contact: {
        legal_first_name: optionalText(values.legal_first_name),
        legal_middle_name: optionalText(values.legal_middle_name),
        legal_last_name: optionalText(values.legal_last_name),
        phone_country_code: phoneCountryCode || null,
        phone_number: phoneNumber || null,
      },
    },
  };
}

export function validateLocationForm(
  values: LocationFormValues,
): ValidationResult<LocationProfileFields> {
  const errors: Record<string, string> = {};
  const countryCode = trimmed(values.country_code).toUpperCase();
  const stateProvince = trimmed(values.state_province);
  const city = trimmed(values.city);
  const indianStateOrRegion = trimmed(values.indian_state_or_region);
  const indianCityOrRegion = trimmed(values.indian_city_or_region_of_origin);

  if (countryCode && !isSupportedCountryCode(countryCode)) {
    errors.country_code = "Choose a supported country from the list.";
  }

  validateOptionalText(errors, "state_province", stateProvince, 100);
  validateOptionalText(errors, "city", city, 100);
  validateOptionalText(
    errors,
    "indian_state_or_region",
    indianStateOrRegion,
    100,
  );
  validateOptionalText(
    errors,
    "indian_city_or_region_of_origin",
    indianCityOrRegion,
    100,
  );

  if (stateProvince && !/\S/.test(stateProvince)) {
    errors.state_province = "Enter a state or province, or leave it blank.";
  }
  if (city && !/\S/.test(city)) {
    errors.city = "Enter a city, or leave it blank.";
  }
  if (
    values.is_of_indian_origin &&
    values.is_of_indian_origin !== "true" &&
    values.is_of_indian_origin !== "false"
  ) {
    errors.is_of_indian_origin = "Choose Yes or No.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      country_code: countryCode || null,
      state_province: stateProvince || null,
      city: city || null,
      is_of_indian_origin:
        values.is_of_indian_origin === ""
          ? null
          : values.is_of_indian_origin === "true",
      indian_state_or_region: indianStateOrRegion || null,
      indian_city_or_region_of_origin: indianCityOrRegion || null,
    },
  };
}
