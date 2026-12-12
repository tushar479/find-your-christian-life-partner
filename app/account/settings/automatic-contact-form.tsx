"use client";

import { useActionState } from "react";
import { saveAutomaticContactAction } from "./automatic-contact-action";

export default function AutomaticContactForm({
  shareEmail,
  contactEmail,
  sharePhone,
}: {
  shareEmail: boolean;
  contactEmail: string | null;
  sharePhone: boolean;
}) {
  const [state, action, pending] = useActionState(saveAutomaticContactAction, {
    status: "",
    message: "",
  });
  return (
    <form action={action} className="mt-4 space-y-4 rounded-lg bg-[#f8f6f1] p-4">
      <h3 className="font-semibold">Automatic contact sharing</h3>
      <p className="text-sm leading-6 text-slate-700">
        When you and another member mutually accept an interest, your selected contact details will become visible to each other.
        No field is shared automatically unless you choose it here.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input defaultChecked={shareEmail} name="shareEmail" type="checkbox" />
        Share my designated contact email
      </label>
      <label className="block text-sm">
        Contact email (different from your sign-in email)
        <input className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2" defaultValue={contactEmail ?? ""} maxLength={320} name="contactEmail" type="email" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input defaultChecked={sharePhone} name="sharePhone" type="checkbox" />
        Share my verified phone number
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1" name="acknowledged" type="checkbox" value="automatic-contact-v1" />
        I authorize automatic sharing of the selected fields with eligible accepted connections.
      </label>
      <p className="text-sm text-slate-600">
        Clearing a field withdraws its automatic sharing. Separately granted per-connection sharing remains in effect until you withdraw it on the contact-sharing page.
      </p>
      <button className="min-h-11 rounded-lg bg-[#18314f] px-4 font-semibold text-white disabled:opacity-50" disabled={pending} type="submit">
        {pending ? "Saving..." : "Save sharing choices"}
      </button>
      {state.message && <p className="text-sm" role={state.status === "error" ? "alert" : "status"}>{state.message}</p>}
    </form>
  );
}
