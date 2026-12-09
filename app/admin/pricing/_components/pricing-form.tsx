"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  createMembershipPricingVersionAction,
  previewMembershipPricingAction,
} from "../actions";
import type {
  PricingPreview,
  PricingRegionOption,
} from "../pricing-validation";
import {
  releaseSubmissionLock,
  tryAcquireSubmissionLock,
  type SubmissionLock,
} from "../submission-guard";

const CURRENCIES = ["CAD", "INR", "USD"] as const;

export default function PricingForm({
  regionOptions,
  initialRegion,
  hasPricingVersions,
}: {
  regionOptions: PricingRegionOption[];
  initialRegion: string;
  hasPricingVersions: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const saveLock = useRef<SubmissionLock>({ active: false });
  const previewLock = useRef<SubmissionLock>({ active: false });
  const [regionCode, setRegionCode] = useState(initialRegion);
  const [currency, setCurrency] = useState(
    regionOptions.find((option) => option.value === initialRegion)?.currency
      ?? "INR",
  );
  const [discountType, setDiscountType] = useState("none");
  const [preview, setPreview] = useState<PricingPreview | null>(null);
  const [message, setMessage] = useState("");
  const [messageStatus, setMessageStatus] = useState<"error" | "success">(
    "error",
  );
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [effectiveFrom, setEffectiveFrom] = useState("");

  function getSuggestedEffectiveFrom(): string {
    const date = new Date(Date.now() + 20 * 60 * 1000);
    date.setSeconds(0, 0);
    return toLocalDateTime(date);
  }

  function toLocalDateTime(date: Date): string {
    const localDate = new Date(
      date.getTime() - date.getTimezoneOffset() * 60_000,
    );
    return localDate.toISOString().slice(0, 16);
  }

  function getServerFormData(form: HTMLFormElement): FormData {
    const data = new FormData(form);
    if (data.get("effectiveFrom") === "") {
      const suggestedDate = getSuggestedEffectiveFrom();
      data.set("effectiveFrom", suggestedDate);
      setEffectiveFrom(suggestedDate);
    }

    for (const name of ["effectiveFrom", "effectiveUntil"]) {
      const localValue = data.get(name);
      if (typeof localValue !== "string" || localValue === "") {
        continue;
      }

      const date = new Date(localValue);
      if (Number.isFinite(date.getTime())) {
        data.set(name, date.toISOString());
      }
    }
    return data;
  }

  function invalidatePreview() {
    setPreview(null);
    setMessage("");
    setConfirmed(false);
  }

  async function handlePreview() {
    if (!formRef.current || !tryAcquireSubmissionLock(previewLock.current)) {
      return;
    }

    setIsPreviewing(true);
    setMessage("");
    try {
      const result = await previewMembershipPricingAction(
        getServerFormData(formRef.current),
      );
      if (result.status === "error") {
        setPreview(null);
        setMessageStatus("error");
        setMessage(result.message);
      } else {
        setPreview(result.preview);
      }
    } catch {
      setPreview(null);
      setMessageStatus("error");
      setMessage("The pricing preview is unavailable. Try again.");
    } finally {
      releaseSubmissionLock(previewLock.current);
      setIsPreviewing(false);
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !preview
      || !confirmed
      || !tryAcquireSubmissionLock(saveLock.current)
    ) {
      return;
    }

    setIsSaving(true);
    setMessage("");
    try {
      const submittedForm = getServerFormData(event.currentTarget);
      const submittedRegion = String(submittedForm.get("regionCode") ?? "");
      const result = await createMembershipPricingVersionAction(
        submittedForm,
      );
      setMessageStatus(result.status);
      setMessage(result.message);
      if (result.status === "success") {
        setPreview(null);
        setConfirmed(false);
        formRef.current?.reset();
        setDiscountType("none");
        setCurrency(
          regionOptions.find((option) => option.value === submittedRegion)
            ?.currency ?? "USD",
        );
        setEffectiveFrom(toLocalDateTime(new Date(Date.now() + 20 * 60 * 1000)));
        router.push(
          `/admin/pricing?region=${encodeURIComponent(submittedRegion)}&saved=1`,
        );
      }
    } catch {
      setMessageStatus("error");
      setMessage("The pricing version could not be saved. Try again.");
    } finally {
      releaseSubmissionLock(saveLock.current);
      setIsSaving(false);
    }
  }

  function handleRegionChange(value: string) {
    const option = regionOptions.find((candidate) => candidate.value === value);
    if (!option) {
      return;
    }
    setRegionCode(value);
    setCurrency(option.currency);
    invalidatePreview();
  }

  function handleDiscountTypeChange(value: string) {
    setDiscountType(value);
    invalidatePreview();
  }

  const discountLabel =
    discountType === "fixed_minor"
      ? `Fixed discount amount (${currency})`
      : "Discount percentage";

  return (
    <form
      className="space-y-6"
      onSubmit={handleSave}
      ref={formRef}
    >
      <fieldset
        className="grid gap-5 md:grid-cols-2"
        disabled={isPreviewing || isSaving}
        onChange={invalidatePreview}
      >
        <legend className="sr-only">Pricing version settings</legend>
        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Country or pricing region</span>
          <select
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
            name="regionCode"
            onChange={(event) => handleRegionChange(event.currentTarget.value)}
            required
            value={regionCode}
          >
            {regionOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Currency</span>
          <select
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
            name="currency"
            onChange={(event) => {
              setCurrency(event.currentTarget.value);
              invalidatePreview();
            }}
            required
            value={currency}
          >
            {CURRENCIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <span className="block text-xs font-normal text-slate-600">
            IN uses INR, CA uses CAD, and US, DEFAULT, and other ISO regions use
            USD.
          </span>
        </label>

        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Annual membership price</span>
          <input
            autoComplete="off"
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3"
            inputMode="decimal"
            name="annualPrice"
            placeholder={regionCode === "IN" ? "100.00" : "0.00"}
            required
            type="text"
          />
          <span className="block text-xs font-normal text-slate-600">
            Enter a positive amount with up to two decimal places. Membership
            term is fixed at 12 months.
          </span>
        </label>

        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Discount type</span>
          <select
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
            name="discountType"
            onChange={(event) =>
              handleDiscountTypeChange(event.currentTarget.value)
            }
            value={discountType}
          >
            <option value="none">No discount</option>
            <option value="fixed_minor">Fixed amount discount</option>
            <option value="basis_points">Percentage discount</option>
          </select>
        </label>

        {discountType !== "none" && (
          <label className="space-y-2 text-sm font-medium text-slate-800">
            <span>{discountLabel}</span>
            <input
              autoComplete="off"
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3"
              inputMode="decimal"
              name="discountValue"
              placeholder={discountType === "basis_points" ? "10" : "10.00"}
              required
              type="text"
            />
            <span className="block text-xs font-normal text-slate-600">
              {discountType === "basis_points"
                ? "For example, 10% is stored as 1000 basis points."
                : "Discounts must be less than the annual price."}
            </span>
          </label>
        )}

        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Effective start (your local time)</span>
          <input
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3"
            name="effectiveFrom"
            onFocus={() => {
              if (!effectiveFrom) {
                setEffectiveFrom(getSuggestedEffectiveFrom());
              }
            }}
            onChange={(event) => setEffectiveFrom(event.currentTarget.value)}
            required
            step="60"
            type="datetime-local"
            value={effectiveFrom}
          />
          <span className="block text-xs font-normal text-slate-600">
            Focus this field for a suggested start time. It is converted to UTC
            when saved and must be at least 10 minutes in the future.
          </span>
        </label>

        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Effective end (your local time, optional)</span>
          <input
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3"
            name="effectiveUntil"
            step="60"
            type="datetime-local"
          />
        </label>

        <label className="space-y-2 text-sm font-medium text-slate-800">
          <span>Administrative reason code</span>
          <input
            autoComplete="off"
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3"
            defaultValue="development_test_price"
            maxLength={80}
            name="reasonCode"
            required
            type="text"
          />
        </label>

        <label className="flex items-center gap-3 self-end pb-2 text-sm font-medium text-slate-800">
          <input
            defaultChecked
            className="size-4 accent-[#18314f]"
            name="enabled"
            type="checkbox"
          />
          Enable this price version
        </label>
      </fieldset>

      <p className="text-sm text-slate-600">
        The DEFAULT region applies to other countries only when no regional
        pricing history exists. A disabled regional price does not fall back to
        DEFAULT.
      </p>

      {preview && (
        <section
          aria-labelledby="pricing-preview-heading"
          className="rounded-xl border border-[#d9c9a7] bg-[#fbf8f0] p-5"
          role="status"
        >
          <h3
            className="font-semibold text-[#18314f]"
            id="pricing-preview-heading"
          >
            Server-calculated pricing preview
          </h3>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-slate-600">Original annual price</dt>
              <dd className="mt-1 font-semibold">{preview.annualPrice}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-600">Discount</dt>
              <dd className="mt-1 font-semibold">{preview.discount}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-600">Final payable amount</dt>
              <dd className="mt-1 font-semibold">{preview.finalPrice}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-slate-600">
            Preview only. Membership quotes and checkout amounts are calculated
            by the Supabase pricing RPC.
          </p>
        </section>
      )}

      <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
        <input
          checked={confirmed}
          className="mt-1 size-4 accent-[#18314f]"
          name="confirm"
          onChange={(event) => setConfirmed(event.currentTarget.checked)}
          required
          type="checkbox"
          value="on"
        />
        <span>
          I confirm this new pricing version is correct. Existing versions will
          remain in the pricing history.
        </span>
      </label>

      {message && (
        <p
          aria-live="polite"
          className={
            messageStatus === "error"
              ? "text-sm text-red-700"
              : "text-sm text-green-800"
          }
          role={messageStatus === "error" ? "alert" : "status"}
        >
          {message}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#18314f] px-5 py-2.5 font-semibold text-[#18314f] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isPreviewing || isSaving}
          onClick={handlePreview}
          type="button"
        >
          {isPreviewing ? "Calculating preview..." : "Preview pricing"}
        </button>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#18314f] px-5 py-2.5 font-semibold text-white hover:bg-[#10253e] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!preview || !confirmed || isSaving || isPreviewing}
          type="submit"
        >
          {isSaving
            ? "Saving pricing version..."
            : hasPricingVersions
              ? "Create New Pricing Version"
              : "Create First Pricing Version"}
        </button>
      </div>
    </form>
  );
}
