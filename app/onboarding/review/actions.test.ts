import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { isValidElement, type ReactNode } from "react";
import {
  buildReviewReadiness,
  getCurrentPublishedConsentDocuments,
  INITIAL_REVIEW_ACTION_STATE,
  NO_CURRENT_CONSENT_DOCUMENTS_MESSAGE,
  REQUIRED_CONSENT_TYPES,
  type ConsentDocument,
  type ReviewReadinessInput,
} from "./review-state";

const memberId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const documentId = "11111111-1111-4111-8111-111111111111";

type MockError = { message: string; code?: string } | null;
type QueryResult = {
  data: { id: string } | null;
  error: MockError;
};

type MockQuery = {
  select(columns: string): MockQuery;
  eq(column: string, value: unknown): MockQuery;
  lte(column: string, value: unknown): MockQuery;
  maybeSingle(): Promise<QueryResult>;
};

type PageQueryResult = {
  data: unknown;
  error: MockError;
};

type PageQuery = {
  select(columns: string): PageQuery;
  eq(column: string, value: unknown): PageQuery;
  lte(column: string, value: unknown): PageQuery;
  order(column: string): PageQuery;
  is(column: string, value: unknown): PageQuery;
  maybeSingle(): Promise<PageQueryResult>;
  then<TResult1 = PageQueryResult, TResult2 = never>(
    onfulfilled?:
      | ((value: PageQueryResult) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?:
      | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
      | null,
  ): Promise<TResult1 | TResult2>;
};

const state: {
  access: Record<string, unknown>;
  currentDocument: {
    id: string;
    is_current: boolean;
    effective_at: string;
  } | null;
  documentLookupError: MockError;
  rpcError: MockError;
  profileStatus: string;
  memberReviewMessage: string | null;
  lookups: Array<{ table: string; columns: string; filters: Record<string, unknown> }>;
  rpcCalls: Array<{ name: string; args?: Record<string, unknown> }>;
  revalidatedPaths: string[];
} = {
  access: {},
  currentDocument: null,
  documentLookupError: null,
  rpcError: null,
  profileStatus: "draft",
  memberReviewMessage: null,
  lookups: [],
  rpcCalls: [],
  revalidatedPaths: [],
};

function createSupabase() {
  return {
    from(table: string) {
      const filters = new Map<string, unknown>();
      let columns = "";
      const query: MockQuery = {
        select(selectedColumns) {
          columns = selectedColumns;
          return query;
        },
        eq(column, value) {
          filters.set(column, value);
          return query;
        },
        lte(column, value) {
          filters.set(column, value);
          return query;
        },
        async maybeSingle() {
          state.lookups.push({
            table,
            columns,
            filters: Object.fromEntries(filters),
          });
          if (state.documentLookupError) {
            return { data: null, error: state.documentLookupError };
          }

          const currentDocument = state.currentDocument;
          const effectiveAt = filters.get("effective_at");
          const isCurrent =
            currentDocument?.is_current === true &&
            typeof effectiveAt === "string" &&
            currentDocument.effective_at <= effectiveAt;

          return {
            data:
              currentDocument?.id === filters.get("id") && isCurrent
                ? { id: currentDocument.id }
                : null,
            error: null,
          };
        },
      };
      return query;
    },
    async rpc(name: string, args?: Record<string, unknown>) {
      state.rpcCalls.push({ name, args });
      return { data: null, error: state.rpcError };
    },
  };
}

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
installModuleMock("next/server", {
  connection: async () => {},
});
installModuleMock("@/lib/onboarding/data", {
  loadProfileReviewData: async () => ({ ok: true, values: {} }),
  getResumeDestination: async () => ({
    ok: true,
    values: "/onboarding/review",
  }),
});
function mockedProfileReview() {
  return null;
}
installModuleMock("@/app/onboarding/_components/profile-review", {
  default: mockedProfileReview,
});
installModuleMock("@/app/onboarding/_components/data-message", {
  default: mockedProfileReview,
});

test("changes-required review loads only the caller's member-facing message", async () => {
  const readClient = createReadinessSupabase();
  state.profileStatus = "changes_required";
  state.memberReviewMessage = "Please update your church information.";
  state.access = {
    status: "authenticated",
    userId: memberId,
    supabase: readClient.supabase,
  };

  const { default: ProfileReviewPage } = await reviewPagePromise;
  const pageElement = ProfileReviewPage();
  assert.ok(isValidElement(pageElement));

  const pageProps = pageElement.props as { children: ReactNode };
  const pageContent = pageProps.children;
  assert.ok(isValidElement(pageContent));

  const renderPageContent = pageContent.type as (
    props: Record<string, never>,
  ) => Promise<ReactNode>;
  const reviewElement = await renderPageContent({});
  assert.ok(isValidElement(reviewElement));
  assert.equal(reviewElement.type, mockedProfileReview);
  assert.equal(
    (
      reviewElement.props as {
        memberReviewMessage: string | null;
      }
    ).memberReviewMessage,
    "Please update your church information.",
  );
  assert.deepEqual(readClient.rpcCalls, [
    "is_current_user_admin",
    "get_own_profile_review_message",
  ]);
});

test("rejected review loads the member-facing decision explanation", async () => {
  const readClient = createReadinessSupabase();
  state.profileStatus = "rejected";
  state.memberReviewMessage = "Contact support if you need more information.";
  state.access = {
    status: "authenticated",
    userId: memberId,
    supabase: readClient.supabase,
  };

  const { default: ProfileReviewPage } = await reviewPagePromise;
  const pageElement = ProfileReviewPage();
  assert.ok(isValidElement(pageElement));
  const pageContent = (pageElement.props as { children: ReactNode }).children;
  assert.ok(isValidElement(pageContent));
  const renderPageContent = pageContent.type as (
    props: Record<string, never>,
  ) => Promise<ReactNode>;
  const reviewElement = await renderPageContent({});

  assert.ok(isValidElement(reviewElement));
  assert.equal(reviewElement.type, mockedProfileReview);
  assert.equal(
    (
      reviewElement.props as {
        memberReviewMessage: string | null;
      }
    ).memberReviewMessage,
    "Contact support if you need more information.",
  );
  assert.deepEqual(readClient.rpcCalls, [
    "is_current_user_admin",
    "get_own_profile_review_message",
  ]);
});

const actionsPromise = import("./actions");
const reviewPagePromise = import("./page");

function resetState() {
  state.currentDocument = {
    id: documentId,
    is_current: true,
    effective_at: new Date(Date.now() - 60_000).toISOString(),
  };
  state.documentLookupError = null;
  state.rpcError = null;
  state.profileStatus = "draft";
  state.memberReviewMessage = null;
  state.lookups = [];
  state.rpcCalls = [];
  state.revalidatedPaths = [];
  state.access = {
    status: "authenticated",
    userId: memberId,
    supabase: createSupabase(),
  };
}

beforeEach(resetState);

function consentForm(values: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

function currentDocuments(): ConsentDocument[] {
  return REQUIRED_CONSENT_TYPES.map((consentType, index) => ({
    id: `22222222-2222-4222-8222-${String(index + 1).padStart(12, "0")}`,
    consent_type: consentType,
    version: "v1",
    document_url: `https://example.test/${consentType}`,
    effective_at: "2026-12-01T00:00:00.000Z",
    is_current: true,
  }));
}

function readyInput(
  overrides: Partial<ReviewReadinessInput> = {},
): ReviewReadinessInput {
  const documents = currentDocuments();
  return {
    allProfileSectionsComplete: true,
    emailConfirmed: true,
    phoneVerified: true,
    activePhotoCount: 2,
    primaryPhotoCount: 1,
    currentDocuments: documents,
    acceptedDocumentIds: documents.map((document) => document.id),
    role: "member",
    accountStatus: "pending",
    profileStatus: "draft",
    ...overrides,
  };
}

function createReadinessSupabase() {
  const userSelections: string[] = [];
  const rpcCalls: string[] = [];

  function queryResult(
    table: string,
    columns: string,
    filters: Map<string, unknown>,
  ): PageQueryResult {
    if (table === "users") {
      userSelections.push(columns);
      if (columns.split(",").includes("role")) {
        return {
          data: null,
          error: {
            code: "42501",
            message: "permission denied for column role",
          },
        };
      }
      if (filters.get("id") !== memberId) {
        return { data: null, error: null };
      }
      return {
        data: { id: memberId, account_status: "pending" },
        error: null,
      };
    }

    switch (table) {
      case "consent_documents":
      case "consent_records":
      case "consent_withdrawals":
        return { data: [], error: null };
      case "private_contacts":
        return {
          data: {
            phone_e164: "+12025550123",
            verified_phone_e164: "+12025550123",
            phone_verified_at: "2026-12-01T00:00:00.000Z",
          },
          error: null,
        };
      case "photos":
        return { data: [{ id: "photo-id", is_primary: true }], error: null };
      case "profiles":
        return {
          data: {
            user_id: memberId,
            profile_status: state.profileStatus,
          },
          error: null,
        };
      default:
        return { data: null, error: null };
    }
  }

  return {
    userSelections,
    rpcCalls,
    supabase: {
      from(table: string) {
        const filters = new Map<string, unknown>();
        let columns = "";
        const resolve = () => queryResult(table, columns, filters);
        const query: PageQuery = {
          select(selectedColumns) {
            columns = selectedColumns;
            return query;
          },
          eq(column, value) {
            filters.set(column, value);
            return query;
          },
          lte(column, value) {
            filters.set(column, value);
            return query;
          },
          order() {
            return query;
          },
          is(column, value) {
            filters.set(column, value);
            return query;
          },
          maybeSingle() {
            return Promise.resolve(resolve());
          },
          then(onfulfilled, onrejected) {
            return Promise.resolve(resolve()).then(
              onfulfilled ?? undefined,
              onrejected ?? undefined,
            );
          },
        };
        return query;
      },
      async rpc(name: string) {
        rpcCalls.push(name);
        return {
          data:
            name === "is_current_user_admin"
              ? false
              : name === "get_own_profile_review_message"
                ? state.memberReviewMessage
                : null,
          error: null,
        };
      },
    },
  };
}

test("no published consent documents block acceptance and final submission", () => {
  const readiness = buildReviewReadiness(
    readyInput({ currentDocuments: [], acceptedDocumentIds: [] }),
  );

  assert.equal(readiness.hasNoCurrentConsentDocuments, true);
  assert.equal(readiness.canAcceptConsent, false);
  assert.equal(readiness.canSubmit, false);
  assert.equal(NO_CURRENT_CONSENT_DOCUMENTS_MESSAGE, "Consent documents are being prepared. Final profile submission will become available once the required documents are published.");
});

test("only current documents effective now are displayed", () => {
  const now = Date.parse("2026-12-06T12:00:00.000Z");
  const documents: ConsentDocument[] = [
    ...currentDocuments().slice(0, 1),
    {
      ...currentDocuments()[1],
      id: "33333333-3333-4333-8333-333333333333",
      effective_at: "2026-12-07T00:00:00.000Z",
    },
    {
      ...currentDocuments()[2],
      id: "44444444-4444-4444-8444-444444444444",
      is_current: false,
    },
  ];

  assert.deepEqual(
    getCurrentPublishedConsentDocuments(documents, now).map(({ id }) => id),
    [documents[0].id],
  );
});

test("submission readiness requires all required consents and eligibility", () => {
  const missingConsent = buildReviewReadiness(
    readyInput({ acceptedDocumentIds: [] }),
  );
  assert.equal(missingConsent.canSubmit, false);

  const ineligible = buildReviewReadiness(
    readyInput({ accountStatus: "active" }),
  );
  assert.equal(ineligible.canSubmit, false);
  assert.equal(ineligible.canAcceptConsent, false);
});

test("under-review profiles are read-only", () => {
  const readiness = buildReviewReadiness(
    readyInput({ profileStatus: "under_review" }),
  );

  assert.equal(readiness.isReadOnly, true);
  assert.equal(readiness.canSubmit, false);
  assert.equal(readiness.canAcceptConsent, false);
});

test("readiness avoids the ungranted users.role column and checks the caller role by RPC", async () => {
  const readClient = createReadinessSupabase();
  state.access = {
    status: "authenticated",
    userId: memberId,
    supabase: readClient.supabase,
  };

  const { default: ProfileReviewPage } = await reviewPagePromise;
  const pageElement = ProfileReviewPage();
  assert.ok(isValidElement(pageElement));

  const pageProps = pageElement.props as { children: ReactNode };
  const pageContent = pageProps.children;
  assert.ok(isValidElement(pageContent));

  const renderPageContent = pageContent.type as (
    props: Record<string, never>,
  ) => Promise<ReactNode>;
  const reviewElement = await renderPageContent({});
  assert.ok(isValidElement(reviewElement));
  assert.equal(reviewElement.type, mockedProfileReview);
  assert.deepEqual(readClient.userSelections, ["id,account_status"]);
  assert.deepEqual(readClient.rpcCalls, ["is_current_user_admin"]);

  const props = reviewElement.props as {
    readiness: { checks: Array<{ key: string; ready: boolean }> };
  };
  assert.equal(
    props.readiness.checks.find((check) => check.key === "eligibility")?.ready,
    true,
  );
});

test("consent acceptance requires an explicit checkbox", async () => {
  const { acceptCurrentConsentAction } = await actionsPromise;
  const result = await acceptCurrentConsentAction(
    INITIAL_REVIEW_ACTION_STATE,
    consentForm({ documentId }),
  );

  assert.equal(result.status, "error");
  assert.match(result.message, /explicit acceptance/);
  assert.equal(state.lookups.length, 0);
  assert.equal(state.rpcCalls.length, 0);
});

test("consent acceptance rechecks the current document and calls the RPC", async () => {
  const { acceptCurrentConsentAction } = await actionsPromise;
  const result = await acceptCurrentConsentAction(
    INITIAL_REVIEW_ACTION_STATE,
    consentForm({ documentId, acceptance: "on" }),
  );

  assert.equal(result.status, "success");
  assert.deepEqual(state.lookups[0], {
    table: "consent_documents",
    columns: "id",
    filters: {
      id: documentId,
      is_current: true,
      effective_at: state.lookups[0].filters.effective_at,
    },
  });
  assert.deepEqual(state.rpcCalls, [
    {
      name: "accept_current_consent",
      args: { p_document_id: documentId },
    },
  ]);
  assert.deepEqual(state.revalidatedPaths, ["/onboarding/review"]);
});

test("consent RPC failures return safe messages", async () => {
  const { acceptCurrentConsentAction } = await actionsPromise;
  state.rpcError = { message: "private database details", code: "P0001" };

  const result = await acceptCurrentConsentAction(
    INITIAL_REVIEW_ACTION_STATE,
    consentForm({ documentId, acceptance: "on" }),
  );

  assert.equal(result.status, "error");
  assert.equal(result.message.includes("private database details"), false);
});

test("submission requirement failures return safe messages", async () => {
  const { submitProfileForReviewAction } = await actionsPromise;
  state.rpcError = { message: "phone_unverified", code: "P0001" };

  const result = await submitProfileForReviewAction(
    INITIAL_REVIEW_ACTION_STATE,
    consentForm({ userId: "browser-controlled", profileStatus: "approved" }),
  );

  assert.equal(result.status, "error");
  assert.match(result.message, /Verify your current phone/);
  assert.deepEqual(state.rpcCalls, [
    { name: "submit_profile_for_review", args: undefined },
  ]);
});

test("submission validation errors identify the incomplete section and its route", async () => {
  const { submitProfileForReviewAction } = await actionsPromise;
  const cases = [
    {
      error: "basic_fields_incomplete",
      href: "/onboarding/basic",
      message: /display name.*date of birth.*legal first and last name/,
    },
    {
      error: "minimum_age_not_met",
      href: "/onboarding/basic",
      message: /at least 18/,
    },
    {
      error: "location_incomplete",
      href: "/onboarding/location",
      message: /country of residence.*state or province.*city.*Yes\/No.*optional/,
    },
    {
      error: "christian_faith_incomplete",
      href: "/onboarding/faith",
      message: /identify as Christian.*faith journey/,
    },
    {
      error: "church_information_incomplete",
      href: "/onboarding/church",
      message: /church status.*attendance frequency.*ministry involvement/,
    },
    {
      error: "education_and_career_incomplete",
      href: "/onboarding/education",
      message: /education level.*employment status.*mother tongue/,
    },
    {
      error: "family_and_lifestyle_incomplete",
      href: "/onboarding/family",
      message: /relocation willingness.*smoking.*alcohol use.*children/,
    },
    {
      error: "partner_preferences_incomplete",
      href: "/onboarding/preferences",
      message: /both minimum and maximum ages.*Any adult age.*faith expectations/,
    },
    {
      error: "photos_incomplete",
      href: "/onboarding/photos",
      message: /1 to 5 active photos.*exactly one primary photo/,
    },
    {
      error: "photos_rejected_require_removal",
      href: "/onboarding/photos",
      message: /remove each rejected active photo before resubmitting/i,
    },
  ] as const;

  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    for (const testCase of cases) {
      state.rpcError = { message: testCase.error, code: "P0001" };
      const result = await submitProfileForReviewAction(
        INITIAL_REVIEW_ACTION_STATE,
        consentForm({}),
      );

      assert.equal(result.status, "error", testCase.error);
      assert.equal(result.href, testCase.href, testCase.error);
      assert.match(result.message, testCase.message, testCase.error);
      assert.doesNotMatch(result.message, /Complete the required profile information/);
    }
  } finally {
    console.error = originalConsoleError;
  }
});

test("submission succeeds idempotently without payment or activation calls", async () => {
  const { submitProfileForReviewAction } = await actionsPromise;
  const formData = consentForm({
    userId: "browser-controlled",
    profileStatus: "approved",
  });

  const first = await submitProfileForReviewAction(
    INITIAL_REVIEW_ACTION_STATE,
    formData,
  );
  const retry = await submitProfileForReviewAction(
    INITIAL_REVIEW_ACTION_STATE,
    formData,
  );

  assert.equal(first.status, "success");
  assert.equal(retry.status, "success");
  assert.deepEqual(state.rpcCalls, [
    { name: "submit_profile_for_review", args: undefined },
    { name: "submit_profile_for_review", args: undefined },
  ]);
  assert.equal(state.lookups.length, 0);
  assert.deepEqual(state.revalidatedPaths, [
    "/onboarding/review",
    "/onboarding/review",
  ]);
});
