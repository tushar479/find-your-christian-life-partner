import assert from "node:assert/strict";
import { test } from "node:test";
import {
  loadMembershipCheckoutEligibility,
  type MembershipEligibilityClient,
} from "./eligibility";

const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function createAuthenticatedReadClient() {
  const selections: Array<{ table: string; columns: string }> = [];
  const filters: Array<{ table: string; column: string; value: string }> = [];
  const client = {
    from(table: string) {
      return {
        select(columns: string) {
          selections.push({ table, columns });
          return {
            eq(column: string, value: string) {
              filters.push({ table, column, value });
              return {
                async maybeSingle() {
                  if (
                    (table === "users" && columns !== "account_status")
                    || (
                      table === "profiles"
                      && columns !== "profile_status,country_code"
                    )
                  ) {
                    return { data: null, error: { code: "42501" } };
                  }
                  if (table === "users") {
                    return {
                      data: { account_status: "pending" },
                      error: null,
                    };
                  }
                  return {
                    data: {
                      profile_status: "approved",
                      country_code: "CA",
                    },
                    error: null,
                  };
                },
              };
            },
          };
        },
      };
    },
  } as unknown as MembershipEligibilityClient;

  return { client, selections, filters };
}

test("reads only authenticated own-row columns granted for checkout eligibility", async () => {
  const { client, selections, filters } = createAuthenticatedReadClient();

  const result = await loadMembershipCheckoutEligibility(client, userId);

  assert.deepEqual(result, { status: "eligible", countryCode: "CA" });
  assert.deepEqual(
    selections.sort((left, right) => left.table.localeCompare(right.table)),
    [
      { table: "profiles", columns: "profile_status,country_code" },
      { table: "users", columns: "account_status" },
    ],
  );
  assert.deepEqual(
    filters.sort((left, right) => left.table.localeCompare(right.table)),
    [
      { table: "profiles", column: "user_id", value: userId },
      { table: "users", column: "id", value: userId },
    ],
  );
});
