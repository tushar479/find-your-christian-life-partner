Data Model

Document Purpose
This document defines the planned data model for the Find Your Christian Life Partner application.

It is a design document only. The database tables have not yet been implemented.

The model must support:

Indian Christians and people of Indian origin worldwide
Authentic and manually reviewed profiles
Christian faith and church information
Registration payments
Member search and partner preferences
Interest requests and mutual matching
Private messaging
Consent-based contact sharing
Profile reporting and blocking
Administrative review
Future counselling services
Data-Design Principles
Collect only information necessary for matrimonial matching, verification, safety, payment, or legal compliance.
Separate public profile information from private contact information.
Store verification documents separately from regular profile information.
Never make verification documents visible to other members.
Do not display exact residential addresses on matrimonial profiles.
Do not store payment card numbers or bank information.
Use the payment provider to process and protect payment details.
Reveal contact information only under an approved mutual-consent rule.
Use server-side authorization and database Row Level Security.
Keep administrative review notes private.
Record important consent, verification, payment, and moderation events.
Support account deletion and appropriate data-retention rules.
1. Data Visibility Categories
Every profile field must be assigned a visibility category before implementation.

Public
Information that may be visible without signing in.

Initial recommendation:

Very limited or no individual member information
General platform statistics only
Testimonials only with explicit consent
Approved Members
Information visible to signed-in, approved members.

Examples:

First name or profile display name
Age
Profile photograph
Country
State or province
City or general area
Education
Profession
Denomination
Baptism status
General family background
Partner preferences
Matched Members Only
Information visible only after mutual acceptance.

Possible examples:

Phone number
Additional photographs
Social media details
Preferred contact method
Contact visibility must require an explicit product decision and member consent.

Private
Information visible only to the account owner and authorized system processes.

Examples:

Email address
Exact date of birth
Full legal name
Exact residential address
Account settings
Consent records
Payment references
Administrator Only
Information visible only to authorized administrators.

Examples:

Identity-verification documents
Church and pastor verification details
Administrative review notes
Account risk indicators
Report investigation notes
Suspension reason
Payment review data
Searchable
A field may be used as a search filter without revealing its underlying private value.

Examples:

Age range derived from date of birth
Country
State or province
City
Denomination
Baptism status
Education level
Profession category
Marital status
Languages
Willingness to relocate
2. User Roles
Visitor
A visitor may:

View public pages
Learn how the service works
Review pricing
Review privacy information and terms
Register
Sign in
A visitor may not:

Browse member profiles
View contact information
Access verification information
Access administrative features
Member
A member may:

Manage the member's own profile
Upload photos
Submit verification information
Manage partner preferences
Search approved profiles after becoming eligible
Send interest requests
Accept or decline received interests
Communicate with mutually accepted matches
Report or block another member
Manage privacy and consent settings
Request account deletion
Member access may depend on:

Email verification
Phone verification
Payment status
Profile completion
Verification status
Administrative approval
Account status
Administrator
An administrator may:

Review member profiles
Review verification submissions
Approve or reject profiles
Request corrections
Suspend or delete accounts
Review reported profiles
Review payment status
Manage reference data
Record administrative decisions
Administrative permissions must be checked on the server and in the database. They must not rely only on hiding pages or buttons.

Future Roles
Possible future roles include:

Senior administrator
Profile reviewer
Payment support administrator
Counsellor
Pastor or church verifier
Content administrator
These roles are not part of the initial MVP unless explicitly approved.

3. Core Entities
3.1 User Account
Suggested table name:

user_accounts