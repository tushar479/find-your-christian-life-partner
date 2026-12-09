import assert from "node:assert/strict";
import { test } from "node:test";
import { formatSubmittedAt } from "./submitted-at";

test("formats submitted timestamps in a stable en-US-style UTC format", () => {
  assert.equal(
    formatSubmittedAt("2026-12-07T23:31:17.000Z"),
    "12/7/2026, 11:31:17 PM UTC",
  );
});

test("normalizes timestamp offsets to UTC", () => {
  assert.equal(
    formatSubmittedAt("2026-12-08T01:31:17+02:00"),
    "12/7/2026, 11:31:17 PM UTC",
  );
});

test("handles missing and invalid submission timestamps", () => {
  assert.equal(formatSubmittedAt(null), "time unavailable");
  assert.equal(formatSubmittedAt("not-a-timestamp"), "time unavailable");
});
