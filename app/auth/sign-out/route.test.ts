import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const state: {
  signOutError: { name: string } | null;
  createClientError: Error | null;
  signOutCalls: number;
} = {
  signOutError: null,
  createClientError: null,
  signOutCalls: 0,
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

installModuleMock("@/lib/supabase/server", {
  createClient: async () => {
    if (state.createClientError) {
      throw state.createClientError;
    }
    return {
      auth: {
        signOut: async () => {
          state.signOutCalls++;
          return { error: state.signOutError };
        },
      },
    };
  },
});

const routePromise = import("./route");

function resetState() {
  state.signOutError = null;
  state.createClientError = null;
  state.signOutCalls = 0;
}

beforeEach(resetState);

test("administrator sign-out clears the Supabase session and returns a full-page login redirect", async () => {
  const { POST } = await routePromise;

  const response = await POST();

  assert.equal(state.signOutCalls, 1);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/login");
});

test("failed sign-out is surfaced without pretending the session was cleared", async () => {
  const { POST } = await routePromise;
  const originalConsoleError = console.error;
  console.error = () => {};
  state.signOutError = { name: "AuthApiError" };

  try {
    const response = await POST();

    assert.equal(state.signOutCalls, 1);
    assert.equal(response.status, 303);
    assert.equal(
      response.headers.get("location"),
      "/admin?signOut=failed",
    );
  } finally {
    console.error = originalConsoleError;
  }
});

test("session verification failures are logged and do not claim sign-out success", async () => {
  const { POST } = await routePromise;
  const originalConsoleError = console.error;
  const logs: unknown[][] = [];
  console.error = (...args: unknown[]) => {
    logs.push(args);
  };
  state.createClientError = new Error("session verification failed");

  try {
    const response = await POST();

    assert.equal(state.signOutCalls, 0);
    assert.equal(response.status, 303);
    assert.equal(
      response.headers.get("location"),
      "/admin?signOut=failed",
    );
    assert.deepEqual(logs, [
      ["Administrator sign-out failed.", { errorName: "Error" }],
    ]);
  } finally {
    console.error = originalConsoleError;
  }
});
