import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const state: {
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }>;
  rpcResult: {
    data: unknown;
    error: { code: string; message: string } | null;
  };
  revalidatedPaths: string[];
  fromCalls: string[];
} = {
  rpcCalls: [],
  rpcResult: { data: true, error: null },
  revalidatedPaths: [],
  fromCalls: [],
};

function installModuleMock(
  specifier: string,
  namedExports: Record<string, unknown>,
) {
  const moduleMock = Reflect.get(mock, "module");
  if (typeof moduleMock !== "function") {
    throw new Error("Node module mocking is unavailable.");
  }
  Reflect.apply(moduleMock, mock, [specifier, { exports: namedExports }]);
}

installModuleMock("@/lib/onboarding/auth", {
  getOnboardingAccess: async () => ({
    status: "authenticated",
    userId,
    supabase: {
      async rpc(name: string, args: Record<string, unknown>) {
        state.rpcCalls.push({ name, args });
        return state.rpcResult;
      },
      from(table: string) {
        state.fromCalls.push(table);
        throw new Error("Preferences must be saved through the owner RPC.");
      },
    },
  }),
});
installModuleMock("next/cache", {
  revalidatePath: (path: string) => {
    state.revalidatedPaths.push(path);
  },
});
installModuleMock("next/navigation", {
  redirect: (path: string): never => {
    throw new Error(`Unexpected redirect to ${path}`);
  },
});

const actionsPromise = import("./actions");

function preferencesForm(overrides: {
  preferred_country_codes?: string[];
} = {}) {
  const form = new FormData();
  form.set("minimum_age", "18");
  form.set("maximum_age", "100");
  form.set("preferred_country_codes", "");
  for (const country of overrides.preferred_country_codes ?? ["IN"]) {
    form.append("preferred_country_codes", country);
  }
  form.set("preferred_states_provinces", "");
  form.set("preferred_denomination_codes", "");
  form.set("baptized_partner_requirement", "");
  form.set("preferred_marital_statuses", "");
  form.set("preferred_education_levels", "");
  form.set("preferred_language_codes", "");
  form.set("relocation_expectation", "");
  form.set("faith_expectations", "Shared faith and values.");
  form.set("other_preferences", "");
  form.set("intent", "save");
  return form;
}

beforeEach(() => {
  state.rpcCalls = [];
  state.rpcResult = { data: true, error: null };
  state.revalidatedPaths = [];
  state.fromCalls = [];
});

test("partner preference updates use only the authenticated owner RPC", async () => {
  const { savePreferencesAction } = await actionsPromise;
  const result = await savePreferencesAction(
    { status: "idle" },
    preferencesForm(),
  );

  assert.equal(result.status, "success");
  assert.equal(state.rpcCalls.length, 1);
  assert.equal(
    state.rpcCalls[0].name,
    "update_own_partner_preferences",
  );
  assert.deepEqual(state.rpcCalls[0].args, {
    p_minimum_age: 18,
    p_maximum_age: 100,
    p_preferred_country_codes: ["IN"],
    p_preferred_states_provinces: [],
    p_preferred_denomination_codes: [],
    p_baptized_partner_requirement: null,
    p_preferred_marital_statuses: null,
    p_preferred_education_levels: [],
    p_preferred_language_codes: [],
    p_relocation_expectation: null,
    p_faith_expectations: "Shared faith and values.",
    p_other_preferences: null,
  });
  assert.deepEqual(state.fromCalls, []);
  assert.ok(state.revalidatedPaths.includes("/account/preferences"));
});

test("invalid country preferences are rejected before calling the database", async () => {
  const { savePreferencesAction } = await actionsPromise;
  const result = await savePreferencesAction(
    { status: "idle" },
    preferencesForm({ preferred_country_codes: ["ZZ"] }),
  );

  assert.equal(result.status, "error");
  assert.ok(result.fieldErrors?.preferred_country_codes);
  assert.deepEqual(state.rpcCalls, []);
});

test("preference RPC errors fail explicitly without direct table writes", async () => {
  const { savePreferencesAction } = await actionsPromise;
  state.rpcResult = {
    data: null,
    error: { code: "42501", message: "partner_preferences_update_forbidden" },
  };

  const result = await savePreferencesAction(
    { status: "idle" },
    preferencesForm(),
  );

  assert.equal(result.status, "error");
  assert.match(result.message, /couldn't save/i);
  assert.deepEqual(state.fromCalls, []);
});
