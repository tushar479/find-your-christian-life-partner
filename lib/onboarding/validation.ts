import { isSupportedCountryCode } from "@/lib/onboarding/country-codes";
import {
  ATTENDANCE_FREQUENCY_OPTIONS,
  CHURCH_ATTENDANCE_STATUS_OPTIONS,
  DENOMINATION_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  FAITH_IMPORTANCE_OPTIONS,
  LANGUAGE_OPTIONS,
  OCCUPATION_CATEGORY_OPTIONS,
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

type Gender = "male" | "female";
type MaritalStatus = "never_married" | "divorced" | "widowed" | "annulled";

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Record<string, string> };

export type OnboardingActionState =
  | { status: "idle" }
  | {
      status: "success";
      message: string;
      savedEducationValues?: EducationFormValues;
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
