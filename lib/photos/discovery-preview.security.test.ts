import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const requesterId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const targetUserId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const profileId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const photoId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const storagePath = `${targetUserId}/${photoId}.webp`;
const signedUrl = "https://storage.example.test/signed?token=opaque";

const state: {
  access: Record<string, unknown>;
  adminAvailable: boolean;
  adminCalls: number;
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }>;
  rpcError: { code: string } | null;
  resolvedPath: string | null;
  signedPaths: string[];
} = {
  access: {},
  adminAvailable: true,
  adminCalls: 0,
  rpcCalls: [],
  rpcError: null,
  resolvedPath: storagePath,
  signedPaths: [],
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
  getOnboardingAccess: async () => state.access,
});
installModuleMock("@/lib/supabase/admin", {
  createAdminClient: () => {
    state.adminCalls += 1;
    if (!state.adminAvailable) {
      return { ok: false };
    }
    return {
      ok: true,
      client: {
        async rpc(name: string, args: Record<string, unknown>) {
          state.rpcCalls.push({ name, args });
          return {
            data: state.resolvedPath,
            error: state.rpcError,
          };
        },
        storage: {},
      },
    };
  },
});
installModuleMock("@/lib/photos/storage", {
  SIGNED_PREVIEW_TTL_SECONDS: 60,
  createPhotoStorage: () => ({
    async createSignedPreview(path: string) {
      state.signedPaths.push(path);
      return { ok: true, signedUrl };
    },
  }),
});

const routePromise = import(
  "../../app/api/discovery/profiles/[profileId]/photos/[photoId]/route"
);

function resetState() {
  state.access = {
    status: "authenticated",
    userId: requesterId,
    supabase: {},
  };
  state.adminAvailable = true;
  state.adminCalls = 0;
  state.rpcCalls = [];
  state.rpcError = null;
  state.resolvedPath = storagePath;
  state.signedPaths = [];
}

function request() {
  return new Request("https://example.test/api/discovery/photo");
}

function context(
  requestedProfileId = profileId,
  requestedPhotoId = photoId,
) {
  return {
    params: Promise.resolve({
      profileId: requestedProfileId,
      photoId: requestedPhotoId,
    }),
  };
}

beforeEach(resetState);

test("unauthenticated requests are denied before service-role access", async () => {
  state.access = { status: "unauthenticated" };
  const { GET } = await routePromise;

  const response = await GET(request(), context());

  assert.equal(response.status, 401);
  assert.equal(state.adminCalls, 0);
});

test("unconfirmed email requests are denied before service-role access", async () => {
  state.access = { status: "email-unconfirmed" };
  const { GET } = await routePromise;

  const response = await GET(request(), context());

  assert.equal(response.status, 403);
  assert.equal(state.adminCalls, 0);
});

test("valid requests resolve and sign only an authorized private path", async () => {
  const { GET } = await routePromise;

  const response = await GET(request(), context());
  const responseText = await response.text();
  const body = JSON.parse(responseText);

  assert.equal(response.status, 200);
  assert.deepEqual(body, {
    ok: true,
    url: signedUrl,
    expiresInSeconds: 60,
  });
  assert.deepEqual(state.rpcCalls, [
    {
      name: "resolve_discoverable_photo_storage_path",
      args: {
        p_requester_user_id: requesterId,
        p_profile_id: profileId,
        p_photo_id: photoId,
      },
    },
  ]);
  assert.deepEqual(state.signedPaths, [storagePath]);
  assert.equal(responseText.includes(storagePath), false);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

test("inaccessible photos are not signed", async () => {
  state.resolvedPath = null;
  const { GET } = await routePromise;

  const response = await GET(request(), context());

  assert.equal(response.status, 404);
  assert.deepEqual(state.signedPaths, []);
});

test("invalid identifiers and RPC failures fail closed", async () => {
  const { GET } = await routePromise;

  const invalidResponse = await GET(request(), context("not-a-uuid", photoId));
  assert.equal(invalidResponse.status, 404);
  assert.equal(state.adminCalls, 0);

  state.rpcError = { code: "42501" };
  const failedResponse = await GET(request(), context());
  assert.equal(failedResponse.status, 503);
  assert.deepEqual(state.signedPaths, []);
});
