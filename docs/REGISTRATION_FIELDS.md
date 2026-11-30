# Member Registration Fields

## Purpose

This document defines the proposed member registration, matrimonial profile, verification, payment, and submission fields for the Find Your Christian Life Partner MVP.

The registration experience should be progressive. Members should be able to save a draft and continue later instead of completing one large form in a single session.

This specification is a design only. The fields and workflows described here have not yet been implemented.

## Visibility Categories

Each field should use one of these visibility categories:

- **Private:** Visible only to the member and authorized system processes.
- **Admin only:** Visible only to authorized administrators for review, moderation, or support.
- **Approved members:** Visible to signed-in members whose accounts and profiles are eligible to browse.
- **Matched members only:** Visible only after a valid match and the required consent condition.
- **Searchable:** Available as a search or filtering criterion without exposing related private values.

---

# Stage 1: Account Creation

Keep initial account creation short.

| Field | Required | Visibility | Notes |
|---|---:|---|---|
| Email address | Yes | Private | Must be verified. |
| Password | Yes | Authentication only | Managed by the authentication provider. |
| Mobile country code | Yes | Private | Used with mobile number. |
| Mobile number | Yes | Private | Must be verified by OTP. |
| Country of residence | Yes | Approved members / Searchable | Also used to localize the experience. |
| Accept Terms of Service | Yes | Private | Store document version and acceptance timestamp. |
| Accept Privacy Policy | Yes | Private | Store document version and acceptance timestamp. |
| Consent to process matrimonial profile data | Yes | Private | Must be separate from optional marketing consent. |

## Account Verification

After signup:

- Verify the email address.
- Verify the mobile number using an OTP.
- Confirm that the member is at least 18 years old.
- Do not allow profile discovery until required verification and approval conditions are met.

---

# Stage 2: Basic Matrimonial Profile

## Identity

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Legal first name | Yes | No | Private / Admin only | Used for verification. |
| Legal middle name | No | No | Private / Admin only | Optional. |
| Legal last name | Yes | No | Private / Admin only | Used for verification. |
| Display first name | Yes | No | Approved members | Display name used on the profile. |
| Date of birth | Yes | Age derived | Private / Admin only | Do not display exact date of birth. |
| Age | Calculated | Yes | Approved members | Calculate from date of birth. |
| Gender | Yes | Yes | Approved members | Final supported values must be approved before implementation. |
| Height | Yes | Yes | Approved members | Store in centimetres; display in local units if desired. |
| Marital status | Yes | Yes | Approved members | Use controlled values. |

## Marital Status Values

- Never married
- Divorced
- Widowed
- Annulled

Additional status and verification requirements should be reviewed before launch.

---

# Stage 3: Location and Indian Background

Current residence must be separate from family or Indian origin.

## Current Residence

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Country | Yes | Yes | Approved members | Use a controlled country list. |
| State or province | Yes | Yes | Approved members | Values may depend on country. |
| City | Yes | Yes | Approved members | General location only. |
| Postal or ZIP code | No | No | Private | Do not return in profile search. |
| Exact street address | No | No | Do not collect for MVP | Not required for matrimonial discovery. |

## Indian Origin

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Person of Indian origin | Yes | Yes | Approved members | Yes or No. |
| Indian state or region of origin | Recommended when applicable | Yes | Approved members | Use a controlled list where possible. |
| District, city, or family region of origin | Optional | Yes | Approved members | Free text or controlled values later. |

Example:

```text
Country: Canada
Province: Ontario
City: Hamilton
Indian Origin: Yes
Indian State or Region: Punjab
Family Region: Gurdaspur
```

---

# Stage 4: Christian Faith Profile

Christian faith information is a central part of the platform and must be collected respectfully and protected appropriately.

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Christian faith confirmation | Yes | No | Approved members | Member confirms Christian faith. |
| Denomination | Yes | Yes | Approved members | Use a controlled list plus Other. |
| Denomination description | Conditional | No | Approved members / Admin | Required when Other is selected. |
| Baptized | Yes | Yes | Approved members | Yes or No. |
| Year baptized | Optional | No | Approved members or Private | Final visibility must be decided. |
| Born into a Christian family | Optional | No | Approved members | Self-reported. |
| Christian since | Optional | No | Approved members | Year or short description. |
| Importance of faith | Yes | Potentially | Approved members | Controlled response plus optional explanation. |
| Personal testimony or faith journey | Yes | No | Approved members | Subject to moderation and length limits. |

## Initial Denomination List

- Catholic
- Pentecostal
- Baptist
- Church of North India (CNI)
- Church of South India (CSI)
- Methodist
- Presbyterian
- Brethren
- Evangelical
- Assemblies of God
- Non-denominational
- Other

The denomination list must be reviewed before implementation and should be maintainable as reference data.

---

# Stage 5: Church Information

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Currently attending a church | Yes | No | Approved members | Yes, No, or Currently looking. |
| Church name | Conditional | No initially | Approved members or Matched only | Final visibility must be decided. |
| Church country | Conditional | Yes | Approved members | Required when attending. |
| Church city | Conditional | No | Approved members | General location only. |
| Years attending current church | Optional | No | Approved members | Numeric range or number. |
| Service attendance frequency | Optional | No | Approved members | Use controlled values. |
| Ministry involvement | Optional | No | Approved members | Yes or No. |
| Ministry description | Conditional | No | Approved members | Required if involvement is Yes. |
| Pastor or church verification available | Optional | No | Approved members / Admin | Indicates willingness, not completed verification. |

## Service Attendance Values

- Weekly
- Most weeks
- A few times per month
- Occasionally
- Currently looking for a church
- Other

Do not collect pastor contact information during the regular profile form. Collect reference details separately, with the member's consent, only when needed for verification.

---

# Stage 6: Education and Career

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Highest education level | Yes | Yes | Approved members | Use controlled values. |
| Degree or qualification | Optional | No | Approved members | Free text. |
| Field of study | Optional | No | Approved members | Free text or reference data later. |
| Occupation category | Yes | Yes | Approved members | Use controlled categories. |
| Job title or profession | Yes | Yes | Approved members | Avoid overly detailed employer information. |
| Employer name | No | No | Private by default | Not needed for initial matching. |
| Employment status | Optional | Yes | Approved members | Use controlled values. |

## Education Values

- High school
- Diploma
- Bachelor's degree
- Master's degree
- Doctorate or PhD
- Professional qualification
- Trade or technical qualification
- Other

## Employment Status Values

- Employed
- Self-employed
- Business owner
- Student
- Homemaker
- Retired
- Other

## Income Recommendation

Do not require annual income for the MVP. If income is introduced later, use optional broad ranges instead of exact salary.

---

# Stage 7: Languages

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Mother tongue | Yes | Yes | Approved members | Single selection. |
| Other languages | Optional | Yes | Approved members | Multiple selections allowed. |

## Initial Language Options

- English
- Punjabi
- Hindi
- Urdu
- Tamil
- Telugu
- Malayalam
- Kannada
- Gujarati
- Marathi
- Bengali
- Other

The list should remain maintainable as reference data.

---

# Stage 8: About the Member

## About Me

**Required**

Suggested prompt:

> Tell us about yourself, your personality, interests, Christian faith, values, and what is important to you in life.

Recommended length:

```text
Minimum: 100 characters
Maximum: 2,000 characters
```

Visibility: Approved members.

## My Faith Journey

**Required**

Suggested prompt:

> Tell us briefly about your Christian faith and your walk with Christ.

Recommended length:

```text
Minimum: 100 characters
Maximum: 2,000 characters
```

Visibility: Approved members.

## Interests and Hobbies

Optional multi-select plus Other:

- Church activities
- Bible study
- Music
- Travel
- Sports
- Fitness
- Reading
- Cooking
- Volunteering
- Outdoor activities
- Movies
- Photography
- Other

Visibility: Approved members.

---

# Stage 9: Family Background

Collect useful matrimonial context without unnecessarily collecting third-party personal information.

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Family's current country or region | Optional | No | Approved members | General location only. |
| Christian family background | Yes | No | Approved members | Controlled response plus optional detail. |
| Parents Christian | Optional | No | Approved members | General indicator only. |
| Number of siblings | Optional | No | Approved members | Numeric value. |
| Family description | Optional | No | Approved members | General background. |
| Family values | Optional | No | Approved members | Free text with length limit. |

Do not collect for normal profile display:

- Parents' full names
- Parents' phone numbers
- Parents' exact addresses
- Siblings' names
- Unnecessary third-party identifiers

---

# Stage 10: Marriage and Lifestyle Information

| Field | Required | Searchable | Visibility | Notes |
|---|---:|---:|---|---|
| Willing to relocate | Yes | Yes | Approved members | Yes, Maybe, or No. |
| Smoking | Recommended | Yes | Approved members | Use controlled values. |
| Alcohol use | Recommended | Yes | Approved members | Use controlled values. |
| Has children | Conditional | Yes | Approved members | Relevant for some marital statuses. |
| Number of children | Conditional | Optional | Approved members | Avoid collecting children's identities. |
| Children living with member | Conditional | Optional | Approved members | Yes, No, or Some. |

## Smoking Values

- Never
- Occasionally
- Yes
- Prefer not to say

## Alcohol Values

- Never
- Occasionally
- Yes
- Prefer not to say

---

# Stage 11: Partner Preferences

Partner preferences should be stored separately from the member's own profile.

## Core Preferences

| Field | Required | Notes |
|---|---:|---|
| Preferred minimum age | Yes | Validate against maximum age. |
| Preferred maximum age | Yes | Validate against minimum age. |
| Preferred countries | Optional | Multiple selections. |
| Preferred states or provinces | Optional | Depends on selected countries. |
| Preferred Indian regions of origin | Optional | Multiple selections. |
| Preferred denominations | Optional | Multiple selections. |
| Baptized partner required | Yes | Yes, No, or Prefer. |
| Preferred marital statuses | Yes | Multiple selections permitted. |
| Preferred education levels | Optional | Multiple selections. |
| Preferred languages | Optional | Multiple selections. |
| Relocation expectation | Optional | Controlled values. |

## Faith Expectations

**Required**

Suggested prompt:

> Describe the Christian faith and values you hope to find in your future spouse.

Recommended limit:

```text
Maximum: 1,500 characters
```

## Other Expectations

**Optional**

Suggested prompt:

> Is there anything else you would like us to know about the kind of life partner you are seeking?

Not every preference should become a hard search filter. Free-text preferences require moderation and must not permit degrading, harassing, or unlawful content.

---

# Stage 12: Photos

## Photo Requirements

- One primary photo is required.
- Allow up to four additional photos.
- Maximum total photos: five.
- Every uploaded photo begins in Pending Review status.
- Only approved photos may appear on approved profiles.

## Photo Metadata

For each photo, record:

- Member identifier
- Private storage path
- Primary-photo indicator
- Display order
- Review status
- Upload timestamp
- Review timestamp
- Rejection reason, if applicable

## Photo Rules

- Use a recent photograph.
- The member must be clearly visible.
- The primary photograph should clearly show the member.
- Do not upload another person's photograph as the member.
- Do not upload sexually explicit content.
- Do not upload misleading, manipulated, or impersonating content.

Photo status values:

- Pending
- Approved
- Rejected
- Removed

---

# Stage 13: Verification

Verification should be separate from the main matrimonial profile form.

Recommended flow:

```text
Profile Complete
      ↓
Verification Submission
      ↓
Administrative Review
```

## Initial Verification Indicators

- Email verified
- Phone verified
- Photo reviewed
- Profile reviewed
- Identity verified, if implemented
- Church verified, if implemented

## Identity Documents

Do not automatically require government identity documents in the first implementation.

Before collecting passports, driver's licences, Aadhaar documents, or similar records, the project must define:

- Why the document is necessary
- Which documents are accepted
- Who can access the document
- How the document is encrypted and delivered to reviewers
- How long the document is retained
- When and how the document is deleted
- What alternative verification is available

Profile payment must not be treated as identity verification.

---

# Stage 14: Payment

Payment should occur through a separate hosted or provider-controlled checkout process.

## Member-Facing Information

Display:

- Registration fee
- Payment currency
- Relevant taxes or fees, when applicable
- Refund policy
- What payment provides
- Clear statement that payment does not guarantee approval

## Payment Record

Store only:

- Member identifier
- Payment provider
- Provider transaction reference
- Amount
- Currency
- Payment status
- Payment date
- Refund status and amount, when applicable

Do not store:

- Card number
- Card security code
- Online banking password
- Complete bank-account credentials

Final international pricing, currency presentation, refund rules, and Canadian settlement design must be approved before payment implementation.

---

# Stage 15: Final Declaration and Submission

Before profile submission, require these confirmations:

```text
[ ] I confirm that the information in my profile is accurate.

[ ] I am registering with a genuine intention to seek a Christian life partner for marriage.

[ ] I understand that false or misleading profiles may be rejected, suspended, or removed.

[ ] I agree to the Terms of Service.

[ ] I acknowledge the Privacy Policy.
```

Primary action:

```text
Submit Profile for Review
```

Store the relevant document versions, declaration acceptance, and submission timestamp.

---

# Profile Approval Workflow

```text
Create Account
      ↓
Verify Email
      ↓
Verify Phone
      ↓
Complete Basic Profile
      ↓
Complete Christian Faith Profile
      ↓
Complete Education and Career
      ↓
Complete Family Background
      ↓
Complete Partner Preferences
      ↓
Upload Photos
      ↓
Complete Required Verification
      ↓
Complete Payment
      ↓
Submit for Review
      ↓
Administrative Review
   ↙          ↓           ↘
Approve   Changes Required   Reject
   ↓
Searchable Profile
```

Payment success alone must never make a profile searchable.

---

# Explicitly Excluded from the MVP

Do not collect these fields in the initial implementation:

- Exact home address
- Exact annual income
- Employer address
- Passport number
- Aadhaar number
- Social Insurance Number or Social Security Number
- Bank-account credentials
- Parents' phone numbers
- Parents' exact addresses
- Siblings' identities
- Pastor contact details unless specifically needed for a consented verification workflow
- Social-media passwords or credentials
- Credit-card details

Do not add caste or community filters to the MVP. The initial matching dimensions should focus on Christian faith, location, life stage, values, language, education, and appropriate matrimonial preferences.

---

# Data Model Adjustment

Private contact details should not be stored in the same table used for normal profile and search responses.

Recommended core structure:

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
```

The separation provides an important security boundary:

```text
profiles
   ↓
Information intended for approved matrimonial browsing

private_contacts
   ↓
Email and phone information
   ↓
Never included in normal profile or search queries
```

---

# Decisions Required Before Implementation

- [ ] Approve required and optional fields.
- [ ] Approve supported gender values and matching rules.
- [ ] Approve minimum age and age-validation policy.
- [ ] Approve marital statuses and any supporting verification.
- [ ] Finalize denomination reference list.
- [ ] Decide whether church name is visible before matching.
- [ ] Decide whether pastor or church verification is required or optional.
- [ ] Decide whether government identity documents will be collected.
- [ ] Define verification-document retention and deletion rules.
- [ ] Finalize registration price, currencies, taxes, and refund policy.
- [ ] Decide whether payment occurs before or after profile submission.
- [ ] Define the exact contact-sharing consent rule.
- [ ] Confirm launch countries and languages.
- [ ] Decide whether parent-managed profiles are out of scope permanently or only for the MVP.
- [ ] Define profile, message, and account deletion-retention rules.
- [ ] Finalize moderation rules for profile text and photos.

---

# Implementation Status

This document describes the proposed MVP registration and profile specification.

Nothing in this document should be treated as implemented until it has been:

1. Reviewed and approved
2. Added to the database design
3. Implemented
4. Tested
5. Recorded in `docs/PROJECT_STATUS.md`
6. Committed to GitHub
