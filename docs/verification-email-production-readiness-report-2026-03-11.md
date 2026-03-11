# Verification Email System Production Readiness Report (March 11, 2026)

## Scope
This report covers what is required for Rora Main signup verification emails to send to real user inboxes in production.

## Executive Summary
The verification code flow is implemented and functional.  
Current environment behavior is not production-ready for real inbox delivery because email sender configuration is missing.

Current behavior:
- `POST /rora/main/auth/signup/start` works.
- Verification codes are generated, stored, and validated.
- With no email sender env configured, the backend runs in dev log mode and prints codes to server logs.
- Real sending mode (`resend`) is implemented and works only when a valid Resend key is configured.

## Current Code Path (Verified)
Core files:
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/authOnboardingService.js`
- `backend-logic/roraArch/services/emailSender.js`

Flow:
1. `POST /rora/main/auth/signup/start`
2. Validate email + password
3. Create `pending_signups` row
4. Generate 6-digit code
5. Hash/store code in `email_verification_codes`
6. Send email via `sendVerificationEmail(...)`
7. Return `signupToken` (never returns code)
8. `POST /rora/main/auth/signup/verify-email` validates hash and marks email verified

## Required Production Environment Variables
Set these in backend production environment:

```env
EMAIL_SENDER_MODE=resend
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx
EMAIL_FROM_ADDRESS=no-reply@mail.yourdomain.tld
```

Notes:
- `EMAIL_SENDER_MODE=resend` switches from dev logging to real API sends.
- `RESEND_API_KEY` must be a valid Resend API key. Arbitrary values will fail.
- `EMAIL_FROM_ADDRESS` must be a sender on a domain/subdomain verified in Resend.
- Domain does not need to be `.com`; any valid domain TLD works (`.io`, `.app`, `.net`, country TLDs, etc.).

## Domain and Sender Requirements
To send at production scale:
1. Own or control a domain/subdomain.
2. Verify it in Resend dashboard.
3. Add DNS records requested by Resend (DKIM/SPF as provided by Resend setup flow).
4. Use a matching sender like `no-reply@mail.yourdomain.tld`.

Testing-only option:
- `onboarding@resend.dev` can be used for limited testing but is not the final production sender strategy.

## Production Setup Steps
1. Create/generate Resend API key with sending permissions.
2. Verify domain in Resend and complete DNS.
3. Set backend env vars listed above.
4. Restart backend service.
5. Run smoke test with a real inbox.
6. Confirm code is received and accepted by `/auth/signup/verify-email`.
7. Monitor for `503 email_sender_not_configured` and Resend API errors.

## Validation Plan
### A. API smoke test for send
Request:
- `POST /rora/main/auth/signup/start`
- Body: `{ "email": "real_user@domain.tld", "password": "StrongPass123!" }`

Expected:
- `200 OK`
- Response includes `signupToken`
- Real email arrives in inbox

### B. API smoke test for verification
Request:
- `POST /rora/main/auth/signup/verify-email`
- Body: `{ "signupToken": "...", "code": "123456" }`

Expected:
- `200 OK`
- `message: "Email verified"`

### C. Negative tests
- Wrong code -> `400 code_invalid`
- Expired code -> `410 code_expired`
- Missing Resend key in resend mode -> `503 email_sender_not_configured`

## Operational Checks and Alerts
Monitor these signals:
- Spike in `code_invalid` responses
- Spike in `code_expired` responses
- Any `503 email_sender_not_configured`
- Any provider-side send failures
- Signup drop-off between `signup/start` and `verify-email`

## Security and Reliability Gaps to Address
1. Remove secret logging in backend startup:
   - `backend-logic/server.js` currently logs `SESSION_SECRET` (`console.log("SS:", process.env.SESSION_SECRET)`).
2. Ensure `.env` secrets are not committed to repo history.
3. Rotate exposed keys/secrets if previously committed.
4. Keep code verification attempt/rate limits under review (currently in-memory, resets on restart).
5. Consider moving rate limiting to Redis/shared store for multi-instance production.

## Recommended Production Hardening (Next Pass)
1. Add transactional email template versioning and branded HTML templates.
2. Add resend/retry strategy for transient provider failures.
3. Add provider delivery status webhooks and event logging.
4. Add admin diagnostics endpoint for sender mode/config health (without exposing secrets).
5. Add automated integration test for signup email flow in staging.

## Go-Live Checklist
- [ ] `EMAIL_SENDER_MODE=resend` set in prod runtime
- [ ] Valid `RESEND_API_KEY` set
- [ ] Verified sender domain configured in Resend
- [ ] `EMAIL_FROM_ADDRESS` matches verified domain/subdomain
- [ ] Backend restarted with new env
- [ ] End-to-end smoke test passed (send + verify)
- [ ] Secrets logging removed from startup logs
- [ ] Monitoring/alerting in place for signup email failures

