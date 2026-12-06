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
  adminRpcCalls: string[];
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
  adminRpcCalls: [],
  authenticatedQueries: [],
  adminQueries: [],
  accountStatus: "pending",
  profileStatus: "draft",
  isCurrentUserAdmin: false,
  adminCheckError: null,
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
  state.adminRpcCalls = [];
  state.authenticatedQueries = [];
  state.adminQueries = [];
  state.accountStatus = "pending";
  state.profileStatus = "draft";
  state.isCurrentUserAdmin = false;
  state.adminCheckError = null;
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
      rpc: async (name: string) => {
        state.memberRpcCalls.push(name);
        if (name === "is_current_user_admin") {
          return state.adminCheckError
            ? rpcResult(null, state.adminCheckError)
            : rpcResult(state.isCurrentUserAdmin);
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
        return rpcResult(null, { message: "unexpected_member_rpc" });
      },
      from: (table: PhotoLookupTable) => queryFor(table, "authenticated"),
    },
  };
}

function adminRpc(name: string): RpcResult {
  state.adminRpcCalls.push(name);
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
  rpc: async (name: string) => adminRpc(name),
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

const uploadRoutePromise = import("../../app/api/photos/route");
const previewRoutePromise = import("../../app/api/photos/[photoId]/preview/route");
const cleanupRoutePromise = import("../../app/api/internal/photo-cleanup/route");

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

test("preview rejects accounts that are not pending", async () => {
  const { GET } = await previewRoutePromise;
  resetState();
  state.accountStatus = "active";

  const response = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );

  assert.equal(response.status, 403);
  assert.equal(state.adminClientCalls, 0);
});

test("preview rejects profiles that are not editable", async () => {
  const { GET } = await previewRoutePromise;
  resetState();
  state.profileStatus = "approved";

  const response = await GET(
    new Request("https://app.example.test"),
    { params: Promise.resolve({ photoId }) },
  );

  assert.equal(response.status, 403);
  assert.equal(state.adminClientCalls, 0);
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
