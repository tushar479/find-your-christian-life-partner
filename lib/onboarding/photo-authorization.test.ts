import assert from "node:assert/strict";
import { test } from "node:test";

import { canManageOwnPhotos } from "./photo-authorization";

test("pending members can manage draft or changes-required photos", () => {
  assert.equal(canManageOwnPhotos("pending", "draft", false), true);
  assert.equal(canManageOwnPhotos("pending", "changes_required", false), true);
});

test("active members can manage approved photos only with active membership", () => {
  assert.equal(canManageOwnPhotos("active", "approved", true), true);
  assert.equal(canManageOwnPhotos("active", "approved", false), false);
});

test("other account and profile states cannot manage photos", () => {
  assert.equal(canManageOwnPhotos("suspended", "approved", true), false);
  assert.equal(canManageOwnPhotos("pending", "approved", true), false);
  assert.equal(canManageOwnPhotos("active", "changes_required", true), false);
  assert.equal(canManageOwnPhotos(undefined, undefined, true), false);
});
