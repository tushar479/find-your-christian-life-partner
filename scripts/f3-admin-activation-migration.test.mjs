import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const migrationPath = path.join(
  repositoryRoot,
  "supabase",
  "migrations",
  "20261216000000_f3_admin_activation_authorization_hardening.sql",
);
const migration = await readFile(migrationPath, "utf8");

test("migration verifies the exact confirmed, active administrator", () => {
  const verificationBlock = migration.match(
    /DO \$verify_expected_admin\$([\s\S]*?)\$verify_expected_admin\$;/,
  )?.[1];
  assert.ok(verificationBlock, "migration must include the guarded identity check");
  assert.match(
    verificationBlock,
    /83ec2cf6-395c-478f-8c0f-1b010c3c3c2a/,
  );
  assert.match(verificationBlock, /tushar479@gmail\.com/);
  assert.match(verificationBlock, /account\.role IS DISTINCT FROM 'admin'/);
  assert.match(
    verificationBlock,
    /account\.account_status IS DISTINCT FROM 'active'/,
  );
  assert.match(verificationBlock, /v_email_confirmed_at IS NULL/);
  assert.match(verificationBlock, /v_account\.deleted_at IS NOT NULL/);
  assert.match(verificationBlock, /FOR UPDATE OF account, auth_account/);
  assert.match(verificationBlock, /IF NOT FOUND[\s\S]*?RAISE EXCEPTION/);
  assert.match(
    verificationBlock,
    /expected_admin_authorization_precondition_failed/,
  );
  assert.doesNotMatch(
    verificationBlock,
    /account_status IS DISTINCT FROM 'pending'/,
  );
});

test("active account and existing audit history are not modified", () => {
  assert.doesNotMatch(migration, /\bUPDATE\s+public\.users\b/i);
  assert.doesNotMatch(migration, /\bINSERT\s+INTO\s+public\.audit_log\b/i);
  assert.doesNotMatch(migration, /\b(?:UPDATE|DELETE\s+FROM)\s+public\.audit_log\b/i);
  assert.doesNotMatch(migration, /administrator_activated|f3_pending_admin_activation/i);
});

test("administrator helper requires active and non-deleted admin state", () => {
  const helper = migration.match(
    /CREATE OR REPLACE FUNCTION public\.is_current_user_admin\(\)([\s\S]*?)\$function\$;/,
  )?.[0];
  assert.ok(helper, "migration must replace the existing helper");
  assert.match(helper, /RETURNS boolean/);
  assert.match(helper, /LANGUAGE sql\s+STABLE\s+SECURITY DEFINER/);
  assert.match(helper, /SET search_path = ''/);
  assert.match(helper, /account\.role = 'admin'/);
  assert.match(helper, /account\.account_status = 'active'/);
  assert.match(helper, /account\.deleted_at IS NULL/);
  assert.doesNotMatch(
    migration,
    /(?:GRANT|REVOKE)[\s\S]*?ON FUNCTION public\.is_current_user_admin\(\)/i,
  );
});

test("migration is transactional and does not bootstrap owner or alter payment history", () => {
  assert.match(migration, /^\s*BEGIN;/);
  assert.match(migration, /COMMIT;\s*$/);
  assert.doesNotMatch(migration, /bootstrap_platform_owner/i);
  assert.doesNotMatch(
    migration,
    /\b(?:UPDATE|DELETE\s+FROM)\s+(?:public\.)?(?:payments|payment_refunds|memberships|consent_records)\b/i,
  );
});
