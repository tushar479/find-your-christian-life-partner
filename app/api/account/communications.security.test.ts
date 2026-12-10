import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const state: {
  access: Record<string, unknown>;
  calls: Array<{ name: string; args: Record<string, unknown> }>;
  data: unknown;
  error: { code: string } | null;
} = {
  access: {},
  calls: [],
  data: null,
  error: null,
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

const messagesRoutePromise = import("./messages/[conversationId]/route");
const contactsRoutePromise = import("./contact-sharing/[conversationId]/route");

function setMemberAccess() {
  state.access = {
    status: "member",
    supabase: {
      async rpc(name: string, args: Record<string, unknown>) {
        state.calls.push({ name, args });
        return { data: state.data, error: state.error };
      },
    },
  };
}

function resetState() {
  state.calls = [];
  state.data = null;
  state.error = null;
  setMemberAccess();
}

beforeEach(resetState);

test("message polling is bounded, validated, and private no-store", async () => {
  const { GET } = await messagesRoutePromise;
  state.data = [
    {
      message_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      message_number: "1",
      sender_user_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      body: "Private message",
      created_at: "2026-01-01T00:00:00.000Z",
    },
  ];
  const conversationId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const response = await GET(
    new Request(`https://example.test/api/account/messages/${conversationId}?after=0`),
    { params: Promise.resolve({ conversationId }) },
  );

  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /private, no-store/);
  assert.deepEqual(state.calls, [
    {
      name: "list_member_messages",
      args: {
        p_conversation_id: conversationId,
        p_before_message_number: null,
        p_after_message_number: "0",
        p_limit: 50,
      },
    },
  ]);
  assert.equal((await response.json()).messages[0].body, "Private message");
});

test("invalid polling cursors are rejected before calling Supabase", async () => {
  const { GET } = await messagesRoutePromise;
  const conversationId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const response = await GET(
    new Request(`https://example.test/api/account/messages/${conversationId}?after=-1`),
    { params: Promise.resolve({ conversationId }) },
  );

  assert.equal(response.status, 400);
  assert.equal(state.calls.length, 0);
});

test("contact disclosure is authenticated and returned with private no-store headers", async () => {
  const { GET } = await contactsRoutePromise;
  state.data = [{ contact_type: "email", contact_value: "private@example.test" }];
  const conversationId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const response = await GET(
    new Request(`https://example.test/api/account/contact-sharing/${conversationId}`),
    { params: Promise.resolve({ conversationId }) },
  );

  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /private, no-store/);
  assert.deepEqual(await response.json(), {
    ok: true,
    contacts: [{ type: "email", value: "private@example.test" }],
  });
});

test("contact disclosure rejects nonmembers before querying contact data", async () => {
  const { GET } = await contactsRoutePromise;
  state.access = { status: "forbidden" };
  const conversationId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const response = await GET(
    new Request(`https://example.test/api/account/contact-sharing/${conversationId}`),
    { params: Promise.resolve({ conversationId }) },
  );

  assert.equal(response.status, 403);
  assert.equal(state.calls.length, 0);
});
