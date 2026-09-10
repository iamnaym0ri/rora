# OAuth account linking and login flows

Date: September 10, 2026
Status: Implemented and locally verified; not pushed or deployed.
Final verification base: `1c87893e` plus the OAuth changes listed below.

## Result

A Google or Discord sign-in with a verified email matching an existing Rora account now offers a one-time connection confirmation on the login page. The person confirms the existing Rora password and, if enabled, Rora's email second factor. Only then is the provider identity associated with the existing account. The account ID, password hash, creation method, profile, memberships and content remain intact. Future sign-ins can use either the password or the connected provider.

This is identity linking, not a merger of two independent accounts or a conversion that disables password login. Provider identity remains the first lookup on subsequent OAuth logins, even if its email changes.

Previously, matching-email sign-ins were refused with instructions to sign in separately and use Settings to connect the provider. That authenticated Settings route remains available.

## Login scenarios

| Starting situation | Flow after this change |
| --- | --- |
| Existing password account; first Google/Discord sign-in; matching verified provider email | Provider authorization → connection notice with email prefilled → existing Rora password → Rora email code if enabled → association with the same account → normal account gates/destination. |
| Provider already connected | Provider authorization → existing provider-ID lookup → Rora email code if enabled → same account. No repeated password confirmation and no duplicate account. |
| Ordinary email/username and password sign-in | Password check → Rora email code if enabled → normal account gates/destination. Existing OAuth connections remain available. |
| Account originally created through OAuth, with a password subsequently set through recovery | Either the correct password or its connected provider signs into the same account. A password mismatch offers the known provider and password-reset route without claiming password login is disabled. |
| OAuth-only account; connecting a second provider; no known Rora password | Sign in through the already-connected provider and connect the second provider in Settings. Alternatively set a password through the existing recovery flow, then restart the matching-email connection confirmation. The new confirmation never guesses ownership or discards an existing identity. |
| Provider email missing or not explicitly verified | No email-based linking proposal. A matching but unverified email retains the authenticated Settings-link instructions. A missing email cannot identify an existing account by email. An already-connected provider can still authenticate by its stable provider ID. |
| OAuth login with no linked identity and no matching account | No account is silently created from the login action. Rora offers the existing signup path. |
| Deliberate new OAuth signup | Existing availability/waitlist and birthday eligibility checks → pending profile → existing profile and current legal-document completion → session. The new linking branch does not replace these signup requirements. |
| Wrong password or code | Error, no new association, no authenticated session from that attempt. Existing rate limits remain in force. |
| Cancelled/expired connection | Cancellation clears the server-side proposal and pending second factor. Ordinary password login can continue without linking. Expired requests must restart OAuth. The frontend claims a connection only when the backend actually returns `linkedProvider`. |
| Provider already belongs to another Rora account, or this account already has a different identity from that provider | Connection refused. No identity transfer and no replacement. Concurrent attempts for the same provider identity and same user are idempotent; conflicting unique-key races are refused. |
| Returning account missing a birthday or current legal acceptance | After identity authentication, the existing birthday and legal gates still apply. Linking is not age verification or legal acceptance, and does not itself alter acceptance records. |

The requested safe destination is preserved through the connection and code steps; otherwise the existing app destination is used. Refreshing the code-entry page restores the pending challenge from the server session. “Start over” clears it on the server as well as in the UI.

## Security and data handling

- Provider email verification must be the Boolean `true`. Missing verification and string values such as `"false"` do not default to verified. Empty provider subjects are rejected before lookup/signup.
- The provider callback already uses Passport's session-backed OAuth state protection. A matching email alone never authorizes the association.
- The proposal is restricted to the browser's server session and has a ten-minute validity window. It contains the target ID, provider/subject/email and a random 256-bit confirmation token. No provider access/refresh tokens or connector snapshots are added to this proposal.
- The context GET returns only the provider label key, matching email, confirmation token, expiry and a pending-second-factor Boolean, with `Cache-Control: no-store`. It exposes no provider subject or target account ID.
- The existing password endpoint accepts an optional bounded confirmation token. Only after password and account-state checks succeed is the proposal marked confirmed. Completing a link is deferred until final session establishment, including second-factor verification when required. Session rotation remains in place.
- Existing-identity OAuth sign-in previously skipped Rora's email second factor. It now honors the same enabled setting as password sign-in.
- The cancel endpoint uses the existing global CSRF middleware. Login retains its identifier and IP throttles; code verification retains its attempt limits.
- The persistent change is an association in the existing `oauth_identities` table through the existing model methods. No schema migration, historical-account backfill, production database write or retired database access was performed.
- Expiry limits use of the proposal; this is not a claim that an untouched session row is physically deleted at ten minutes. Ordinary session storage/expiry still applies.

Requiring existing-account proof is intentional. Google documents that a verified third-party email claim can become stale, and recommends a password or other challenge when Google is not authoritative for the mailbox: [Google backend authentication guidance](https://developers.google.com/identity/sign-in/web/backend-auth). Discord's email verification field is a Boolean: [Discord User Resource](https://docs.discord.com/developers/resources/user).

## Files

- `backend-logic/roraArch/services/oauthAccountLinkService.js`: proposal, consent, expiry, completion and conflict handling.
- `backend-logic/roraArch/services/authOnboardingService.js`: matching-email proposals and second-factor check for linked OAuth identities.
- `backend-logic/roraArch/services/identityService.js` and `accountSecurityService.js`: password/second-factor completion and optional connection result.
- `backend-logic/roraArch/mainController.js`, `schemas/loginSchema.js`, `contracts/oauthContracts.js`: routes, validation and strict provider claims.
- `rora-frontend/src/pages/Login.jsx`, `src/Auth.jsx`, `src/main/utils/oauthErrorCopy.js`: confirmation, cancellation, retry, refresh recovery and clear method-specific feedback. The same responsive login layout is reused; redundant OAuth/signup buttons are hidden during confirmation so the form and footer fit on small phones.
- `backend-logic/tests/oauthAccountLink.test.mjs`, `tests/authOAuthContract.mjs`, and `rora-frontend/tests/visual/oauth-account-link.spec.ts`: functional regression coverage and updated notice vocabulary.
- `shared/legal/release.json`: reviewed source fingerprints, with the new helper and its proof dependencies included.

## Verification

Passed:

- Vitest: **50 tests** across `oauthAccountLink.test.mjs`, `legalAuthBoundary.test.mjs` and `signupEligibility.test.mjs`.
- Existing `node tests/authOAuthContract.mjs` contract checks.
- `node --test tests/legalArtifactGuard.test.mjs`: **2 tests**.
- Playwright: **10 tests**, including confirmation at 320×568, 375×667, 390×844, 834×1194 and 1366×768; wrong-password recovery; cancellation; callback and second-factor refresh; context failure; expired proposals. Geometry assertions check document overflow and that the form clears the footer.
- Full `npm --prefix rora-frontend run build`: Command Panel prebuild checks, production Vite build and private-data-plane postbuild check. The final combined-checkout Vite build completed in 8.66 seconds. Bundle assertion: 66 text assets, zero forbidden findings. Existing chunk-size/mixed-import warnings are nonfatal.
- Artifact integrity: **249 source bindings**. Legal document bodies, versions, dates, current selections and activation metadata are unchanged.

Backend service tests mock persistence, mail and provider profiles, and prohibit network fetches. They cover real service execution, including password → second factor → link completion, but are not live Google/Discord, production email-delivery or production-database tests. No real user account was linked during testing.

## Concurrent checkout work and release boundary

Another agent committed Verse-image changes as `88f46857`, then began further uncommitted Verse edits while this task was running. The shared-checkout production build stopped at the source-integrity check for those changing files. An initial successful full build used an isolated checkout of `88f46857` with only this task's files copied in; its bound source matched exactly. The other agent then committed its remaining work as `1c87893e`, allowing a final combined-checkout build before the OAuth commit.

The manifest includes reviewed fingerprints for `verseModel.js` and `verseService.js` through the already-committed `1c87893e` owner-surface projection change. The reviewed diffs use the compiled canonical owner surface in existing display readers and preserve existing authorization/delivery gates. No privacy/Terms body changes were made for this OAuth task, and no fingerprint was taken from an unfinished working-tree version. The other agent's Verse source changes remain in its own commits.

## Completion status

- **Fixed:** first-login matching-email linking; dual password/provider access; strict verified-claim handling; enabled Rora second factor on linked OAuth; refresh/cancel UX; responsive confirmation layout.
- **Preserved:** existing Settings linking, original account data and password, registration eligibility, birthday completion, current legal acceptance and redirect validation.
- **Not performed:** push, deployment, production writes or live provider-account tests. Both frontend and backend need the updated code deployed for the complete flow.
- **Intentionally excluded:** silent email-only merging, transferring identities between accounts, automatically changing account email/creation method, replacing passwords, and unrelated unfinished Verse/document edits.
