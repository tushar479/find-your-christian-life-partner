import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const state: {
  access: Record<string, unknown>;
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }>;
  rpcData: unknown;
  rpcError: { message: string; code: string } | null;
  revalidatedPaths: string[];
} = {
  access: {},
  rpcCalls: [],
  rpcData: null,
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
      return { data: state.rpcData, error: state.rpcError };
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
  state.rpcData = null;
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

test("message action requires member access and validated identifiers", async () => {
  const { sendMemberMessageAction } = await actionsPromise;
  const args = {
    conversationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    requestId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    body: "Hello",
  };

  state.access = { status: "forbidden" };
  const forbidden = await sendMemberMessageAction(
    { status: "idle", message: "" },
    formData(args),
  );
  assert.equal(forbidden.status, "error");
  assert.deepEqual(state.rpcCalls, []);

  state.access = {
    status: "member",
    supabase: createSupabase(),
  };
  const invalid = await sendMemberMessageAction(
    { status: "idle", message: "" },
    formData({ ...args, conversationId: "not-a-uuid" }),
  );
  assert.equal(invalid.status, "error");
  assert.deepEqual(state.rpcCalls, []);
});

test("message action calls the authorized RPC with a stable retry ID", async () => {
  const { sendMemberMessageAction } = await actionsPromise;
  const args = {
    conversationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    requestId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    body: "  Hello  ",
  };
  const result = await sendMemberMessageAction(
    { status: "idle", message: "" },
    formData(args),
  );

  assert.equal(result.status, "success");
  assert.deepEqual(state.rpcCalls, [
    {
      name: "send_member_message",
      args: {
        p_conversation_id: args.conversationId,
        p_body: "Hello",
        p_client_request_id: args.requestId,
      },
    },
  ]);
  assert.ok(state.revalidatedPaths.includes("/account/notifications"));
});

test("notification action treats an unowned or missing notification as unavailable", async () => {
  const { markMemberNotificationReadAction } = await actionsPromise;
  state.rpcData = false;
  const result = await markMemberNotificationReadAction(
    { status: "idle", message: "" },
    formData({ notificationId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" }),
  );

  assert.equal(result.status, "error");
  assert.match(result.message, /unavailable/i);
  assert.equal(state.revalidatedPaths.length, 0);

  state.rpcData = true;
  const marked = await markMemberNotificationReadAction(
    { status: "idle", message: "" },
    formData({ notificationId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" }),
  );
  assert.equal(marked.status, "success");
  assert.ok(state.revalidatedPaths.includes("/account/notifications"));
});
