import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const state: {
  user: Record<string, unknown> | null;
  adminResult: unknown;
  accountResult: { id: string; account_status: string } | null;
  profileResult: { user_id: string; profile_status: string } | null;
  queriedTables: string[];
  rpcCalls: string[];
} = {
  user: null,
  adminResult: false,
  accountResult: null,
  profileResult: null,
  queriedTables: [],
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

function queryResult<T>(result: T) {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => ({ data: result, error: null }),
  };
  return query;
}

installModuleMock("@/lib/supabase/server", {
  createClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: state.user },
        error: null,
      }),
    },
    from: (table: string) => {
      state.queriedTables.push(table);
      return queryResult(
        table === "users" ? state.accountResult : state.profileResult,
      );
    },
    rpc: async (name: string) => {
      state.rpcCalls.push(name);
      return { data: state.adminResult, error: null };
    },
  }),
});

const dashboardPromise = import("./dashboard");

function resetState() {
  state.user = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    email: "person@example.test",
    email_confirmed_at: "2026-12-01T00:00:00Z",
  };
  state.adminResult = false;
  state.accountResult = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    account_status: "active",
  };
  state.profileResult = {
    user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    profile_status: "approved",
  };
  state.queriedTables = [];
  state.rpcCalls = [];
}

beforeEach(resetState);

test("administrator role is distinguished from a forbidden member dashboard", async () => {
  const { getMemberDashboardAccess } = await dashboardPromise;
  state.adminResult = true;

  const access = await getMemberDashboardAccess();

  assert.deepEqual(access, {
    status: "forbidden",
    reason: "administrator",
  });
  assert.deepEqual(state.rpcCalls, ["is_current_user_admin"]);
});

test("ordinary members remain eligible for the member dashboard", async () => {
  const { getMemberDashboardAccess } = await dashboardPromise;

  const access = await getMemberDashboardAccess();

  assert.equal(access.status, "member");
  assert.deepEqual(state.rpcCalls, ["is_current_user_admin"]);
});

test("unconfirmed users are still stopped before role and member lookups", async () => {
  const { getMemberDashboardAccess } = await dashboardPromise;
  state.user = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    email: "person@example.test",
    email_confirmed_at: null,
  };

  const access = await getMemberDashboardAccess();

  assert.deepEqual(access, {
    status: "email-unconfirmed",
    email: "person@example.test",
  });
  assert.deepEqual(state.queriedTables, []);
  assert.deepEqual(state.rpcCalls, []);
});
