import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const state: {
  onboardingAccess: Record<string, unknown>;
  result: { data: unknown; error: { code: string } | null };
  rpcCalls: string[];
} = {
  onboardingAccess: {},
  result: { data: true, error: null },
  rpcCalls: [],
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
  getOnboardingAccess: async () => state.onboardingAccess,
});

const accessPromise = import("./access");

function createSupabase() {
  return {
    async rpc(name: string) {
      state.rpcCalls.push(name);
      return state.result;
    },
  };
}

function resetState() {
  state.result = { data: true, error: null };
  state.rpcCalls = [];
  state.onboardingAccess = {
    status: "authenticated",
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    supabase: createSupabase(),
  };
}

beforeEach(resetState);

test("admin access checks the current user's database role", async () => {
  const { getAdminAccess } = await accessPromise;
  const result = await getAdminAccess();

  assert.equal(result.status, "authorized");
  assert.deepEqual(state.rpcCalls, ["is_current_user_admin"]);
});

test("ordinary authenticated members are forbidden", async () => {
  const { getAdminAccess } = await accessPromise;
  state.result = { data: false, error: null };

  const result = await getAdminAccess();
  assert.deepEqual(result, { status: "forbidden" });
});

test("signed-out sessions are denied before the administrator role check", async () => {
  const { getAdminAccess } = await accessPromise;
  state.onboardingAccess = { status: "unauthenticated" };

  assert.deepEqual(await getAdminAccess(), {
    status: "unauthenticated",
  });
  assert.deepEqual(state.rpcCalls, []);
});

test("session verification failures remain unavailable and fail closed", async () => {
  const { getAdminAccess } = await accessPromise;
  state.onboardingAccess = { status: "unavailable" };

  assert.deepEqual(await getAdminAccess(), { status: "unavailable" });
  assert.deepEqual(state.rpcCalls, []);
});

test("failed or malformed administrator checks fail closed", async () => {
  const { getAdminAccess } = await accessPromise;
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    state.result = { data: null, error: { code: "PGRST000" } };
    assert.deepEqual(await getAdminAccess(), { status: "unavailable" });
    state.result = { data: "true", error: null };
    assert.deepEqual(await getAdminAccess(), { status: "unavailable" });
  } finally {
    console.error = originalConsoleError;
  }
});
