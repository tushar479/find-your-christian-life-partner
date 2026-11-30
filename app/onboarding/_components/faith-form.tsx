"use client";

import { useActionState, useState, type FormEvent } from "react";
import { saveFaithAction } from "@/app/onboarding/actions";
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
  DENOMINATION_OPTIONS,
  FAITH_IMPORTANCE_OPTIONS,
  YES_NO_OPTIONS,
} from "@/lib/onboarding/options";
import {
  INITIAL_ACTION_STATE,
  type FaithFormValues,
  validateFaithForm,
} from "@/lib/onboarding/validation";

type FaithFormProps = {
  initialValues: FaithFormValues;
};

export default function FaithForm({ initialValues }: FaithFormProps) {
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [editedFields, setEditedFields] = useState<string[]>([]);
  const [editedSinceSave, setEditedSinceSave] = useState(false);
  const [state, formAction, pending] = useActionState(
    saveFaithAction,
    INITIAL_ACTION_STATE,
  );

  function updateField(name: keyof FaithFormValues, value: string) {
    setValues((current) => ({
      ...current,
      [name]: value,
      ...(name === "denomination_code" && value !== "other"
        ? { denomination_other: "" }
        : {}),
    }));
    setClientErrors((current) => {
      const next = { ...current };
      delete next[name];
      if (name === "denomination_code") {
        delete next.denomination_other;
      }
      return next;
    });
    setEditedFields((current) => {
      const updated = current.includes(name) ? current : [...current, name];
      return name === "denomination_code" && !updated.includes("denomination_other")
        ? [...updated, "denomination_other"]
        : updated;
    });
    setEditedSinceSave(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = validateFaithForm(values);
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
    <FormCard labelledBy="faith-form-heading">
      <form action={formAction} className="space-y-6" onSubmit={handleSubmit}>
        <div>
          <h2
            className="text-xl font-semibold text-[#18314f]"
            id="faith-form-heading"
          >
            Christian Faith
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Your faith is an important part of finding a compatible Christian
            life partner. Share what is meaningful to you.
          </p>
        </div>

        <RadioGroup
          error={fieldErrors.christian_faith_confirmed}
          label="Do you identify as a Christian?"
          name="christian_faith_confirmed"
          onChange={(value) =>
            updateField("christian_faith_confirmed", value)
          }
          options={YES_NO_OPTIONS}
          value={values.christian_faith_confirmed}
        />
        {values.christian_faith_confirmed === "false" && (
          <p
            className="rounded-lg border border-[#d6c49e] bg-[#fbf8f0] px-4 py-3 text-sm leading-6 text-[#5b4826]"
            role="status"
          >
            Christian faith is required for this matrimonial service. You can
            save your draft, but you will not be able to submit your profile for
            approval unless this is changed to Yes.
          </p>
        )}

        <div className="space-y-5">
          <SelectField
            error={fieldErrors.denomination_code}
            label="Denomination"
            name="denomination_code"
            onChange={(value) => updateField("denomination_code", value)}
            options={DENOMINATION_OPTIONS}
            value={values.denomination_code}
          />
          {values.denomination_code === "other" && (
            <TextField
              error={fieldErrors.denomination_other}
              label="Please specify your denomination"
              maxLength={100}
              name="denomination_other"
              onChange={(value) => updateField("denomination_other", value)}
              value={values.denomination_other}
            />
          )}
        </div>

        <RadioGroup
          error={fieldErrors.baptized}
          label="Have you been baptized?"
          name="baptized"
          onChange={(value) => updateField("baptized", value)}
          options={YES_NO_OPTIONS}
          value={values.baptized}
        />

        <SelectField
          error={fieldErrors.faith_importance}
          label="How important is your faith in your life?"
          name="faith_importance"
          onChange={(value) => updateField("faith_importance", value)}
          options={FAITH_IMPORTANCE_OPTIONS}
          value={values.faith_importance}
        />

        <TextAreaField
          error={fieldErrors.faith_journey}
          hint="Share a little about your Christian faith and your walk with Christ."
          label="My faith journey"
          maxLength={2000}
          name="faith_journey"
          onChange={(value) => updateField("faith_journey", value)}
          value={values.faith_journey}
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
        <StepNavigation backHref="/onboarding/location" pending={pending} />
      </form>
    </FormCard>
  );
}
