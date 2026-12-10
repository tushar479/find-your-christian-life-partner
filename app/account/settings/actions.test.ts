import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const memberId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const consentDocumentId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const consentRecordId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const state: {
  access: Record<string, unknown>;
  account: Record<string, unknown>;
  authUser: Record<string, unknown>;
  identityError: { code: string } | null;
  reauthError: { code: string } | null;
  reauthCalls: Array<{ email: string; password: string }>;
  reauthSessionToken: string;
  rpcAccessTokens: string[];
  updateCalls: Array<{ password: string }>;
  rpcCalls: Array<{ name: string; args?: Record<string, unknown> }>;
  rpcResult: { data: unknown; error: { code: string } | null };
  queryResults: Record<
    string,
    { data: unknown; error: { code: string } | null }
  >;
  revalidatedPaths: string[];
} = {
  access: {},
  account: {},
  authUser: {},
  identityError: null,
  reauthError: null,
  reauthCalls: [],
  reauthSessionToken: "fresh-password-session",
  rpcAccessTokens: [],
  updateCalls: [],
  rpcCalls: [],
  rpcResult: { data: "requested", error: null },
  queryResults: {},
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
  let accessToken = "previous-session";
  return {
    auth: {
      async getUser() {
        return {
          data: { user: state.authUser },
          error: state.identityError,
        };
      },
      async signInWithPassword(credentials: {
        email: string;
        password: string;
      }) {
        state.reauthCalls.push(credentials);
        if (!state.reauthError) {
          accessToken = state.reauthSessionToken;
        }
        return {
          data: {
            user: state.reauthError ? null : state.authUser,
            session: state.reauthError
              ? null
              : { access_token: state.reauthSessionToken },
          },
          error: state.reauthError,
        };
      },
      async updateUser(attributes: { password: string }) {
        state.updateCalls.push(attributes);
        return { error: null };
      },
    },
    from(table: string) {
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        lte() {
          return query;
        },
        order() {
          return query;
        },
        limit() {
          return query;
        },
        async maybeSingle() {
          return (
            state.queryResults[table] ?? {
              data: state.account,
              error: null,
            }
          );
        },
      };
      return query;
    },
    async rpc(name: string, args?: Record<string, unknown>) {
      state.rpcCalls.push({ name, args });
      state.rpcAccessTokens.push(accessToken);
      return state.rpcResult;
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
  state.account = {
    id: memberId,
    role: "member",
    account_status: "active",
    deleted_at: null,
  };
  state.authUser = {
    id: memberId,
    email: "member@example.test",
    email_confirmed_at: "2026-01-01T00:00:00Z",
  };
  state.access = {
    status: "member",
    userId: memberId,
    supabase: createSupabase(),
  };
  state.identityError = null;
  state.reauthError = null;
  state.reauthCalls = [];
  state.reauthSessionToken = "fresh-password-session";
  state.rpcAccessTokens = [];
  state.updateCalls = [];
  state.rpcCalls = [];
  state.rpcResult = { data: "requested", error: null };
  state.queryResults = {};
  state.revalidatedPaths = [];
}

beforeEach(resetState);

test("password update reauthenticates the member before changing the password", async () => {
  const { updateMemberPasswordAction } = await actionsPromise;
  const result = await updateMemberPasswordAction(
    null,
    formData({
      currentPassword: "old-password",
      newPassword: "new-password",
      confirmPassword: "new-password",
    }),
  );

  assert.equal(result?.status, "success");
  assert.deepEqual(state.reauthCalls, [
    { email: "member@example.test", password: "old-password" },
  ]);
  assert.deepEqual(state.updateCalls, [{ password: "new-password" }]);
  assert.ok(state.revalidatedPaths.includes("/account/settings"));
});

test("password update refuses to proceed when reauthentication fails", async () => {
  const { updateMemberPasswordAction } = await actionsPromise;
  state.reauthError = { code: "invalid_credentials" };
  const result = await updateMemberPasswordAction(
    null,
    formData({
      currentPassword: "wrong-password",
      newPassword: "new-password",
      confirmPassword: "new-password",
    }),
  );

  assert.equal(result?.status, "error");
  assert.deepEqual(state.updateCalls, []);
});

test("password update rejects an invalid session without changing credentials", async () => {
  const { updateMemberPasswordAction } = await actionsPromise;
  state.identityError = { code: "session_not_found" };
  const result = await updateMemberPasswordAction(
    null,
    formData({
      currentPassword: "old-password",
      newPassword: "new-password",
      confirmPassword: "new-password",
    }),
  );

  assert.equal(result?.status, "error");
  assert.deepEqual(state.reauthCalls, []);
  assert.deepEqual(state.updateCalls, []);
});

test("member settings actions reject an administrator role", async () => {
  const { requestAccountDeletionAction } = await actionsPromise;
  state.account.role = "admin";
  const result = await requestAccountDeletionAction(
    null,
    formData({ currentPassword: "current-password", confirmation: "on" }),
  );

  assert.equal(result?.status, "error");
  assert.deepEqual(state.reauthCalls, []);
  assert.deepEqual(state.rpcCalls, []);
});

test("privacy updates reject unauthenticated and malformed requests", async () => {
  const { manageProfileVisibilityConsentAction } = await actionsPromise;
  state.access = { status: "unauthenticated" };
  const missingSession = await manageProfileVisibilityConsentAction(
    null,
    formData({
      operation: "accept",
      documentId: consentDocumentId,
      acceptance: "on",
    }),
  );
  assert.equal(missingSession?.status, "error");
  assert.deepEqual(state.rpcCalls, []);

  state.access = {
    status: "member",
    userId: memberId,
    supabase: createSupabase(),
  };
  const invalidInput = await manageProfileVisibilityConsentAction(
    null,
    formData({ operation: "accept", documentId: "not-a-uuid" }),
  );
  assert.equal(invalidInput?.status, "error");
  assert.deepEqual(state.rpcCalls, []);
});

test("visibility consent acceptance uses the current document RPC", async () => {
  const { manageProfileVisibilityConsentAction } = await actionsPromise;
  state.queryResults.consent_documents = {
    data: {
      id: consentDocumentId,
      document_url: "https://example.test/visibility-consent",
    },
    error: null,
  };
  state.rpcResult = { data: consentRecordId, error: null };
  const result = await manageProfileVisibilityConsentAction(
    null,
    formData({
      operation: "accept",
      documentId: consentDocumentId,
      acceptance: "on",
    }),
  );

  assert.equal(result?.status, "success");
  assert.deepEqual(state.rpcCalls, [
    {
      name: "accept_current_consent",
      args: { p_document_id: consentDocumentId },
    },
  ]);
  assert.ok(state.revalidatedPaths.includes("/account/discover"));
});

test("visibility consent withdrawal verifies ownership before invoking the RPC", async () => {
  const { manageProfileVisibilityConsentAction } = await actionsPromise;
  state.queryResults.consent_documents = {
    data: { id: consentDocumentId, document_url: "https://example.test/doc" },
    error: null,
  };
  state.queryResults.consent_records = {
    data: { id: consentRecordId },
    error: null,
  };
  state.rpcResult = { data: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", error: null };
  const result = await manageProfileVisibilityConsentAction(
    null,
    formData({
      operation: "withdraw",
      documentId: consentDocumentId,
      consentRecordId,
      withdrawalConfirmation: "on",
    }),
  );

  assert.equal(result?.status, "success");
  assert.deepEqual(state.rpcCalls, [
    {
      name: "withdraw_own_consent",
      args: { p_consent_record_id: consentRecordId },
    },
  ]);
});

test("visibility withdrawal refuses a consent record owned by another member", async () => {
  const { manageProfileVisibilityConsentAction } = await actionsPromise;
  state.queryResults.consent_documents = {
    data: { id: consentDocumentId, document_url: "https://example.test/doc" },
    error: null,
  };
  state.queryResults.consent_records = { data: null, error: null };
  const result = await manageProfileVisibilityConsentAction(
    null,
    formData({
      operation: "withdraw",
      documentId: consentDocumentId,
      consentRecordId,
      withdrawalConfirmation: "on",
    }),
  );

  assert.equal(result?.status, "error");
  assert.deepEqual(state.rpcCalls, []);
});

test("deletion request requires confirmation, reauthentication, and the scoped RPC", async () => {
  const { requestAccountDeletionAction } = await actionsPromise;
  const missingConfirmation = await requestAccountDeletionAction(
    null,
    formData({ currentPassword: "current-password" }),
  );
  assert.equal(missingConfirmation?.status, "error");
  assert.deepEqual(state.reauthCalls, []);
  assert.deepEqual(state.rpcCalls, []);

  const result = await requestAccountDeletionAction(
    null,
    formData({
      currentPassword: "current-password",
      confirmation: "on",
      userId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    }),
  );
  assert.equal(result?.status, "success");
  assert.deepEqual(state.rpcCalls, [
    { name: "request_own_account_deletion", args: undefined },
  ]);
  assert.deepEqual(state.rpcAccessTokens, ["fresh-password-session"]);
  assert.ok(state.revalidatedPaths.includes("/account/settings"));

  state.account.account_status = "deletion_requested";
  state.rpcResult = { data: "already_requested", error: null };
  const duplicate = await requestAccountDeletionAction(
    null,
    formData({ currentPassword: "current-password", confirmation: "on" }),
  );
  assert.equal(duplicate?.status, "success");
  assert.equal(state.rpcCalls.length, 2);
});

test("deletion request is unavailable to deleted accounts", async () => {
  const { requestAccountDeletionAction } = await actionsPromise;
  state.account.account_status = "deleted";
  const result = await requestAccountDeletionAction(
    null,
    formData({ currentPassword: "current-password", confirmation: "on" }),
  );

  assert.equal(result?.status, "error");
  assert.deepEqual(state.reauthCalls, []);
  assert.deepEqual(state.rpcCalls, []);
});

test("deletion request errors do not look like success", async () => {
  const { requestAccountDeletionAction } = await actionsPromise;
  state.rpcResult = {
    data: null,
    error: { code: "recent_authentication_required" },
  };
  const result = await requestAccountDeletionAction(
    null,
    formData({ currentPassword: "current-password", confirmation: "on" }),
  );

  assert.equal(result?.status, "error");
  assert.equal(state.revalidatedPaths.length, 0);
});
