export const ONBOARDING_STEPS = [
  { slug: "basic", label: "Basic Information", shortLabel: "Basic" },
  { slug: "location", label: "Location & Indian Background", shortLabel: "Location" },
  { slug: "faith", label: "Christian Faith", shortLabel: "Faith" },
  { slug: "church", label: "Church Information", shortLabel: "Church" },
  { slug: "education", label: "Education & Career", shortLabel: "Education" },
  { slug: "family", label: "Family & Lifestyle", shortLabel: "Family" },
  { slug: "preferences", label: "Partner Preferences", shortLabel: "Preferences" },
] as const;

export type OnboardingStepSlug = (typeof ONBOARDING_STEPS)[number]["slug"];

export const IMPLEMENTED_ONBOARDING_STEPS = [
  "basic",
  "location",
  "faith",
  "church",
  "education",
  "family",
  "preferences",
] as const satisfies readonly OnboardingStepSlug[];

const implementedStepSet: ReadonlySet<OnboardingStepSlug> = new Set(
  IMPLEMENTED_ONBOARDING_STEPS,
);

export function isImplementedOnboardingStep(slug: OnboardingStepSlug) {
  return implementedStepSet.has(slug);
}

export function getStepPath(slug: OnboardingStepSlug) {
  return `/onboarding/${slug}`;
}
