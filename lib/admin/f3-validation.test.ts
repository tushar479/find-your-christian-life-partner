import assert from "node:assert/strict";
import { test } from "node:test";
import {
  firstParam,
  parseChoice,
  parsePage,
  parseReason,
  parseText,
  parseUtcDate,
  parseUuid,
  pageHref,
} from "./f3-validation";

test("parses bounded pagination, text, and allowlisted filters", () => {
  assert.equal(firstParam(["first", "second"]), "first");
  assert.equal(parsePage("0"), 1);
  assert.equal(parsePage("2"), 2);
  assert.equal(parsePage("1001"), 1000);
  assert.equal(parseText("  member search  "), "member search");
  assert.equal(parseText("x".repeat(201)), null);
  assert.equal(parseText("member\u0000search"), null);
  assert.equal(parseChoice("active", ["active", "suspended"] as const), "active");
  assert.equal(parseChoice("root", ["active", "suspended"] as const), null);
  assert.equal(
    pageHref({ status: "paid", page: "4" }, "page", 5),
    "?status=paid&page=5",
  );
});

test("validates action identifiers and required reasons", () => {
  const validId = "9ac7ec9e-c32a-4f4b-9c88-a44dc82629a1";
  assert.equal(parseUuid(validId), validId);
  assert.equal(parseUuid("not-a-uuid"), null);
  assert.equal(parseReason("   "), null);
  assert.equal(parseReason("ok"), null);
  assert.equal(parseReason("  reviewed case  "), "reviewed case");
  assert.equal(parseReason("a".repeat(201)), null);
});

test("accepts only real ISO dates and bounds an inclusive end date safely", () => {
  assert.equal(parseUtcDate("2026-12-09"), "2026-12-09T00:00:00.000Z");
  assert.equal(parseUtcDate("2026-02-30"), null);
  assert.equal(parseUtcDate("2026-12-09", true), "2026-12-10T00:00:00.000Z");
});
