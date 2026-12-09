"use client";

import { useActionState, useState, type FormEvent } from "react";
import { saveLocationAction } from "@/app/onboarding/actions";
import {
  ActionFeedback,
  FormCard,
  RadioGroup,
  SelectField,
  TextField,
} from "@/app/onboarding/_components/form-controls";
import StepNavigation from "@/app/onboarding/_components/step-navigation";
import {
  INITIAL_ACTION_STATE,
  type LocationFormValues,
  validateLocationForm,
} from "@/lib/onboarding/validation";

type LocationFormProps = {
  initialValues: LocationFormValues;
  countries: Array<{ value: string; label: string }>;
};

export default function LocationForm({
  initialValues,
  countries,
}: LocationFormProps) {
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [editedFields, setEditedFields] = useState<string[]>([]);
  const [editedSinceSave, setEditedSinceSave] = useState(false);
  const [state, formAction, pending] = useActionState(
    saveLocationAction,
    INITIAL_ACTION_STATE,
  );

  function updateField(name: keyof LocationFormValues, value: string) {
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
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const requireSubmissionFields = !(
      submitter instanceof HTMLButtonElement && submitter.value === "exit"
    );
    const validation = validateLocationForm(values, {
      requireSubmissionFields,
    });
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
    <FormCard labelledBy="location-form-heading">
      <form action={formAction} className="space-y-6" onSubmit={handleSubmit}>
        <div>
          <h2
            className="text-xl font-semibold text-[#18314f]"
            id="location-form-heading"
          >
            Location &amp; Indian Background
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Add your general current location and, if relevant, your Indian
            background. Do not enter a street address or postal code.
          </p>
        </div>

        <section aria-labelledby="current-location-heading" className="space-y-4">
          <h3
            className="font-semibold text-[#18314f]"
            id="current-location-heading"
          >
            Current residence
          </h3>
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              autoComplete="country-name"
              error={fieldErrors.country_code}
              hint="Required before continuing."
              label="Country of residence"
              name="country_code"
              onChange={(value) => updateField("country_code", value)}
              options={countries}
              placeholder="Select your country"
              value={values.country_code}
            />
            <TextField
              autoComplete="address-level1"
              error={fieldErrors.state_province}
              hint="Required before continuing."
              label="State or province"
              maxLength={100}
              name="state_province"
              onChange={(value) => updateField("state_province", value)}
              value={values.state_province}
            />
            <TextField
              autoComplete="address-level2"
              error={fieldErrors.city}
              hint="Required before continuing."
              label="City"
              maxLength={100}
              name="city"
              onChange={(value) => updateField("city", value)}
              value={values.city}
            />
          </div>
        </section>

        <section
          aria-labelledby="indian-background-heading"
          className="space-y-5 rounded-xl border border-[#eeeae2] bg-[#fbfaf7] p-4 sm:p-5"
        >
          <h3
            className="font-semibold text-[#18314f]"
            id="indian-background-heading"
          >
            Indian background
          </h3>
          <RadioGroup
            error={fieldErrors.is_of_indian_origin}
            hint="Required before continuing."
            label="Are you of Indian origin?"
            name="is_of_indian_origin"
            onChange={(value) => updateField("is_of_indian_origin", value)}
            options={[
              { value: "true", label: "Yes" },
              { value: "false", label: "No" },
            ]}
            value={values.is_of_indian_origin}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              error={fieldErrors.indian_state_or_region}
              hint="Optional."
              label="Indian state or region of origin"
              maxLength={100}
              name="indian_state_or_region"
              onChange={(value) => updateField("indian_state_or_region", value)}
              value={values.indian_state_or_region}
            />
            <TextField
              error={fieldErrors.indian_city_or_region_of_origin}
              hint="Optional."
              label="Family city or region of origin"
              maxLength={100}
              name="indian_city_or_region_of_origin"
              onChange={(value) =>
                updateField("indian_city_or_region_of_origin", value)
              }
              value={values.indian_city_or_region_of_origin}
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
        <StepNavigation backHref="/onboarding/basic" pending={pending} />
      </form>
    </FormCard>
  );
}
