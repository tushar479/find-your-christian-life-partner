# Supabase Schema Outline

## Purpose

This document translates the approved MVP product rules into a proposed Supabase architecture for Find Your Christian Life Partner.

It is a technical design document only. No database objects, policies, storage buckets, functions, or triggers described here are considered implemented until they are created through reviewed migrations, tested, and recorded in `docs/PROJECT_STATUS.md`.

## Source Documents

Implementation must remain aligned with:

- `README.md`
- `docs/PRODUCT_DECISIONS.md`
- `docs/REGISTRATION_FIELDS.md`
- `docs/DATA_MODEL.md`
- `docs/PROJECT_STATUS.md`

If these documents conflict, resolve the conflict before implementation. Do not let application code silently establish a new product rule.

---

# 1. Architecture Principles

1. Use Supabase Auth for authentication identities and sessions.
2. Use PostgreSQL tables for application data.
3. Enable Row Level Security on every table exposed through the Supabase Data API.
4. Revoke unnecessary `anon` and `authenticated` privileges instead of relying only on policies.
5. Keep the Supabase `service_role` key server-side only.
6. Separate member-facing profile data from private contact, verification, payment, moderation, and administrative data.
7. Do not make matrimonial profiles available to anonymous users.
8. Allow only active, approved, eligible members to browse member profiles.
9. Use controlled database functions for sensitive actions such as accepting interests, creating matches, and unlocking contact details.
10. Use private Storage buckets for profile photos and verification files.
11. Store secrets only in environment variables or approved secret-management facilities.
12. Manage schema changes through version-controlled SQL migrations, not undocumented dashboard edits.
13. Test grants and RLS policies for every role and operation before production.
14. Use soft deletion where temporary retention is required, followed by a documented deletion process.
15. Avoid storing government identity documents until an approved verification and retention design exists.

---

# 2. Proposed Schemas

## `public`

Contains application tables and safe database functions used by the web application.

Proposed tables:

```text
users
profiles
private_contacts
partner_preferences
photos
verifications
payments
interests
matches
messages
blocks
reports
admin_audit_log
```

## `private`

Optional non-exposed schema for highly sensitive operational data and internal helper objects.

Possible future uses:

- Payment webhook events
- Internal fraud signals
- Verification-provider metadata
- Security-event records
- Administrative support details

Do not expose the `private` schema through the Data API.

## Supabase-managed schemas

Supabase manages schemas such as:

```text
auth
storage
```

Do not modify Supabase-managed tables directly unless the official platform design explicitly supports the change.

---

# 3. Authentication Model

Supabase Auth owns the authentication identity in:

```text
auth.users
```

Application-specific account data belongs in:

```text
public.users
```

## `public.users`

One row per authenticated account.

| Column | Suggested type | Null? | Notes |
|---|---|---:|---|
| id | `uuid` | No | Primary key and foreign key to `auth.users.id`. |
| role | enum/text | No | `member` or `admin`; default `member`. |
| account_status | enum/text | No | `pending`, `active`, `suspended`, `deletion_requested`, `deleted`. |
| email_verified_at | `timestamptz` | Yes | Application mirror if required; Auth remains authoritative. |
| phone_verified_at | `timestamptz` | Yes | Application mirror if required; Auth remains authoritative. |
| last_login_at | `timestamptz` | Yes | Optional application metadata. |
| created_at | `timestamptz` | No | Default `now()`. |
| updated_at | `timestamptz` | No | Updated automatically. |
| deleted_at | `timestamptz` | Yes | Soft-deletion timestamp. |

## Account creation

Proposed flow:

1. User signs up through Supabase Auth.
2. A security-definer trigger or controlled server action creates `public.users` with:
   - `id = auth.users.id`
   - `role = member`
   - `account_status = pending`
3. The client must never be permitted to assign or update `role`.
4. Admin elevation must occur through a controlled, audited administrative process.

## Required constraints

- `users.id` references `auth.users.id`.
- `role` uses approved values only.
- `account_status` uses approved values only.
- Normal members cannot change `role`, approval state, suspension state, or deletion timestamps.

---

# 4. Core Tables

## 4.1 `profiles`

Purpose: member-facing matrimonial profile and approval workflow.

### Identity and presentation

| Column | Suggested type | Notes |
|---|---|---|
| user_id | `uuid` | Primary key; references `users.id`. |
| display_first_name | `text` | Member-visible after approval. |
| date_of_birth | `date` | Private input; exact value must not be returned through browse/search functions. |
| gender | enum/text | `male` or `female` for MVP. |
| height_cm | `smallint` | Validated range required. |
| marital_status | enum/text | Controlled values. |
| profile_headline | `text` | Optional short introduction. |
| about_me | `text` | Moderated member-visible content. |
| faith_journey | `text` | Moderated member-visible content. |

### Location and origin

| Column | Suggested type | Notes |
|---|---|---|
| country_code | `text` | ISO country code. |
| state_province | `text` | Member-visible/searchable. |
| city | `text` | Member-visible/searchable. |
| postal_code | `text` | Private; consider moving to `private_contacts` if collected. |
| is_of_indian_origin | `boolean` | Required. |
| indian_state_of_origin | `text` | Nullable when not applicable. |
| indian_region_of_origin | `text` | Optional. |
| willing_to_relocate | enum/text | `yes`, `maybe`, `no`. |

### Faith and church

| Column | Suggested type | Notes |
|---|---|---|
| denomination_code | `text` | Controlled reference value. |
| denomination_other | `text` | Required when denomination is `other`. |
| baptized | `boolean` | Member-visible/searchable. |
| baptism_year | `smallint` | Optional and not searchable initially. |
| born_in_christian_family | `boolean` | Optional. |
| faith_importance | enum/text | Controlled values. |
| attends_church | enum/text | `yes`, `no`, `looking`. |
| church_name | `text` | Private before matching; never part of standard profile search. |
| church_country_code | `text` | General location may be visible. |
| church_state_province | `text` | General location may be visible. |
| church_city | `text` | General location may be visible. |
| years_at_church | `smallint` | Optional. |
| attendance_frequency | enum/text | Controlled values. |
| ministry_involvement | `boolean` | Optional. |
| ministry_description | `text` | Optional, moderated. |

### Education, career, language, family, and lifestyle

| Column | Suggested type | Notes |
|---|---|---|
| education_level_code | `text` | Controlled reference value. |
| education_details | `text` | Optional. |
| field_of_study | `text` | Optional. |
| occupation_category_code | `text` | Controlled reference value. |
| occupation_title | `text` | Member-visible. |
| employment_status | enum/text | Optional controlled value. |
| mother_tongue_code | `text` | Controlled reference value. |
| languages | `text[]` | Controlled codes where possible. |
| interests | `text[]` | Controlled codes plus optional Other text. |
| family_country_code | `text` | Optional. |
| christian_family_background | `text` | Moderated. |
| parents_christian | `boolean` | Optional. |
| number_of_siblings | `smallint` | Optional. |
| family_description | `text` | Optional, moderated. |
| family_values | `text` | Optional, moderated. |
| smoking | enum/text | Controlled values. |
| alcohol_use | enum/text | Controlled values. |
| has_children | `boolean` | Conditional. |
| number_of_children | `smallint` | Conditional; never collect children's identities. |
| children_living_with_member | enum/text | Conditional. |

### Workflow

| Column | Suggested type | Notes |
|---|---|---|
| profile_status | enum/text | `draft`, `incomplete`, `payment_pending`, `under_review`, `changes_required`, `approved`, `rejected`, `suspended`. |
| completion_percentage | `smallint` | Optional derived/cache value from 0 to 100. |
| submitted_at | `timestamptz` | Final submission timestamp. |
| approved_at | `timestamptz` | Set only by authorized admin workflow. |
| approved_by | `uuid` | References authorized admin account. |
| rejection_reason_to_member | `text` | Member-visible explanation. |
| created_at | `timestamptz` | Default `now()`. |
| updated_at | `timestamptz` | Updated automatically. |

### Important design rule

Do not expose the raw `profiles` row directly for member discovery because it contains private fields such as exact date of birth and church name.

Use one of these patterns:

1. A restricted SQL function returning only approved member-visible columns, or
2. A carefully designed view plus RLS/security-invoker behavior.

Preferred initial approach: a parameterized `search_profiles` database function that returns an explicit safe column list.

---

## 4.2 `private_contacts`

Purpose: isolate legal-name and contact information from normal profile queries.

| Column | Suggested type | Notes |
|---|---|---|
| user_id | `uuid` | Primary key; references `users.id`. |
| legal_first_name | `text` | Owner/admin only. |
| legal_middle_name | `text` | Optional. |
| legal_last_name | `text` | Owner/admin only. |
| email | `text` | Private; consider Auth as source of truth. |
| phone_country_code | `text` | Private. |
| phone_number | `text` | Private. |
| postal_code | `text` | Optional/private. |
| created_at | `timestamptz` | Default `now()`. |
| updated_at | `timestamptz` | Updated automatically. |

No authenticated member may directly select another member's `private_contacts` row.

Mutual contact disclosure should use a controlled function that returns only the matched pair's allowed contact fields after validating both consent timestamps.

---

## 4.3 `partner_preferences`

Purpose: matching and search preferences.

| Column | Suggested type | Notes |
|---|---|---|
| user_id | `uuid` | Primary key; references `users.id`. |
| minimum_age | `smallint` | Must be at least 18. |
| maximum_age | `smallint` | Must be greater than or equal to minimum. |
| preferred_country_codes | `text[]` | Optional. |
| preferred_states_provinces | `text[]` | Optional. |
| preferred_indian_regions | `text[]` | Optional. |
| preferred_denomination_codes | `text[]` | Optional. |
| baptized_partner_requirement | enum/text | `required`, `preferred`, `not_required`. |
| preferred_marital_statuses | `text[]` | Controlled values. |
| preferred_education_levels | `text[]` | Optional. |
| preferred_language_codes | `text[]` | Optional. |
| relocation_expectation | enum/text | Optional. |
| faith_expectations | `text` | Required, moderated. |
| other_preferences | `text` | Optional, moderated. |
| created_at | `timestamptz` | Default `now()`. |
| updated_at | `timestamptz` | Updated automatically. |

Do not add `looking_for_gender`; eligible gender is derived from the approved product rule.

---

## 4.4 `photos`

Purpose: metadata for profile-photo files stored in Supabase Storage.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| user_id | `uuid` | References `users.id`. |
| storage_path | `text` | Private bucket object path. |
| is_primary | `boolean` | One approved primary photo per profile. |
| display_order | `smallint` | 1 through 5. |
| review_status | enum/text | `pending`, `approved`, `rejected`, `removed`. |
| rejection_reason_to_member | `text` | Optional. |
| reviewed_by | `uuid` | Admin identifier. |
| reviewed_at | `timestamptz` | Review timestamp. |
| created_at | `timestamptz` | Upload timestamp. |

Required constraints:

- Maximum five active photos per member.
- Maximum one primary photo per member.
- Only approved photos may appear in browsing results.
- Storage object access must be protected separately from table access.

---

## 4.5 `verifications`

Purpose: verification status and administrative review, without forcing government-ID storage into the MVP.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| user_id | `uuid` | Member being verified. |
| verification_type | enum/text | `email`, `phone`, `photo`, `profile`, `identity`, `church_reference`. |
| status | enum/text | `pending`, `under_review`, `changes_required`, `approved`, `rejected`, `expired`. |
| provider | `text` | Optional future provider. |
| provider_reference | `text` | Private/admin only. |
| storage_path | `text` | Nullable; do not use for government ID until approved. |
| member_message | `text` | Explanation visible to the owner. |
| admin_notes | `text` | Admin only. |
| submitted_at | `timestamptz` | Optional. |
| reviewed_at | `timestamptz` | Optional. |
| reviewed_by | `uuid` | Admin identifier. |
| expires_at | `timestamptz` | Optional. |
| created_at | `timestamptz` | Default `now()`. |

Members may see their verification types, statuses, and member-facing messages but never internal notes or another member's detailed verification row.

Member-facing profile badges should be derived from approved verification records and use exact labels such as `Mobile Verified` or `Profile Reviewed`.

---

## 4.6 `payments`

Purpose: registration-payment state without storing payment credentials.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| user_id | `uuid` | Paying member. |
| provider | `text` | Payment provider. |
| provider_customer_id | `text` | Private. |
| provider_payment_id | `text` | Unique provider transaction reference. |
| amount_minor | `bigint` | Amount in smallest currency unit. |
| currency | `char(3)` | ISO currency code such as `INR`, `CAD`, `USD`. |
| status | enum/text | `created`, `pending`, `paid`, `failed`, `cancelled`, `refunded`, `partially_refunded`, `disputed`. |
| payment_type | enum/text | `registration` initially. |
| paid_at | `timestamptz` | Optional. |
| refunded_at | `timestamptz` | Optional. |
| refund_amount_minor | `bigint` | Optional. |
| created_at | `timestamptz` | Default `now()`. |
| updated_at | `timestamptz` | Updated automatically. |

Rules:

- Client users may read only their own limited payment status.
- Clients may not set `paid`, `refunded`, or provider identifiers.
- Payment status changes must come from verified provider webhooks or trusted server-side code.
- Store raw webhook payloads only if required and then in a protected schema with a retention policy.

---

## 4.7 `interests`

Purpose: matrimonial interest from one approved member to another.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| sender_user_id | `uuid` | Sender. |
| recipient_user_id | `uuid` | Recipient. |
| status | enum/text | `pending`, `accepted`, `declined`, `withdrawn`. |
| introductory_message | `text` | Optional, short, moderated. |
| created_at | `timestamptz` | Default `now()`. |
| responded_at | `timestamptz` | Optional. |
| withdrawn_at | `timestamptz` | Optional. |

Required constraints:

- Sender and recipient must differ.
- Prevent duplicate pending interests for the same pair/direction.
- Both accounts must be active.
- Both profiles must be approved.
- Gender pairing must satisfy the approved MVP rule.
- Neither member may have blocked the other.
- Members should create/respond/withdraw through controlled functions rather than unrestricted updates.

---

## 4.8 `matches`

Purpose: represent mutual connection and contact-sharing consent.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| user_one_id | `uuid` | Canonically ordered member ID. |
| user_two_id | `uuid` | Canonically ordered member ID. |
| source_interest_id | `uuid` | Accepted interest. |
| status | enum/text | `active`, `closed`, `blocked`, `under_review`. |
| matched_at | `timestamptz` | Match timestamp. |
| user_one_contact_consent_at | `timestamptz` | Nullable. |
| user_two_contact_consent_at | `timestamptz` | Nullable. |
| contact_unlocked_at | `timestamptz` | Set when both consent. |
| closed_at | `timestamptz` | Optional. |
| created_at | `timestamptz` | Default `now()`. |

Required constraints:

- `user_one_id < user_two_id` or another canonical ordering rule.
- One active canonical match per member pair.
- Matching and contact-consent timestamps must be set through controlled functions.
- Accepting an interest creates a match transactionally.

---

## 4.9 `messages`

Purpose: in-app messaging between active matched members.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| match_id | `uuid` | References `matches.id`. |
| sender_user_id | `uuid` | Must be one of the matched members. |
| message_text | `text` | Length limit and moderation rules required. |
| sent_at | `timestamptz` | Default `now()`. |
| read_at | `timestamptz` | Nullable. |
| deleted_by_sender_at | `timestamptz` | Optional local deletion marker. |
| moderation_status | enum/text | Optional: `visible`, `held`, `removed`. |

Rules:

- Only active match participants may read messages.
- Only an active match participant may send as themselves.
- Blocking, suspension, or match closure prevents new messages.
- Users cannot update message authorship or content after sending.
- Read receipts should use a controlled update path.

---

## 4.10 `blocks`

Purpose: prevent profile access and interaction between members.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| blocker_user_id | `uuid` | Authenticated member creating the block. |
| blocked_user_id | `uuid` | Other member. |
| created_at | `timestamptz` | Default `now()`. |
| removed_at | `timestamptz` | Nullable if unblocking is supported. |

Required constraints:

- A member cannot block themselves.
- Only one active block per ordered pair.
- A block in either direction prevents discovery, profile access, interests, new messages, and application-level contact access.

---

## 4.11 `reports`

Purpose: safety, authenticity, fraud, privacy, and conduct reports.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| reporter_user_id | `uuid` | Reporting member. |
| reported_user_id | `uuid` | Reported member. |
| category | enum/text | Controlled category. |
| description | `text` | Private report details. |
| status | enum/text | `submitted`, `under_review`, `action_taken`, `dismissed`, `closed`. |
| assigned_admin_id | `uuid` | Nullable. |
| admin_notes | `text` | Admin only. |
| resolution_to_reporter | `text` | Optional limited update. |
| created_at | `timestamptz` | Default `now()`. |
| resolved_at | `timestamptz` | Nullable. |

Reporter and reported member must differ. The reported member must not be able to read the report or reporter identity through member APIs.

---

## 4.12 `admin_audit_log`

Purpose: append-only audit trail for consequential administrative actions.

| Column | Suggested type | Notes |
|---|---|---|
| id | `uuid` | Primary key. |
| admin_user_id | `uuid` | Admin performing the action. |
| action_type | `text` | Approve, reject, suspend, photo review, report resolution, etc. |
| target_table | `text` | Affected entity type. |
| target_id | `uuid` | Affected record. |
| reason_code | `text` | Controlled value where possible. |
| member_message | `text` | Optional member-facing message snapshot. |
| internal_notes | `text` | Admin only. |
| created_at | `timestamptz` | Default `now()`. |

Members cannot read or write this table. Normal admins should not update or delete past audit records.

---

# 5. Reference Data

Begin with a small number of controlled reference tables or version-controlled seed data:

```text
ref_countries
ref_indian_regions
ref_denominations
ref_marital_statuses
ref_education_levels
ref_occupation_categories
ref_languages
ref_report_categories
```

Reference rows should have:

- Stable code
- Display label
- Active flag
- Sort order
- Optional locale-ready label key

Anonymous access is not required unless the public registration UI needs the list before authentication. If anonymous access is allowed, grant read-only access to explicitly safe reference tables only.

---

# 6. Storage Buckets

## `profile-photos`

Recommended visibility: private.

Object-path convention:

```text
{user_id}/{photo_id}/{filename}
```

Rules:

- Owner may upload only under their own `user_id` path.
- Owner may view their own pending or rejected photos.
- Approved members may view another member's approved photos only through an authorized signed URL or controlled delivery function.
- Admin reviewers may access photos for review.
- Owner cannot mark a photo approved.
- Deleting/replacing a primary photo may require profile re-review.

## `verification-files`

Do not create or use this bucket for government IDs until the verification design is approved.

If later enabled:

- Private bucket only.
- Owner may upload only to their own path.
- Owner cannot enumerate or access another member's files.
- Only authorized reviewers may obtain short-lived signed URLs.
- Access should be logged where practical.
- Retention and automatic deletion must be implemented before production use.

---

# 7. Row Level Security Matrix

RLS must be enabled on every table exposed through the Data API. Grants and policies must both be reviewed.

Legend:

- **Own:** authenticated member's own row(s)
- **Eligible:** active, approved, matching-eligible, and not blocked
- **Participant:** member belongs to the interest/match/message relation
- **Admin:** verified application administrator

| Table | Anonymous | Member SELECT | Member INSERT | Member UPDATE | Member DELETE | Admin |
|---|---|---|---|---|---|---|
| `users` | None | Own limited row | Controlled signup/trigger | Own safe fields only | No direct delete | Authorized management |
| `profiles` | None | Own raw row; other profiles only via safe search/profile function | Own | Own editable fields before/subject to review | No direct hard delete | Review and status actions |
| `private_contacts` | None | Own only; mutual contact via controlled function | Own | Own | No direct hard delete | Restricted support/verification |
| `partner_preferences` | None | Own only | Own | Own | Own if permitted | Limited support |
| `photos` | None | Own metadata; other approved photo IDs via safe profile response | Own | Own non-review fields | Own subject to workflow | Review/manage |
| `verifications` | None | Own limited status/message | Controlled owner submission | Owner limited; no review fields | No | Review/manage |
| `payments` | None | Own limited status | No direct client insert unless controlled | No | No | Server/webhook/admin |
| `interests` | None | Participant only | Controlled function | Controlled response/withdraw functions | No | Investigation support |
| `matches` | None | Participant only | System-controlled | Controlled consent/closure functions | No | Investigation support |
| `messages` | None | Active participant | Active participant through policy/function | Read marker only through controlled path | No hard delete | Restricted safety review |
| `blocks` | None | Blocker owns row | Blocker | Blocker may remove if supported | Blocker if supported | Safety support |
| `reports` | None | Reporter sees limited status only | Reporter | No direct update | No | Review/manage |
| `admin_audit_log` | None | None | None | None | None | Read/append according to role |

---

# 8. Security Helper Functions

Use carefully reviewed PostgreSQL functions for repeated authorization rules. Security-definer functions must set a safe `search_path`, qualify object names, expose the minimum required behavior, and not accept a user ID when `auth.uid()` can be used.

Possible helpers:

```text
is_admin()
is_active_member()
is_approved_member()
is_blocked(member_a, member_b)
is_matching_eligible(member_a, member_b)
is_match_participant(match_id)
can_view_profile(target_user_id)
can_send_interest(target_user_id)
can_message(match_id)
can_view_contact(match_id)
```

Do not expose internal helper functions more broadly than necessary.

---

# 9. Controlled Business Functions

## `search_profiles(...)`

Returns only an explicit safe column list.

Must enforce:

- Requester is authenticated, active, and approved.
- Target account is active.
- Target profile is approved.
- Target satisfies Male/Female MVP matching eligibility.
- Neither member has blocked the other.
- Requested filters are validated.
- Exact date of birth, church name, contact fields, admin data, and verification details are excluded.
- Age is calculated from date of birth without returning date of birth.

## `get_profile(profile_user_id)`

Returns a safe member-visible profile only if `can_view_profile` succeeds.

May include exact verification badge labels derived from approved records, but not verification-provider references or admin notes.

## `send_interest(recipient_user_id, message)`

Validates all interest rules and creates one pending interest transactionally.

## `respond_to_interest(interest_id, response)`

Recipient only. On acceptance:

1. Validate both member states again.
2. Update the interest.
3. Create the canonical match in the same transaction.
4. Prevent duplicate active matches.

## `withdraw_interest(interest_id)`

Sender only while pending.

## `share_contact(match_id)`

Sets only the caller's consent timestamp. When both consent timestamps exist, sets `contact_unlocked_at`.

The caller must not be able to set the other member's consent.

## `get_unlocked_contacts(match_id)`

Returns limited contact information only when:

- Caller is a match participant.
- Match is active.
- Both consent timestamps exist.
- `contact_unlocked_at` is set.
- No active block exists in either direction.
- Neither account is suspended/deleted.

## `create_block(target_user_id)`

Creates a block and immediately affects discovery, interests, messaging, and contact access.

## `submit_report(target_user_id, category, description)`

Creates a private report without exposing reporter identity to the reported member.

---

# 10. Admin Authorization

Do not trust a client-supplied role or route name.

Recommended design:

- Store application role in `public.users` or approved custom claims.
- Check role server-side and in database policies/functions.
- Keep service-role operations in secure server code only.
- Never put `SUPABASE_SERVICE_ROLE_KEY` in browser-exposed environment variables.
- Separate member-facing messages from private admin notes.
- Write consequential admin actions to `admin_audit_log`.

Potential future admin roles:

```text
admin
senior_admin
profile_reviewer
safety_reviewer
payment_support
```

Only `member` and `admin` are needed initially unless operational separation is required before launch.

---

# 11. Matching Eligibility Rule

For the approved MVP:

```text
male member -> female profiles
female member -> male profiles
```

No `looking_for_gender` field is required.

Matching eligibility must be applied in:

- Profile search
- Direct profile view
- Interest creation
- Interest acceptance revalidation
- Match creation

Gender changes after profile approval require an administrative correction workflow and re-review.

---

# 12. Church-Name Privacy Rule

Before contact sharing or another later approved consent event:

Member-visible:

- Denomination
- Baptism status
- General church city/state/country
- Ministry involvement, if supplied

Not member-visible:

- Exact church name
- Pastor name
- Pastor phone/email
- Church-reference contact
- Verification communications
- Admin notes

Exact church name may be shared later only through an explicit approved workflow. Do not include it in standard search/profile functions.

---

# 13. Contact-Sharing Rule

A match does not automatically reveal phone numbers.

Required sequence:

```text
Interest accepted
      ↓
Active match
      ↓
In-app messaging
      ↓
Member One consents
      ↓
Member Two consents
      ↓
contact_unlocked_at is set
      ↓
Limited contact details become available to both participants
```

Store:

```text
user_one_contact_consent_at
user_two_contact_consent_at
contact_unlocked_at
```

Do not use one client-editable `show_phone` flag.

Blocking or account suspension must prevent application-level contact retrieval even if consent existed previously. The application must acknowledge that already viewed/copied information cannot be retrieved from another person.

---

# 14. Payment Integration Boundary

The database records payment state but does not process card credentials.

Recommended flow:

```text
Completed profile
      ↓
Server creates provider checkout/payment session
      ↓
Member pays on provider-controlled interface
      ↓
Provider sends signed webhook
      ↓
Server verifies webhook
      ↓
Server updates payments table
      ↓
Paid member may submit for admin review
```

Requirements:

- Use `amount_minor` plus `currency`; never hardcode INR as the only currency.
- Make webhook processing idempotent.
- Use unique provider event/payment identifiers.
- Do not accept browser claims that payment succeeded.
- Define refunds and disputes before production launch.

---

# 15. Indexes and Constraints

Candidate indexes:

```text
users(account_status)
profiles(profile_status, gender, country_code)
profiles(denomination_code, baptized)
profiles(marital_status, education_level_code)
profiles(indian_state_of_origin)
photos(user_id, review_status, display_order)
verifications(user_id, verification_type, status)
payments(user_id, status)
interests(sender_user_id, status)
interests(recipient_user_id, status)
matches(user_one_id, user_two_id, status)
messages(match_id, sent_at)
blocks(blocker_user_id, blocked_user_id)
blocks(blocked_user_id, blocker_user_id)
reports(reported_user_id, status)
```

Candidate unique/partial constraints:

- One `profiles` row per user.
- One `private_contacts` row per user.
- One `partner_preferences` row per user.
- At most one active primary photo per user.
- At most one pending interest for a given sender/recipient pair.
- One canonical active match per pair.
- One active block per ordered pair.
- Unique provider payment identifier where not null.

Validate:

- Minimum age is at least 18 at registration/submission.
- `minimum_age <= maximum_age`.
- Height and text lengths are reasonable.
- Conditional fields match their parent answer.
- Sender/recipient and blocker/blocked IDs differ.
- Array sizes and values are bounded.

---

# 16. Triggers and Derived Data

Potential triggers:

- Create `public.users` after successful Auth signup.
- Maintain `updated_at` timestamps.
- Write selected admin actions to `admin_audit_log`.
- Optionally mark approved profiles for re-review after material changes.

Avoid unnecessary triggers for business workflows that are clearer in explicit transactional functions.

Do not store age as a permanently maintained value. Calculate age from date of birth in safe database functions or server code.

---

# 17. Realtime

Realtime may later support in-app messages and notifications.

Before enabling Realtime for a table:

- Confirm RLS protects subscription results.
- Publish only necessary tables/events.
- Do not publish private contact, payment, verification, or admin tables.
- Test blocked, suspended, and non-participant users.

Initial recommendation: enable Realtime only for `messages` after core authorization tests pass.

---

# 18. Testing Requirements

Create automated database tests for at least these identities:

```text
anonymous visitor
pending member
active but unapproved member
approved male member
approved female member
blocked member pair
matched pair without contact consent
matched pair with one-sided consent
matched pair with mutual consent
suspended member
administrator
```

Test each operation:

- Select
- Insert
- Update
- Delete
- Function execution
- Storage upload/read/delete
- Realtime subscription, if enabled

Critical negative tests:

- Anonymous user cannot browse profiles.
- Unapproved member cannot browse or send interests.
- Member cannot fetch another member's `private_contacts`.
- Member cannot read raw date of birth or exact church name through discovery.
- Member cannot assign admin role.
- Member cannot approve their own profile or photo.
- Male member cannot send an interest to another male member in the MVP.
- Female member cannot send an interest to another female member in the MVP.
- Blocked members cannot discover/message/view contacts.
- Match does not reveal phone numbers automatically.
- One-sided contact consent reveals no phone numbers.
- Mutual consent reveals only the matched pair's approved contact fields.
- Message outsider cannot read or send messages.
- Browser cannot mark a payment paid.
- Reported member cannot discover reporter identity.

Use local Supabase migrations and database tests where practical. Run tests before applying migrations to production.

---

# 19. Migration Strategy

Recommended sequence:

1. Initialize Supabase CLI in the repository.
2. Create a local Supabase development environment.
3. Add schema through timestamped SQL migrations.
4. Add reference seed data separately.
5. Add grants and RLS policies in the same reviewed migration set.
6. Add database functions and tests.
7. Reset and rebuild the local database from migrations.
8. Test application flows locally.
9. Create a separate hosted development project.
10. Link and deploy migrations to development.
11. Complete security testing.
12. Create production only after the development design is stable.

Do not use production as the first testing environment.

---

# 20. Environment Variables

Expected application variables may include:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
```

Rules:

- Publishable/anon key may be used by the browser only with correct RLS.
- Service-role key is server-only.
- Never commit `.env.local` or secret values.
- Keep `.env.example` with variable names but no secrets.
- Use separate keys/projects for local, development, and production environments.

Exact variable names should follow the installed Supabase client version and official documentation at implementation time.

---

# 21. Open Technical Decisions

Resolve before implementation where applicable:

- [ ] Whether member-safe profile access uses SQL functions, security-invoker views, or both.
- [ ] Whether application roles use `public.users.role`, JWT custom claims, or both.
- [ ] Whether email/phone are duplicated in `private_contacts` or fetched from Auth server-side.
- [ ] Referral or identity-verification provider.
- [ ] Verification-file retention and deletion automation.
- [ ] Exact profile fields that trigger re-review after editing.
- [ ] Message retention and deletion strategy.
- [ ] Whether users may unblock and how prior interests/matches behave.
- [ ] Contact consent withdrawal behavior after contact has been revealed.
- [ ] Payment provider and webhook event model.
- [ ] International pricing source and currency configuration.
- [ ] Whether Supabase Realtime is used for MVP messaging.
- [ ] Admin role granularity before launch.
- [ ] Backup, restore, and incident-response procedures for production.

---

# 22. Implementation Phases

## Phase A: Foundation

- Supabase local setup
- Auth integration
- `users`
- `profiles`
- `private_contacts`
- `partner_preferences`
- Reference data
- Initial RLS and tests

## Phase B: Profile review

- Photos and private Storage
- Verifications
- Admin review workflow
- Audit log
- Approved-profile search function

## Phase C: Payments

- Payments table
- Provider checkout
- Signed webhook processing
- Submission eligibility
- Refund-status handling

## Phase D: Matching

- Interests
- Matches
- Blocks
- Safe direct profile access
- Transactional functions

## Phase E: Communication and safety

- Messages
- Contact-sharing consent
- Reports
- Safety moderation
- Optional Realtime after authorization testing

---

# 23. Implementation Status

This document is an outline and has not been implemented.

Before implementation:

1. Review this design against `docs/PRODUCT_DECISIONS.md`.
2. Resolve any material conflicts or open decisions.
3. Confirm table and column names.
4. Produce reviewed SQL migrations.
5. Add grants, RLS policies, Storage policies, and database tests.
6. Update `docs/PROJECT_STATUS.md` as each phase is completed.
7. Commit documentation and implementation changes to GitHub.
