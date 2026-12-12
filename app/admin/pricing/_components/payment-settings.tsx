"use client";

import { useActionState } from "react";
import { setPaymentSettingAction } from "../payment-settings-action";

function Setting({
  label,
  name,
  enabled,
  description,
}: {
  label: string;
  name: "payments_enabled" | "temporary_free_access_enabled";
  enabled: boolean;
  description: string;
}) {
  const [state, action, pending] = useActionState(setPaymentSettingAction, {
    status: "",
    message: "",
  });
  return (
    <form action={action} className="rounded-xl border border-[#e8e4dc] p-4">
      <h3 className="font-semibold">{label}: {enabled ? "Enabled" : "Disabled"}</h3>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
      <input name="setting" type="hidden" value={name} />
      <input name="enabled" type="hidden" value={String(!enabled)} />
      <button className="mt-3 min-h-11 rounded-lg border border-[#18314f] px-4 font-semibold disabled:opacity-50" disabled={pending} type="submit">
        {pending ? "Saving..." : enabled ? "Disable" : "Enable"} {label.toLowerCase()}
      </button>
      {state.message && <p className="mt-2 text-sm" role={state.status === "error" ? "alert" : "status"}>{state.message}</p>}
    </form>
  );
}

export default function PaymentSettings({
  paymentsEnabled,
  temporaryFreeAccessEnabled,
}: {
  paymentsEnabled: boolean;
  temporaryFreeAccessEnabled: boolean;
}) {
  return (
    <section className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-2xl font-semibold text-[#18314f]">Payment Settings</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Setting label="Payments" name="payments_enabled" enabled={paymentsEnabled} description={paymentsEnabled ? "New membership payments are available." : "New membership payments are currently disabled. Existing memberships remain unchanged."} />
        <Setting label="Temporary Free Access" name="temporary_free_access_enabled" enabled={temporaryFreeAccessEnabled} description={temporaryFreeAccessEnabled ? "Eligible approved members can temporarily use matchmaking features without payment." : "Unpaid members need a paid membership for matchmaking."} />
      </div>
    </section>
  );
}
