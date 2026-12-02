# Project Status

Last updated: December 1, 2026

## Current Phase

Phases 1, 2, and 3 of member onboarding and the read-only Profile Summary /
Review are implemented, live-tested, committed, and pushed to GitHub.

Phase 1 — Completed  
Phase 2 — Completed  
Phase 3 — Completed
Profile Summary / Review — Completed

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
review. The next development milestone is **Pre-submission workflow design**.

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

### Phase 1 Onboarding

- [x] Implemented, live-tested, and committed Basic Information
- [x] Implemented, live-tested, and committed Location & Indian Background
- [x] Added application-level 18+ validation
- [x] Added a mobile verification notice; OTP verification is not implemented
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
- [x] Marks the mobile number **Private** and **Not verified**, and states
  “Phone verification has not yet been completed.”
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

- [ ] Consent/version persistence
- [ ] Final declaration
- [ ] Final profile submission

### Phone Verification

- [ ] OTP provider
- [ ] Phone verification
- [ ] Verified-phone status

### Profile Photos

- [ ] Photo upload UI
- [ ] Private photo storage
- [ ] Storage buckets
- [ ] Primary photo
- [ ] Additional photos
- [ ] Photo review
- [ ] Photo approval/rejection

### Verification

- [ ] Profile verification workflow
- [ ] Identity verification
- [ ] Church/pastor verification
- [ ] Manual admin review
- [ ] Profile approval
- [ ] Church-reference verification
- [ ] Identity-verification strategy
- [ ] Verification badges

Government-ID upload is not part of the initial implementation unless separately approved.

### Payments

- [ ] Payment-provider integration
- [ ] Registration payment
- [ ] International pricing
- [ ] Canadian settlement
- [ ] Payment records
- [ ] Refund workflow
- [ ] Payment webhook processing

### Matching

- [ ] Public/member discovery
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

- [ ] Admin profile review
- [ ] Profile approval
- [ ] Final profile submission

### Counselling

- [ ] Counselling features

### Legal and Production Readiness

- [ ] Database-level 18+ enforcement
- [ ] Final Privacy Policy
- [ ] Final Terms of Service
- [ ] Final refund policy
- [ ] Data retention/deletion rules
- [ ] Account-deletion workflow
- [ ] Terms of Service acceptance persistence
- [ ] Privacy Policy acceptance persistence
- [ ] Matrimonial-data consent persistence
- [ ] Consent and document-version persistence design
- [ ] Profile-photo privacy and Storage design
- [ ] Phone OTP provider and configuration
- [ ] Payment/refund policy
- [ ] Custom SMTP provider
- [ ] Branded production authentication emails
- [ ] Data retention/deletion policy
- [ ] Production Supabase project
- [ ] Production deployment
- [ ] Production security testing

### Database Security Follow-up

- [ ] Dedicated Member A versus Member B cross-account authorization test (deferred)
- [ ] Execute the complete Phase A database test suite when a local Docker-based Supabase stack is available

RLS remains enabled on the four Phase A application tables. Owner-oriented
policies, column-level grants, and the absence of anonymous matrimonial-table
access remain in place. Browser code does not use the service-role key. The
`auth.users` to `public.users` bootstrap trigger has been live-tested. The
dedicated Member A versus Member B authorization test remains deferred.

---

## Next Development Milestone

### Pre-submission workflow design

The next milestone is to design—not implement—the workflow:

`Profile Summary` → `Phone Verification` → `Profile Photos` →
`Terms / Privacy / Consent` → `Registration Payment` →
`Final Declaration` → `Submit for Review` → `Admin Review`

Before implementation begins, the design must define:

- Step sequencing and the conditions to move between steps
- Required database additions
- Required external providers
- Privacy and security rules
- Failure and retry behavior
- Payment and refund behavior
- Profile-status transitions

Profile Summary is the existing starting point; each subsequent workflow
step remains unimplemented. This milestone is design only. Final profile
submission remains incomplete.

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