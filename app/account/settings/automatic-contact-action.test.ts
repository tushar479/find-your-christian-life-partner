import assert from "node:assert/strict";
import { mock, test } from "node:test";

const state: {
  access: string;
  calls: Array<{ name: string; args: Record<string, unknown> }>;
} = { access: "member", calls: [] };

Reflect.apply(Reflect.get(mock, "module"), mock, [
  "@/lib/member/dashboard",
  { exports: { getMemberDashboardAccess: async () => ({
    status: state.access,
    supabase: { rpc: async (name: string, args: Record<string, unknown>) => {
      state.calls.push({ name, args });
      return { data: true, error: null };
    } },
  }) } },
]);
Reflect.apply(Reflect.get(mock, "module"), mock, [
  "next/cache",
  { exports: { revalidatePath: () => undefined } },
]);
const action = import("./automatic-contact-action");
const previous = { status: "", message: "" };

function form(values: Record<string, string>) {
  const data = new FormData();
  data.set("contactEmail", "");
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

test("automatic contact grants require an explicit acknowledgement and member access", async () => {
  const { saveAutomaticContactAction } = await action;
  const email = { shareEmail: "on", contactEmail: "contact@example.invalid" };
  assert.equal((await saveAutomaticContactAction(previous, form(email))).status, "error");
  assert.equal((await saveAutomaticContactAction(previous, form({ ...email, acknowledged: "on" }))).status, "error");
  assert.equal((await saveAutomaticContactAction(previous, form({ sharePhone: "on" }))).status, "error");
  assert.equal(state.calls.length, 0);
  state.access = "forbidden";
  assert.equal((await saveAutomaticContactAction(previous, form({ ...email, acknowledged: "automatic-contact-v1" }))).status, "error");
  assert.equal(state.calls.length, 0);
  state.access = "member";
  assert.equal((await saveAutomaticContactAction(previous, form({ ...email, acknowledged: "automatic-contact-v1" }))).status, "success");
  assert.deepEqual(state.calls.at(-1)?.args, {
    p_share_email: true,
    p_contact_email: "contact@example.invalid",
    p_share_phone: false,
    p_acknowledged_version: "automatic-contact-v1",
  });
  assert.equal((await saveAutomaticContactAction(previous, form({ sharePhone: "on", acknowledged: "automatic-contact-v1" }))).status, "success");
  assert.deepEqual(state.calls.at(-1)?.args, {
    p_share_email: false,
    p_contact_email: null,
    p_share_phone: true,
    p_acknowledged_version: "automatic-contact-v1",
  });
  assert.equal((await saveAutomaticContactAction(previous, new FormData())).status, "success");
  assert.deepEqual(state.calls.at(-1)?.args, {
    p_share_email: false,
    p_contact_email: null,
    p_share_phone: false,
    p_acknowledged_version: null,
  });
});
