# Project Status

Last updated: December 6, 2026

## Current Phase

Phases 1, 2, and 3 of member onboarding and the read-only Profile Summary /
Review are implemented, live-tested, committed, and pushed to GitHub.

The Phase 4A pre-submission database and security foundation has been
designed, statically reviewed, and committed. It passed a dry run against
the hosted Supabase DEV project and has been deployed there. This is a
database foundation only; profile submission is not operational. Phase 4B —
Phone Verification is complete and live-tested in the hosted Supabase DEV
project. Phase 4C — Profile Photo Upload and Processing is implemented and
DEV-tested, with additional validation and production-readiness work still
pending.

Phase 1 — Completed  
Phase 2 — Completed  
Phase 3 — Completed
Profile Summary / Review — Completed
Phase 4A database/security foundation — Deployed to DEV
Phase 4B phone verification — **COMPLETED AND LIVE-TESTED IN SUPABASE DEV**
Phase 4C profile photo upload and processing — **IMPLEMENTED AND DEV-TESTED; VALIDATION PENDING**

The seven onboarding data-entry steps are complete:

1. Basic Information
2. Location & Indian Background
3. Christian Faith
4. Church Information
5. Education & Career
6. Family & Lifestyle
7. Partner Preferences

The read-only Profile Summary / Review is available at
`/onboarding/review`. The overall member profile has not been submitted for
review.

---

## Completed

### Development Environment

- [x] Installed Visual Studio Code
- [x] Installed Git
- [x] Installed Node.js and npm
- [x] Connected GitHub Copilot
- [x] Created the Next.js application
- [x] Confirmed the application runs locally
- [x] Initialized Git version control
- [x] Changed the default branch to `main`
- [x] Created a private GitHub repository
- [x] Synced the local project with GitHub

### Project Documentation

- [x] Created project README
- [x] Created `PROJECT_STATUS.md`
- [x] Created `DATA_MODEL.md`
- [x] Created `REGISTRATION_FIELDS.md`
- [x] Created `PRODUCT_DECISIONS.md`
- [x] Created `SUPABASE_SCHEMA.md`

### Supabase Development Environment

- [x] Created Supabase development project
- [x] Connected the hosted Supabase DEV project
- [x] Installed Supabase CLI
- [x] Initialized Supabase configuration in the repository
- [x] Installed `@supabase/supabase-js`
- [x] Installed `@supabase/ssr`
- [x] Configured local Supabase environment variables
- [x] Created browser Supabase client
- [x] Created server Supabase client
- [x] Added Supabase authentication session-refresh Proxy
- [x] Configured local authentication callback URL

### Authentication

- [x] Email/password signup
- [x] Email confirmation required
- [x] Email confirmation callback handling
- [x] Email/password login
- [x] Logout
- [x] Protected `/account` route
- [x] Authenticated users redirected away from login/signup
- [x] Unauthenticated users redirected away from protected account page
- [x] Signup password validation
- [x] Password confirmation validation
- [x] Signup email preserved after validation failure
- [x] Password fields cleared after password validation failure
- [x] Clear "Check your email" state after successful signup
- [x] Safe authentication error messages
- [x] Confirmation flow tested using real development email accounts
- [x] Login tested with confirmed account
- [x] Logout and protected-route behavior tested
- [x] Authentication implementation passes lint
- [x] Authentication implementation passes production build
- [x] Authentication implementation committed to GitHub

### Phase A Member Database Foundation

- [x] Created and committed `supabase/migrations/20261129235617_phase_a_member_foundation.sql`
- [x] Applied the Phase A migration to the hosted Supabase DEV project
- [x] Deployed `public.users`
- [x] Deployed `public.profiles`
- [x] Deployed `public.private_contacts`
- [x] Deployed `public.partner_preferences`
- [x] Enabled Row Level Security on all four application tables
- [x] Added owner-oriented policies, column-level grants, and protected workflow columns
- [x] Prevented anonymous access to matrimonial tables
- [x] Kept the service-role key out of member-facing application code
- [x] Live-tested the `auth.users` to `public.users` bootstrap trigger
- [x] Confirmed real signup creates a `public.users` row with `role = member` and `account_status = pending`

The database security test plan exists at
`supabase/tests/phase_a_member_foundation_test.sql`. The complete database
test suite has not been executed because a local Docker-based Supabase stack
is not currently installed.

The dedicated Member A versus Member B cross-account authorization test is
deferred and must not be treated as completed.

### Phase 4A Pre-submission Database & Security Foundation

- [x] Designed and statically security-reviewed the Phase 4A migrations
- [x] Committed the migrations and corresponding SQL test plans to GitHub
- [x] Dry-run the migrations against the linked hosted Supabase DEV project
- [x] Deployed all four migrations to the hosted Supabase DEV project
- [x] Deployed the consent, photo, payment/refund, audit, and
  submission-workflow database foundation

The deployed migrations are:

- `supabase/migrations/20261201213300_phase_4a_phone_consent.sql`
- `supabase/migrations/20261201213400_phase_4a_photos_storage.sql`
- `supabase/migrations/20261201213500_phase_4a_payments_audit.sql`
- `supabase/migrations/20261201213600_phase_4a_submission_workflow.sql`

The corresponding SQL test plans exist:

- `supabase/tests/phase_4a_phone_consent_test.sql`
- `supabase/tests/phase_4a_photos_storage_test.sql`
- `supabase/tests/phase_4a_payments_audit_test.sql`
- `supabase/tests/phase_4a_submission_workflow_test.sql`

The full SQL test suite has not been executed because a local Docker-based
Supabase environment is not installed. These files are test plans, not
executed test results.

The migrations added these public tables:

- `public.photos`
- `public.consent_documents`
- `public.consent_records`
- `public.consent_withdrawals`
- `public.payments`
- `public.payment_refunds`
- `public.audit_log`

They also added the private pricing-configuration table
`private.registration_pricing`. It is intentionally empty. Profile
submission therefore fails closed with
`payment_pricing_configuration_unavailable` until a trusted registration
amount and currency are configured. Do not describe profile submission as
operational.

#### Phone Verification Foundation

The Phase 4A migration added `phone_e164`, `verified_phone_e164`, and
`phone_verified_at` to `public.private_contacts`. Current-phone verification
requires a present phone number, an exact match between the current and
verified phone values, and a populated verification timestamp. Changing the
current phone invalidates the previous verification relationship. Members
cannot directly write the verification fields, and raw OTP codes are not
stored.

At the end of Phase 4A, only the database/security foundation was complete;
SMS delivery, OTP verification, verification UI, resend/cooldown behavior,
and phone normalization integration had not yet been implemented. These
capabilities were delivered in Phase 4B. Supabase Auth continues to use email
and password; phone verification is supplemental, not the login method.

#### Consent Foundation

The deployed consent model supports versioned documents, one current
document per consent type, immutable acceptance and withdrawal evidence,
idempotent active acceptance, and re-acceptance after withdrawal. The consent
types planned for submission are `terms`, `privacy`,
`matrimonial_data_processing`, `approved_profile_visibility`, and
`final_declaration`. Marketing consent is separate and is not required for
service submission.

The consent concurrency review identified and fixed a duplicate-active-
acceptance risk before deployment. Final legal wording, document publication
and versioning, and consent acceptance/withdrawal UI are not implemented.

#### Photos and Private Storage Foundation

The deployed `public.photos` metadata model supports up to five active
photos, one active primary photo, display order, review status and reviewer
metadata, a member-facing rejection reason, soft removal, and Storage cleanup
tracking. The private Supabase Storage bucket `profile-photos` is deployed.
Its object-path contract is `{user_id}/{photo_id}.webp`; its configured
maximum file size is 1,310,720 bytes (approximately 1.25 MiB), with a future
processed-image target of 1 MB or less.

Direct authenticated writes to the final bucket remain disabled until a
trusted image-processing runtime is selected. No staging bucket exists.
Photo upload, processing, crop, delivery, replacement/removal, and review UI
are not implemented.

#### Payment, Audit, and Submission Workflow Foundations

The provider-neutral `public.payments` and `public.payment_refunds` tables
support multiple attempts, application idempotency keys, provider
identifiers, payment statuses, individual refund events, partial/full
refunds, refund-total protection, and disputed-payment handling. The
submission gate requires one individual registration payment whose net
amount after successful refunds meets the entire trusted configured price in
the required currency; separate partial attempts cannot be combined. Members
cannot directly create trusted paid records, change trusted payment status,
or create successful refunds.

The append-only `public.audit_log` supports member, admin, and system actors.
Members cannot read or write it, and audit entries do not contain complete
profile snapshots.

The deployed workflow foundation provides trusted logic for profile
submission, admin approval, changes required, rejection, and associated
audit events. The submission gate checks the required profile fields,
eligibility, current phone verification, photos, consent, full payment, and
payment-dispute status. Submission and admin decisions are designed to update
workflow state and write their audit event atomically. The member submission
UI and admin review UI do not exist. Because pricing is not configured and
other required operational pieces are incomplete, profile submission is not
operational.

The profile workflow is `draft` to `under_review`, then to `approved`,
`changes_required`, or `rejected`; `changes_required` can return to
`under_review`, and `approved` can transition to `suspended`. The deployed
profile-status enum was not changed. Applicant accounts remain
`account_status = pending` through onboarding, submission, review, and
changes required. Successful admin approval atomically sets the profile to
approved, records the approver and approval time, changes the account to
active, and writes an audit event.

#### Phase 4A Security and Validation Status

The deployed foundation uses RLS and explicit grants on exposed tables,
protects phone-verification, photo-review, payment/refund, and workflow
fields, keeps consent history immutable and the audit log append-only, and
keeps the photo bucket private with direct member final-bucket writes
disabled. Trusted functions use restricted execution and an empty
`search_path`; admin authorization uses `public.users.role`. No browser
service-role use, raw OTP storage, or raw payment credentials are part of the
design.

Static review and deployment do not replace runtime validation. The complete
Phase 4A SQL test suite, real two-session concurrency tests, Storage API
integration tests, Member A versus Member B authorization tests, and
production security testing remain deferred/not executed.

### Phase 4B Phone Verification

**Status: COMPLETED AND LIVE-TESTED IN SUPABASE DEV**

Completed subphases:

- [x] Phase 4B-1: International phone normalization and secure phone updates
- [x] Phase 4B-2A: OTP challenge database and security foundation
- [x] Phase 4B-2B: Twilio Verify server integration
- [x] Phase 4B-3: Member-facing phone verification UI
- [x] Phase 4B-4: Controlled end-to-end Twilio OTP testing in DEV

Implemented functionality:

- International phone validation using `libphonenumber-js`
- ISO phone-country selection and E.164 normalization
- Atomic phone updates and phone-change verification invalidation
- Private OTP challenge management, send-rate tracking, resend cooldown,
  and verification-attempt limits
- Trusted phone-verification recording and Twilio Verify SMS integration
- Six-digit OTP flow at `/verification/phone`, including masked phone
  display, send, verify, resend, verified-success state, change-mobile
  navigation, and return to Profile Summary

Supabase Auth remains email/password-based. Phone verification is
supplementary verification and does not imply identity verification, profile
approval, or matching eligibility.

Live DEV testing successfully covered:

- Phone normalization, phone saving, phone changes, and phone removal
- Country persistence after logout/login and Basic Information regression
- Twilio trial SMS delivery and Twilio trial OTP verification
- Application-level SMS delivery and OTP verification
- Mobile-number verified success screen and verified-phone database
  persistence

The final database checks confirmed:

```text
verified_phone_e164 = phone_e164
AND
phone_verified_at IS NOT NULL
```

No actual phone numbers are recorded here.

Twilio DEV configuration:

- Twilio Full Access account configured with a dedicated Christian Life
  Partner DEV Verify Service
- Six-digit OTP and SMS verification channel
- Fraud Guard enabled with Standard protection level
- Primary Compliance Profile approved
- Server-only API credentials and a DEV recipient allowlist
- Auto-Recharge disabled

Security controls include private challenge tables, RLS and restricted
grants, service-role-only trusted verification RPCs, server-derived
authenticated member identity, no raw OTP storage, and no provider
credentials in browser code. Application logs do not include full phone
numbers. Send and attempt limits are database-controlled; phone changes
invalidate outstanding challenges; successful verification recording is
transactional and writes an audit event.

After live testing, the application verification switches were restored to
disabled:

```text
PHONE_VERIFICATION_SEND_ENABLED=false
PHONE_VERIFICATION_CHECK_ENABLED=false
```

Validation passed for phone normalization tests, mocked Twilio provider
tests, phone-verification service tests, lint, production build, and
end-to-end DEV OTP verification. The complete SQL security/concurrency suite
has **not** been executed.

DEV functionality is complete; production readiness is pending. Remaining
Phase 4B production work is listed under Phone Verification in
**Not Yet Implemented**.

### Phase 4C Profile Photo Upload and Processing

**Status: IMPLEMENTED AND DEV-TESTED; PRODUCTION VALIDATION PENDING**

Completed work:

- [x] Phase 4C-1 image processing: Sharp; JPEG/PNG/WebP validation; source
  size and pixel limits; WebP conversion; EXIF/GPS removal; 1 MB output limit;
  server-only processing
- [x] Phase 4C-2A database foundation deployed to Supabase DEV: private upload
  operations, trusted reservations, photo finalization, five-photo limit,
  cleanup queue, and primary-photo management
- [x] Phase 4C-2A.1 upload recovery deployed to Supabase DEV: processing
  leases, upload lease tokens, idempotency, restart-safe recovery, Storage
  reconciliation, and expiry discovery
- [x] Phase 4C-2B trusted upload backend implemented and DEV-tested:
  authenticated streaming upload API, Sharp integration, private no-overwrite
  Storage uploads, database finalization, private signed previews, and
  protected cleanup endpoint
- [x] Phase 4C-3 member-facing photo management UI implemented and DEV-tested:
  upload, view, primary selection, removal, review status, private previews,
  and Profile Summary navigation
- [x] Phase 4C-4 photo RPC security hardening deployed to Supabase DEV:
  confirmed-email, member-role, account/profile eligibility, and active photo
  ownership checks; restricted RPC execution; DEV cleanup batch limit of one

Photo replacement and reordering are not included in the Phase 4C MVP.

Verified live DEV tests passed:

- Authenticated photo upload
- PNG-to-WebP conversion
- Private Storage object creation and photo metadata creation
- First-photo primary assignment, second-photo upload, and primary switching
- Photo removal and persistence after refresh
- Private signed preview generation and signed image delivery
- Unauthenticated preview request denied
- Physical Storage cleanup in one attempt; cleanup job completed
- Removed Storage object deleted and `storage_deleted_at` recorded
- Remaining primary photo preserved

The unauthenticated preview request was denied; its specific error category
was not verified. Remaining Phase 4C validation is listed under
**Not Yet Implemented**.

### Phase 1 Onboarding

- [x] Implemented, live-tested, and committed Basic Information
- [x] Implemented, live-tested, and committed Location & Indian Background
- [x] Added application-level 18+ validation
- [x] Added the original mobile verification notice; it was superseded by
  Phase 4B OTP verification
- [x] Reused a human-readable country dropdown while storing ISO alpha-2 codes
- [x] Tested Save & Continue and Save & Exit
- [x] Tested draft persistence, logout/login persistence, and reloading saved values
- [x] Used authenticated server-side ownership with RLS-backed storage

Basic Information includes display first name, date of birth, gender, height,
marital status, legal first/middle/last names, mobile country code, and mobile
number.

Location & Indian Background includes country of residence, state/province,
city, Indian-origin answer, Indian state/region, and Indian city/region of
origin.

### Phase 2 Onboarding

- [x] Implemented, live-tested, fixed, and committed Christian Faith
- [x] Implemented, live-tested, fixed, and committed Church Information
- [x] Implemented, live-tested, fixed, and committed Education & Career
- [x] Confirmed controlled options display human-readable labels and store normalized database values
- [x] Fixed Education save/reload issues through live testing, including immediate post-save display

Christian Faith includes Christian faith confirmation, the eligibility
warning when “No” is selected, denomination and its conditional Other field,
baptism status, importance of faith, and faith journey.

Church Information includes current church status, exact church name, church
country/state/city, years at church, attendance frequency, ministry
involvement, and ministry description. Conditional changes clear stale
church-specific fields, and the form displays exact church-name privacy
guidance.

Education & Career includes highest education level, degree/qualification,
field of study, occupation category and profession, employment status, mother
tongue, and other languages.

### Phase 3 Onboarding

- [x] Implemented, live-tested, committed, and pushed Family & Lifestyle
- [x] Implemented, live-tested, committed, and pushed Partner Preferences
- [x] Tested child-detail clearing when Has Children is changed to No or Not answered
- [x] Tested draft saving, reload, and persistence across logout/login
- [x] Tested Save & Continue, Save & Exit, and immediate display of saved values
- [x] Tested resume guidance across all seven implemented onboarding steps

Family & Lifestyle includes About me, Christian family background, parents'
Christian status, number of siblings, general family location, family
description, family values, willingness to relocate, smoking, alcohol use,
and children-related fields. Child details are cleared when Has Children is
changed to No or Not answered. The form does not collect children's names,
schools, contact details, or other unnecessary third-party information.

Partner Preferences includes preferred minimum and maximum age, countries,
states/provinces/territories, denominations, baptism preference, marital
statuses, education levels, languages, relocation expectation, faith
expectations, and other preferences. Countries are searched by human-readable
name and stored as ISO alpha-2 codes. State/province/territory preferences use
free-text tag entry with Enter support, removable chips, normalization, and
duplicate prevention.

The Preferred Indian Regions UI is intentionally removed. Its existing
database column is untouched and is no longer collected by the Phase 3 UI.
MVP location preferences are limited to country and state/province/territory;
city, district, region, and postal-code preferences are not collected.
Partner Preferences are private application data and are not part of
member-facing profile display.

No Phase 3 schema migration was required. Phase 3 uses the deployed
`public.profiles` and `public.partner_preferences` tables with existing RLS
and column-level grants. Writes use server-side authenticated identity,
owner-only database access, normal authenticated Supabase access, RLS, and
column-level grants. Onboarding does not use a secret/service-role key or
accept `user_id` from browser form data. No grants or RLS policies were
weakened.

Phase 3 was live-tested against the hosted Supabase DEV database. Family &
Lifestyle and Partner Preferences saved and reloaded correctly. The
simplified country and state/province/territory preference UI was manually
reviewed and tested.

The live-tested onboarding flow is:

`/onboarding/basic` → `/onboarding/location` → `/onboarding/faith` →
`/onboarding/church` → `/onboarding/education` → `/onboarding/family` →
`/onboarding/preferences` → `/onboarding/review`

Save & Continue, Save & Exit, reload, and logout/login persistence work across
the implemented onboarding steps. Saved changes remain visible immediately
after saving. `/onboarding` resumes at the earliest incomplete implemented
step. When all seven draft-step completeness criteria are met, it currently
resumes at `/onboarding/review`. Preferences Save & Continue also leads to
Review. The completeness messages remain exactly:

- `All profile sections have saved information.`
- `Some sections still need saved information.`

These messages describe draft information only. They do not mean the overall
member profile is complete, approved, submitted, verified, or searchable.

### Read-only Profile Summary / Review

- [x] Implemented, live-tested, committed, and pushed `/onboarding/review`
- [x] Requires authenticated, email-confirmed access through the existing
  onboarding layout and server-side access checks
- [x] Reads only the signed-in member's own `public.profiles`,
  `public.private_contacts`, and `public.partner_preferences` rows
- [x] Uses the authenticated Supabase server client with RLS active; does not
  use service-role access or perform database mutations
- [x] Presents seven read-only cards:
  - Basic Information: display name, calculated age, gender, height, marital
    status, private legal name, and private mobile number
  - Location & Background: human-readable country, state/province, city, and
    applicable Indian-origin information
  - Christian Faith: Christian identification, denomination, baptism status,
    importance of faith, and faith journey
  - Church Information: church status, owner-visible exact church name with
    privacy label, general location, years attending, attendance frequency,
    ministry involvement, and description
  - Education & Career: education, qualification, field of study, occupation,
    employment status, mother tongue, and other languages
  - Family & Lifestyle: about me, family background and location, parents,
    siblings, family description and values, relocation, lifestyle, and
    applicable children information
  - Private partner preferences: age range, countries, states/provinces/
    territories, denominations, baptism, marital status, education,
    languages, relocation, faith expectations, and other preferences
- [x] Displays calculated age without displaying or returning the exact date
  of birth
- [x] Translates stored option codes and country codes to human-readable
  labels; displays arrays as readable lists
- [x] Marks the mobile number **Private**; phone verification is managed
  separately through `/verification/phone`
- [x] Shows the member's exact church name only on their own Review page and
  marks it **Private before matching**
- [x] Separates and marks Partner Preferences **Private**, explaining that
  they are not displayed as part of the member profile
- [x] Does not display preferred Indian regions, database IDs, auth UUID,
  `profile_status`, `role`, `account_status`, `approved_by`, approval
  timestamps, or session/token information
- [x] Provides fixed Edit links to the corresponding onboarding steps;
  Review is not represented as Step 8 of 8
- [x] Production build passed with the Review route included

The page states, “Your profile has not been submitted for review yet.” It has
no Submit Profile, Pay, Verify, Publish, or Approve action and does not imply
that a profile is submitted, approved, verified, searchable, or published.

---

## Current Authentication Behavior

### Signup

A visitor can:

1. Enter email address
2. Enter password
3. Confirm password
4. Create an account
5. Receive an email-confirmation message

After successful signup, the application displays a clear:

`Check your email`

state.

No matrimonial profile information is collected during account creation.

### Email Confirmation

The current Supabase development email service uses Supabase's default confirmation-email flow.

After the member selects the confirmation link:

- Supabase processes the email confirmation.
- The application handles the callback.
- Automatic session establishment may not always complete through the default development email flow.
- When necessary, the application asks the member to sign in with the confirmed email address and password.

Custom SMTP and fully branded authentication emails are not yet implemented.

### Login

A confirmed user can sign in using:

- Email address
- Password

Successful login redirects to:

`/account`

### Protected Account Page

`/account` requires authentication.

Unauthenticated visitors are redirected to:

`/login`

The current account page is intentionally minimal and is not yet the final member dashboard.

### Logout

Authenticated users can sign out.

After logout, protected account pages are no longer accessible without signing in again.

---

## Not Yet Implemented

### Remaining Onboarding

- [ ] Consent acceptance and withdrawal UI
- [ ] Final declaration UI
- [ ] Member profile submission UI

### Phone Verification — Production Readiness

- [ ] Complete SQL security and concurrency testing
- [ ] Validate India and other international SMS delivery
- [ ] Finalize country-specific telecom compliance
- [ ] Configure production Twilio credentials
- [ ] Configure production fraud monitoring
- [ ] Establish SMS spending alerts and operational budgets
- [ ] Define OTP challenge retention and cleanup
- [ ] Complete production security testing

### Phase 4C Photo Validation

- [ ] Live cross-member photo access denial
- [ ] Upload concurrency testing
- [ ] Crash-recovery integration testing
- [ ] Full Phase 4C SQL security tests
- [ ] Two-session database concurrency tests
- [ ] Cleanup failure and retry testing
- [ ] Production hosting and Sharp compatibility

The Phase 4C implementation and listed DEV tests are complete, but these
validation items remain pending. The temporary local testing files in
`app/dev/photo-upload-test/` remain untracked and must be removed before
final production preparation. They were not removed as part of this update.

### Member and Identity Verification

- [ ] Email verification indicators
- [ ] Identity verification
- [ ] Church/pastor verification
- [ ] Profile-level identity and church/pastor verification indicators

The database workflow foundation for manual profile review and approval is
deployed; the admin review interface and operational review process are not
implemented. Church/pastor verification is optional and consent-based.

Government-ID upload is not part of the initial implementation unless separately approved.

### Payments

- [ ] Payment-provider integration
- [ ] Hosted checkout and payment UI
- [ ] Trusted webhook processing
- [ ] International pricing
- [ ] Canadian settlement
- [ ] Refund workflow
- [ ] Production pricing configuration
- [ ] Legally reviewed refund policy

The payment/refund database foundation is deployed. The trusted pricing
table is empty, and no payment provider or operational checkout is
configured.

### Matching

- [ ] Public/member discovery
- [ ] Approved-photo visibility in member discovery
- [ ] Search
- [ ] Interest requests
- [ ] Accept/decline interests
- [ ] Mutual matches
- [ ] Matching
- [ ] Blocking
- [ ] Reporting

### Communication

- [ ] In-app messaging
- [ ] Contact-sharing consent
- [ ] Phone-number unlocking after mutual consent

### Safety

- [ ] Member reporting
- [ ] Safety review workflow
- [ ] Account suspension
- [ ] Moderation

### Administration

- [ ] Admin profile-review dashboard
- [ ] Admin photo-review interface
- [ ] Member-facing changes-required and rejection experience

### Counselling

- [ ] Counselling features

### Legal and Production Readiness

- [ ] Runtime testing of database-level 18+ submission validation
- [ ] Final Privacy Policy
- [ ] Final Terms of Service
- [ ] Final refund policy
- [ ] Data retention/deletion rules
- [ ] Account-deletion workflow
- [ ] Final matrimonial-data and profile-visibility consent wording
- [ ] Final declaration wording
- [ ] Consent acceptance and withdrawal UI
- [ ] Payment/refund policy
- [ ] Custom SMTP provider
- [ ] Branded production authentication emails
- [ ] Data retention/deletion policy
- [ ] Production Supabase project
- [ ] Production deployment
- [ ] Production security testing

### Database Security Follow-up

- [ ] Dedicated Member A versus Member B cross-account authorization test (deferred)
- [ ] Execute the complete Phase A, Phase 4A, and Phase 4B SQL test suites when a local Docker-based Supabase stack is available
- [ ] Real two-session concurrency tests
- [ ] Storage API integration tests
- [ ] Production security testing

RLS remains enabled on the four Phase A application tables and the Phase 4A
exposed tables. Owner-oriented policies, column-level grants, and the
absence of anonymous matrimonial-table access remain in place. Browser code
does not use the service-role key. The `auth.users` to `public.users`
bootstrap trigger has been live-tested. Phase 4A and Phase 4B static review
and DEV deployment do not replace the deferred runtime tests listed above.

---

## Next Development Milestones

Phase 4C implementation is complete and DEV-tested. Its remaining validation
is listed under **Not Yet Implemented**. Phase numbering and sequencing for
the following work are not finalized; these milestones are proposed:

- **Proposed:** Consent acceptance, declarations, and withdrawal UI
- **Proposed:** Membership payment integration and checkout
- **Proposed:** Final profile submission
- **Proposed:** Public landing page
- **Proposed:** Admin dashboard
- **Proposed:** Member discovery and matchmaking
- **Proposed:** Member interactions and messaging

---

## Development Rule

A feature should only be marked completed after it has been:

1. Implemented
2. Tested locally
3. Validated with lint/build where applicable
4. Security-reviewed where applicable
5. Documented
6. Committed to Git
7. Pushed to the private GitHub repository

Planned functionality must not be presented as implemented functionality.