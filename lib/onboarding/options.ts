import { SUPPORTED_COUNTRY_CODES } from "@/lib/onboarding/country-codes";

export type OnboardingOption = {
  value: string;
  label: string;
};

export type OptionValue<T extends readonly OnboardingOption[]> =
  T[number]["value"];

export const YES_NO_OPTIONS = [
  { value: "true", label: "Yes" },
  { value: "false", label: "No" },
] as const satisfies readonly OnboardingOption[];

export const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
] as const satisfies readonly OnboardingOption[];

export const DENOMINATION_OPTIONS = [
  { value: "catholic", label: "Catholic" },
  { value: "pentecostal", label: "Pentecostal" },
  { value: "baptist", label: "Baptist" },
  { value: "cni", label: "Church of North India (CNI)" },
  { value: "csi", label: "Church of South India (CSI)" },
  { value: "methodist", label: "Methodist" },
  { value: "presbyterian", label: "Presbyterian" },
  { value: "brethren", label: "Brethren" },
  { value: "evangelical", label: "Evangelical" },
  { value: "assemblies_of_god", label: "Assemblies of God" },
  { value: "non_denominational", label: "Non-denominational" },
  { value: "other", label: "Other" },
] as const satisfies readonly OnboardingOption[];

export const FAITH_IMPORTANCE_OPTIONS = [
  { value: "central_to_my_life", label: "Central to my life" },
  { value: "very_important", label: "Very important" },
  { value: "important", label: "Important" },
] as const satisfies readonly OnboardingOption[];

export const CHURCH_ATTENDANCE_STATUS_OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "looking", label: "Currently looking for a church" },
] as const satisfies readonly OnboardingOption[];

export const ATTENDANCE_FREQUENCY_OPTIONS = [
  { value: "weekly", label: "Weekly" },
  { value: "most_weeks", label: "Most weeks" },
  { value: "few_times_per_month", label: "A few times per month" },
  { value: "occasionally", label: "Occasionally" },
  { value: "looking_for_church", label: "Currently looking for a church" },
  { value: "other", label: "Other" },
] as const satisfies readonly OnboardingOption[];

export const MARITAL_STATUS_OPTIONS = [
  { value: "never_married", label: "Never married" },
  { value: "divorced", label: "Divorced" },
  { value: "widowed", label: "Widowed" },
  { value: "annulled", label: "Annulled" },
] as const satisfies readonly OnboardingOption[];

export const OPTIONAL_BOOLEAN_OPTIONS = [
  { value: "", label: "Not answered" },
  { value: "true", label: "Yes" },
  { value: "false", label: "No" },
] as const satisfies readonly OnboardingOption[];

export const RELOCATION_OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "maybe", label: "Maybe" },
  { value: "no", label: "No" },
] as const satisfies readonly OnboardingOption[];

export const SMOKING_OPTIONS = [
  { value: "never", label: "Never" },
  { value: "occasionally", label: "Occasionally" },
  { value: "yes", label: "Yes" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
] as const satisfies readonly OnboardingOption[];

export const ALCOHOL_USE_OPTIONS = SMOKING_OPTIONS;

export const CHILDREN_LIVING_WITH_MEMBER_OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "some", label: "Some" },
] as const satisfies readonly OnboardingOption[];

export const BAPTIZED_PARTNER_REQUIREMENT_OPTIONS = [
  { value: "required", label: "Must be baptized" },
  { value: "preferred", label: "Prefer baptized" },
  { value: "not_required", label: "No preference" },
] as const satisfies readonly OnboardingOption[];

export const EDUCATION_LEVEL_OPTIONS = [
  { value: "high_school", label: "High school" },
  { value: "diploma", label: "Diploma" },
  { value: "bachelors_degree", label: "Bachelor's degree" },
  { value: "masters_degree", label: "Master's degree" },
  { value: "doctorate_phd", label: "Doctorate / PhD" },
  {
    value: "professional_qualification",
    label: "Professional qualification",
  },
  {
    value: "trade_technical_qualification",
    label: "Trade / technical qualification",
  },
  { value: "other", label: "Other" },
] as const satisfies readonly OnboardingOption[];

export const OCCUPATION_CATEGORY_OPTIONS = [
  { value: "information_technology", label: "Information Technology" },
  { value: "healthcare", label: "Healthcare" },
  { value: "education", label: "Education" },
  { value: "engineering", label: "Engineering" },
  { value: "finance_accounting", label: "Finance & Accounting" },
  { value: "business_management", label: "Business & Management" },
  {
    value: "government_public_service",
    label: "Government / Public Service",
  },
  { value: "skilled_trades", label: "Skilled Trades" },
  { value: "ministry_church", label: "Ministry / Church" },
  { value: "legal", label: "Legal" },
  { value: "sales_marketing", label: "Sales & Marketing" },
  { value: "science_research", label: "Science & Research" },
  { value: "agriculture", label: "Agriculture" },
  {
    value: "social_services_nonprofit",
    label: "Social Services / Nonprofit",
  },
  { value: "arts_media", label: "Arts / Media" },
  { value: "hospitality", label: "Hospitality" },
  { value: "other", label: "Other" },
] as const satisfies readonly OnboardingOption[];

export const EMPLOYMENT_STATUS_OPTIONS = [
  { value: "employed", label: "Employed" },
  { value: "self_employed", label: "Self-employed" },
  { value: "business_owner", label: "Business owner" },
  { value: "student", label: "Student" },
  { value: "homemaker", label: "Homemaker" },
  { value: "retired", label: "Retired" },
  { value: "other", label: "Other" },
] as const satisfies readonly OnboardingOption[];

export const LANGUAGE_OPTIONS = [
  { value: "english", label: "English" },
  { value: "punjabi", label: "Punjabi" },
  { value: "hindi", label: "Hindi" },
  { value: "urdu", label: "Urdu" },
  { value: "tamil", label: "Tamil" },
  { value: "telugu", label: "Telugu" },
  { value: "malayalam", label: "Malayalam" },
  { value: "kannada", label: "Kannada" },
  { value: "gujarati", label: "Gujarati" },
  { value: "marathi", label: "Marathi" },
  { value: "bengali", label: "Bengali" },
  { value: "other", label: "Other" },
] as const satisfies readonly OnboardingOption[];

export function getOptionLabel(
  options: readonly OnboardingOption[],
  value: string,
) {
  return (
    options.find((option) => option.value === value)?.label ?? "Not available"
  );
}

export function getCountryOptions() {
  const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

  return SUPPORTED_COUNTRY_CODES.map((value) => ({
    value,
    label: countryNames.of(value) ?? "Not available",
  })).sort((left, right) => left.label.localeCompare(right.label, "en"));
}
