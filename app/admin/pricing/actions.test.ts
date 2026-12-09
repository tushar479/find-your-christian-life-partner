import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const secretMarker = "service_role_secret_marker";

const state: {
  access: Record<string, unknown>;
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }>;
  rpcResult: {
    data: unknown;
    error: { code: string; message: string } | null;
  };
  revalidatedPaths: string[];
} = {
  access: {},
  rpcCalls: [],
  rpcResult: { data: [], error: null },
  revalidatedPaths: [],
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

installModuleMock("@/lib/admin/access", {
  getAdminAccess: async () => state.access,
});
installModuleMock("next/cache", {
  revalidatePath: (path: string) => {
    state.revalidatedPaths.push(path);
  },
});

const actionsPromise = import("./actions");

function createSupabase() {
  return {
    async rpc(name: string, args: Record<string, unknown>) {
      state.rpcCalls.push({ name, args });
      return state.rpcResult;
    },
  };
}

function formData(overrides: Record<string, string> = {}) {
  const form = new FormData();
  const values = {
    regionCode: "IN",
    currency: "INR",
    annualPrice: "100.00",
    enabled: "on",
    effectiveFrom: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
    effectiveUntil: "",
    discountType: "none",
    discountValue: "",
    reasonCode: "development_test_price",
    confirm: "on",
    ...overrides,
  };
  for (const [name, value] of Object.entries(values)) {
    form.set(name, value);
  }
  return form;
}

function resetState() {
  state.access = {
    status: "authorized",
    userId,
    supabase: createSupabase(),
  };
  state.rpcCalls = [];
  state.rpcResult = {
    data: [{ pricing_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", pricing_version: 1 }],
    error: null,
  };
  state.revalidatedPaths = [];
}

beforeEach(resetState);

test("ordinary members cannot preview or create pricing versions", async () => {
  const {
    createMembershipPricingVersionAction,
    previewMembershipPricingAction,
  } = await actionsPromise;
  state.access = { status: "forbidden" };

  const preview = await previewMembershipPricingAction(formData());
  const create = await createMembershipPricingVersionAction(formData());

  assert.equal(preview.status, "error");
  assert.equal(create.status, "error");
  assert.match(create.message, /administrator access is required/i);
  assert.deepEqual(state.rpcCalls, []);
});

test("administrators create append-only versions through the C1 RPC", async () => {
  const { createMembershipPricingVersionAction } = await actionsPromise;
  const submittedForm = formData();
  const effectiveFrom = String(submittedForm.get("effectiveFrom"));
  const result = await createMembershipPricingVersionAction(submittedForm);

  assert.deepEqual(result, {
    status: "success",
    pricingVersion: 1,
    message:
      "Pricing version 1 created. Previous versions remain in history.",
  });
  assert.equal(state.rpcCalls.length, 1);
  assert.equal(
    state.rpcCalls[0].name,
    "admin_create_membership_pricing_version",
  );
  assert.deepEqual(state.rpcCalls[0].args, {
    p_region_code: "IN",
    p_currency: "INR",
    p_annual_price_minor: "10000",
    p_enabled: true,
    p_effective_from: effectiveFrom,
    p_effective_until: null,
    p_discount_type: null,
    p_discount_value: null,
    p_reason_code: "development_test_price",
  });
  assert.deepEqual(state.revalidatedPaths, ["/admin/pricing"]);
});

test("saving requires confirmation and performs no direct table writes", async () => {
  const { createMembershipPricingVersionAction } = await actionsPromise;
  const result = await createMembershipPricingVersionAction(
    formData({ confirm: "" }),
  );

  assert.equal(result.status, "error");
  assert.match(result.message, /confirm the new pricing version/i);
  assert.deepEqual(state.rpcCalls, []);
});

test("RPC failures return safe errors without exposing database details", async () => {
  const { createMembershipPricingVersionAction } = await actionsPromise;
  state.rpcResult = {
    data: null,
    error: {
      code: "P0001",
      message: `${secretMarker}: private pricing row details`,
    },
  };
  const originalConsoleError = console.error;
  const logs: string[] = [];
  console.error = (...args: unknown[]) => {
    logs.push(args.map(String).join(" "));
  };

  try {
    const result = await createMembershipPricingVersionAction(formData());
    assert.equal(result.status, "error");
    assert.equal(JSON.stringify(result).includes(secretMarker), false);
    assert.equal(logs.join(" ").includes(secretMarker), false);
  } finally {
    console.error = originalConsoleError;
  }
});
