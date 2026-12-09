import { isSupportedCountryCode } from "@/lib/onboarding/country-codes";
import { isSupportedPhoneCountry } from "@/lib/phone/countries";
import {
  ATTENDANCE_FREQUENCY_OPTIONS,
  ALCOHOL_USE_OPTIONS,
  BAPTIZED_PARTNER_REQUIREMENT_OPTIONS,
  CHURCH_ATTENDANCE_STATUS_OPTIONS,
  CHILDREN_LIVING_WITH_MEMBER_OPTIONS,
  DENOMINATION_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  FAITH_IMPORTANCE_OPTIONS,
  LANGUAGE_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  OCCUPATION_CATEGORY_OPTIONS,
  RELOCATION_OPTIONS,
  SMOKING_OPTIONS,
  type OptionValue,
} from "@/lib/onboarding/options";

export interface BasicFormValues {
  legal_first_name: string;
  legal_middle_name: string;
  legal_last_name: string;
  display_first_name: string;
  date_of_birth: string;
  gender: string;
  height_cm: string;
  marital_status: string;
  phone_country_iso: string;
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

export interface FaithFormValues {
  christian_faith_confirmed: string;
  denomination_code: string;
  denomination_other: string;
  baptized: string;
  faith_importance: string;
  faith_journey: string;
}

export interface ChurchFormValues {
  church_attendance_status: string;
  church_name: string;
  church_country_code: string;
  church_state_province: string;
  church_city: string;
  years_at_church: string;
  attendance_frequency: string;
  ministry_involvement: string;
  ministry_description: string;
}

export interface EducationFormValues {
  education_level: string;
  education_details: string;
  field_of_study: string;
  occupation_category: string;
  occupation_title: string;
  employment_status: string;
  mother_tongue_code: string;
  languages: string[];
}

export interface FamilyFormValues {
  about_me: string;
  christian_family_background: string;
  parents_christian: string;
  number_of_siblings: string;
  family_location: string;
  family_description: string;
  family_values: string;
  willing_to_relocate: string;
  smoking: string;
  alcohol_use: string;
  has_children: string;
  number_of_children: string;
  children_living_with_member: string;
}

export interface PreferencesFormValues {
  minimum_age: string;
  maximum_age: string;
  preferred_country_codes: string[];
  preferred_states_provinces: string[];
  preferred_denomination_codes: string[];
  baptized_partner_requirement: string;
  preferred_marital_statuses: string[];
  preferred_education_levels: string[];
  preferred_language_codes: string[];
  relocation_expectation: string;
  faith_expectations: string;
  other_preferences: string;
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
}

export interface LocationProfileFields {
  country_code: string | null;
  state_province: string | null;
  city: string | null;
  is_of_indian_origin: boolean | null;
  indian_state_or_region: string | null;
  indian_city_or_region_of_origin: string | null;
}

export type DenominationCode = OptionValue<typeof DENOMINATION_OPTIONS>;
export type FaithImportance = OptionValue<typeof FAITH_IMPORTANCE_OPTIONS>;
export type ChurchAttendanceStatus = OptionValue<
  typeof CHURCH_ATTENDANCE_STATUS_OPTIONS
>;
export type AttendanceFrequency = OptionValue<
  typeof ATTENDANCE_FREQUENCY_OPTIONS
>;
export type EducationLevel = OptionValue<typeof EDUCATION_LEVEL_OPTIONS>;
export type OccupationCategory = OptionValue<
  typeof OCCUPATION_CATEGORY_OPTIONS
>;
export type EmploymentStatus = OptionValue<typeof EMPLOYMENT_STATUS_OPTIONS>;
export type LanguageCode = OptionValue<typeof LANGUAGE_OPTIONS>;
export type MaritalStatus = OptionValue<typeof MARITAL_STATUS_OPTIONS>;
export type RelocationChoice = OptionValue<typeof RELOCATION_OPTIONS>;
export type SmokingStatus = OptionValue<typeof SMOKING_OPTIONS>;
export type AlcoholUseStatus = OptionValue<typeof ALCOHOL_USE_OPTIONS>;
export type ChildrenLivingWithMember = OptionValue<
  typeof CHILDREN_LIVING_WITH_MEMBER_OPTIONS
>;
export type BaptizedPartnerRequirement = OptionValue<
  typeof BAPTIZED_PARTNER_REQUIREMENT_OPTIONS
>;

export interface FaithProfileFields {
  christian_faith_confirmed: boolean | null;
  denomination_code: DenominationCode | null;
  denomination_other: string | null;
  baptized: boolean | null;
  faith_importance: FaithImportance | null;
  faith_journey: string | null;
}

export interface ChurchProfileFields {
  church_attendance_status: ChurchAttendanceStatus | null;
  church_name: string | null;
  church_country_code: string | null;
  church_state_province: string | null;
  church_city: string | null;
  years_at_church: number | null;
  attendance_frequency: AttendanceFrequency | null;
  ministry_involvement: boolean | null;
  ministry_description: string | null;
}

export interface EducationProfileFields {
  education_level: EducationLevel | null;
  education_details: string | null;
  field_of_study: string | null;
  occupation_category: OccupationCategory | null;
  occupation_title: string | null;
  employment_status: EmploymentStatus | null;
  mother_tongue_code: LanguageCode | null;
  languages: LanguageCode[];
}

export interface FamilyProfileFields {
  about_me: string | null;
  christian_family_background: string | null;
  parents_christian: boolean | null;
  number_of_siblings: number | null;
  family_location: string | null;
  family_description: string | null;
  family_values: string | null;
  willing_to_relocate: RelocationChoice | null;
  smoking: SmokingStatus | null;
  alcohol_use: AlcoholUseStatus | null;
  has_children: boolean | null;
  number_of_children: number | null;
  children_living_with_member: ChildrenLivingWithMember | null;
}

export interface PartnerPreferencesFields {
  minimum_age: number | null;
  maximum_age: number | null;
  preferred_country_codes: string[];
  preferred_states_provinces: string[];
  preferred_denomination_codes: DenominationCode[];
  baptized_partner_requirement: BaptizedPartnerRequirement | null;
  preferred_marital_statuses: MaritalStatus[] | null;
  preferred_education_levels: EducationLevel[];
  preferred_language_codes: LanguageCode[];
  relocation_expectation: RelocationChoice | null;
  faith_expectations: string | null;
  other_preferences: string | null;
}

type Gender = "male" | "female";

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Record<string, string> };

export type OnboardingActionState =
  | { status: "idle" }
  | {
      status: "success";
      message: string;
      savedEducationValues?: EducationFormValues;
      savedFamilyValues?: FamilyFormValues;
      savedPreferencesValues?: PreferencesFormValues;
    }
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
  phone_country_iso: "",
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

export const EMPTY_FAITH_FORM: FaithFormValues = {
  christian_faith_confirmed: "",
  denomination_code: "",
  denomination_other: "",
  baptized: "",
  faith_importance: "",
  faith_journey: "",
};

export const EMPTY_CHURCH_FORM: ChurchFormValues = {
  church_attendance_status: "",
  church_name: "",
  church_country_code: "",
  church_state_province: "",
  church_city: "",
  years_at_church: "",
  attendance_frequency: "",
  ministry_involvement: "",
  ministry_description: "",
};

export const EMPTY_EDUCATION_FORM: EducationFormValues = {
  education_level: "",
  education_details: "",
  field_of_study: "",
  occupation_category: "",
  occupation_title: "",
  employment_status: "",
  mother_tongue_code: "",
  languages: [],
};

export const EMPTY_FAMILY_FORM: FamilyFormValues = {
  about_me: "",
  christian_family_background: "",
  parents_christian: "",
  number_of_siblings: "",
  family_location: "",
  family_description: "",
  family_values: "",
  willing_to_relocate: "",
  smoking: "",
  alcohol_use: "",
  has_children: "",
  number_of_children: "",
  children_living_with_member: "",
};

export const EMPTY_PREFERENCES_FORM: PreferencesFormValues = {
  minimum_age: "",
  maximum_age: "",
  preferred_country_codes: [],
  preferred_states_provinces: [""],
  preferred_denomination_codes: [],
  baptized_partner_requirement: "",
  preferred_marital_statuses: [],
  preferred_education_levels: [],
  preferred_language_codes: [],
  relocation_expectation: "",
  faith_expectations: "",
  other_preferences: "",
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

function isOptionValue<T extends readonly { value: string }[]>(
  options: T,
  value: string,
): value is T[number]["value"] {
  return options.some((option) => option.value === value);
}

function parseOptionalBoolean(
  errors: Record<string, string>,
  field: string,
  value: string,
) {
  if (value === "") {
    return null;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }

  errors[field] = "Choose Yes or No.";
  return null;
}

function parseOptionalInteger(
  errors: Record<string, string>,
  field: string,
  value: string,
  minimum: number,
  maximum: number,
) {
  const normalized = trimmed(value);
  if (!normalized) {
    return null;
  }
  if (
    !/^\d+$/.test(normalized) ||
    Number(normalized) < minimum ||
    Number(normalized) > maximum
  ) {
    errors[field] = `Enter a whole number from ${minimum} to ${maximum}.`;
    return null;
  }
  return Number(normalized);
}

function validateOptionArray<T extends readonly { value: string }[]>(
  errors: Record<string, string>,
  field: string,
  values: string[],
  options: T,
  label: string,
): Array<T[number]["value"]> {
  if (!Array.isArray(values)) {
    errors[field] = `Choose ${label} from the list.`;
    return [];
  }

  const uniqueValues = [...new Set(values.map(trimmed).filter(Boolean))];
  if (uniqueValues.length > 50) {
    errors[field] = `Choose no more than 50 ${label}.`;
  }

  const validValues: Array<T[number]["value"]> = [];
  for (const value of uniqueValues) {
    if (isOptionValue(options, value)) {
      validValues.push(value);
    } else {
      errors[field] = `Choose ${label} from the list.`;
    }
  }
  return validValues;
}

function normalizeTextList(
  errors: Record<string, string>,
  field: string,
  values: string[],
) {
  if (!Array.isArray(values)) {
    errors[field] = "Enter values using the provided inputs.";
    return [];
  }
  if (values.length > 50) {
    errors[field] = "Use no more than 50 entries.";
  }

  const normalizedValues: string[] = [];
  const seen = new Set<string>();

  for (const value of values) {
    if (/[\u0000-\u001f\u007f-\u009f]/.test(value)) {
      errors[field] = "Entries cannot contain control characters.";
      continue;
    }

    const normalized = value.trim().replace(/\s+/g, " ");
    if (!normalized) {
      continue;
    }
    if (Array.from(normalized).length > 100) {
      errors[field] = "Use no more than 100 characters per entry.";
      continue;
    }

    const normalizedKey = normalized.toLowerCase();
    if (!seen.has(normalizedKey)) {
      seen.add(normalizedKey);
      normalizedValues.push(normalized);
    }
  }

  if (Array.from(normalizedValues.join("\u001f")).length > 5000) {
    errors[field] = "The combined entries are too long.";
  }
  return normalizedValues;
}

function validateOptionalChoice<T extends readonly { value: string }[]>(
  errors: Record<string, string>,
  field: string,
  value: string,
  options: T,
  label: string,
): T[number]["value"] | null {
  const normalized = trimmed(value);
  if (!normalized) {
    return null;
  }
  if (isOptionValue(options, normalized)) {
    return normalized;
  }
  errors[field] = `Choose ${label} from the list.`;
  return null;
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

  const phoneCountryIso = trimmed(values.phone_country_iso).toUpperCase();
  const phoneInput = trimmed(values.phone_number);
  const phoneNumber = phoneInput.replace(/[\s()-]/g, "");

  if (phoneCountryIso && !isSupportedPhoneCountry(phoneCountryIso)) {
    errors.phone_country_iso = "Choose a supported country.";
  } else if (phoneCountryIso && !phoneInput) {
    errors.phone_number = "Enter a mobile number for the selected country.";
  }

  if (phoneInput && !/^[0-9]{4,15}$/.test(phoneNumber)) {
    errors.phone_number = "Use only 4 to 15 digits for the mobile number.";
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
      },
    },
  };
}

export function validateLocationForm(
  values: LocationFormValues,
  options: { requireSubmissionFields?: boolean } = {},
): ValidationResult<LocationProfileFields> {
  const errors: Record<string, string> = {};
  const countryCode = trimmed(values.country_code).toUpperCase();
  const stateProvince = trimmed(values.state_province);
  const city = trimmed(values.city);
  const indianStateOrRegion = trimmed(values.indian_state_or_region);
  const indianCityOrRegion = trimmed(values.indian_city_or_region_of_origin);

  if (options.requireSubmissionFields && !countryCode) {
    errors.country_code = "Choose your country of residence before continuing.";
  }
  if (options.requireSubmissionFields && !stateProvince) {
    errors.state_province = "Enter your state or province before continuing.";
  }
  if (options.requireSubmissionFields && !city) {
    errors.city = "Enter your city before continuing.";
  }
  if (
    options.requireSubmissionFields &&
    values.is_of_indian_origin !== "true" &&
    values.is_of_indian_origin !== "false"
  ) {
    errors.is_of_indian_origin =
      "Choose Yes or No for the Indian-origin question before continuing.";
  }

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

export function validateFaithForm(
  values: FaithFormValues,
): ValidationResult<FaithProfileFields> {
  const errors: Record<string, string> = {};
  const faithConfirmed = parseOptionalBoolean(
    errors,
    "christian_faith_confirmed",
    values.christian_faith_confirmed,
  );
  const baptized = parseOptionalBoolean(errors, "baptized", values.baptized);
  const denominationCode = trimmed(values.denomination_code);
  const faithImportance = trimmed(values.faith_importance);
  const denominationOther =
    denominationCode === "other" ? trimmed(values.denomination_other) : "";
  const faithJourney = trimmed(values.faith_journey);
  let validDenomination: DenominationCode | null = null;
  let validFaithImportance: FaithImportance | null = null;

  if (denominationCode) {
    if (isOptionValue(DENOMINATION_OPTIONS, denominationCode)) {
      validDenomination = denominationCode;
    } else {
      errors.denomination_code = "Choose a listed denomination.";
    }
  }
  if (faithImportance) {
    if (isOptionValue(FAITH_IMPORTANCE_OPTIONS, faithImportance)) {
      validFaithImportance = faithImportance;
    } else {
      errors.faith_importance = "Choose a listed importance of faith.";
    }
  }
  if (denominationCode === "other") {
    validateOptionalText(errors, "denomination_other", denominationOther, 100);
  }
  validateOptionalText(errors, "faith_journey", faithJourney, 2000);

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      christian_faith_confirmed: faithConfirmed,
      denomination_code: validDenomination,
      denomination_other: denominationOther || null,
      baptized,
      faith_importance: validFaithImportance,
      faith_journey: faithJourney || null,
    },
  };
}

export function validateChurchForm(
  values: ChurchFormValues,
): ValidationResult<ChurchProfileFields> {
  const errors: Record<string, string> = {};
  const attendanceStatus = trimmed(values.church_attendance_status);

  if (
    attendanceStatus &&
    !isOptionValue(CHURCH_ATTENDANCE_STATUS_OPTIONS, attendanceStatus)
  ) {
    errors.church_attendance_status = "Choose a listed church attendance status.";
  }

  const validStatus =
    attendanceStatus &&
    isOptionValue(CHURCH_ATTENDANCE_STATUS_OPTIONS, attendanceStatus)
      ? attendanceStatus
      : null;

  if (validStatus !== "yes") {
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    return {
      ok: true,
      value: {
        church_attendance_status: validStatus,
        church_name: null,
        church_country_code: null,
        church_state_province: null,
        church_city: null,
        years_at_church: null,
        attendance_frequency:
          validStatus === "looking" ? "looking_for_church" : null,
        ministry_involvement: null,
        ministry_description: null,
      },
    };
  }

  const churchName = trimmed(values.church_name);
  const churchCountryCode = trimmed(values.church_country_code).toUpperCase();
  const churchStateProvince = trimmed(values.church_state_province);
  const churchCity = trimmed(values.church_city);
  const yearsAtChurch = trimmed(values.years_at_church);
  const attendanceFrequency = trimmed(values.attendance_frequency);
  let validAttendanceFrequency: AttendanceFrequency | null = null;
  const ministryInvolvement = parseOptionalBoolean(
    errors,
    "ministry_involvement",
    values.ministry_involvement,
  );
  const ministryDescription =
    ministryInvolvement === true ? trimmed(values.ministry_description) : "";

  validateOptionalText(errors, "church_name", churchName, 200);
  validateOptionalText(errors, "church_state_province", churchStateProvince, 100);
  validateOptionalText(errors, "church_city", churchCity, 100);
  validateOptionalText(
    errors,
    "ministry_description",
    ministryDescription,
    1000,
  );

  if (churchCountryCode && !isSupportedCountryCode(churchCountryCode)) {
    errors.church_country_code = "Choose a supported country from the list.";
  }

  let parsedYearsAtChurch: number | null = null;
  if (yearsAtChurch) {
    if (!/^\d+$/.test(yearsAtChurch) || Number(yearsAtChurch) > 100) {
      errors.years_at_church = "Enter a whole number from 0 to 100.";
    } else {
      parsedYearsAtChurch = Number(yearsAtChurch);
    }
  }

  if (attendanceFrequency) {
    if (
      isOptionValue(ATTENDANCE_FREQUENCY_OPTIONS, attendanceFrequency) &&
      attendanceFrequency !== "looking_for_church"
    ) {
      validAttendanceFrequency = attendanceFrequency;
    } else {
      errors.attendance_frequency = "Choose a valid attendance frequency.";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      church_attendance_status: validStatus,
      church_name: churchName || null,
      church_country_code: churchCountryCode || null,
      church_state_province: churchStateProvince || null,
      church_city: churchCity || null,
      years_at_church: parsedYearsAtChurch,
      attendance_frequency: validAttendanceFrequency,
      ministry_involvement: ministryInvolvement,
      ministry_description: ministryDescription || null,
    },
  };
}

export function validateEducationForm(
  values: EducationFormValues,
): ValidationResult<EducationProfileFields> {
  const errors: Record<string, string> = {};
  const educationLevel = trimmed(values.education_level);
  const educationDetails = trimmed(values.education_details);
  const fieldOfStudy = trimmed(values.field_of_study);
  const occupationCategory = trimmed(values.occupation_category);
  const occupationTitle = trimmed(values.occupation_title);
  const employmentStatus = trimmed(values.employment_status);
  const motherTongueCode = trimmed(values.mother_tongue_code);
  const languages = values.languages;
  let validEducationLevel: EducationLevel | null = null;
  let validOccupationCategory: OccupationCategory | null = null;
  let validEmploymentStatus: EmploymentStatus | null = null;
  let validMotherTongueCode: LanguageCode | null = null;
  const validLanguages: LanguageCode[] = [];

  if (educationLevel) {
    if (isOptionValue(EDUCATION_LEVEL_OPTIONS, educationLevel)) {
      validEducationLevel = educationLevel;
    } else {
      errors.education_level = "Choose a listed education level.";
    }
  }
  if (occupationCategory) {
    if (isOptionValue(OCCUPATION_CATEGORY_OPTIONS, occupationCategory)) {
      validOccupationCategory = occupationCategory;
    } else {
      errors.occupation_category = "Choose a listed occupation category.";
    }
  }
  if (employmentStatus) {
    if (isOptionValue(EMPLOYMENT_STATUS_OPTIONS, employmentStatus)) {
      validEmploymentStatus = employmentStatus;
    } else {
      errors.employment_status = "Choose a listed employment status.";
    }
  }
  if (motherTongueCode) {
    if (isOptionValue(LANGUAGE_OPTIONS, motherTongueCode)) {
      validMotherTongueCode = motherTongueCode;
    } else {
      errors.mother_tongue_code = "Choose a listed mother tongue.";
    }
  }

  validateOptionalText(errors, "education_details", educationDetails, 500);
  validateOptionalText(errors, "field_of_study", fieldOfStudy, 160);
  validateOptionalText(errors, "occupation_title", occupationTitle, 120);

  if (!Array.isArray(languages)) {
    errors.languages = "Choose languages from the list.";
  } else {
    if (languages.length > 20) {
      errors.languages = "Choose no more than 20 languages.";
    } else if (languages.some((language) => !language.trim())) {
      errors.languages = "Remove any blank language selections.";
    } else if (
      languages.some(
        (language) => !isOptionValue(LANGUAGE_OPTIONS, language),
      )
    ) {
      errors.languages = "Choose languages from the list.";
    } else if (new Set(languages).size !== languages.length) {
      errors.languages = "Remove duplicate language selections.";
    } else if (motherTongueCode && languages.includes(motherTongueCode)) {
      errors.languages =
        "Your mother tongue cannot also be selected under Other languages.";
    } else if (languages.join(",").length > 1000) {
      errors.languages = "Your language selections are too long.";
    }

    for (const language of languages) {
      if (isOptionValue(LANGUAGE_OPTIONS, language)) {
        validLanguages.push(language);
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      education_level: validEducationLevel,
      education_details: educationDetails || null,
      field_of_study: fieldOfStudy || null,
      occupation_category: validOccupationCategory,
      occupation_title: occupationTitle || null,
      employment_status: validEmploymentStatus,
      mother_tongue_code: validMotherTongueCode,
      languages: validLanguages,
    },
  };
}

export function validateFamilyForm(
  values: FamilyFormValues,
): ValidationResult<FamilyProfileFields> {
  const errors: Record<string, string> = {};
  const aboutMe = trimmed(values.about_me);
  const christianFamilyBackground = trimmed(
    values.christian_family_background,
  );
  const familyLocation = trimmed(values.family_location);
  const familyDescription = trimmed(values.family_description);
  const familyValues = trimmed(values.family_values);
  const parentsChristian = parseOptionalBoolean(
    errors,
    "parents_christian",
    values.parents_christian,
  );
  const hasChildren = parseOptionalBoolean(
    errors,
    "has_children",
    values.has_children,
  );
  const numberOfSiblings = parseOptionalInteger(
    errors,
    "number_of_siblings",
    values.number_of_siblings,
    0,
    50,
  );

  validateOptionalText(errors, "about_me", aboutMe, 2000);
  validateOptionalText(
    errors,
    "christian_family_background",
    christianFamilyBackground,
    500,
  );
  validateOptionalText(errors, "family_location", familyLocation, 120);
  validateOptionalText(errors, "family_description", familyDescription, 1000);
  validateOptionalText(errors, "family_values", familyValues, 1000);

  const willingToRelocate = validateOptionalChoice(
    errors,
    "willing_to_relocate",
    values.willing_to_relocate,
    RELOCATION_OPTIONS,
    "a relocation preference",
  );
  const smoking = validateOptionalChoice(
    errors,
    "smoking",
    values.smoking,
    SMOKING_OPTIONS,
    "a smoking preference",
  );
  const alcoholUse = validateOptionalChoice(
    errors,
    "alcohol_use",
    values.alcohol_use,
    ALCOHOL_USE_OPTIONS,
    "an alcohol-use preference",
  );

  let numberOfChildren: number | null = null;
  let childrenLivingWithMember: ChildrenLivingWithMember | null = null;
  if (hasChildren === true) {
    numberOfChildren = parseOptionalInteger(
      errors,
      "number_of_children",
      values.number_of_children,
      0,
      20,
    );
    childrenLivingWithMember = validateOptionalChoice(
      errors,
      "children_living_with_member",
      values.children_living_with_member,
      CHILDREN_LIVING_WITH_MEMBER_OPTIONS,
      "a listed response",
    );
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      about_me: aboutMe || null,
      christian_family_background: christianFamilyBackground || null,
      parents_christian: parentsChristian,
      number_of_siblings: numberOfSiblings,
      family_location: familyLocation || null,
      family_description: familyDescription || null,
      family_values: familyValues || null,
      willing_to_relocate: willingToRelocate,
      smoking,
      alcohol_use: alcoholUse,
      has_children: hasChildren,
      number_of_children: numberOfChildren,
      children_living_with_member: childrenLivingWithMember,
    },
  };
}

export function validatePreferencesForm(
  values: PreferencesFormValues,
  options: { requireSubmissionFields?: boolean } = {},
): ValidationResult<PartnerPreferencesFields> {
  const errors: Record<string, string> = {};
  const minimumAgeValue = trimmed(values.minimum_age);
  const maximumAgeValue = trimmed(values.maximum_age);
  let minimumAge: number | null = null;
  let maximumAge: number | null = null;

  if (options.requireSubmissionFields && !minimumAgeValue) {
    errors.minimum_age = "Choose a minimum age before continuing.";
  }
  if (options.requireSubmissionFields && !maximumAgeValue) {
    errors.maximum_age = "Choose a maximum age before continuing.";
  }

  if (minimumAgeValue) {
    minimumAge = parseOptionalInteger(
      errors,
      "minimum_age",
      minimumAgeValue,
      18,
      100,
    );
  }
  if (maximumAgeValue) {
    maximumAge = parseOptionalInteger(
      errors,
      "maximum_age",
      maximumAgeValue,
      18,
      100,
    );
  }
  if (
    minimumAge !== null &&
    maximumAge !== null &&
    maximumAge < minimumAge
  ) {
    errors.maximum_age =
      "Maximum age must be greater than or equal to minimum age.";
  }

  const preferredCountryCodes = [
    ...new Set(
      values.preferred_country_codes
        .map((code) => trimmed(code).toUpperCase())
        .filter(Boolean),
    ),
  ];
  if (preferredCountryCodes.length > 50) {
    errors.preferred_country_codes = "Choose no more than 50 countries.";
  }
  if (preferredCountryCodes.some((code) => !isSupportedCountryCode(code))) {
    errors.preferred_country_codes =
      "Choose countries from the supported list.";
  }

  const preferredStatesProvinces = normalizeTextList(
    errors,
    "preferred_states_provinces",
    values.preferred_states_provinces,
  );
  const preferredDenominationCodes = validateOptionArray(
    errors,
    "preferred_denomination_codes",
    values.preferred_denomination_codes,
    DENOMINATION_OPTIONS,
    "denominations",
  );
  const preferredMaritalStatuses = validateOptionArray(
    errors,
    "preferred_marital_statuses",
    values.preferred_marital_statuses,
    MARITAL_STATUS_OPTIONS,
    "marital statuses",
  );
  const preferredEducationLevels = validateOptionArray(
    errors,
    "preferred_education_levels",
    values.preferred_education_levels,
    EDUCATION_LEVEL_OPTIONS,
    "education levels",
  );
  const preferredLanguageCodes = validateOptionArray(
    errors,
    "preferred_language_codes",
    values.preferred_language_codes,
    LANGUAGE_OPTIONS,
    "languages",
  );
  const baptizedPartnerRequirement = validateOptionalChoice(
    errors,
    "baptized_partner_requirement",
    values.baptized_partner_requirement,
    BAPTIZED_PARTNER_REQUIREMENT_OPTIONS,
    "a baptism preference",
  );
  const relocationExpectation = validateOptionalChoice(
    errors,
    "relocation_expectation",
    values.relocation_expectation,
    RELOCATION_OPTIONS,
    "a relocation preference",
  );
  const faithExpectations = trimmed(values.faith_expectations);
  const otherPreferences = trimmed(values.other_preferences);

  validateOptionalText(errors, "faith_expectations", faithExpectations, 1500);
  validateOptionalText(errors, "other_preferences", otherPreferences, 1500);
  if (options.requireSubmissionFields && !faithExpectations) {
    errors.faith_expectations =
      "Add your faith expectations before continuing.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      minimum_age: minimumAge,
      maximum_age: maximumAge,
      preferred_country_codes: preferredCountryCodes,
      preferred_states_provinces: preferredStatesProvinces,
      preferred_denomination_codes: preferredDenominationCodes,
      baptized_partner_requirement: baptizedPartnerRequirement,
      preferred_marital_statuses:
        preferredMaritalStatuses.length > 0 ? preferredMaritalStatuses : null,
      preferred_education_levels: preferredEducationLevels,
      preferred_language_codes: preferredLanguageCodes,
      relocation_expectation: relocationExpectation,
      faith_expectations: faithExpectations || null,
      other_preferences: otherPreferences || null,
    },
  };
}
