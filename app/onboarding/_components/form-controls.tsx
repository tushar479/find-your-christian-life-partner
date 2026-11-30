"use client";

import type { ChangeEvent, ReactNode } from "react";

type TextFieldProps = {
  name: string;
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  type?: "text" | "date" | "number" | "search" | "tel";
  inputMode?: "numeric" | "tel" | "text";
  autoComplete?: string;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
};

const inputClassName =
  "mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 shadow-sm outline-none transition focus:border-[#18314f] focus:ring-2 focus:ring-[#18314f]/20";

function Descriptions({
  name,
  id = name,
  hint,
  error,
}: {
  name: string;
  id?: string;
  hint?: string;
  error?: string;
}) {
  return (
    <>
      {hint && (
        <p className="mt-1.5 text-sm leading-5 text-slate-600" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p
          className="mt-1.5 text-sm leading-5 text-red-800"
          id={`${id}-error`}
        >
          {error}
        </p>
      )}
    </>
  );
}

export function TextField({
  name,
  id,
  label,
  value,
  onChange,
  hint,
  error,
  type = "text",
  inputMode,
  autoComplete,
  maxLength,
  min,
  max,
  step,
}: TextFieldProps) {
  const fieldId = id ?? name;
  const describedBy = [
    hint ? `${fieldId}-hint` : "",
    error ? `${fieldId}-error` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label className="block text-sm font-medium text-slate-800" htmlFor={fieldId}>
        {label}
      </label>
      <input
        aria-describedby={describedBy || undefined}
        aria-invalid={Boolean(error)}
        autoComplete={autoComplete}
        className={inputClassName}
        id={fieldId}
        inputMode={inputMode}
        max={max}
        maxLength={maxLength}
        min={min}
        name={name}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          onChange(event.target.value)
        }
        step={step}
        type={type}
        value={value}
      />
      <Descriptions error={error} hint={hint} id={fieldId} name={name} />
    </div>
  );
}

type TextAreaFieldProps = {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  maxLength?: number;
  rows?: number;
};

export function TextAreaField({
  name,
  label,
  value,
  onChange,
  hint,
  error,
  maxLength,
  rows = 4,
}: TextAreaFieldProps) {
  const describedBy = [
    hint ? `${name}-hint` : "",
    error ? `${name}-error` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label className="block text-sm font-medium text-slate-800" htmlFor={name}>
        {label}
      </label>
      <textarea
        aria-describedby={describedBy || undefined}
        aria-invalid={Boolean(error)}
        className={`${inputClassName} min-h-28 resize-y`}
        id={name}
        maxLength={maxLength}
        name={name}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        value={value}
      />
      <Descriptions error={error} hint={hint} name={name} />
      {maxLength !== undefined && (
        <p className="mt-1 text-right text-xs text-slate-500">
          {value.length} / {maxLength} characters
        </p>
      )}
    </div>
  );
}

type SelectFieldProps = {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  autoComplete?: string;
  placeholder?: string;
  hint?: string;
  error?: string;
};

export function SelectField({
  name,
  label,
  value,
  onChange,
  options,
  autoComplete,
  placeholder = "Select an option",
  hint,
  error,
}: SelectFieldProps) {
  const describedBy = [
    hint ? `${name}-hint` : "",
    error ? `${name}-error` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label className="block text-sm font-medium text-slate-800" htmlFor={name}>
        {label}
      </label>
      <select
        aria-describedby={describedBy || undefined}
        aria-invalid={Boolean(error)}
        autoComplete={autoComplete}
        className={inputClassName}
        id={name}
        name={name}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Descriptions error={error} hint={hint} name={name} />
    </div>
  );
}

type RadioGroupProps = {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  hint?: string;
  error?: string;
};

export function RadioGroup({
  name,
  label,
  value,
  onChange,
  options,
  hint,
  error,
}: RadioGroupProps) {
  const describedBy = [
    hint ? `${name}-hint` : "",
    error ? `${name}-error` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <fieldset
      aria-describedby={describedBy || undefined}
      className="min-w-0"
    >
      <legend className="text-sm font-medium text-slate-800">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-3">
        {options.map((option) => (
          <label
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 hover:border-[#18314f]"
            key={option.value}
          >
            <input
              checked={value === option.value}
              className="size-4 accent-[#18314f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
              name={name}
              onChange={() => onChange(option.value)}
              type="radio"
              value={option.value}
            />
            {option.label}
          </label>
        ))}
      </div>
      <Descriptions error={error} hint={hint} name={name} />
    </fieldset>
  );
}

type CheckboxGroupProps = {
  name: string;
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: readonly { value: string; label: string }[];
  hint?: string;
  error?: string;
};

export function CheckboxGroup({
  name,
  label,
  values,
  onChange,
  options,
  hint,
  error,
}: CheckboxGroupProps) {
  const describedBy = [
    hint ? `${name}-hint` : "",
    error ? `${name}-error` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <fieldset
      aria-describedby={describedBy || undefined}
      className="min-w-0"
    >
      <legend className="text-sm font-medium text-slate-800">{label}</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 hover:border-[#18314f]"
            key={option.value}
          >
            <input
              checked={values.includes(option.value)}
              className="size-4 accent-[#18314f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
              name={name}
              onChange={(event) => {
                onChange(
                  event.target.checked
                    ? [...values, option.value]
                    : values.filter((value) => value !== option.value),
                );
              }}
              type="checkbox"
              value={option.value}
            />
            {option.label}
          </label>
        ))}
      </div>
      <Descriptions error={error} hint={hint} name={name} />
    </fieldset>
  );
}

export function FormCard({
  children,
  labelledBy,
}: {
  children: ReactNode;
  labelledBy: string;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-8"
    >
      {children}
    </section>
  );
}

export function ActionFeedback({
  status,
  message,
  pending,
}: {
  status: "idle" | "success" | "error";
  message?: string;
  pending: boolean;
}) {
  if (pending) {
    return (
      <p className="text-sm text-slate-600" role="status">
        Saving your draft...
      </p>
    );
  }

  if (!message || status === "idle") {
    return null;
  }

  return (
    <p
      className={
        status === "error"
          ? "whitespace-pre-line text-sm leading-6 text-red-800"
          : "whitespace-pre-line text-sm leading-6 text-[#276344]"
      }
      role={status === "error" ? "alert" : "status"}
    >
      {message}
    </p>
  );
}
