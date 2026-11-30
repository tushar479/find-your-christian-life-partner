# Project Status

Last updated: November 30, 2026

## Current Phase

Phase 2 onboarding is implemented, live-tested, fixed, and committed.

The current onboarding boundary is Education & Career. The overall member
profile is not complete. Phase 3 onboarding is the next development milestone.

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

The live-tested onboarding flow is:

`/onboarding/basic` → `/onboarding/location` → `/onboarding/faith` →
`/onboarding/church` → `/onboarding/education`

Education is the current onboarding boundary; this does not mean the overall
member profile is complete.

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

- [ ] Family & Lifestyle
- [ ] Partner Preferences UI (the `public.partner_preferences` table exists)
- [ ] Full Profile Summary / Review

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

- [ ] Member discovery
- [ ] Search filters
- [ ] Interest requests
- [ ] Accept/decline interests
- [ ] Mutual matches
- [ ] Matching
- [ ] Blocking and reporting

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
- [ ] Data-retention policy
- [ ] Final data deletion policy
- [ ] Account-deletion workflow
- [ ] Consent/version persistence
- [ ] Custom SMTP provider
- [ ] Production authentication email templates
- [ ] Production Supabase project
- [ ] Production deployment
- [ ] Security testing

### Database Security Follow-up

- [ ] Dedicated Member A versus Member B cross-account authorization test
- [ ] Execute the complete Phase A database test suite when a local Docker-based Supabase stack is available

---

## Next Development Milestone

### Phase 3: Onboarding

1. Family & Lifestyle
2. Partner Preferences

After Phase 3:

1. Read-only Profile Summary / Review
2. Account profile-setup card/integration

Final profile submission is not the next step.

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