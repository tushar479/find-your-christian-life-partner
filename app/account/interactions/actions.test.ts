import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const state: {
  access: Record<string, unknown>;
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }>;
  rpcError: { message: string; code: string } | null;
  revalidatedPaths: string[];
} = {
  access: {},
  rpcCalls: [],
  rpcError: null,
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

installModuleMock("@/lib/member/dashboard", {
  getMemberDashboardAccess: async () => state.access,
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
      return { data: null, error: state.rpcError };
    },
  };
}

function formData(values: Record<string, string>) {
  const body = new FormData();
  for (const [key, value] of Object.entries(values)) {
    body.set(key, value);
  }
  return body;
}

function resetState() {
  state.rpcCalls = [];
  state.rpcError = null;
  state.revalidatedPaths = [];
  state.access = {
    status: "member",
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    accountStatus: "active",
    profileStatus: "approved",
    supabase: createSupabase(),
  };
}

beforeEach(resetState);

test("interest action requires member access and a valid profile reference", async () => {
  const { sendMemberInterestAction } = await actionsPromise;
  state.access = { status: "forbidden" };
  const forbidden = await sendMemberInterestAction(
    { status: "idle", message: "" },
    formData({ profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }),
  );
  assert.equal(forbidden.status, "error");
  assert.deepEqual(state.rpcCalls, []);

  state.access = {
    status: "member",
    supabase: createSupabase(),
  };
  const invalid = await sendMemberInterestAction(
    { status: "idle", message: "" },
    formData({ profileId: "not-a-profile-id" }),
  );
  assert.equal(invalid.status, "error");
  assert.deepEqual(state.rpcCalls, []);
});

test("interest action calls the authenticated RPC with only the discovery profile ID", async () => {
  const { sendMemberInterestAction } = await actionsPromise;
  const profileId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const result = await sendMemberInterestAction(
    { status: "idle", message: "" },
    formData({ profileId }),
  );

  assert.deepEqual(result, {
    status: "success",
    message: "Your interest has been sent.",
  });
  assert.deepEqual(state.rpcCalls, [
    {
      name: "send_member_interest",
      args: { p_recipient_profile_id: profileId },
    },
  ]);
  assert.ok(state.revalidatedPaths.includes("/account/interests/sent"));
  assert.ok(state.revalidatedPaths.includes("/account/connections"));
});

test("report action validates category, trims details, and maps rate limits safely", async () => {
  const { reportMemberAction } = await actionsPromise;
  const profileId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const invalidCategory = await reportMemberAction(
    { status: "idle", message: "" },
    formData({
      profileId,
      category: "admin",
      description: "Details",
    }),
  );
  assert.equal(invalidCategory.status, "error");
  assert.deepEqual(state.rpcCalls, []);

  const result = await reportMemberAction(
    { status: "idle", message: "" },
    formData({
      profileId,
      category: "harassment",
      description: "  Please review this report.  ",
    }),
  );
  assert.equal(result.status, "success");
  assert.deepEqual(state.rpcCalls[0], {
    name: "report_member",
    args: {
      p_profile_id: profileId,
      p_category: "harassment",
      p_description: "Please review this report.",
    },
  });

  state.rpcError = {
    message: "member_report_rate_limited",
    code: "P0001",
  };
  const originalConsoleError = console.error;
  console.error = () => {};
  let limited: Awaited<ReturnType<typeof reportMemberAction>>;
  try {
    limited = await reportMemberAction(
      { status: "idle", message: "" },
      formData({
        profileId,
        category: "other",
        description: "Another report.",
      }),
    );
  } finally {
    console.error = originalConsoleError;
  }
  assert.equal(limited.status, "error");
  assert.match(limited.message, /report limit/i);
});
