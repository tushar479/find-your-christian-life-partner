"use client";

import { useActionState, useState, type FormEvent } from "react";
import { saveBasicAction } from "@/app/onboarding/actions";
import {
  ActionFeedback,
  FormCard,
  SelectField,
  TextField,
} from "@/app/onboarding/_components/form-controls";
import StepNavigation from "@/app/onboarding/_components/step-navigation";
import {
  INITIAL_ACTION_STATE,
  type BasicFormValues,
  validateBasicForm,
} from "@/lib/onboarding/validation";

type BasicFormProps = {
  initialValues: BasicFormValues;
};

const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

const MARITAL_STATUS_OPTIONS = [
  { value: "never_married", label: "Never married" },
  { value: "divorced", label: "Divorced" },
  { value: "widowed", label: "Widowed" },
  { value: "annulled", label: "Annulled" },
];

export default function BasicForm({ initialValues }: BasicFormProps) {
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [editedFields, setEditedFields] = useState<string[]>([]);
  const [editedSinceSave, setEditedSinceSave] = useState(false);
  const [state, formAction, pending] = useActionState(
    saveBasicAction,
    INITIAL_ACTION_STATE,
  );

  function updateField(name: keyof BasicFormValues, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setClientErrors((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
    setEditedFields((current) =>
      current.includes(name) ? current : [...current, name],
    );
    setEditedSinceSave(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = validateBasicForm(values);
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
    <FormCard labelledBy="basic-form-heading">
      <form action={formAction} className="space-y-6" onSubmit={handleSubmit}>
        <div>
          <h2
            className="text-xl font-semibold text-[#18314f]"
            id="basic-form-heading"
          >
            Basic Information
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Share a few details to begin. You can save an incomplete draft and
            return later.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            autoComplete="given-name"
            error={fieldErrors.legal_first_name}
            label="Legal first name"
            maxLength={100}
            name="legal_first_name"
            onChange={(value) => updateField("legal_first_name", value)}
            value={values.legal_first_name}
          />
          <TextField
            autoComplete="additional-name"
            error={fieldErrors.legal_middle_name}
            label="Legal middle name (optional)"
            maxLength={100}
            name="legal_middle_name"
            onChange={(value) => updateField("legal_middle_name", value)}
            value={values.legal_middle_name}
          />
          <TextField
            autoComplete="family-name"
            error={fieldErrors.legal_last_name}
            label="Legal last name"
            maxLength={100}
            name="legal_last_name"
            onChange={(value) => updateField("legal_last_name", value)}
            value={values.legal_last_name}
          />
          <TextField
            autoComplete="nickname"
            error={fieldErrors.display_first_name}
            hint="This is the first name shown on your profile."
            label="Display first name"
            maxLength={80}
            name="display_first_name"
            onChange={(value) => updateField("display_first_name", value)}
            value={values.display_first_name}
          />
          <TextField
            error={fieldErrors.date_of_birth}
            hint="Your exact date of birth is private; age will be calculated later."
            label="Date of birth"
            name="date_of_birth"
            onChange={(value) => updateField("date_of_birth", value)}
            type="date"
            value={values.date_of_birth}
          />
          <SelectField
            error={fieldErrors.gender}
            label="Gender"
            name="gender"
            onChange={(value) => updateField("gender", value)}
            options={GENDER_OPTIONS}
            value={values.gender}
          />
          <TextField
            error={fieldErrors.height_cm}
            hint="Enter a whole number between 100 and 250."
            inputMode="numeric"
            label="Height (cm)"
            max={250}
            min={100}
            name="height_cm"
            onChange={(value) => updateField("height_cm", value)}
            step={1}
            type="number"
            value={values.height_cm}
          />
          <SelectField
            error={fieldErrors.marital_status}
            label="Marital status"
            name="marital_status"
            onChange={(value) => updateField("marital_status", value)}
            options={MARITAL_STATUS_OPTIONS}
            value={values.marital_status}
          />
        </div>

        <section
          aria-labelledby="mobile-heading"
          className="space-y-4 rounded-xl border border-[#eeeae2] bg-[#fbfaf7] p-4 sm:p-5"
        >
          <div>
            <h3 className="font-semibold text-[#18314f]" id="mobile-heading">
              Mobile contact
            </h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Your mobile number will be verified in a later step before your
              profile can be submitted.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(9rem,0.65fr)_minmax(0,1.35fr)]">
            <TextField
              autoComplete="tel-country-code"
              error={fieldErrors.phone_country_code}
              hint="Include the + sign."
              label="Country code"
              maxLength={4}
              name="phone_country_code"
              onChange={(value) => updateField("phone_country_code", value)}
              type="tel"
              value={values.phone_country_code}
            />
            <TextField
              autoComplete="tel-national"
              error={fieldErrors.phone_number}
              hint="Use digits; spaces, hyphens, and parentheses are accepted."
              inputMode="tel"
              label="Mobile number"
              maxLength={24}
              name="phone_number"
              onChange={(value) => updateField("phone_number", value)}
              type="tel"
              value={values.phone_number}
            />
          </div>
        </section>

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
        <StepNavigation backHref="/account" pending={pending} />
      </form>
    </FormCard>
  );
}
