"use client";

import { useActionState, useState, type FormEvent } from "react";
import { saveFamilyAction } from "@/app/onboarding/actions";
import {
  ActionFeedback,
  FormCard,
  RadioGroup,
  TextAreaField,
  TextField,
} from "@/app/onboarding/_components/form-controls";
import StepNavigation from "@/app/onboarding/_components/step-navigation";
import {
  ALCOHOL_USE_OPTIONS,
  CHILDREN_LIVING_WITH_MEMBER_OPTIONS,
  OPTIONAL_BOOLEAN_OPTIONS,
  RELOCATION_OPTIONS,
  SMOKING_OPTIONS,
} from "@/lib/onboarding/options";
import {
  INITIAL_ACTION_STATE,
  type FamilyFormValues,
  type OnboardingActionState,
  validateFamilyForm,
} from "@/lib/onboarding/validation";

type FamilyFormProps = {
  initialValues: FamilyFormValues;
};

export default function FamilyForm({ initialValues }: FamilyFormProps) {
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [editedFields, setEditedFields] = useState<string[]>([]);
  const [editedSinceSave, setEditedSinceSave] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (
      previousState: OnboardingActionState,
      formData: FormData,
    ): Promise<OnboardingActionState> => {
      const result = await saveFamilyAction(previousState, formData);
      if (result.status === "success" && result.savedFamilyValues) {
        setValues(result.savedFamilyValues);
      }
      return result;
    },
    INITIAL_ACTION_STATE,
  );

  function updateField(name: keyof FamilyFormValues, value: string) {
    setValues((current) => {
      const next = { ...current, [name]: value };
      if (name === "has_children" && value !== "true") {
        next.number_of_children = "";
        next.children_living_with_member = "";
      }
      return next;
    });
    setEditedFields((current) => [
      ...new Set([
        ...current,
        name,
        ...(name === "has_children" && value !== "true"
          ? ["number_of_children", "children_living_with_member"]
          : []),
      ]),
    ]);
    setClientErrors((current) => {
      const next = { ...current };
      delete next[name];
      if (name === "has_children" && value !== "true") {
        delete next.number_of_children;
        delete next.children_living_with_member;
      }
      return next;
    });
    setEditedSinceSave(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = validateFamilyForm(values);
    if (!validation.ok) {
      event.preventDefault();
      setClientErrors(validation.errors);
      return;
    }

    setClientErrors({});
    setEditedFields([]);
    setEditedSinceSave(false);
  }

  const fieldErrors = state.status === "error" ? { ...state.fieldErrors } : {};
  for (const field of editedFields) {
    delete fieldErrors[field];
  }
  Object.assign(fieldErrors, clientErrors);

  return (
    <FormCard labelledBy="family-form-heading">
      <form
        action={formAction}
        className="space-y-6"
        onReset={(event) => event.preventDefault()}
        onSubmit={handleSubmit}
      >
        <div>
          <h2
            className="text-xl font-semibold text-[#18314f]"
            id="family-form-heading"
          >
            Family &amp; Lifestyle
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Share a little about yourself, your family, and your lifestyle.
            These details can be saved as an incomplete draft.
          </p>
        </div>

        <TextAreaField
          error={fieldErrors.about_me}
          hint="Introduce yourself in your own words."
          label="About me"
          maxLength={2000}
          name="about_me"
          onChange={(value) => updateField("about_me", value)}
          value={values.about_me}
        />
        <TextAreaField
          error={fieldErrors.christian_family_background}
          hint="Share a general description of your family's Christian background. Do not include relatives' names or contact information."
          label="Christian family background"
          maxLength={500}
          name="christian_family_background"
          onChange={(value) =>
            updateField("christian_family_background", value)
          }
          value={values.christian_family_background}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <RadioGroup
            error={fieldErrors.parents_christian}
            label="Are your parents Christian?"
            name="parents_christian"
            onChange={(value) => updateField("parents_christian", value)}
            options={OPTIONAL_BOOLEAN_OPTIONS}
            value={values.parents_christian}
          />
          <TextField
            error={fieldErrors.number_of_siblings}
            label="Number of siblings"
            max={50}
            min={0}
            name="number_of_siblings"
            onChange={(value) => updateField("number_of_siblings", value)}
            type="number"
            value={values.number_of_siblings}
          />
        </div>

        <TextField
          error={fieldErrors.family_location}
          hint="A general location only; do not share a street address."
          label="Family location"
          maxLength={120}
          name="family_location"
          onChange={(value) => updateField("family_location", value)}
          value={values.family_location}
        />
        <TextAreaField
          error={fieldErrors.family_description}
          label="Family description"
          maxLength={1000}
          name="family_description"
          onChange={(value) => updateField("family_description", value)}
          value={values.family_description}
        />
        <TextAreaField
          error={fieldErrors.family_values}
          label="Family values"
          maxLength={1000}
          name="family_values"
          onChange={(value) => updateField("family_values", value)}
          value={values.family_values}
        />

        <RadioGroup
          error={fieldErrors.willing_to_relocate}
          label="Are you willing to relocate?"
          name="willing_to_relocate"
          onChange={(value) => updateField("willing_to_relocate", value)}
          options={RELOCATION_OPTIONS}
          value={values.willing_to_relocate}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <RadioGroup
            error={fieldErrors.smoking}
            label="Smoking"
            name="smoking"
            onChange={(value) => updateField("smoking", value)}
            options={SMOKING_OPTIONS}
            value={values.smoking}
          />
          <RadioGroup
            error={fieldErrors.alcohol_use}
            label="Alcohol use"
            name="alcohol_use"
            onChange={(value) => updateField("alcohol_use", value)}
            options={ALCOHOL_USE_OPTIONS}
            value={values.alcohol_use}
          />
        </div>

        <RadioGroup
          error={fieldErrors.has_children}
          label="Do you have children?"
          name="has_children"
          onChange={(value) => updateField("has_children", value)}
          options={OPTIONAL_BOOLEAN_OPTIONS}
          value={values.has_children}
        />
        {values.has_children === "true" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              error={fieldErrors.number_of_children}
              label="Number of children"
              max={20}
              min={0}
              name="number_of_children"
              onChange={(value) => updateField("number_of_children", value)}
              type="number"
              value={values.number_of_children}
            />
            <RadioGroup
              error={fieldErrors.children_living_with_member}
              label="Do your children live with you?"
              name="children_living_with_member"
              onChange={(value) =>
                updateField("children_living_with_member", value)
              }
              options={CHILDREN_LIVING_WITH_MEMBER_OPTIONS}
              value={values.children_living_with_member}
            />
          </div>
        )}

        <ActionFeedback
          message={
            state.status === "idle" ||
            (state.status === "success" && editedSinceSave)
              ? undefined
              : state.message
          }
          pending={pending}
          status={state.status}
        />
        <StepNavigation backHref="/onboarding/education" pending={pending} />
      </form>
    </FormCard>
  );
}
