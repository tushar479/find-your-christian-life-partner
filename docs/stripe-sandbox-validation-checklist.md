# Stripe Sandbox Validation Checklist

Use Stripe test mode only. Do not enter live keys or configure live payments.
Complete these scenarios manually against an isolated test account and database.
Record the Stripe event ID, application payment ID, result, and evidence without
including credentials or personal data.

| Scenario | Steps | Expected result | Status / evidence |
|---|---|---|---|
| Successful annual payment | Purchase the quoted 12-month membership using a successful test payment method. | One paid membership payment and one 12-calendar-month membership period; account activation follows approved-profile eligibility. | [ ] |
| Failed payment | Cause a Checkout payment to fail. | Payment remains unverified/failed; no membership is activated and discovery remains unavailable. | [ ] |
| Duplicate webhook | Deliver the same signed event more than once. | The processor recognizes the duplicate; no extra membership period or duplicate refund/dispute record is created. | [ ] |
| Delayed payment | Complete a delayed payment method, then deliver its asynchronous success event. | Checkout completion alone does not activate while unpaid; verified asynchronous success activates once. | [ ] |
| Incorrect billing country | Complete Checkout with a billing country that differs from the quote country. | Payment is recorded for review; membership is not activated. | [ ] |
| Refund | Issue a partial refund and then, if appropriate, a full refund. | Payment status reflects successful refunds; membership entitlement is denied for partially or fully refunded payments. | [ ] |
| Dispute | Create a dispute, then test a won or lost resolution. | An open/lost dispute blocks entitlement; a won dispute restores it only if the payment and billing-country checks still pass. | [ ] |
| Membership activation | Verify a successful, eligible payment for an approved profile. | The account becomes active and exactly one membership period is created. | [ ] |
| Membership expiry | Use a controlled test fixture or clock boundary to pass the membership expiry timestamp. | Query-time entitlement becomes false; the account and approved profile remain intact. | [ ] |
| No automatic renewal | Leave a membership to expire without initiating a new Checkout. | No automatic charge or membership extension occurs; renewal requires a new manual purchase. | [ ] |

