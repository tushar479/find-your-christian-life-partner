import assert from "node:assert/strict";
import { mock, test } from "node:test";

const state: {
  access: string;
  calls: Array<{ name: string; args: Record<string, unknown> }>;
} = { access: "authorized", calls: [] };

Reflect.apply(Reflect.get(mock, "module"), mock, [
  "@/lib/admin/access",
  { exports: { getAdminAccess: async () => ({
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

const action = import("./payment-settings-action");
const previous = { status: "", message: "" };

function form(setting: string, enabled: string) {
  const data = new FormData();
  data.set("setting", setting);
  data.set("enabled", enabled);
  return data;
}

test("only administrators can update either independent payment setting", async () => {
  const { setPaymentSettingAction } = await action;
  state.access = "forbidden";
  assert.equal((await setPaymentSettingAction(previous, form("payments_enabled", "false"))).status, "error");
  assert.equal(state.calls.length, 0);
  state.access = "authorized";
  assert.equal((await setPaymentSettingAction(previous, form("other", "true"))).status, "error");
  assert.equal(state.calls.length, 0);
  for (const setting of ["payments_enabled", "temporary_free_access_enabled"]) {
    for (const enabled of ["true", "false"]) {
      assert.equal((await setPaymentSettingAction(previous, form(setting, enabled))).status, "success");
      assert.deepEqual(state.calls.at(-1), {
        name: "admin_set_matchmaking_setting",
        args: { p_setting: setting, p_enabled: enabled === "true" },
      });
    }
  }
});
