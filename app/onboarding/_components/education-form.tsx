"use client";

import { useActionState, useState, type FormEvent } from "react";
import { saveEducationAction } from "@/app/onboarding/actions";
import {
  ActionFeedback,
  CheckboxGroup,
  FormCard,
  SelectField,
  TextField,
} from "@/app/onboarding/_components/form-controls";
import StepNavigation from "@/app/onboarding/_components/step-navigation";
import {
  EDUCATION_LEVEL_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  LANGUAGE_OPTIONS,
  OCCUPATION_CATEGORY_OPTIONS,
} from "@/lib/onboarding/options";
import {
  INITIAL_ACTION_STATE,
  type EducationFormValues,
  type OnboardingActionState,
  validateEducationForm,
} from "@/lib/onboarding/validation";

type EducationFormProps = {
  initialValues: EducationFormValues;
};

export default function EducationForm({
  initialValues,
}: EducationFormProps) {
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [editedFields, setEditedFields] = useState<string[]>([]);
  const [editedSinceSave, setEditedSinceSave] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (
      previousState: OnboardingActionState,
      formData: FormData,
    ): Promise<OnboardingActionState> => {
      const result = await saveEducationAction(previousState, formData);
      if (result.status === "success" && result.savedEducationValues) {
        setValues(result.savedEducationValues);
      }
      return result;
    },
    INITIAL_ACTION_STATE,
  );

  function markEdited(fields: string[]) {
    setEditedFields((current) => [...new Set([...current, ...fields])]);
  }

  function updateField(
    name: Exclude<keyof EducationFormValues, "languages">,
    value: string,
  ) {
    if (name === "mother_tongue_code") {
      setValues((current) => ({
        ...current,
        mother_tongue_code: value,
        languages: current.languages.filter((language) => language !== value),
      }));
      setClientErrors((current) => {
        const next = { ...current };
        delete next.mother_tongue_code;
        delete next.languages;
        return next;
      });
      markEdited(["mother_tongue_code", "languages"]);
    } else {
      setValues((current) => ({ ...current, [name]: value }));
      setClientErrors((current) => {
        const next = { ...current };
        delete next[name];
        return next;
      });
      markEdited([name]);
    }

    setEditedSinceSave(true);
  }

  function updateLanguages(languages: string[]) {
    setValues((current) => ({
      ...current,
      languages: languages.filter(
        (language) => language !== current.mother_tongue_code,
      ),
    }));
    setClientErrors((current) => {
      const next = { ...current };
      delete next.languages;
      return next;
    });
    markEdited(["languages"]);
    setEditedSinceSave(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = validateEducationForm(values);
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

  const educationLevelValue =
    pending || editedSinceSave || state.status === "error"
      ? values.education_level
      : state.status === "success"
        ? (state.savedEducationValues?.education_level ??
          initialValues.education_level)
        : initialValues.education_level;

  return (
    <FormCard labelledBy="education-form-heading">
      <form
        action={formAction}
        className="space-y-6"
        onReset={(event) => event.preventDefault()}
        onSubmit={handleSubmit}
      >
        <div>
          <h2
            className="text-xl font-semibold text-[#18314f]"
            id="education-form-heading"
          >
            Education &amp; Career
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Share your education, work, and language background. You can save
            an incomplete draft and return later.
          </p>
        </div>

        <SelectField
          error={fieldErrors.education_level}
          label="Highest education level"
          name="education_level"
          onChange={(value) => updateField("education_level", value)}
          options={EDUCATION_LEVEL_OPTIONS}
          value={educationLevelValue}
        />
        <TextField
          error={fieldErrors.education_details}
          label="Degree or qualification"
          maxLength={500}
          name="education_details"
          onChange={(value) => updateField("education_details", value)}
          value={values.education_details}
        />
        <TextField
          error={fieldErrors.field_of_study}
          label="Field of study"
          maxLength={160}
          name="field_of_study"
          onChange={(value) => updateField("field_of_study", value)}
          value={values.field_of_study}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            error={fieldErrors.occupation_category}
            label="Occupation category"
            name="occupation_category"
            onChange={(value) => updateField("occupation_category", value)}
            options={OCCUPATION_CATEGORY_OPTIONS}
            value={values.occupation_category}
          />
          <TextField
            error={fieldErrors.occupation_title}
            hint="For example, Software Engineer."
            label="Occupation or profession"
            maxLength={120}
            name="occupation_title"
            onChange={(value) => updateField("occupation_title", value)}
            value={values.occupation_title}
          />
        </div>

        <SelectField
          error={fieldErrors.employment_status}
          label="Employment status"
          name="employment_status"
          onChange={(value) => updateField("employment_status", value)}
          options={EMPLOYMENT_STATUS_OPTIONS}
          value={values.employment_status}
        />

        <SelectField
          error={fieldErrors.mother_tongue_code}
          label="Mother tongue"
          name="mother_tongue_code"
          onChange={(value) => updateField("mother_tongue_code", value)}
          options={LANGUAGE_OPTIONS}
          value={values.mother_tongue_code}
        />

        <CheckboxGroup
          error={fieldErrors.languages}
          hint="Your mother tongue cannot also be selected here."
          label="Other languages"
          name="languages"
          onChange={updateLanguages}
          options={LANGUAGE_OPTIONS.filter(
            (option) => option.value !== values.mother_tongue_code,
          )}
          values={values.languages}
        />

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
        <StepNavigation backHref="/onboarding/church" pending={pending} />
      </form>
    </FormCard>
  );
}
