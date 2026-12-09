"use client";

import {
  useActionState,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { savePreferencesAction } from "@/app/onboarding/actions";
import {
  ActionFeedback,
  CheckboxGroup,
  FormCard,
  RadioGroup,
  SelectField,
  TextAreaField,
  TextField,
} from "@/app/onboarding/_components/form-controls";
import StepNavigation from "@/app/onboarding/_components/step-navigation";
import {
  BAPTIZED_PARTNER_REQUIREMENT_OPTIONS,
  DENOMINATION_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  LANGUAGE_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  RELOCATION_OPTIONS,
} from "@/lib/onboarding/options";
import {
  INITIAL_ACTION_STATE,
  type OnboardingActionState,
  type PreferencesFormValues,
  validatePreferencesForm,
} from "@/lib/onboarding/validation";

type CountryOption = {
  value: string;
  label: string;
};

type PreferencesFormProps = {
  initialValues: PreferencesFormValues;
  countries: CountryOption[];
  mode?: "onboarding" | "dashboard";
};

export default function PreferencesForm({
  initialValues,
  countries,
  mode = "onboarding",
}: PreferencesFormProps) {
  const [values, setValues] = useState(initialValues);
  const [countrySearch, setCountrySearch] = useState("");
  const [stateProvinceSearch, setStateProvinceSearch] = useState("");
  const formRef = useRef<HTMLFormElement | null>(null);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [editedFields, setEditedFields] = useState<string[]>([]);
  const [editedSinceSave, setEditedSinceSave] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (
      previousState: OnboardingActionState,
      formData: FormData,
    ): Promise<OnboardingActionState> => {
      const result = await savePreferencesAction(previousState, formData);
      if (result.status === "success" && result.savedPreferencesValues) {
        setValues(result.savedPreferencesValues);
      }
      return result;
    },
    INITIAL_ACTION_STATE,
  );

  function updateField(
    name: Exclude<
      keyof PreferencesFormValues,
      | "preferred_country_codes"
      | "preferred_states_provinces"
      | "preferred_denomination_codes"
      | "preferred_marital_statuses"
      | "preferred_education_levels"
      | "preferred_language_codes"
    >,
    value: string,
  ) {
    setValues((current) => ({ ...current, [name]: value }));
    setClientErrors((current) => {
      const next = { ...current };
      delete next[name];
      if (name === "minimum_age" || name === "maximum_age") {
        delete next.minimum_age;
        delete next.maximum_age;
      }
      return next;
    });
    setEditedFields((current) => [...new Set([...current, name])]);
    setEditedSinceSave(true);
  }

  function chooseAnyAdultAge() {
    setValues((current) => ({
      ...current,
      minimum_age: "18",
      maximum_age: "100",
    }));
    setClientErrors((current) => {
      const next = { ...current };
      delete next.minimum_age;
      delete next.maximum_age;
      return next;
    });
    setEditedFields((current) => [
      ...new Set([...current, "minimum_age", "maximum_age"]),
    ]);
    setEditedSinceSave(true);
  }

  function updateArrayField(
    name:
      | "preferred_country_codes"
      | "preferred_states_provinces"
      | "preferred_denomination_codes"
      | "preferred_marital_statuses"
      | "preferred_education_levels"
      | "preferred_language_codes",
    selectedValues: string[],
  ) {
    if (
      (name === "preferred_country_codes" ||
        name === "preferred_states_provinces") &&
      selectedValues.length > 50
    ) {
      setClientErrors((current) => ({
        ...current,
        [name]: "You've reached the maximum number of selections.",
      }));
      return;
    }

    setValues((current) => ({ ...current, [name]: selectedValues }));
    setEditedFields((current) => [...new Set([...current, name])]);
    setClientErrors((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
    setEditedSinceSave(true);
  }

  function addStateProvince() {
    if (/[\u0000-\u001f\u007f-\u009f]/.test(stateProvinceSearch)) {
      setClientErrors((current) => ({
        ...current,
        preferred_states_provinces:
          "This value cannot contain control characters.",
      }));
      return;
    }

    const normalized = stateProvinceSearch.trim().replace(/\s+/g, " ");
    if (!normalized) {
      setClientErrors((current) => ({
        ...current,
        preferred_states_provinces:
          "Enter a state, province, or territory before adding it.",
      }));
      return;
    }
    if (Array.from(normalized).length > 100) {
      setClientErrors((current) => ({
        ...current,
        preferred_states_provinces:
          "This entry exceeds the maximum length.",
      }));
      return;
    }
    if (
      values.preferred_states_provinces.some(
        (value) => value.toLowerCase() === normalized.toLowerCase(),
      )
    ) {
      setClientErrors((current) => ({
        ...current,
        preferred_states_provinces: "This value is already selected.",
      }));
      return;
    }
    if (values.preferred_states_provinces.length >= 50) {
      setClientErrors((current) => ({
        ...current,
        preferred_states_provinces:
          "You've reached the maximum number of selections.",
      }));
      return;
    }

    updateArrayField("preferred_states_provinces", [
      ...values.preferred_states_provinces,
      normalized,
    ]);
    setStateProvinceSearch("");
    formRef.current
      ?.querySelector<HTMLInputElement>("#preferred-states-provinces-search")
      ?.focus();
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (
      event.key === "Enter" &&
      event.target instanceof HTMLInputElement &&
      event.target.name === "preferred_states_provinces_search"
    ) {
      event.preventDefault();
      addStateProvince();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (stateProvinceSearch.length > 0) {
      event.preventDefault();
      setClientErrors((current) => ({
        ...current,
        preferred_states_provinces:
          "Add this value or clear the search field before saving.",
      }));
      return;
    }

    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const requireSubmissionFields = !(
      submitter instanceof HTMLButtonElement && submitter.value === "exit"
    );
    const validation = validatePreferencesForm(values, {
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

  const searchTerm = countrySearch.trim().toLocaleLowerCase("en");
  const matchingCountries = searchTerm
    ? countries.filter(
        (country) =>
          country.label.toLocaleLowerCase("en").includes(searchTerm) ||
          country.value.toLocaleLowerCase("en").includes(searchTerm),
      )
    : [];
  const countrySearchResults = matchingCountries
    .filter(
      (country) => !values.preferred_country_codes.includes(country.value),
    )
    .slice(0, 8);
  const selectedCountryOptions = values.preferred_country_codes.map(
    (code) => ({
      code,
      label: countries.find((country) => country.value === code)?.label ?? code,
    }),
  );
  const normalizedStateProvinceSearch = stateProvinceSearch
    .trim()
    .replace(/\s+/g, " ");
  const stateProvinceAlreadySelected =
    normalizedStateProvinceSearch.length > 0 &&
    values.preferred_states_provinces.some(
      (value) =>
        value.toLowerCase() === normalizedStateProvinceSearch.toLowerCase(),
    );
  const normalizedStateProvinceLength = Array.from(
    normalizedStateProvinceSearch,
  ).length;
  const hasOneSidedAgeRange =
    Boolean(values.minimum_age.trim()) !== Boolean(values.maximum_age.trim());

  return (
    <FormCard labelledBy="preferences-form-heading">
      <form
        action={formAction}
        className="space-y-6"
        onKeyDown={handleFormKeyDown}
        onReset={(event) => event.preventDefault()}
        onSubmit={handleSubmit}
        ref={formRef}
      >
        <div>
          <h2
            className="text-xl font-semibold text-[#18314f]"
            id="preferences-form-heading"
          >
            Partner Preferences
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Share the qualities and practical preferences that are important to
            you. You can save an incomplete draft and return later.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            error={fieldErrors.minimum_age}
            hint="Required before continuing. Choose Any adult age to use 18-100."
            label="Minimum age"
            max={100}
            min={18}
            name="minimum_age"
            onChange={(value) => updateField("minimum_age", value)}
            type="number"
            value={values.minimum_age}
          />
          <TextField
            error={fieldErrors.maximum_age}
            hint="Required before continuing."
            label="Maximum age"
            max={100}
            min={18}
            name="maximum_age"
            onChange={(value) => updateField("maximum_age", value)}
            type="number"
            value={values.maximum_age}
          />
        </div>
        <button
          aria-pressed={
            values.minimum_age === "18" && values.maximum_age === "100"
          }
          className="min-h-10 rounded-lg border border-[#d6c49e] px-3 py-2 text-sm font-semibold text-[#18314f] hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
          onClick={chooseAnyAdultAge}
          type="button"
        >
          Any adult age (18-100)
        </button>
        {hasOneSidedAgeRange && (
          <p className="text-sm leading-5 text-amber-800" role="status">
            Enter both minimum and maximum age to complete this preference.
          </p>
        )}

        <fieldset
          aria-describedby="preferred-countries-hint"
          className="space-y-3"
        >
          <legend className="text-sm font-medium text-slate-800">
            Preferred countries
          </legend>
          <p
            className="text-sm leading-5 text-slate-600"
            id="preferred-countries-hint"
          >
            Choose countries where you would consider a match.
          </p>
          <TextField
            id="preferred-country-search"
            label="Search countries"
            name="country_search"
            onChange={setCountrySearch}
            type="search"
            value={countrySearch}
          />
          {selectedCountryOptions.length > 0 && (
            <ul
              aria-label="Selected countries"
              className="flex flex-wrap gap-2"
            >
              {selectedCountryOptions.map(({ code, label }) => (
                <li
                  className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#d6c49e] bg-[#fbf8f0] py-1 pl-3 pr-1 text-sm text-[#18314f]"
                  key={code}
                >
                  <span>{label}</span>
                  <button
                    aria-label={`Remove ${label}`}
                    className="inline-flex size-7 items-center justify-center rounded-full text-lg leading-none hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#18314f]"
                    onClick={() =>
                      updateArrayField(
                        "preferred_country_codes",
                        values.preferred_country_codes.filter(
                          (selectedCode) => selectedCode !== code,
                        ),
                      )
                    }
                    type="button"
                  >
                    <span aria-hidden="true">&times;</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {values.preferred_country_codes.map((code) => (
            <input
              key={code}
              name="preferred_country_codes"
              type="hidden"
              value={code}
            />
          ))}
          {searchTerm && countrySearchResults.length > 0 && (
            <ul
              aria-label="Country search results"
              className="max-h-60 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2"
            >
              {countrySearchResults.map((country) => (
                <li key={country.value}>
                  <button
                    aria-label={`Add ${country.label}`}
                    className="min-h-10 w-full rounded-md px-3 text-left text-sm text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={values.preferred_country_codes.length >= 50}
                    onClick={() => {
                      updateArrayField("preferred_country_codes", [
                        ...values.preferred_country_codes,
                        country.value,
                      ]);
                      setCountrySearch("");
                    }}
                    type="button"
                  >
                    {country.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searchTerm && matchingCountries.length === 0 && (
            <p className="text-sm text-slate-600" role="status">
              No countries found.
            </p>
          )}
          {searchTerm &&
            matchingCountries.length > 0 &&
            countrySearchResults.length === 0 && (
              <p className="text-sm text-slate-600" role="status">
                All matching countries are selected.
              </p>
            )}
          {countrySearchResults.length === 8 &&
            matchingCountries.filter(
              (country) =>
                !values.preferred_country_codes.includes(country.value),
            ).length > 8 && (
              <p className="text-sm text-slate-600" role="status">
                Showing the first 8 matches. Refine your search to see others.
              </p>
            )}
          {values.preferred_country_codes.length >= 50 && (
            <p className="text-sm text-slate-600" role="status">
              You&apos;ve reached the maximum number of selections.
            </p>
          )}
          {fieldErrors.preferred_country_codes && (
            <p className="text-sm leading-5 text-red-800" role="alert">
              {fieldErrors.preferred_country_codes}
            </p>
          )}
        </fieldset>

        <fieldset
          aria-describedby="preferred-states-provinces-hint"
          className="space-y-3"
        >
          <legend className="text-sm font-medium text-slate-800">
            Preferred states, provinces, or territories
          </legend>
          <p
            className="text-sm leading-5 text-slate-600"
            id="preferred-states-provinces-hint"
          >
            Optional. Add specific states, provinces, or territories if
            location matters to you.
          </p>
          <TextField
            id="preferred-states-provinces-search"
            label="Add a state, province, or territory"
            name="preferred_states_provinces_search"
            onChange={(value) => {
              setStateProvinceSearch(value);
              setClientErrors((current) => {
                const next = { ...current };
                delete next.preferred_states_provinces;
                return next;
              });
              setEditedFields((current) => [
                ...new Set([...current, "preferred_states_provinces"]),
              ]);
              setEditedSinceSave(true);
            }}
            type="search"
            value={stateProvinceSearch}
          />
          {normalizedStateProvinceLength === 100 && (
            <p className="text-sm text-slate-600" role="status">
              This entry has reached its maximum length.
            </p>
          )}
          {normalizedStateProvinceLength > 100 && (
            <p className="text-sm text-red-800" role="alert">
              This entry exceeds the maximum length.
            </p>
          )}
          {stateProvinceAlreadySelected && (
            <p className="text-sm text-slate-600" role="status">
              This value is already selected.
            </p>
          )}
          <button
            className="min-h-10 rounded-lg border border-[#d6c49e] px-3 py-2 text-sm font-semibold text-[#18314f] hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={
              values.preferred_states_provinces.length >= 50 ||
              stateProvinceAlreadySelected
            }
            onClick={addStateProvince}
            type="button"
          >
            Add
          </button>
          {values.preferred_states_provinces.length >= 50 && (
            <p className="text-sm text-slate-600" role="status">
              You&apos;ve reached the maximum number of selections.
            </p>
          )}
          {values.preferred_states_provinces.map((value) => (
            <input
              key={value}
              name="preferred_states_provinces"
              type="hidden"
              value={value}
            />
          ))}
          {values.preferred_states_provinces.length > 0 && (
            <ul
              aria-label="Selected states, provinces, or territories"
              className="flex flex-wrap gap-2"
            >
              {values.preferred_states_provinces.map((value) => (
                <li
                  className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#d6c49e] bg-[#fbf8f0] py-1 pl-3 pr-1 text-sm text-[#18314f]"
                  key={value}
                >
                  <span>{value}</span>
                  <button
                    aria-label={`Remove ${value}`}
                    className="inline-flex size-7 items-center justify-center rounded-full text-lg leading-none hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#18314f]"
                    onClick={() =>
                      updateArrayField(
                        "preferred_states_provinces",
                        values.preferred_states_provinces.filter(
                          (selectedValue) => selectedValue !== value,
                        ),
                      )
                    }
                    type="button"
                  >
                    <span aria-hidden="true">&times;</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {fieldErrors.preferred_states_provinces && (
            <p className="text-sm leading-5 text-red-800" role="alert">
              {fieldErrors.preferred_states_provinces}
            </p>
          )}
        </fieldset>

        <CheckboxGroup
          error={fieldErrors.preferred_denomination_codes}
          label="Preferred denominations"
          name="preferred_denomination_codes"
          onChange={(selected) =>
            updateArrayField("preferred_denomination_codes", selected)
          }
          options={DENOMINATION_OPTIONS}
          values={values.preferred_denomination_codes}
        />
        <SelectField
          error={fieldErrors.baptized_partner_requirement}
          label="Baptism preference"
          name="baptized_partner_requirement"
          onChange={(value) =>
            updateField("baptized_partner_requirement", value)
          }
          options={BAPTIZED_PARTNER_REQUIREMENT_OPTIONS}
          value={values.baptized_partner_requirement}
        />
        <CheckboxGroup
          error={fieldErrors.preferred_marital_statuses}
          label="Preferred marital statuses"
          name="preferred_marital_statuses"
          onChange={(selected) =>
            updateArrayField("preferred_marital_statuses", selected)
          }
          options={MARITAL_STATUS_OPTIONS}
          values={values.preferred_marital_statuses}
        />
        <CheckboxGroup
          error={fieldErrors.preferred_education_levels}
          label="Preferred education levels"
          name="preferred_education_levels"
          onChange={(selected) =>
            updateArrayField("preferred_education_levels", selected)
          }
          options={EDUCATION_LEVEL_OPTIONS}
          values={values.preferred_education_levels}
        />
        <CheckboxGroup
          error={fieldErrors.preferred_language_codes}
          label="Preferred languages"
          name="preferred_language_codes"
          onChange={(selected) =>
            updateArrayField("preferred_language_codes", selected)
          }
          options={LANGUAGE_OPTIONS}
          values={values.preferred_language_codes}
        />
        <RadioGroup
          error={fieldErrors.relocation_expectation}
          label="Relocation expectation"
          name="relocation_expectation"
          onChange={(value) => updateField("relocation_expectation", value)}
          options={RELOCATION_OPTIONS}
          value={values.relocation_expectation}
        />
        <TextAreaField
          error={fieldErrors.faith_expectations}
          hint="Required before continuing."
          label="Faith expectations"
          maxLength={1500}
          name="faith_expectations"
          onChange={(value) => updateField("faith_expectations", value)}
          value={values.faith_expectations}
        />
        <TextAreaField
          error={fieldErrors.other_preferences}
          hint="Keep this respectful and focused on shared goals and lifestyle."
          label="Other preferences"
          maxLength={1500}
          name="other_preferences"
          onChange={(value) => updateField("other_preferences", value)}
          value={values.other_preferences}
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
        {mode === "dashboard" ? (
          <div className="flex flex-col-reverse gap-3 border-t border-[#e7e1d6] pt-5 sm:flex-row sm:justify-end">
            <button
              className="min-h-11 rounded-lg bg-[#18314f] px-5 py-2 text-sm font-semibold text-white hover:bg-[#244466] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pending}
              name="intent"
              type="submit"
              value="save"
            >
              {pending ? "Saving preferences..." : "Save Preferences"}
            </button>
          </div>
        ) : (
          <StepNavigation backHref="/onboarding/family" pending={pending} />
        )}
      </form>
    </FormCard>
  );
}
