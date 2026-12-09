import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import {
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

class RedirectSignal extends Error {
  constructor(readonly destination: string) {
    super(`Redirected to ${destination}`);
  }
}

class NotFoundSignal extends Error {}

const state: {
  claims: Record<string, unknown> | null;
  adminAccess: Record<string, unknown>;
  memberAccess: Record<string, unknown>;
  signInError: { message: string } | null;
  signOutError: { message: string } | null;
  signOutCalls: number;
  adminLookupCalls: number;
  dashboardState: string;
} = {
  claims: { sub: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
  adminAccess: {},
  memberAccess: {},
  signInError: null,
  signOutError: null,
  signOutCalls: 0,
  adminLookupCalls: 0,
  dashboardState: "active",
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

installModuleMock("next/navigation", {
  redirect: (destination: string): never => {
    throw new RedirectSignal(destination);
  },
  notFound: (): never => {
    throw new NotFoundSignal();
  },
});
installModuleMock("next/server", {
  connection: async () => {},
});
installModuleMock("next/link", {
  default: () => null,
});
installModuleMock("@/lib/supabase/server", {
  createClient: async () => ({
    auth: {
      getClaims: async () => ({
        data: { claims: state.claims },
        error: null,
      }),
      signInWithPassword: async () => ({ error: state.signInError }),
      signOut: async () => {
        state.signOutCalls++;
        return { error: state.signOutError };
      },
    },
  }),
});
installModuleMock("@/lib/admin/access", {
  getAdminAccess: async () => {
    state.adminLookupCalls++;
    return state.adminAccess;
  },
});
installModuleMock("@/lib/member/dashboard", {
  getMemberDashboardAccess: async () => state.memberAccess,
  getDashboardState: () => state.dashboardState,
  loadOwnMembershipSummary: async () => ({
    ok: true,
    value: {
      status: "active",
      startsAt: null,
      expiresAt: null,
      daysRemaining: null,
      termMonths: 12,
      renewalStatus: "manual",
    },
  }),
});
installModuleMock("@/lib/onboarding/data", {
  getResumeDestination: async () => ({
    ok: true,
    values: "/onboarding/basic",
  }),
});
function MockLogoutButton() {
  return null;
}
installModuleMock("@/app/account/logout-button", {
  default: MockLogoutButton,
});
installModuleMock("@/app/account/_components/member-shell", {
  default: () => null,
});
function MockOnboardingDataMessage() {
  return null;
}
installModuleMock("@/app/onboarding/_components/data-message", {
  default: MockOnboardingDataMessage,
});

const actionsPromise = import("./actions");
const loginPagePromise = import("../login/page");
const accountPagePromise = import("../account/page");
const adminPagePromise = import("../admin/page");
const adminHeaderPromise = import("../admin/_components/admin-header");
const adminLogoutButtonPromise = import("../admin/_components/admin-logout-button");

function resetState() {
  state.claims = { sub: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
  state.adminAccess = { status: "forbidden" };
  state.memberAccess = {
    status: "member",
    email: "member@example.test",
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    accountStatus: "active",
    profileStatus: "approved",
    supabase: {},
  };
  state.signInError = null;
  state.signOutError = null;
  state.signOutCalls = 0;
  state.adminLookupCalls = 0;
  state.dashboardState = "active";
}

beforeEach(resetState);

function createFormData() {
  const formData = new FormData();
  formData.set("email", "person@example.test");
  formData.set("password", "correct-horse-battery");
  return formData;
}

async function renderSuspenseContent(element: ReactNode): Promise<ReactNode> {
  if (!isValidElement<{ children?: ReactNode }>(element)) {
    throw new Error("Expected a route element.");
  }
  const child = element.props.children;
  if (!isValidElement(child) || typeof child.type !== "function") {
    throw new Error("Expected an async route-content component.");
  }
  const content = child as ReactElement<Record<string, unknown>>;
  const render = content.type as (
    props: Record<string, unknown>,
  ) => ReactNode | Promise<ReactNode>;
  return await render(content.props);
}

async function expectRedirect(
  promise: Promise<unknown>,
  destination: string,
) {
  await assert.rejects(
    promise,
    (error: unknown) =>
      error instanceof RedirectSignal && error.destination === destination,
  );
}

test("sign-in sends administrators to /admin and members to /account", async () => {
  const { signInAction } = await actionsPromise;

  state.adminAccess = { status: "authorized", userId: "admin-id" };
  await expectRedirect(signInAction(null, createFormData()), "/admin");

  state.adminAccess = { status: "forbidden" };
  await expectRedirect(signInAction(null, createFormData()), "/account");
});

test("sign-out clears the Supabase session and redirects to /login", async () => {
  const { signOutAction } = await actionsPromise;

  await expectRedirect(signOutAction(null, new FormData()), "/login");
  assert.equal(state.signOutCalls, 1);

  state.signOutError = { message: "Session could not be cleared" };
  assert.deepEqual(await signOutAction(null, new FormData()), {
    status: "error",
    message: "Unable to sign out. Please try again.",
  });
  assert.equal(state.signOutCalls, 2);
});

test("sign-in keeps unconfirmed-email failures on the existing error path", async () => {
  const { signInAction } = await actionsPromise;
  state.signInError = { message: "Email not confirmed" };

  assert.deepEqual(await signInAction(null, createFormData()), {
    status: "error",
    message: "Incorrect email or password.",
    code: "invalidCredentials",
  });
  assert.equal(state.adminLookupCalls, 0);
});

test("authenticated login visits route administrators and members by role", async () => {
  const { default: LoginPage } = await loginPagePromise;
  const props = { searchParams: Promise.resolve({}) };

  state.adminAccess = { status: "authorized" };
  await expectRedirect(
    renderSuspenseContent(LoginPage(props)),
    "/admin",
  );

  state.adminAccess = { status: "forbidden" };
  await expectRedirect(
    renderSuspenseContent(LoginPage(props)),
    "/account",
  );
});

test("stale login claims do not create a login-account redirect loop", async () => {
  const { default: LoginPage } = await loginPagePromise;
  state.adminAccess = { status: "unauthenticated" };

  const content = await renderSuspenseContent(
    LoginPage({ searchParams: Promise.resolve({}) }),
  );
  assert.ok(isValidElement(content));
});

test("administrators visiting /account go to /admin; unauthenticated users go to /login", async () => {
  const { default: AccountPage } = await accountPagePromise;
  const props = { searchParams: Promise.resolve({}) };

  state.memberAccess = {
    status: "forbidden",
    reason: "administrator",
  };
  await expectRedirect(renderSuspenseContent(AccountPage(props)), "/admin");

  state.memberAccess = { status: "unauthenticated" };
  await expectRedirect(renderSuspenseContent(AccountPage(props)), "/login");
});

test("incomplete members remain on the dashboard with their onboarding destination", async () => {
  const { default: AccountPage } = await accountPagePromise;
  state.dashboardState = "incomplete";

  const content = await renderSuspenseContent(
    AccountPage({ searchParams: Promise.resolve({}) }),
  );
  assert.ok(isValidElement(content));
});

test("unconfirmed users remain on the account confirmation screen", async () => {
  const { default: AccountPage } = await accountPagePromise;
  state.memberAccess = {
    status: "email-unconfirmed",
    email: "person@example.test",
  };

  const content = await renderSuspenseContent(
    AccountPage({ searchParams: Promise.resolve({}) }),
  );
  assert.ok(isValidElement(content));
});

test("ordinary members and unauthenticated users cannot access /admin", async () => {
  const { default: AdminPage } = await adminPagePromise;

  state.adminAccess = { status: "forbidden" };
  await assert.rejects(
    renderSuspenseContent(
      AdminPage({ searchParams: Promise.resolve({}) }),
    ),
    (error: unknown) => error instanceof NotFoundSignal,
  );

  state.adminAccess = { status: "unauthenticated" };
  await expectRedirect(
    renderSuspenseContent(
      AdminPage({ searchParams: Promise.resolve({}) }),
    ),
    "/login",
  );
});

test("admin access verification failures remain visible and fail closed", async () => {
  const { default: AdminPage } = await adminPagePromise;
  state.adminAccess = { status: "unavailable" };

  const content = await renderSuspenseContent(
    AdminPage({ searchParams: Promise.resolve({}) }),
  );
  assert.ok(isValidElement<{ title?: string }>(content));
  assert.equal(content.type, MockOnboardingDataMessage);
  assert.equal(content.props.title, "Administrator panel temporarily unavailable");
});

test("the administrator landing page links to all existing admin sections", async () => {
  const { default: AdminPage } = await adminPagePromise;
  state.adminAccess = { status: "authorized" };

  const content = await renderSuspenseContent(
    AdminPage({ searchParams: Promise.resolve({}) }),
  );
  const hrefs: string[] = [];
  function collectHrefs(node: ReactNode) {
    if (Array.isArray(node)) {
      node.forEach(collectHrefs);
    } else if (isValidElement<{ children?: ReactNode; href?: unknown }>(node)) {
      if (typeof node.props.href === "string") {
        hrefs.push(node.props.href);
      }
      collectHrefs(node.props.children);
    }
  }
  collectHrefs(content);

  assert.deepEqual(hrefs.sort(), [
    "/admin/pricing",
    "/admin/reports",
    "/admin/review",
  ]);
});

test("the shared admin header uses the direct admin sign-out form", async () => {
  const { default: AdminHeader } = await adminHeaderPromise;
  const { default: AdminLogoutButton } = await adminLogoutButtonPromise;
  const header = AdminHeader();

  if (!isValidElement<{ children?: ReactNode }>(header)) {
    throw new Error("Expected the admin header element.");
  }
  const children = Array.isArray(header.props.children)
    ? header.props.children
    : [header.props.children];
  const logoutButton = children.find(
    (child) =>
      isValidElement(child) && child.type === AdminLogoutButton,
  );

  assert.ok(isValidElement(logoutButton));
  const form = AdminLogoutButton();
  assert.ok(
    isValidElement<{
      action?: string;
      method?: string;
      children?: ReactNode;
    }>(form),
  );
  assert.equal(form.props.action, "/auth/sign-out");
  assert.equal(form.props.method, "post");
  assert.ok(isValidElement<{ children?: ReactNode; type?: string }>(form.props.children));
  assert.equal(form.props.children.props.type, "submit");
  assert.equal(form.props.children.props.children, "Sign out");
});
