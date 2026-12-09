import assert from "node:assert/strict";
import { test } from "node:test";
import {
  releaseSubmissionLock,
  tryAcquireSubmissionLock,
} from "./submission-guard";

test("prevents duplicate submissions until the active request finishes", () => {
  const lock = { active: false };

  assert.equal(tryAcquireSubmissionLock(lock), true);
  assert.equal(tryAcquireSubmissionLock(lock), false);
  releaseSubmissionLock(lock);
  assert.equal(tryAcquireSubmissionLock(lock), true);
});
