# Product Decisions

## Purpose

This document records approved and proposed product decisions for the Find Your Christian Life Partner MVP.

It prevents developers and AI coding tools from inventing requirements during implementation. A decision marked **Approved** may guide implementation. A decision marked **Proposed** must be reviewed before implementation. A decision marked **Deferred** is outside the MVP.

## Decision Statuses

- **Approved:** Accepted for the MVP.
- **Proposed:** Recommended but still requires confirmation.
- **Open:** No final decision has been made.
- **Deferred:** Not part of the MVP.

---

# 1. Product Scope

| Decision | Status | MVP Direction |
|---|---|---|
| Primary purpose | Approved | Christian matrimonial service for people seriously seeking marriage. |
| Intended community | Approved | Indian Christians and people of Indian origin worldwide. |
| Initial regional focus | Approved | India, especially Punjab and nearby regions, plus the Indian diaspora. |
| Business location | Approved | Operated from Canada. |
| Financial settlement | Approved | Payments should settle to the Canadian business or Canadian bank account. |
| General dating features | Approved | Out of scope. The product is marriage-focused. |
| Marriage counselling | Deferred | Future phase after the matrimonial MVP is established. |
| Native mobile apps | Deferred | Begin with a responsive web application. |

---

# 2. Member Eligibility

| Decision | Status | MVP Direction |
|---|---|---|
| Minimum age | Approved | Members must be at least 18 years old. |
| Christian-faith requirement | Approved | Registration requires confirmation that the applicant is Christian. |
| Geographic eligibility | Approved | Eligible Indian Christians and people of Indian origin may register from supported countries. |
| Marriage intention | Approved | Members must confirm a genuine intention to seek a Christian life partner for marriage. |
| Self-registration | Proposed | Only the individual seeking marriage should create and control the MVP profile. |
| Parent-managed profiles | Deferred | Do not support during the MVP. Reassess after launch. |
| Account per person | Proposed | One active account per person and verified mobile number. |
| Gender | Approved | Supported values are Male and Female. Gender is required. |
| Gender matching | Approved | Male members may discover and send interests to Female members. Female members may discover and send interests to Male members. |
| Looking-for gender | Approved | Do not create a separate looking_for_gender field. Matching eligibility is derived from gender. |
| Gender changes | Approved | After profile approval, gender cannot be changed directly by the member. A correction requires admin review. |
| Matching enforcement | Approved | Matching eligibility must eventually be enforced server-side, not just through frontend filtering. |

---

# 3. Profile Identity and Visibility

| Decision | Status | MVP Direction |
|---|---|---|
| Public member directory | Approved | Individual matrimonial profiles must not be publicly viewable or indexed by search engines. |
| Profile browsing eligibility | Approved | Only eligible, signed-in members may browse approved profiles. |
| Display name | Proposed | Show the member's first name or approved display first name. |
| Legal name | Approved | Keep private and use only for verification and administration. |
| Exact date of birth | Approved | Keep private. Display calculated age only. |
| Exact residential address | Approved | Do not collect for the MVP. |
| City and state/province | Approved | May be visible and searchable. |
| Email address | Approved | Private. Never return in normal search or profile responses. |
| Mobile number | Approved | Private until the contact-sharing rule is satisfied. |
| Employer name | Proposed | Optional and private by default. |
| Exact annual income | Approved | Do not collect for the MVP. |
| Profile visibility | Approved | Only active, approved profiles may appear in search. |
| Temporary profile hiding | Open | Decide whether members may pause discovery without deleting the account. |

---

# 4. Christian Faith and Church Information

| Decision | Status | MVP Direction |
|---|---|---|
| Denomination | Approved | Required and searchable. Use a controlled list plus Other. |
| Baptism status | Approved | Required and searchable. |
| Baptism year | Proposed | Optional and not searchable. |
| Personal testimony | Approved | Required and visible to approved members after moderation. |
| Faith expectations for partner | Approved | Required in partner preferences. |
| Church attendance status | Approved | Required. |
| Church city, state/province and country | Approved | General church location may be visible to approved members. |
| Exact church name before matching | Approved | Keep the exact church name private before matching and do not make it searchable. |
| Exact church name after matching | Approved | After a match, a member may explicitly choose whether to share the exact church name. |
| Ministry involvement | Approved | Optional and visible to approved members. |
| Pastor contact in main profile | Approved | Do not collect in the normal profile form. |
| Church/pastor verification | Approved | Optional for the initial MVP and consent-based. |
| Pastor and church verification details | Approved | Pastor name, phone, email, reference details and verification notes are never member-visible and are admin-only. |

## Church-Name Visibility

The denomination and baptism status are visible to approved members and searchable. General church location, such as city, state/province and country, may be visible. The exact church name remains private before matching and is not searchable. After a match, exact church-name sharing requires an explicit member choice.

---

# 5. Registration and Onboarding Order

## Approved MVP Flow

```text
Create Account
      ↓
Verify Email
      ↓
Verify Mobile
      ↓
Complete Profile
      ↓
Complete Faith Profile
      ↓
Complete Partner Preferences
      ↓
Upload Photos
      ↓
Preview Completed Profile
      ↓
Pay Registration Fee
      ↓
Submit for Administrative Review
      ↓
Approved / Changes Required / Rejected
      ↓
Approved Profile Becomes Searchable
```

| Decision | Status | MVP Direction |
|---|---|---|
| Progressive registration | Approved | Use a multi-step form with Save and Continue Later. |
| Email verification | Approved | Required. |
| Mobile verification | Approved | Required. |
| Payment before profile completion | Approved | Do not charge before the applicant completes the profile requirements. |
| Profile preview before payment | Approved | The applicant must be able to preview the completed profile before payment. |
| Payment before admin review | Approved | Collect payment after profile completion but before final administrative review. |
| Payment guarantees approval | Approved | No. Payment does not guarantee approval or verification. |
| Search before approval | Approved | Not allowed. |
| Profile re-review after major edits | Proposed | Material changes to identity, faith, photos, or marital status should return to review. |

---

# 6. Profile Verification

| Decision | Status | MVP Direction |
|---|---|---|
| Email verification | Approved | Mandatory. |
| Mobile verification | Approved | Mandatory using OTP. |
| Photo review | Approved | Mandatory before photos become visible. |
| Manual profile review | Approved | Mandatory before the profile becomes searchable. |
| Payment as verification | Approved | Payment is not proof of identity or authenticity. |
| Government ID collection | Approved | Government-issued ID is not mandatory for the initial MVP. Do not build government-ID document upload yet. |
| Identity verification provider | Open | Identity verification may later use a reputable third-party verification provider rather than permanently storing government-ID documents ourselves. |
| Enhanced identity verification | Approved | May be requested for suspected impersonation, duplicate-account fraud, conflicting information or another legitimate verification concern. |
| Church verification | Approved | Optional for the MVP and consent-based. |
| Pastor reference | Approved | Optional, consent-based, and handled separately from profile creation. |
| Verification badge wording | Approved | Show specific verified attributes, not one vague fully verified badge. |

## Approved Verification Indicators

- Email Verified
- Mobile Verified
- Photos Reviewed
- Profile Reviewed
- Identity Verified, only when actually completed
- Church Reference Verified, only when actually completed

Do not use a vague claim such as "100% Verified Person." Profile review does not guarantee character, compatibility, or safety.

---

# 7. Photos

| Decision | Status | MVP Direction |
|---|---|---|
| Primary photo | Approved | Required. |
| Additional photos | Approved | Allow up to four additional photos. |
| Maximum photos | Approved | Five total. |
| Photo moderation | Approved | All photos require review before display. |
| Public photo access | Approved | Do not expose member photos publicly. |
| Photo storage | Approved | Use controlled object storage with access policies. |
| Photo download prevention | Proposed | Remove obvious download controls, while acknowledging screenshots cannot be fully prevented. |

---

# 8. Search and Discovery

## Approved Initial Search Fields

- Age range
- Country
- State or province
- City
- Indian state or region of origin
- Denomination
- Baptism status
- Marital status
- Education level
- Language
- Willingness to relocate

| Decision | Status | MVP Direction |
|---|---|---|
| Search visibility | Approved | Return only active and approved profiles. |
| Gender and matching eligibility | Approved | Apply the approved Male/Female matching rules on the server for discovery and interest sending. |
| Blocked users | Approved | Exclude blocked relationships from both members' discovery results. |
| Private fields | Approved | Never return private contact or verification fields in search responses. |
| Caste/community filters | Approved | Do not include in the MVP. |
| AI compatibility score | Deferred | Do not implement in the MVP. |
| Saved searches | Deferred | Reassess after core search works. |
| Profile recommendations | Deferred | Begin with filters and recent/appropriate approved profiles. |

---

# 9. Interests and Matching

| Decision | Status | MVP Direction |
|---|---|---|
| Interest eligibility | Approved | Only active, approved members may send interests. |
| Gender interest eligibility | Approved | Male members may send interests only to Female members, and Female members may send interests only to Male members. |
| Duplicate pending interests | Approved | Not allowed. |
| Introductory message | Proposed | Permit one short, moderated message with the interest. |
| Interest statuses | Approved | Pending, Accepted, Declined, and Withdrawn. |
| Match creation | Approved | Create a match when the recipient accepts an eligible interest. |
| Decline reason | Approved | Do not require or reveal a private decline reason. |
| Repeated requests after decline | Proposed | Prevent immediate repeat requests; final cooldown or permanent rule remains open. |
| Match closure | Proposed | Either member may close a match. |

---

# 10. Messaging and Contact Sharing

| Decision | Status | MVP Direction |
|---|---|---|
| Messaging eligibility | Approved | Messaging is available only to members in an active match. |
| Messaging location | Approved | Use in-app messaging before sharing direct contact details. |
| Phone visibility during registration and browsing | Approved | Phone numbers remain private during registration, profile browsing, interests and initial matching. |
| Phone automatically visible after match | Approved | Do not automatically reveal phone numbers when an interest is accepted. Accepting an interest creates a match only. |
| Contact-sharing rule | Approved | Each matched member has a separate Share My Contact action and must separately consent before that member's phone number becomes visible. |
| Mutual consent | Approved | Unlock both phone numbers only after both matched members explicitly consent. |
| Contact-sharing consent record | Approved | Record timestamps for each member's consent and for contact unlocking. |
| Consent withdrawal | Open | Decide what happens after contact details have already been viewed. |
| Blocking effect | Approved | Blocking immediately stops new messages, interests, profile access, and application-level contact access. |
| Video calling | Deferred | Not part of the MVP. |

## Approved Contact-Sharing Rule

```text
Active Match
      ↓
In-App Conversation
      ↓
Member A selects Share My Contact
      ↓
Member B selects Share My Contact
      ↓
Both phone numbers become visible to the matched pair
```

Before consent, the interface must explain that the platform cannot retrieve a phone number from another person after that person has viewed or saved it. The interface must also clearly explain that the platform cannot retract information already viewed, copied, or saved by another person.

---

# 11. Blocking, Reporting, and Safety

| Decision | Status | MVP Direction |
|---|---|---|
| Blocking | Approved | Members may block another member without giving the blocked member a reason. |
| Reporting | Approved | Members may report authenticity, fraud, harassment, money requests, privacy, or safety concerns. |
| Requesting money | Proposed | Prohibit members from soliciting loans, gifts, investments, remittances, or emergency payments. |
| Admin review | Approved | Reports are visible only to authorized administrators and the reporting member's status view. |
| Emergency handling | Open | Define escalation language and local emergency-resource guidance before launch. |
| Background checks | Open | Do not claim or imply background checks unless a real process is implemented. |

---

# 12. Registration Fee and Payments

| Decision | Status | MVP Direction |
|---|---|---|
| India reference price | Approved | INR 1,000 is the proposed India launch registration price and is not a hardcoded global price. |
| International price | Open | The application must support amount and currency separately for international pricing. Define local prices or currency conversion rules before launch. |
| Payment processor | Proposed | Start with a Canadian payment setup; evaluate Stripe for global cards and an India-specific option if local payment conversion requires it. |
| Settlement location | Approved | Canada. |
| Pricing model | Proposed | One-time registration payment for the MVP. |
| Subscription | Deferred | Do not implement recurring plans initially. |
| Abandoned registration charge | Approved | No charge if registration is abandoned before payment. |
| Accidental or technical charge | Approved | Refund or otherwise correct an accidental duplicate charge or payment caused by a technical failure. |
| Rejected profile refund | Approved | A good-faith applicant rejected because the service determines the applicant is not eligible should normally receive a full registration-fee refund. |
| Approved member refund | Approved | An approved member who simply changes their mind normally does not receive a refund, subject to final Terms and applicable law. |
| Misconduct and disputes | Open | Fraud, impersonation, intentional material misrepresentation, chargebacks and other misconduct require a separate final policy before production launch. |
| Final refund terms | Approved | Final consumer-facing refund terms must be legally reviewed before accepting production payments. |
| Payment credentials | Approved | Card and banking credentials must never be stored by the application. |
| Taxes | Open | Obtain Canadian accounting advice before production payments. |

## Required Payment Statement

Before payment, tell the applicant:

- The amount and currency
- Whether taxes are included
- The refund conditions
- That payment does not guarantee profile approval
- That payment does not prove identity or authenticity

---

# 13. Launch Countries and Languages

| Decision | Status | MVP Direction |
|---|---|---|
| Global eligibility | Approved | Design the data model for members worldwide. |
| Operational launch scope | Proposed | Begin with India and Canada, then expand after testing payments, support, privacy, and moderation. |
| Additional priority countries | Proposed | United States, United Kingdom, and Australia. |
| Interface language | Proposed | English for the initial MVP. |
| Punjabi interface | Deferred | Strong candidate for a later phase. |
| Hindi interface | Deferred | Strong candidate for a later phase. |
| Member-written profile language | Proposed | Permit supported-language text only when moderation can handle it reliably. |

---

# 14. Privacy and Data Separation

| Decision | Status | MVP Direction |
|---|---|---|
| Public profile data | Approved | Store separately from private contact information. |
| Public web visibility | Approved | Visitors may access landing pages, how-it-works, safety and verification information, pricing, registration and login. Individual matrimonial profiles must not be publicly viewable or indexed. |
| Private contacts | Approved | Use a dedicated `private_contacts` table. |
| Verification data | Approved | Keep separate from member-facing profile data. |
| Payment credentials | Approved | Never store card or banking credentials in the application database. |
| Access enforcement | Approved | Use server-side checks and database Row Level Security. |
| Administrator access | Approved | Limit to authorized administrative purposes. |
| Audit trail | Proposed | Record profile approvals, rejections, suspensions, and other important admin actions. |
| Sensitive logs | Approved | Do not place identity documents, contact details, passwords, or payment credentials in application logs. |

---

# 15. Account and Data Lifecycle

| Decision | Status | MVP Direction |
|---|---|---|
| Account deletion request | Approved | Members must be able to request account deletion. |
| Immediate hard deletion | Proposed rejected | Use a controlled deletion workflow to address fraud, disputes, safety, and legal retention requirements. |
| Profile visibility after deletion request | Proposed | Hide the profile promptly while the deletion process runs. |
| Verification-document retention | Open | Define a short, purpose-based retention period before collecting documents. |
| Message retention | Open | Define retention for active, closed, blocked, and deleted accounts. |
| Payment records | Open | Retain only as required for accounting, tax, refunds, disputes, and legal obligations. |
| Married member outcome | Proposed | Provide a profile closure reason such as Married or Found a Match, without public detail unless the member consents. |
| Inactive profiles | Open | Define reminders, expiry, and re-verification after prolonged inactivity. |

---

# 16. Administration

| Decision | Status | MVP Direction |
|---|---|---|
| Admin area | Approved | Separate protected admin experience. |
| Admin-role assignment | Approved | Must not be editable by normal members or exposed through client-side controls. |
| Profile review | Approved | Approve, reject, or request changes. |
| Photo review | Approved | Approve or reject each photo. |
| Suspension | Approved | Admin may suspend for policy, authenticity, fraud, privacy, or safety concerns. |
| Permanent deletion | Proposed | Restrict to authorized senior administrators or controlled system workflows. |
| Admin notes | Approved | Private and never visible to members unless copied into a separate member-facing message. |
| Admin audit | Proposed | Record reviewer, decision, reason category, and timestamp. |

---

# 17. Deferred Features

The following are outside the MVP unless this document is updated:

- AI compatibility scores
- Video calling
- Native mobile applications
- Parent-managed profiles
- Pastor portal
- Church administration portal
- Marriage counselling videos
- Counsellor appointment booking
- Multiple subscription plans
- Marketing automation
- Paid profile promotion
- Public success stories without explicit consent

---

# 18. Decisions Required Before Database Implementation

The following items must be resolved before finalizing the production schema and policies:

- [x] Supported gender values and matching rules
- [ ] Display-name format
- [x] Exact church-name visibility
- [x] Whether church or pastor verification is optional or required
- [x] Whether government identity documents will be collected
- [ ] Identity-verification method or provider
- [ ] Verification-document retention and deletion rules
- [x] Final onboarding position of payment
- [ ] International pricing and supported currencies
- [ ] Refund policy for fraud, misconduct and chargebacks
- [ ] Consent withdrawal after contact details have been viewed
- [ ] Operational launch countries
- [ ] Initial interface and moderation languages
- [ ] Repeat-interest rule after a decline
- [ ] Temporary profile-hiding feature
- [ ] Message retention and deletion rules
- [ ] Inactive-profile expiry or re-verification policy
- [ ] Emergency and serious-safety-report process

---

# 19. Change Control

When a product decision changes:

1. Update this file.
2. Update `docs/REGISTRATION_FIELDS.md` if registration is affected.
3. Update `docs/DATA_MODEL.md` if data storage is affected.
4. Update `docs/PROJECT_STATUS.md` when implementation begins or finishes.
5. Update privacy and terms documents when member rights or data use is affected.
6. Commit the documentation change separately or with the related implementation.

## Implementation Rule

A proposed or open decision must not be treated as approved merely because it appears in this document.

Developers and AI coding tools should implement only decisions marked **Approved**, unless the implementation task explicitly includes approval of a proposed decision.
