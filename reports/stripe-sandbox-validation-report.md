# Stripe Sandbox Validation Report

Generated: 2026-12-07 00:31:23 -05:00

| Test name | Status | Error details |
|---|---|---|
| Checkout unit tests | PASS | Command exited with code 0. |
| Webhook unit tests | PASS | Command exited with code 0. |
| ESLint | PASS | Command exited with code 0. |
| TypeScript validation | PASS | Command exited with code 0. |
| git diff --check | PASS | Command exited with code 0. |
| Pending migration ordering | PASS | C1, S1B, phone correction, S2, and S3 are present in timestamp order. |
| batch_c1_membership_pricing_security_test.sql | NOT RUN | Optional stage not requested; no database commands were run. |
| batch_s1b_membership_lifecycle_security_test.sql | NOT RUN | Optional stage not requested; no database commands were run. |
| batch_s3_payment_processing_security_test.sql | NOT RUN | Optional stage not requested; no database commands were run. |
| Stripe Sandbox manual checklist | NOT RUN | Manual scenarios are documented in docs\stripe-sandbox-validation-checklist.md. |

## Remaining blockers

- Not run: batch_c1_membership_pricing_security_test.sql, batch_s1b_membership_lifecycle_security_test.sql, batch_s3_payment_processing_security_test.sql, Stripe Sandbox manual checklist

Database tests are opt-in, require a local isolated database, and are never run through Supabase CLI migration or reset commands.
