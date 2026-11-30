# Data Model

## Purpose

This document defines the proposed MVP data model for Find Your Christian Life Partner.

The application is intended to connect Indian Christians and people of Indian origin worldwide who are seriously seeking marriage.

This document is a design only. The database has not yet been implemented.

## Design Principles

1. Keep the MVP database simple.
2. Collect only information required for matchmaking, verification, safety, or payment.
3. Do not publicly display exact residential addresses.
4. Do not publicly display phone numbers or email addresses.
5. Keep verification documents private.
6. Do not store card numbers or banking credentials.
7. Require administrative approval before profiles become searchable.
8. Use database and server authorization, not only hidden UI controls.
9. Add complexity only when the application actually requires it.

## User Roles

### Visitor

Can:
- View the public website
- Learn about the service
- Register
- Sign in

Cannot browse member profiles.

### Member

Can eventually:
- Create and edit a matrimonial profile
- Upload photos
- Submit verification information
- Search approved profiles
- Set partner preferences
- Send and receive matrimonial interests
- Accept or decline interests
- Communicate with matches
- Block or report members

### Administrator

Can:
- Review profiles
- Review verification information
- Approve or reject profiles
- Request corrections
- Suspend users
- Review reports
- View payment status

Administrator access must be enforced by the server and database.

## Core Tables

### 1. users

Stores account-level information.

Possible fields:
- id
- auth_user_id
- role
- account_status
- email_verified
- phone_verified
- created_at
- updated_at

Roles:
- member
- admin

Account statuses:
- pending
- active
- suspended
- deleted

Authentication credentials should primarily be managed by the authentication provider rather than duplicated here.

### 2. profiles

Stores the member's matrimonial profile. This initially combines personal, location, family, Christian-faith, and private contact information while access rules keep private fields protected.

#### Personal Information

Possible fields:
- user_id
- display_name
- date_of_birth
- gender
- height_cm
- marital_status
- mother_tongue
- languages
- education_level
- education_details
- occupation
- about_me

Age should be calculated from date of birth rather than permanently stored.

#### Location and Indian Background

Possible fields:
- country_of_residence
- state_province
- city
- originally_from_india
- indian_state_of_origin
- indian_city_or_region_of_origin
- willing_to_relocate

Exact residential address should not form part of the searchable profile.

#### Christian Faith

Possible fields:
- denomination
- baptized
- church_name
- church_city
- church_country
- years_at_church
- ministry_involvement
- testimony
- faith_importance

Some church information may later receive different visibility rules.

#### Family Information

Possible fields:
- family_background
- family_christian_background
- number_of_siblings
- family_values

Avoid collecting unnecessary personal information about parents and siblings.

#### Private Contact Information

Possible fields:
- email
- phone_country_code
- phone_number

These fields must not be returned as part of normal member-profile searches.

#### Profile Workflow

Possible fields:
- profile_status
- completion_percentage
- approved_at
- created_at
- updated_at

Profile statuses:
- draft
- incomplete
- verification_pending
- under_review
- changes_required
- approved
- rejected
- suspended

Only approved profiles should appear in member search.

### 3. partner_preferences

Stores matchmaking preferences.

Possible fields:
- user_id
- minimum_age
- maximum_age
- preferred_countries
- preferred_states
- preferred_indian_regions
- preferred_denominations
- baptized_required
- preferred_marital_statuses
- preferred_education
- preferred_languages
- relocation_preference
- faith_expectations
- other_preferences

Not every preference needs to become a hard search filter.

### 4. photos

Stores profile-photo metadata.

Possible fields:
- id
- user_id
- storage_path
- is_primary
- display_order
- review_status
- created_at

Photo statuses:
- pending
- approved
- rejected

The actual image should live in controlled object storage. Only approved photographs should appear on approved profiles.

### 5. verifications

Tracks verification activity.

Possible fields:
- id
- user_id
- verification_type
- status
- storage_path
- submitted_at
- reviewed_at
- reviewed_by
- member_message
- admin_notes

Verification types may include:
- email
- phone
- identity
- profile
- photo
- church
- pastor_reference

Statuses:
- pending
- under_review
- changes_required
- approved
- rejected

Verification documents must remain private. Members must never be able to access another member's verification documents.

We should decide what identity documents are actually necessary before implementing document uploads.

### 6. payments

Tracks registration payments.

Possible fields:
- id
- user_id
- provider
- provider_payment_id
- amount
- currency
- status
- paid_at
- refunded_at
- created_at

Statuses:
- pending
- paid
- failed
- refunded

Payment providers handle actual card or bank information.

The application must never store:
- Card numbers
- Card security codes
- Banking passwords

Payment does not mean a member is verified.

### 7. interests

Represents a matrimonial request from one member to another.

Possible fields:
- id
- sender_user_id
- recipient_user_id
- status
- message
- created_at
- responded_at

Statuses:
- pending
- accepted
- declined
- withdrawn

Rules:
- Only approved members can send interests.
- Members cannot send interests to blocked users.
- Duplicate pending interests should not be allowed.
- Acceptance may create a match.

### 8. matches

Represents a mutual matrimonial connection.

Possible fields:
- id
- user_one_id
- user_two_id
- status
- matched_at
- user_one_contact_consent
- user_two_contact_consent
- contact_unlocked_at

Statuses:
- active
- closed
- blocked

Contact information should only become available when the approved consent condition is satisfied.

### 9. messages

Stores messages between matched members.

Possible fields:
- id
- match_id
- sender_user_id
- message_text
- sent_at
- read_at

Rules:
- Only members belonging to the match can access messages.
- Suspended or blocked members should not be able to send new messages.
- Messaging exists only between eligible matched members.

For the initial MVP, a separate conversations table is unnecessary because each match can represent one conversation.

### 10. blocks

Records member blocking.

Possible fields:
- id
- blocker_user_id
- blocked_user_id
- created_at

Blocking should prevent:
- Profile discovery between the members
- Interests
- Messaging
- Contact sharing

### 11. reports

Records member safety or authenticity reports.

Possible fields:
- id
- reporter_user_id
- reported_user_id
- category
- description
- status
- admin_notes
- created_at
- resolved_at

Possible categories:
- fake_profile
- harassment
- request_for_money
- suspected_fraud
- misrepresentation
- inappropriate_content
- privacy_concern
- safety_concern
- other

## Reference Data

Initially keep reference data minimal.

The first useful controlled lists may include:
- countries
- denominations
- marital statuses
- education levels
- languages

Additional reference tables should be introduced only when required.

## Basic Relationships

```text
user
├── profile
├── partner_preferences
├── photos
├── verifications
├── payments
├── interests
├── matches
├── messages
├── blocks
└── reports
```

Matrimonial flow:

```text
Member A
   ↓
Interest
   ↓
Member B accepts
   ↓
Match
   ↓
Messaging
   ↓
Mutual contact-sharing consent
   ↓
Contact information unlocked
```

## Searchable Fields

The initial search should potentially support:
- Age range
- Country
- State or province
- City
- Indian region of origin
- Denomination
- Baptism status
- Marital status
- Education
- Language
- Willingness to relocate

Only approved and active profiles should appear. Blocked relationships must be excluded. Private fields must never be returned by search.

## Important Decisions Before Implementation

- [ ] Mandatory profile fields
- [ ] Optional profile fields
- [ ] Minimum member age
- [ ] Whether exact church name is visible before matching
- [ ] Whether pastor/church verification is required or optional
- [ ] Identity-verification process
- [ ] Whether identity documents need to be stored at all
- [ ] Verification-document retention period
- [ ] Registration fee and currency rules
- [ ] Refund policy
- [ ] Contact-sharing rules
- [ ] Launch countries
- [ ] Launch languages
- [ ] Whether only individuals can create profiles
- [ ] Whether parent-managed profiles will ever be allowed
- [ ] Account and message deletion/retention rules

## Deferred Features

Do not design database tables for these during the initial MVP:
- Counselling videos
- Counsellor appointments
- Pastor portal
- Church portal
- AI matchmaking scores
- Video calling
- Native mobile applications
- Multiple subscription plans
- Marketing notifications

These can be added after the matrimonial MVP is working.

## Implementation Status

This document describes the proposed MVP design.

Nothing described here should be considered implemented until it has been:

1. Approved
2. Implemented
3. Tested
4. Added to PROJECT_STATUS.md
5. Committed to GitHub
