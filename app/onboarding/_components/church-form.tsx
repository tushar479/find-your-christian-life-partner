"use client";

import { useActionState, useState, type FormEvent } from "react";
import { saveChurchAction } from "@/app/onboarding/actions";
import {
  ActionFeedback,
  FormCard,
  RadioGroup,
  SelectField,
  TextAreaField,
  TextField,
} from "@/app/onboarding/_components/form-controls";
import StepNavigation from "@/app/onboarding/_components/step-navigation";
import {
  ATTENDANCE_FREQUENCY_OPTIONS,
  CHURCH_ATTENDANCE_STATUS_OPTIONS,
  YES_NO_OPTIONS,
} from "@/lib/onboarding/options";
import {
  INITIAL_ACTION_STATE,
  type ChurchFormValues,
  validateChurchForm,
} from "@/lib/onboarding/validation";

type ChurchFormProps = {
  initialValues: ChurchFormValues;
  countries: Array<{ value: string; label: string }>;
};

const CURRENT_CHURCH_FREQUENCY_OPTIONS = ATTENDANCE_FREQUENCY_OPTIONS.filter(
  (option) => option.value !== "looking_for_church",
);

const CLEARED_CHURCH_FIELDS: Array<keyof ChurchFormValues> = [
  "church_name",
  "church_country_code",
  "church_state_province",
  "church_city",
  "years_at_church",
  "attendance_frequency",
  "ministry_involvement",
  "ministry_description",
];

export default function ChurchForm({
  initialValues,
  countries,
}: ChurchFormProps) {
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [editedFields, setEditedFields] = useState<string[]>([]);
  const [editedSinceSave, setEditedSinceSave] = useState(false);
  const [state, formAction, pending] = useActionState(
    saveChurchAction,
    INITIAL_ACTION_STATE,
  );

  function markEdited(fields: Array<keyof ChurchFormValues>) {
    setEditedFields((current) => [
      ...new Set([...current, ...fields]),
    ]);
  }

  function updateField(
    name: Exclude<keyof ChurchFormValues, "church_attendance_status">,
    value: string,
  ) {
    const clearMinistryDescription =
      name === "ministry_involvement" && value !== "true";
    setValues((current) => ({
      ...current,
      [name]: value,
      ...(clearMinistryDescription ? { ministry_description: "" } : {}),
    }));
    setClientErrors((current) => {
      const next = { ...current };
      delete next[name];
      if (clearMinistryDescription) {
        delete next.ministry_description;
      }
      return next;
    });
    markEdited(
      clearMinistryDescription
        ? [name, "ministry_description"]
        : [name],
    );
    setEditedSinceSave(true);
  }

  function updateAttendanceStatus(value: string) {
    const shouldClearDetails = value !== "yes";
    setValues((current) => ({
      ...current,
      church_attendance_status: value,
      ...(shouldClearDetails
        ? {
            church_name: "",
            church_country_code: "",
            church_state_province: "",
            church_city: "",
            years_at_church: "",
            attendance_frequency:
              value === "looking" ? "looking_for_church" : "",
            ministry_involvement: "",
            ministry_description: "",
          }
        : {
            attendance_frequency:
              current.attendance_frequency === "looking_for_church"
                ? ""
                : current.attendance_frequency,
          }),
    }));
    setClientErrors((current) => {
      const next = { ...current };
      delete next.church_attendance_status;
      if (shouldClearDetails) {
        for (const field of CLEARED_CHURCH_FIELDS) {
          delete next[field];
        }
      }
      return next;
    });
    markEdited(
      shouldClearDetails
        ? ["church_attendance_status", ...CLEARED_CHURCH_FIELDS]
        : ["church_attendance_status", "attendance_frequency"],
    );
    setEditedSinceSave(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = validateChurchForm(values);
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
    <FormCard labelledBy="church-form-heading">
      <form action={formAction} className="space-y-6" onSubmit={handleSubmit}>
        <div>
          <h2
            className="text-xl font-semibold text-[#18314f]"
            id="church-form-heading"
          >
            Church Information
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Tell us about your current church connection. Your exact church
            name is private and will not be shown to other members before an
            approved sharing stage.
          </p>
        </div>

        <RadioGroup
          error={fieldErrors.church_attendance_status}
          label="Are you currently attending a church?"
          name="church_attendance_status"
          onChange={updateAttendanceStatus}
          options={CHURCH_ATTENDANCE_STATUS_OPTIONS}
          value={values.church_attendance_status}
        />

        {values.church_attendance_status === "yes" && (
          <div className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                error={fieldErrors.church_name}
                hint="Your exact church name is private and will not be shown to other members before an approved sharing stage."
                label="Church name"
                maxLength={200}
                name="church_name"
                onChange={(value) => updateField("church_name", value)}
                value={values.church_name}
              />
              <SelectField
                error={fieldErrors.church_country_code}
                label="Church country"
                name="church_country_code"
                onChange={(value) =>
                  updateField("church_country_code", value)
                }
                options={countries}
                placeholder="Select your country"
                value={values.church_country_code}
              />
              <TextField
                error={fieldErrors.church_state_province}
                label="Church state or province"
                maxLength={100}
                name="church_state_province"
                onChange={(value) =>
                  updateField("church_state_province", value)
                }
                value={values.church_state_province}
              />
              <TextField
                error={fieldErrors.church_city}
                label="Church city"
                maxLength={100}
                name="church_city"
                onChange={(value) => updateField("church_city", value)}
                value={values.church_city}
              />
              <TextField
                error={fieldErrors.years_at_church}
                inputMode="numeric"
                label="Years at this church"
                max={100}
                min={0}
                name="years_at_church"
                onChange={(value) => updateField("years_at_church", value)}
                step={1}
                type="number"
                value={values.years_at_church}
              />
              <SelectField
                error={fieldErrors.attendance_frequency}
                label="How often do you attend?"
                name="attendance_frequency"
                onChange={(value) =>
                  updateField("attendance_frequency", value)
                }
                options={CURRENT_CHURCH_FREQUENCY_OPTIONS}
                value={values.attendance_frequency}
              />
            </div>

            <RadioGroup
              error={fieldErrors.ministry_involvement}
              label="Are you involved in ministry or church volunteering?"
              name="ministry_involvement"
              onChange={(value) =>
                updateField("ministry_involvement", value)
              }
              options={YES_NO_OPTIONS}
              value={values.ministry_involvement}
            />
            {values.ministry_involvement === "true" && (
              <TextAreaField
                error={fieldErrors.ministry_description}
                label="Tell us about your ministry involvement"
                maxLength={1000}
                name="ministry_description"
                onChange={(value) =>
                  updateField("ministry_description", value)
                }
                value={values.ministry_description}
              />
            )}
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
        <StepNavigation backHref="/onboarding/faith" pending={pending} />
      </form>
    </FormCard>
  );
}
