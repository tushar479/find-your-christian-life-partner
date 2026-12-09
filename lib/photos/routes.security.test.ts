import assert from "node:assert/strict";
import { before, test, mock } from "node:test";
import {
  MAX_MULTIPART_REQUEST_BYTES,
} from "./multipart";

const memberId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const foreignMemberId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const operationId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const photoId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const processingLeaseToken = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const uploadLeaseToken = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const cleanupId = "11111111-1111-4111-8111-111111111111";
const cleanupLeaseToken = "22222222-2222-4222-8222-222222222222";
const idempotencyKey = "33333333-3333-4333-8333-333333333333";
const storagePath = `${memberId}/${photoId}.webp`;
const rawImageMarker = "UNIQUE_RAW_IMAGE_BYTES_MARKER";
const signedUrl = "https://storage.example.test/object/sign/private-token";
const cleanupSecret = "a".repeat(48);

interface RpcResult {
  data: unknown;
  error: { message: string; statusCode?: number; code?: string } | null;
}

type PhotoLookupTable = "users" | "profiles" | "photos";
type QueryClient = "authenticated" | "admin";

interface QueryState {
  access: Record<string, unknown>;
  authCalls: number;
  adminClientCalls: number;
  adminAvailable: boolean;
  memberRpcCalls: string[];
  memberRpcArguments: Array<{
    name: string;
    args: Record<string, unknown> | undefined;
  }>;
  adminRpcCalls: string[];
  adminRpcArguments: Array<{
    name: string;
    args: Record<string, unknown> | undefined;
  }>;
  revalidatedPaths: string[];
  photoActionErrors: Partial<Record<string, string>>;
  authenticatedQueries: Array<{
    table: PhotoLookupTable;
    columns: string;
    filters: Record<string, unknown>;
  }>;
  adminQueries: Array<{
    table: PhotoLookupTable;
    columns: string;
    filters: Record<string, unknown>;
  }>;
  accountStatus: string | null;
  profileStatus: string | null;
  isCurrentUserAdmin: boolean | null;
  adminCheckError: RpcResult["error"];
  hasActiveMembership: boolean;
  membershipCheckError: RpcResult["error"];
  storageBucket: string | null;
  storageUploads: Array<{ path: string; body: Buffer; options: unknown }>;
  storageRemovals: string[];
  signedExpiry: number | null;
  processingCalls: number;
  logs: string[];
  reserveStatuses: string[];
  reserveError: string | null;
  finalizeError: string | null;
  uploadError: { statusCode: number; message: string } | null;
  uploadThrows: boolean;
  signedPhoto: {
    id: string;
    user_id: string;
    storage_path: string;
    removed_at: string | null;
    review_status: "pending" | "approved" | "rejected";
  } | null;
  lookupErrors: Partial<Record<PhotoLookupTable, RpcResult["error"]>>;
  rpcSequences: Map<string, RpcResult[]>;
}

const state: QueryState = {
  access: {},
  authCalls: 0,
  adminClientCalls: 0,
  adminAvailable: true,
  memberRpcCalls: [],
  memberRpcArguments: [],
  adminRpcCalls: [],
  adminRpcArguments: [],
  revalidatedPaths: [],
  photoActionErrors: {},
  authenticatedQueries: [],
  adminQueries: [],
  accountStatus: "pending",
  profileStatus: "draft",
  isCurrentUserAdmin: false,
  adminCheckError: null,
  hasActiveMembership: false,
  membershipCheckError: null,
  storageBucket: null,
  storageUploads: [],
  storageRemovals: [],
  signedExpiry: null,
  processingCalls: 0,
  logs: [],
  reserveStatuses: [],
  reserveError: null,
  finalizeError: null,
  uploadError: null,
  uploadThrows: false,
  signedPhoto: null,
  lookupErrors: {},
  rpcSequences: new Map(),
};

function rpcResult(data: unknown, error: RpcResult["error"] = null): RpcResult {
  return { data, error };
}

function resetState() {
  state.access = authenticatedAccess();
  state.authCalls = 0;
  state.adminClientCalls = 0;
  state.adminAvailable = true;
  state.memberRpcCalls = [];
  state.memberRpcArguments = [];
  state.adminRpcCalls = [];
  state.adminRpcArguments = [];
  state.revalidatedPaths = [];
  state.photoActionErrors = {};
  state.authenticatedQueries = [];
  state.adminQueries = [];
  state.accountStatus = "pending";
  state.profileStatus = "draft";
  state.isCurrentUserAdmin = false;
  state.adminCheckError = null;
  state.hasActiveMembership = false;
  state.membershipCheckError = null;
  state.storageBucket = null;
  state.storageUploads = [];
  state.storageRemovals = [];
  state.signedExpiry = null;
  state.processingCalls = 0;
  state.logs = [];
  state.reserveStatuses = [];
  state.reserveError = null;
  state.finalizeError = null;
  state.uploadError = null;
  state.uploadThrows = false;
  state.lookupErrors = {};
  state.signedPhoto = {
    id: photoId,
    user_id: memberId,
    storage_path: storagePath,
    removed_at: null,
    review_status: "pending",
  };
  state.rpcSequences = new Map();
}

function authenticatedAccess(userId = memberId) {
  return {
    status: "authenticated",
    userId,
    supabase: {
      rpc: async (name: string, args?: Record<string, unknown>) => {
        state.memberRpcCalls.push(name);
        state.memberRpcArguments.push({ name, args });
        if (name === "is_current_user_admin") {
          return state.adminCheckError
            ? rpcResult(null, state.adminCheckError)
            : rpcResult(state.isCurrentUserAdmin);
        }
        if (name === "current_user_has_active_membership") {
          return state.membershipCheckError
            ? rpcResult(null, state.membershipCheckError)
            : rpcResult(state.hasActiveMembership);
        }
        if (name === "reserve_own_photo_upload") {
          if (state.reserveError) {
            return rpcResult(null, { message: state.reserveError });
          }
          const operationStatus = state.reserveStatuses.shift() ?? "reserved";
          return rpcResult([
            {
              operation_id: operationId,
              photo_id: photoId,
              operation_status: operationStatus,
              expires_at: "2026-12-05T22:00:00.000Z",
            },
          ]);
        }
        if (name === "finalize_own_photo_upload") {
          if (state.finalizeError) {
            return rpcResult(null, { message: state.finalizeError });
          }
          return rpcResult([
            {
              photo_id: photoId,
              display_order: 1,
              is_primary: true,
              review_status: "pending",
              operation_status: "completed",
            },
          ]);
        }
        if (name === "set_own_primary_photo" || name === "remove_own_photo") {
          const errorMessage = state.photoActionErrors[name];
          return errorMessage
            ? rpcResult(null, { message: errorMessage })
            : rpcResult(null);
        }
        return rpcResult(null, { message: "unexpected_member_rpc" });
      },
      from: (table: PhotoLookupTable) => queryFor(table, "authenticated"),
    },
  };
}

function adminRpc(
  name: string,
  args?: Record<string, unknown>,
): RpcResult {
  state.adminRpcCalls.push(name);
  state.adminRpcArguments.push({ name, args });
  const sequence = state.rpcSequences.get(name);
  if (sequence?.length) {
    return sequence.shift()!;
  }

  switch (name) {
    case "claim_photo_processing":
      return rpcResult([
        {
          processing_lease_token: processingLeaseToken,
          processing_lease_until: "2026-12-05T21:50:00.000Z",
          prior_upload_lease_token: null,
        },
      ]);
    case "begin_photo_upload":
      return rpcResult([
        {
          photo_id: photoId,
          storage_path: storagePath,
          upload_lease_until: "2026-12-05T21:55:00.000Z",
          upload_lease_token: uploadLeaseToken,
        },
      ]);
    case "confirm_photo_upload":
      return rpcResult(512_000);
    case "reconcile_photo_upload":
      return rpcResult(null, { message: "photo_storage_object_invalid" });
    case "discover_expired_photo_uploads":
      return rpcResult(0);
    case "claim_photo_cleanup":
      return rpcResult([]);
    case "complete_photo_cleanup":
    case "fail_photo_cleanup":
      return rpcResult(null);
    default:
      return rpcResult(null, { message: "unexpected_admin_rpc" });
  }
}

function queryFor(table: PhotoLookupTable, client: QueryClient) {
  const filters = new Map<string, unknown>();
  let columns = "";
  const query = {
    select(selectedColumns: string) {
      columns = selectedColumns;
      return query;
    },
    eq(column: string, value: unknown) {
      filters.set(column, value);
      return query;
    },
    is(column: string, value: unknown) {
      filters.set(column, value);
      return query;
    },
    async maybeSingle() {
      const queryCall = {
        table,
        columns,
        filters: Object.fromEntries(filters),
      };
      if (client === "authenticated") {
        state.authenticatedQueries.push(queryCall);
      } else {
        state.adminQueries.push(queryCall);
      }

      const lookupError = state.lookupErrors[table];
      if (lookupError) {
        return rpcResult(null, lookupError);
      }
      if (table === "users") {
        if (filters.get("id") !== memberId) {
          return rpcResult(null);
        }
        return rpcResult({ id: memberId, account_status: state.accountStatus });
      }
      if (table === "profiles") {
        if (filters.get("user_id") !== memberId) {
          return rpcResult(null);
        }
        return rpcResult({ user_id: memberId, profile_status: state.profileStatus });
      }
      if (table === "photos") {
        const photo = state.signedPhoto;
        if (
          !photo ||
          filters.get("id") !== photo.id ||
          filters.get("user_id") !== memberId ||
          filters.get("removed_at") !== null ||
          photo.user_id !== memberId ||
          photo.removed_at !== null
        ) {
          return rpcResult(null);
        }
        return rpcResult({
          id: photo.id,
          storage_path: photo.storage_path,
        });
      }
      return rpcResult(null);
    },
  };
  return query;
}

const adminClient = {
  rpc: async (name: string, args?: Record<string, unknown>) =>
    adminRpc(name, args),
  from: (table: PhotoLookupTable) => queryFor(table, "admin"),
  storage: {
    from(bucket: string) {
      state.storageBucket = bucket;
      return {
        async upload(path: string, body: Buffer, options: unknown) {
          state.storageUploads.push({ path, body, options });
          if (state.uploadThrows) {
            throw new Error("storage timeout");
          }
          return state.uploadError
            ? { data: null, error: state.uploadError }
            : { data: { path }, error: null };
        },
        async createSignedUrl(_path: string, expiresIn: number) {
          state.signedExpiry = expiresIn;
          return { data: { signedUrl }, error: null };
        },
        async remove(paths: string[]) {
          state.storageRemovals.push(...paths);
          return { data: paths, error: null };
        },
      };
    },
  },
};

function installModuleMock(specifier: string, namedExports: Record<string, unknown>) {
  const moduleMock = Reflect.get(mock, "module");
  if (typeof moduleMock !== "function") {
    throw new Error("Node module mocking is unavailable.");
  }
  Reflect.apply(moduleMock, mock, [specifier, { exports: namedExports }]);
}

installModuleMock("@/lib/onboarding/auth", {
  getOnboardingAccess: async () => {
    state.authCalls += 1;
    return state.access;
  },
  requireOnboardingPageAccess: async () => {
    state.authCalls += 1;
    if (state.access.status === "unauthenticated") {
      throw new Error("redirect to login");
    }
    if (state.access.status === "email-unconfirmed") {
      throw new Error("redirect to account");
    }
    return state.access;
  },
});
installModuleMock("@/lib/supabase/admin", {
  createAdminClient: () => {
    state.adminClientCalls += 1;
    return state.adminAvailable
      ? { ok: true, client: adminClient }
      : { ok: false };
  },
});
installModuleMock("@/lib/photos/processing", {
  processProfilePhoto: async () => {
    state.processingCalls += 1;
    return {
      buffer: Buffer.from("processed-webp"),
      mimeType: "image/webp",
      width: 800,
      height: 800,
      byteLength: 512_000,
    };
  },
});
installModuleMock("next/cache", {
  revalidatePath: (path: string) => {
    state.revalidatedPaths.push(path);
  },
});
installModuleMock("next/navigation", {
  useRouter: () => ({ refresh() {} }),
});
installModuleMock("next/link", {
  default: () => null,
});
installModuleMock("next/image", {
  default: () => null,
});

const uploadRoutePromise = import("../../app/api/photos/route");
const previewRoutePromise = import("../../app/api/photos/[photoId]/preview/route");
const cleanupRoutePromise = import("../../app/api/internal/photo-cleanup/route");
const photoActionsPromise = import("../../app/onboarding/photos/actions");
const photoManagementClientPromise = import(
  "../../app/onboarding/photos/_components/photo-management-client"
);

const validMultipart = (() => {
  const boundary = "route-security-test";
  const prefix = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="photo"; filename="source.jpg"',
    "Content-Type: image/jpeg",
    "",
    rawImageMarker,
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return {
    body: prefix,
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
})();

function uploadRequest(options: {
  origin?: string;
  idempotencyKey?: string;
  contentType?: string;
  contentLength?: number;
  body?: string;
} = {}) {
  const headers = new Headers();
  if (options.origin !== undefined) {
    headers.set("origin", options.origin);
  }
  if (options.idempotencyKey !== undefined) {
    headers.set("idempotency-key", options.idempotencyKey);
  }
  headers.set("content-type", options.contentType ?? validMultipart.contentType);
  if (options.contentLength !== undefined) {
    headers.set("content-length", String(options.contentLength));
  }
  return new Request("https://app.example.test/api/photos", {
    method: "POST",
    headers,
    body: options.body ?? validMultipart.body,
  });
}

async function responseJson(response: Response) {
  return (await response.json()) as Record<string, unknown>;
}

async function captureLogs<T>(run: () => Promise<T>) {
  const previous = console.error;
  const logs: string[] = [];
  console.error = (...args: Parameters<typeof console.error>) => {
    logs.push(JSON.stringify(args) ?? "");
  };
  try {
    return { result: await run(), logs };
  } finally {
    console.error = previous;
  }
}

async function withCleanupSecret<T>(
  value: string | null,
  run: () => Promise<T>,
): Promise<T> {
  const previous = process.env.PHOTO_CLEANUP_SECRET;
  if (value === null) {
    delete process.env.PHOTO_CLEANUP_SECRET;
  } else {
    process.env.PHOTO_CLEANUP_SECRET = value;
  }
  try {
    return await run();
  } finally {
    if (previous === undefined) {
      delete process.env.PHOTO_CLEANUP_SECRET;
    } else {
      process.env.PHOTO_CLEANUP_SECRET = previous;
    }
  }
}

async function withNodeEnv<T>(
  value: string,
  run: () => Promise<T>,
): Promise<T> {
  const previous = process.env.NODE_ENV;
  if (!Reflect.set(process.env, "NODE_ENV", value)) {
    throw new Error("Unable to set NODE_ENV for the cleanup test.");
  }
  try {
    return await run();
  } finally {
    if (previous === undefined) {
      Reflect.deleteProperty(process.env, "NODE_ENV");
    } else {
      Reflect.set(process.env, "NODE_ENV", previous);
    }
  }
}

before(() => {
  resetState();
});

test("upload rejects unauthenticated and unconfirmed members", async () => {
  const { POST } = await uploadRoutePromise;

  resetState();
  state.access = { status: "unauthenticated" };
  const unauthenticated = await POST(
    uploadRequest({ origin: "https://app.example.test", idempotencyKey }),
  );
  assert.equal(unauthenticated.status, 401);

  resetState();
  state.access = {
    status: "email-unconfirmed",
    userId: memberId,
  };
  const unconfirmed = await POST(
    uploadRequest({ origin: "https://app.example.test", idempotencyKey }),
  );
  assert.equal(unconfirmed.status, 403);
  assert.equal(state.adminClientCalls, 0);
});

test("upload rejects ineligible profiles through the authenticated reserve RPC", async () => {
  const { POST } = await uploadRoutePromise;
  resetState();
  state.reserveError = "profile_not_editable";

  const response = await POST(
    uploadRequest({ origin: "https://app.example.test", idempotencyKey }),
  );

  assert.equal(response.status, 403);
  assert.deepEqual(await responseJson(response), {
    ok: false,
    code: "ineligible",
  });
  assert.deepEqual(state.memberRpcCalls, ["reserve_own_photo_upload"]);
});

test("upload rejects missing and cross-origin Origin headers before auth", async () => {
  const { POST } = await uploadRoutePromise;
  resetState();

  const missing = await POST(uploadRequest({ idempotencyKey }));
  assert.equal(missing.status, 403);
  assert.equal(state.authCalls, 0);

  const crossOrigin = await POST(
    uploadRequest({
      origin: "https://attacker.example",
      idempotencyKey,
    }),
  );
  assert.equal(crossOrigin.status, 403);
  assert.equal(state.authCalls, 0);
});

test("upload rejects invalid idempotency keys before contacting RPC or Storage", async () => {
  const { POST } = await uploadRoutePromise;
  resetState();

  const response = await POST(
    uploadRequest({
      origin: "https://app.example.test",
      idempotencyKey: "not-a-uuid",
    }),
  );

  assert.equal(response.status, 400);
  assert.equal(state.adminClientCalls, 0);
  assert.deepEqual(state.memberRpcCalls, []);
});

test("upload rejects oversized and malformed multipart requests before processing", async () => {
  const { POST } = await uploadRoutePromise;
  resetState();

  const oversized = await POST(
    uploadRequest({
      origin: "https://app.example.test",
      idempotencyKey,
      contentLength: MAX_MULTIPART_REQUEST_BYTES + 1,
    }),
  );
  assert.equal(oversized.status, 413);
  assert.equal(state.adminClientCalls, 0);
  assert.equal(state.processingCalls, 0);

  const malformed = await POST(
    uploadRequest({
      origin: "https://app.example.test",
      idempotencyKey,
      contentType: "multipart/form-data; boundary=invalid",
      body: "not a multipart body",
    }),
  );
  assert.equal(malformed.status, 400);
  assert.equal(state.adminClientCalls, 0);
  assert.equal(state.processingCalls, 0);
});

test("preview rejects unauthenticated and invalid photo requests", async () => {
  const { GET } = await previewRoutePromise;

  resetState();
  state.access = { status: "unauthenticated" };
  const unauthenticated = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );
  assert.equal(unauthenticated.status, 401);
  assert.equal(state.adminClientCalls, 0);

  resetState();
  const invalidId = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId: "invalid" }) },
  );
  assert.equal(invalidId.status, 404);
  assert.equal(state.adminClientCalls, 0);
});

test("preview denies foreign and removed member photos", async () => {
  const { GET } = await previewRoutePromise;

  resetState();
  state.signedPhoto = {
    id: photoId,
    user_id: foreignMemberId,
    storage_path: `${foreignMemberId}/${photoId}.webp`,
    removed_at: null,
    review_status: "pending",
  };
  const foreign = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );
  assert.equal(foreign.status, 404);
  assert.equal(state.signedExpiry, null);
  assert.equal(state.adminClientCalls, 0);

  resetState();
  state.signedPhoto = {
    id: photoId,
    user_id: memberId,
    storage_path: storagePath,
    removed_at: "2026-12-05T21:00:00.000Z",
    review_status: "pending",
  };
  const removed = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );
  assert.equal(removed.status, 404);
  assert.equal(state.signedExpiry, null);
  assert.equal(state.adminClientCalls, 0);
});

test("preview rejects administrators before creating the admin client", async () => {
  const { GET } = await previewRoutePromise;
  resetState();
  state.isCurrentUserAdmin = true;

  const response = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );

  assert.equal(response.status, 403);
  assert.deepEqual(await responseJson(response), {
    ok: false,
    code: "ineligible",
  });
  assert.equal(state.adminClientCalls, 0);
  assert.equal(state.signedExpiry, null);
});

test("preview fails closed when the admin-check RPC fails", async () => {
  const { GET } = await previewRoutePromise;
  resetState();
  state.adminCheckError = {
    code: "42501",
    message: "private database details",
  };

  const { result: response, logs } = await captureLogs(() =>
    GET(
      new Request("https://app.example.test"),
      { params: Promise.resolve({ photoId }) },
    ),
  );

  assert.equal(response.status, 503);
  assert.deepEqual(await responseJson(response), {
    ok: false,
    code: "unavailable",
  });
  assert.equal(state.adminClientCalls, 0);
  assert.deepEqual(JSON.parse(logs[0] ?? ""), [
    "Photo preview authorization lookup failed.",
    { lookup: "admin_check", code: "42501" },
  ]);
  assert.equal(logs.join("").includes("private database details"), false);
});

test("preview rejects suspended accounts before signing", async () => {
  const { GET } = await previewRoutePromise;
  resetState();
  state.accountStatus = "suspended";

  const response = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );

  assert.equal(response.status, 403);
  assert.equal(state.adminClientCalls, 0);
});

test("preview allows eligible read-only profiles without broadening suspended accounts", async () => {
  const { GET } = await previewRoutePromise;
  for (const profileStatus of [
    "under_review",
    "approved",
    "rejected",
    "suspended",
  ]) {
    resetState();
    state.accountStatus = "active";
    state.profileStatus = profileStatus;

    const response = await GET(
      new Request("https://app.example.test"),
      { params: Promise.resolve({ photoId }) },
    );

    assert.equal(response.status, 200, profileStatus);
    assert.equal(state.signedExpiry, 60, profileStatus);
  }
});

test("preview rejects unsupported profile and inactive account states", async () => {
  const { GET } = await previewRoutePromise;
  for (const [accountStatus, profileStatus] of [
    ["active", "unknown"],
    ["deleted", "approved"],
    ["deletion_requested", "approved"],
  ]) {
    resetState();
    state.accountStatus = accountStatus;
    state.profileStatus = profileStatus;

    const response = await GET(
      new Request("https://app.example.test"),
      { params: Promise.resolve({ photoId }) },
    );

    assert.equal(response.status, 403);
    assert.equal(state.adminClientCalls, 0);
  }
});

test("preview logs only failed lookup names and sanitized error codes", async () => {
  const { GET } = await previewRoutePromise;
  const lookupFailures = [
    {
      table: "users" as const,
      lookup: "account",
      code: "42501",
      expectedCode: "42501",
    },
    {
      table: "profiles" as const,
      lookup: "profile",
      code: "PGRST116",
      expectedCode: "PGRST116",
    },
    {
      table: "photos" as const,
      lookup: "photo",
      code: "private raw error detail",
      expectedCode: "unknown",
    },
  ];

  for (const { table, lookup, code, expectedCode } of lookupFailures) {
    resetState();
    state.lookupErrors[table] = {
      code,
      message: "private database detail that must not be logged",
    };

    const { result: response, logs } = await captureLogs(() =>
      GET(
        new Request("https://app.example.test"),
        { params: Promise.resolve({ photoId }) },
      ),
    );

    assert.equal(response.status, 503);
    assert.deepEqual(await responseJson(response), {
      ok: false,
      code: "unavailable",
    });
    assert.equal(logs.length, 1);
    assert.deepEqual(JSON.parse(logs[0] ?? ""), [
      "Photo preview authorization lookup failed.",
      { lookup, code: expectedCode },
    ]);
  }
});

test("preview allows pending photos and uses a 60-second signed URL lifetime", async () => {
  const { GET } = await previewRoutePromise;
  resetState();
  assert.equal(state.signedPhoto?.review_status, "pending");

  const response = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );

  assert.equal(response.status, 200);
  assert.equal(state.signedExpiry, 60);
  assert.equal((await responseJson(response)).expiresInSeconds, 60);
  assert.equal(state.adminClientCalls, 1);
  assert.deepEqual(state.adminQueries, []);
});

test("preview uses authenticated scoped reads and admin client only for signing", async () => {
  const { GET } = await previewRoutePromise;
  resetState();

  const response = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );

  assert.equal(response.status, 200);
  assert.equal(state.authCalls, 1);
  assert.deepEqual(
    state.authenticatedQueries.map(({ table, columns }) => [table, columns]),
    [
      ["users", "id, account_status"],
      ["profiles", "user_id, profile_status"],
      ["photos", "id, storage_path"],
    ],
  );
  assert.deepEqual(state.authenticatedQueries[0]?.filters, { id: memberId });
  assert.deepEqual(state.authenticatedQueries[1]?.filters, {
    user_id: memberId,
  });
  assert.deepEqual(state.authenticatedQueries[2]?.filters, {
    id: photoId,
    user_id: memberId,
    removed_at: null,
  });
  assert.deepEqual(state.memberRpcCalls, ["is_current_user_admin"]);
  assert.deepEqual(state.adminQueries, []);
  assert.equal(state.adminClientCalls, 1);
  assert.equal(state.storageBucket, "profile-photos");
  assert.equal(state.signedExpiry, 60);
});

test("preview responses are not cacheable and do not expose Storage paths", async () => {
  const { GET } = await previewRoutePromise;
  resetState();

  const response = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );
  const body = await response.text();

  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(body.includes(storagePath), false);
  assert.equal(body.includes(processingLeaseToken), false);
  assert.equal(body.includes(uploadLeaseToken), false);
});

test("photo management capability states cover empty, one, five, and locked profiles", async () => {
  const { photoCollectionState, photoManagementCapabilities } =
    await photoManagementClientPromise;

  assert.equal(photoCollectionState(0), "empty");
  assert.equal(photoCollectionState(1), "active");
  assert.deepEqual(photoManagementCapabilities(true, 0), {
    canAddPhoto: true,
    photoLimitReached: false,
  });
  assert.deepEqual(photoManagementCapabilities(true, 1), {
    canAddPhoto: true,
    photoLimitReached: false,
  });
  assert.deepEqual(photoManagementCapabilities(true, 5), {
    canAddPhoto: false,
    photoLimitReached: true,
  });
  assert.deepEqual(photoManagementCapabilities(false, 1), {
    canAddPhoto: false,
    photoLimitReached: false,
  });
});

test("photo management maps file, upload, and review outcomes to safe messages", async () => {
  const {
    getUploadFeedback,
    memberRejectionReason,
    reviewStatusLabel,
    validatePhotoFile,
  } = await photoManagementClientPromise;

  assert.match(validatePhotoFile(null) ?? "", /Choose a photo/);
  assert.match(
    validatePhotoFile({ type: "image/gif", size: 10 }) ?? "",
    /JPEG, PNG, or WebP/,
  );
  assert.match(
    validatePhotoFile({ type: "image/jpeg", size: 10_000_001 }) ?? "",
    /10 MB/,
  );
  assert.equal(validatePhotoFile({ type: "image/webp", size: 500 }), null);

  assert.equal(getUploadFeedback(201, "uploaded").kind, "success");
  assert.equal(getUploadFeedback(202, "processing").kind, "pending");
  assert.equal(getUploadFeedback(503, "unavailable").kind, "pending");
  assert.match(
    getUploadFeedback(409, "photo_limit_reached").message,
    /maximum of five active photos/,
  );
  assert.match(
    getUploadFeedback(422, "invalid_image").message,
    /different photo/,
  );

  assert.equal(reviewStatusLabel("pending"), "Pending review");
  assert.equal(reviewStatusLabel("approved"), "Approved");
  assert.equal(reviewStatusLabel("rejected"), "Changes requested");
  assert.equal(
    memberRejectionReason("rejected", "Please choose a clearer photo."),
    "Please choose a clearer photo.",
  );
  assert.equal(memberRejectionReason("approved", "private review note"), null);
  assert.equal(memberRejectionReason("rejected", "   "), null);
});

test("photo removal requires confirmation before invoking its server action", async () => {
  const { confirmPhotoRemoval } = await photoManagementClientPromise;
  let actionCalls = 0;
  const remove = async () => {
    actionCalls += 1;
    return { ok: true as const };
  };

  const cancelled = await confirmPhotoRemoval(
    photoId,
    () => false,
    remove,
  );
  assert.deepEqual(cancelled, { cancelled: true });
  assert.equal(actionCalls, 0);

  const confirmed = await confirmPhotoRemoval(
    photoId,
    (message) => message.includes("cannot be undone"),
    remove,
  );
  assert.deepEqual(confirmed, { ok: true });
  assert.equal(actionCalls, 1);
});

test("photo actions require authenticated, confirmed, editable owner access", async () => {
  const { setPrimaryPhotoAction, removePhotoAction } =
    await photoActionsPromise;

  resetState();
  state.access = { status: "unauthenticated" };
  await assert.rejects(() => setPrimaryPhotoAction(photoId));
  assert.equal(state.memberRpcCalls.length, 0);

  resetState();
  state.access = { status: "email-unconfirmed", userId: memberId };
  await assert.rejects(() => removePhotoAction(photoId));
  assert.equal(state.memberRpcCalls.length, 0);

  resetState();
  state.accountStatus = "active";
  const locked = await setPrimaryPhotoAction(photoId);
  assert.deepEqual(locked, { ok: false, code: "profile_locked" });
  assert.equal(state.memberRpcCalls.includes("set_own_primary_photo"), false);

  resetState();
  state.profileStatus = "approved";
  const readOnlyProfile = await setPrimaryPhotoAction(photoId);
  assert.deepEqual(readOnlyProfile, { ok: false, code: "profile_locked" });
  assert.equal(state.memberRpcCalls.includes("set_own_primary_photo"), false);

  resetState();
  state.isCurrentUserAdmin = true;
  const admin = await removePhotoAction(photoId);
  assert.deepEqual(admin, { ok: false, code: "ineligible" });
  assert.equal(state.memberRpcCalls.includes("remove_own_photo"), false);

  resetState();
  state.adminCheckError = {
    code: "42501",
    message: "private database details",
  };
  const unavailable = await setPrimaryPhotoAction(photoId);
  assert.deepEqual(unavailable, { ok: false, code: "unavailable" });
  assert.equal(state.memberRpcCalls.includes("set_own_primary_photo"), false);
});

test("photo actions scope reads to the authenticated owner and call only trusted RPCs", async () => {
  const { setPrimaryPhotoAction, removePhotoAction } =
    await photoActionsPromise;

  resetState();
  assert.deepEqual(await setPrimaryPhotoAction(photoId), { ok: true });
  assert.deepEqual(
    state.authenticatedQueries.map(({ table, columns, filters }) => ({
      table,
      columns,
      filters,
    })),
    [
      { table: "users", columns: "id, account_status", filters: { id: memberId } },
      {
        table: "profiles",
        columns: "user_id, profile_status",
        filters: { user_id: memberId },
      },
      {
        table: "photos",
        columns: "id",
        filters: { id: photoId, user_id: memberId, removed_at: null },
      },
    ],
  );
  assert.deepEqual(state.memberRpcArguments.at(-1), {
    name: "set_own_primary_photo",
    args: { p_photo_id: photoId },
  });
  assert.deepEqual(state.revalidatedPaths, ["/onboarding/photos"]);

  resetState();
  assert.deepEqual(await removePhotoAction(photoId), { ok: true });
  assert.deepEqual(state.memberRpcArguments.at(-1), {
    name: "remove_own_photo",
    args: { p_photo_id: photoId },
  });
  assert.deepEqual(state.revalidatedPaths, ["/onboarding/photos"]);
});

test("photo actions allow pending corrections and approved paid-member photo changes", async () => {
  const { setPrimaryPhotoAction, removePhotoAction } =
    await photoActionsPromise;

  resetState();
  state.profileStatus = "changes_required";
  assert.deepEqual(await removePhotoAction(photoId), { ok: true });
  assert.equal(state.memberRpcCalls.includes("remove_own_photo"), true);

  resetState();
  state.accountStatus = "active";
  state.profileStatus = "approved";
  state.hasActiveMembership = true;
  if (state.signedPhoto) {
    state.signedPhoto.review_status = "approved";
  }
  assert.deepEqual(await setPrimaryPhotoAction(photoId), { ok: true });
  assert.equal(state.memberRpcCalls.includes("set_own_primary_photo"), true);
});

test("photo actions deny ineligible members and fail closed on entitlement lookup errors", async () => {
  const { removePhotoAction } = await photoActionsPromise;

  const ineligibleCases = [
    { accountStatus: "active", profileStatus: "approved", hasActiveMembership: false },
    { accountStatus: "suspended", profileStatus: "approved", hasActiveMembership: true },
    { accountStatus: "active", profileStatus: "under_review", hasActiveMembership: true },
  ];

  for (const testCase of ineligibleCases) {
    resetState();
    state.accountStatus = testCase.accountStatus;
    state.profileStatus = testCase.profileStatus;
    state.hasActiveMembership = testCase.hasActiveMembership;

    assert.deepEqual(await removePhotoAction(photoId), {
      ok: false,
      code: "profile_locked",
    });
    assert.equal(state.memberRpcCalls.includes("remove_own_photo"), false);
  }

  resetState();
  state.accountStatus = "active";
  state.profileStatus = "approved";
  state.membershipCheckError = {
    code: "42501",
    message: "private membership details",
  };
  const { result, logs } = await captureLogs(() => removePhotoAction(photoId));
  assert.deepEqual(result, { ok: false, code: "unavailable" });
  assert.equal(state.memberRpcCalls.includes("remove_own_photo"), false);
  assert.equal(logs.join("").includes("private membership details"), false);
});

test("photo actions deny foreign or removed photos and suppress RPC error details", async () => {
  const { removePhotoAction } = await photoActionsPromise;

  resetState();
  state.signedPhoto = {
    id: photoId,
    user_id: foreignMemberId,
    storage_path: `${foreignMemberId}/${photoId}.webp`,
    removed_at: null,
    review_status: "pending",
  };
  assert.deepEqual(await removePhotoAction(photoId), {
    ok: false,
    code: "photo_not_found",
  });
  assert.equal(state.memberRpcCalls.includes("remove_own_photo"), false);

  resetState();
  state.signedPhoto = {
    id: photoId,
    user_id: memberId,
    storage_path: storagePath,
    removed_at: "2026-12-05T21:00:00.000Z",
    review_status: "pending",
  };
  assert.deepEqual(await removePhotoAction(photoId), {
    ok: false,
    code: "photo_not_found",
  });
  assert.equal(state.memberRpcCalls.includes("remove_own_photo"), false);

  resetState();
  state.photoActionErrors.remove_own_photo = "private database detail";
  const { result, logs } = await captureLogs(() => removePhotoAction(photoId));
  assert.deepEqual(result, { ok: false, code: "failed" });
  assert.equal(logs.join("").includes("private database detail"), false);
});

test("Storage timeout stays pending and a retry does not start another upload", async () => {
  const { POST } = await uploadRoutePromise;
  resetState();
  state.uploadError = { statusCode: 504, message: "timed out" };
  state.reserveStatuses = ["reserved", "uploading"];
  state.rpcSequences.set("reconcile_photo_upload", [
    rpcResult(null, { message: "photo_upload_reconciliation_grace_active" }),
  ]);

  const first = await POST(
    uploadRequest({ origin: "https://app.example.test", idempotencyKey }),
  );
  assert.equal(first.status, 202);
  assert.equal(state.storageUploads.length, 1);

  const retry = await POST(
    uploadRequest({ origin: "https://app.example.test", idempotencyKey }),
  );
  assert.equal(retry.status, 202);
  assert.equal(state.storageUploads.length, 1);
  assert.equal(state.processingCalls, 1);
});

test("database finalization failures never produce a success response", async () => {
  const { POST } = await uploadRoutePromise;
  resetState();
  state.finalizeError = "temporary_database_failure";

  const response = await POST(
    uploadRequest({ origin: "https://app.example.test", idempotencyKey }),
  );
  const payload = await responseJson(response);

  assert.equal(response.status, 503);
  assert.equal(payload.ok, false);
  assert.equal(state.storageUploads.length, 1);
  assert.equal(state.adminRpcCalls.includes("confirm_photo_upload"), true);
});

test("upload responses and logs exclude credentials, paths, lease tokens, and raw bytes", async () => {
  const { POST } = await uploadRoutePromise;
  resetState();
  state.uploadError = { statusCode: 504, message: "timed out" };

  const { result: response, logs } = await captureLogs(() =>
    POST(uploadRequest({ origin: "https://app.example.test", idempotencyKey })),
  );
  const responseBody = await response.text();
  const logText = logs.join("\n");
  const sensitiveValues = [
    storagePath,
    processingLeaseToken,
    uploadLeaseToken,
    rawImageMarker,
    "service-role-secret-sentinel",
  ];

  for (const value of sensitiveValues) {
    assert.equal(responseBody.includes(value), false);
    assert.equal(logText.includes(value), false);
  }
});

test("cleanup rejects missing and invalid secrets before RPC or Storage access", async () => {
  const { POST } = await cleanupRoutePromise;

  resetState();
  const missing = await withCleanupSecret(null, () =>
    POST(new Request("https://app.example.test/api/internal/photo-cleanup", {
      method: "POST",
    })),
  );
  assert.equal(missing.status, 503);
  assert.equal(state.adminClientCalls, 0);

  resetState();
  const invalid = await withCleanupSecret(cleanupSecret, () =>
    POST(
      new Request("https://app.example.test/api/internal/photo-cleanup", {
        method: "POST",
        headers: { authorization: "Bearer wrong-secret" },
      }),
    ),
  );
  assert.equal(invalid.status, 401);
  assert.equal(state.adminClientCalls, 0);
});

test("DEV cleanup invocation limits expiry discovery and claims to one job", async () => {
  const { POST } = await cleanupRoutePromise;
  resetState();
  const response = await withCleanupSecret(cleanupSecret, () =>
    withNodeEnv("development", () =>
      POST(
        new Request("https://app.example.test/api/internal/photo-cleanup", {
          method: "POST",
          headers: { authorization: `Bearer ${cleanupSecret}` },
        }),
      ),
    ),
  );

  assert.equal(response.status, 200);
  assert.deepEqual(
    state.adminRpcArguments.filter(({ name }) =>
      ["discover_expired_photo_uploads", "claim_photo_cleanup"].includes(name),
    ),
    [
      {
        name: "discover_expired_photo_uploads",
        args: { p_limit: 1 },
      },
      {
        name: "claim_photo_cleanup",
        args: { p_limit: 1 },
      },
    ],
  );
  assert.equal(state.storageRemovals.length, 0);
});

test("cleanup rejects arbitrary paths and does not delete without a trusted claim", async () => {
  const { POST } = await cleanupRoutePromise;
  resetState();
  state.rpcSequences.set("claim_photo_cleanup", [
    rpcResult([
      {
        cleanup_id: cleanupId,
        bucket_id: "profile-photos",
        storage_path: "../../arbitrary.webp",
        lease_token: cleanupLeaseToken,
      },
    ]),
  ]);

  const arbitrary = await withCleanupSecret(cleanupSecret, () =>
    POST(
      new Request("https://app.example.test/api/internal/photo-cleanup", {
        method: "POST",
        headers: { authorization: `Bearer ${cleanupSecret}` },
      }),
    ),
  );
  assert.equal(arbitrary.status, 503);
  assert.equal(state.storageRemovals.length, 0);

  resetState();
  state.rpcSequences.set("claim_photo_cleanup", [
    rpcResult(null, { message: "trusted_photo_cleanup_required" }),
  ]);
  const noClaim = await withCleanupSecret(cleanupSecret, () =>
    POST(
      new Request("https://app.example.test/api/internal/photo-cleanup", {
        method: "POST",
        headers: { authorization: `Bearer ${cleanupSecret}` },
      }),
    ),
  );
  assert.equal(noClaim.status, 503);
  assert.equal(state.storageRemovals.length, 0);
});
