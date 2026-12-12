import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { photoFramingReviewLabel } from "./review-state";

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

test("profile-review action requires administrator authorization", async () => {
  const { reviewProfileAction } = await actionsPromise;
  state.access = { status: "unauthenticated" };

  const anonymousResult = await reviewProfileAction(
    { status: "idle", message: "" },
    formData({
      userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      decision: "approved",
    }),
  );
  assert.equal(anonymousResult.status, "error");
  assert.match(anonymousResult.message, /sign in/i);

  state.access = { status: "forbidden" };

  const result = await reviewProfileAction(
    { status: "idle", message: "" },
    formData({
      userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      decision: "approved",
    }),
  );

  assert.equal(result.status, "error");
  assert.match(result.message, /administrator access is required/i);
  assert.deepEqual(state.rpcCalls, []);
});

test("profile correction requires a member message and sends only validated fields", async () => {
  const { reviewProfileAction } = await actionsPromise;
  const commonFields = {
    userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    decision: "changes_required",
    reasonCode: "missing_church_info",
    internalNotes: "Review church attendance details.",
  };

  const missingMessage = await reviewProfileAction(
    { status: "idle", message: "" },
    formData(commonFields),
  );
  assert.equal(missingMessage.status, "error");
  assert.deepEqual(state.rpcCalls, []);

  const result = await reviewProfileAction(
    { status: "idle", message: "" },
    formData({ ...commonFields, memberMessage: "Please add your church." }),
  );

  assert.deepEqual(result, {
    status: "success",
    message: "Profile review saved.",
  });
  assert.deepEqual(state.rpcCalls, [
    {
      name: "admin_review_profile",
      args: {
        p_user_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        p_decision: "changes_required",
        p_reason_code: "missing_church_info",
        p_member_message: "Please add your church.",
        p_internal_notes: "Review church attendance details.",
      },
    },
  ]);
  assert.deepEqual(state.revalidatedPaths, [
    "/admin/review",
    "/onboarding/review",
  ]);
});

test("photo rejection requires a member-facing reason", async () => {
  const { reviewPhotoAction } = await actionsPromise;
  const result = await reviewPhotoAction(
    { status: "idle", message: "" },
    formData({
      photoId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      decision: "rejected",
    }),
  );

  assert.equal(result.status, "error");
  assert.match(result.message, /add a clear reason/i);
  assert.deepEqual(state.rpcCalls, []);
});

test("framing labels distinguish advisory results and keep manual review visible", () => {
  assert.equal(
    photoFramingReviewLabel("likely_full_body", false),
    "Likely full-body",
  );
  assert.equal(
    photoFramingReviewLabel("likely_cropped", false),
    "Likely cropped",
  );
  assert.equal(photoFramingReviewLabel("uncertain", false), "Uncertain");
  assert.equal(
    photoFramingReviewLabel("likely_full_body", true),
    "Manual review requested",
  );
});

test("admin can approve an alternative photo through the existing RPC despite advisory framing", async () => {
  const { reviewPhotoAction } = await actionsPromise;
  const result = await reviewPhotoAction(
    { status: "idle", message: "" },
    formData({
      photoId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      decision: "approved",
      framingStatus: "likely_cropped",
      manualReviewRequested: "true",
    }),
  );

  assert.deepEqual(result, {
    status: "success",
    message: "Photo review saved.",
  });
  assert.deepEqual(state.rpcCalls, [
    {
      name: "admin_review_photo",
      args: {
        p_photo_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        p_decision: "approved",
        p_rejection_reason_to_member: null,
      },
    },
  ]);
  assert.deepEqual(state.revalidatedPaths, [
    "/admin/review",
    "/onboarding/photos",
  ]);
});

test("photo rejection preserves the administrator's member-facing reason", async () => {
  const { reviewPhotoAction } = await actionsPromise;
  const result = await reviewPhotoAction(
    { status: "idle", message: "" },
    formData({
      photoId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      decision: "rejected",
      rejectionReason: "Please upload a different, clear photograph.",
      framingStatus: "uncertain",
    }),
  );

  assert.equal(result.status, "success");
  assert.deepEqual(state.rpcCalls[0], {
    name: "admin_review_photo",
    args: {
      p_photo_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      p_decision: "rejected",
      p_rejection_reason_to_member:
        "Please upload a different, clear photograph.",
    },
  });
});

test("unauthorized administrators cannot approve photos", async () => {
  const { reviewPhotoAction } = await actionsPromise;
  state.access = { status: "forbidden" };
  const result = await reviewPhotoAction(
    { status: "idle", message: "" },
    formData({
      photoId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      decision: "approved",
    }),
  );

  assert.equal(result.status, "error");
  assert.match(result.message, /administrator access is required/i);
  assert.deepEqual(state.rpcCalls, []);
});

test("profile approval remains blocked when any active photo is unapproved", async () => {
  const { reviewProfileAction } = await actionsPromise;
  state.rpcError = {
    message: "all_active_photos_must_be_approved",
    code: "P0001",
  };
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const result = await reviewProfileAction(
      { status: "idle", message: "" },
      formData({
        userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        decision: "approved",
      }),
    );

    assert.equal(result.status, "error");
    assert.match(result.message, /every active photo/i);
    assert.equal(state.rpcCalls[0].name, "admin_review_profile");
  } finally {
    console.error = originalConsoleError;
  }
});

test("database details are not returned when a review action fails", async () => {
  const { reviewPhotoAction } = await actionsPromise;
  state.rpcError = {
    message: "private database details",
    code: "P0001",
  };
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const result = await reviewPhotoAction(
      { status: "idle", message: "" },
      formData({
        photoId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        decision: "rejected",
        rejectionReason: "This is not a suitable profile photo.",
      }),
    );
    assert.equal(result.status, "error");
    assert.equal(result.message.includes("private database details"), false);
  } finally {
    console.error = originalConsoleError;
  }
});
