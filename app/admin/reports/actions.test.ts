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
    status: "authorized",
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    supabase: createSupabase(),
  };
}

beforeEach(resetState);

test("report review requires administrator access and validates decision inputs", async () => {
  const { reviewMemberReportAction } = await actionsPromise;
  state.access = { status: "forbidden" };
  const forbidden = await reviewMemberReportAction(
    { status: "idle", message: "" },
    formData({
      reportId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      decision: "reviewed",
    }),
  );
  assert.equal(forbidden.status, "error");
  assert.deepEqual(state.rpcCalls, []);

  state.access = {
    status: "authorized",
    supabase: createSupabase(),
  };
  const invalid = await reviewMemberReportAction(
    { status: "idle", message: "" },
    formData({
      reportId: "not-a-report-id",
      decision: "reviewed",
    }),
  );
  assert.equal(invalid.status, "error");
  assert.deepEqual(state.rpcCalls, []);
});

test("administrator review calls the guarded RPC and revalidates the queue", async () => {
  const { reviewMemberReportAction } = await actionsPromise;
  const reportId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const result = await reviewMemberReportAction(
    { status: "idle", message: "" },
    formData({
      reportId,
      decision: "closed",
      internalNotes: "  Reviewed with the safety team.  ",
    }),
  );

  assert.deepEqual(result, {
    status: "success",
    message: "The report was closed.",
  });
  assert.deepEqual(state.rpcCalls, [
    {
      name: "admin_review_member_report",
      args: {
        p_report_id: reportId,
        p_decision: "closed",
        p_internal_notes: "Reviewed with the safety team.",
      },
    },
  ]);
  assert.deepEqual(state.revalidatedPaths, ["/admin/reports"]);
});
