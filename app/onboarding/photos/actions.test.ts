import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const memberId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const photoId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const state: {
  access: Record<string, unknown>;
  accountStatus: string;
  profileStatus: string;
  isAdmin: boolean;
  hasActiveMembership: boolean;
  photoExists: boolean;
  rpcCalls: Array<{ name: string; args?: Record<string, unknown> }>;
  revalidatedPaths: string[];
} = {
  access: {},
  accountStatus: "active",
  profileStatus: "approved",
  isAdmin: false,
  hasActiveMembership: true,
  photoExists: true,
  rpcCalls: [],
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

installModuleMock("@/lib/onboarding/auth", {
  requireOnboardingPageAccess: async () => state.access,
});
installModuleMock("next/cache", {
  revalidatePath: (path: string) => {
    state.revalidatedPaths.push(path);
  },
});

const actionsPromise = import("./actions");

function createSupabase() {
  return {
    from(table: string) {
      const filters = new Map<string, unknown>();
      const query = {
        select() {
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
          if (table === "users") {
            return filters.get("id") === memberId
              ? {
                  data: {
                    id: memberId,
                    account_status: state.accountStatus,
                  },
                  error: null,
                }
              : { data: null, error: null };
          }
          if (table === "profiles") {
            return filters.get("user_id") === memberId
              ? {
                  data: {
                    user_id: memberId,
                    profile_status: state.profileStatus,
                  },
                  error: null,
                }
              : { data: null, error: null };
          }
          if (table === "photos") {
            return state.photoExists
              ? { data: { id: photoId }, error: null }
              : { data: null, error: null };
          }
          return { data: null, error: null };
        },
      };
      return query;
    },
    async rpc(name: string, args?: Record<string, unknown>) {
      state.rpcCalls.push({ name, args });
      if (name === "is_current_user_admin") {
        return { data: state.isAdmin, error: null };
      }
      if (name === "current_user_has_active_membership") {
        return { data: state.hasActiveMembership, error: null };
      }
      return { data: null, error: null };
    },
  };
}

function resetState() {
  state.accountStatus = "active";
  state.profileStatus = "approved";
  state.isAdmin = false;
  state.hasActiveMembership = true;
  state.photoExists = true;
  state.rpcCalls = [];
  state.revalidatedPaths = [];
  state.access = {
    status: "authenticated",
    userId: memberId,
    supabase: createSupabase(),
  };
}

beforeEach(resetState);

test("active paid members can update an owned approved photo", async () => {
  const { setPrimaryPhotoAction } = await actionsPromise;
  const result = await setPrimaryPhotoAction(photoId);

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(
    state.rpcCalls.map(({ name }) => name),
    [
      "is_current_user_admin",
      "current_user_has_active_membership",
      "set_own_primary_photo",
    ],
  );
  assert.deepEqual(state.rpcCalls[2].args, { p_photo_id: photoId });
  assert.deepEqual(state.revalidatedPaths, ["/onboarding/photos"]);
});

test("suspended members and members without active paid entitlement are denied", async () => {
  const { removePhotoAction } = await actionsPromise;

  state.accountStatus = "suspended";
  assert.deepEqual(await removePhotoAction(photoId), {
    ok: false,
    code: "profile_locked",
  });
  assert.equal(
    state.rpcCalls.some(({ name }) => name === "remove_own_photo"),
    false,
  );

  resetState();
  state.hasActiveMembership = false;
  assert.deepEqual(await removePhotoAction(photoId), {
    ok: false,
    code: "profile_locked",
  });
  assert.equal(
    state.rpcCalls.some(({ name }) => name === "remove_own_photo"),
    false,
  );
});
