# Mobile construction Phase 2 — authentication, account flows and app transport

> **Superseded in part by the [closure pass addendum](mobile-construction-phase-02-closure.md).**
> The 2FA return path, the Apple token lifecycle and revocation, the Apple connect action, and the
> WebView media/CORP incompatibility were all closed after this report was written. Read the
> addendum alongside §5.2 and §4.

**Recommendation: ready for Fable, with specifically isolated limitations.** The account-state,
transport, deletion, signup-handoff, account-linking and compatibility work is implemented and
locally verified. No provider is live, no device has been tested, and nothing is deployed.

This is not store readiness, a deployment, or authorization to execute Phase 3.

---

## 1. Provenance and authority

| Item | Value |
| --- | --- |
| Worktree | `/home/iamnaym0ri/projects/rora-p2-auth-networking` |
| Branch | `track-b/p2-auth-networking` |
| Base (verified complete Phase 1 tip) | **`6a652bd6dfb06cacb84a38d1a736c8633d81ef6f`** |
| Track A inspected at | `876532b5e445d4e204480c26ea19cc748d70a660` (`track-a/a2a-preview-system`) |

All six Phase 1 provenance anchors were verified against the real graph before any change: the B2
base `f8374869`, tested implementation `557c77ea`, complete B2 tip `ac332b68`, the separately
reviewable privacy commit `4a3057bc`, Phase 1's final implementation `47ccaeca`, and Track A at
`e1308d2f`. The base above is the report-only closure commit obtained with
`git log -1 --format=%H -- docs/reports/mobile-construction-phase-01.md`, **not** `47ccaeca` —
branching from the implementation commit would have silently dropped `docs/mobile/`, the handoff and
the evidence directory, exactly as the brief warned.

**Authority** is the September 22 brief in the original checkout's `docs/parking2.md`. That file has
changed since Phase 1 recorded it — `ded65b31…` → `509204a9…` — because the operator rewrote it from
the Phase 1 brief into this Phase 2 brief. It remains uncommitted in the original checkout and was
not modified here. The September 20 and 21 packets at `/home/iamnaym0ri/projects/docs/p1.md` and
`p2.md` are **byte-identical** to Phase 1's recorded hashes. Hashes for every input are in
[provenance.json](mobile-construction-phase-02-evidence/provenance.json).

Exact changed paths (53: 25 added, 28 modified) are in
[changed-files.txt](mobile-construction-phase-02-evidence/changed-files.txt).

A second executor is live in the same repository: Track A brief **A2c**
(`/home/iamnaym0ri/projects/docs/exeInstruct.md`, last edited the morning of 2026-09-22). It
explicitly excludes Track B's zone, and this phase stayed out of Track A's.

**Track A moved during this phase.** It was inspected at `876532b5` on
`track-a/a2a-preview-system`; by the end of this phase the original checkout had advanced to
`track-a/a2c-founding-metrics`. The overlap analysis in §2 is against the inspected point, and the
integrator should recompute it against Track A's tip at integration time. The original checkout's
five pre-existing dirty files were preserved throughout, and nothing in it was edited here.

### Context read before changing anything

The Phase 1 report and its linked evidence (`inputs.json`, `changed-files.txt`,
`track-a-reconciliation.json`), `docs/mobile/phase2-handoff.md`, `p1-b2-inventory.md`,
`p1-coordination.md`, `deferred-evidence.md`, `media-local-design.md`, the mobile and staging
READMEs, the B1 recon report, root `AGENTS.md`, the cross-track `LOG.md` and `DATA_INVENTORY.md`,
and the authoritative decision log. Implementation was traced through `Auth.jsx`, `axios.jsx`,
`src/platform/*`, `mobileArch/*`, `passportSetup.js`, `authOnboardingService.js`, `requireAuth.js`,
`sessionGuard.js`, `csrfDoubleSubmit.js`, `server.js`, the realtime adapter and client, and the
media authorization and streaming path.

---

## 2. Track A reconciliation

Track A's change set and Phase 1's overlap in **exactly five files**, computed from the graph rather
than assumed:

| File | Disposition |
| --- | --- |
| `backend-logic/roraArch/mainController.js` | Phase 1 privacy work. **Phase 2 added two route registrations only** and touched no Main audience logic |
| `backend-logic/roraArch/services/friendsCornerService.js` | Phase 1 privacy work. **Untouched by Phase 2** |
| `backend-logic/roraArch/services/friendActivityService.js` | Phase 1 privacy work. **Untouched by Phase 2** |
| `rora-frontend/src/main.jsx` | Track A adds `/p/:token`; Phase 1 adds the native wrappers. **Untouched by Phase 2** — the reconciliation is a clean union of two adjacent, semantically independent hunks and remains for the integrator |
| `shared/legal/release.json` | Both tracks re-record source fingerprints. Phase 2 re-recorded only the files it actually changed |

Phase 2 therefore **narrowed** rather than widened the overlap. It did not merge the audience
branch, cherry-pick from it, reset another checkout, or edit the original active worktree. The
original checkout's five pre-existing dirty files were left alone.

Track A's cross-track contract was honoured rather than merely noted: its canonical preview URL
`https://rorasocial.com/p/:token` is now an allowed in-app destination, read-only, with the exact
43-character token shape the backend enforces. The privilege portal's identically-shaped
`/p/<token>` on the API host is excluded by the existing exact-origin rule, which is asserted by
test rather than assumed.

**Phase 1's privacy behaviour is untouched.** No Main audience predicate, model, service or
projection was modified. The `friends` → persisted `followers` mapping and its mutual-friend
semantics are unchanged.

**Shared review status: pending, and not manufactured.** There is no active named shared-file
reviewer in this workspace. Every shared-zone change is logged in
`/home/iamnaym0ri/projects/docs/coordination/LOG.md` with a `_pending_` reviewer, as Track A's own
entries are. This report does not invent sign-off.

---

## 3. Account flows

### 3.1 The state model

`rora-frontend/src/main/contracts/accountState.js` is a **projection, not a second authority**. The
server already returns a complete vocabulary from `requireAuth` — `not_authenticated`,
`session_user_missing`, `eligibility_review_required`, `account_pending_deletion`,
`legal_acceptance_required`, `birthday_required`, `account_suspended`, `account_banned` and
`account_status_unavailable`. The client was collapsing all of it into `user | null`. The projection
names it; it decides nothing, and only `active` reveals protected content.

### 3.2 The defect that mattered most

`Auth.jsx`'s session probe caught every `/me` failure identically and fell through to
`setAuthedUser(null)`. `refreshUser` had the same shape and **runs on every native foreground** via
`NativePlatformBridge`. A phone that cold-started or resumed without a connection was signed out of
a session the server still considered valid — on mobile that is routine, not an edge case.

Reaching nothing is now distinguished from being told no. A transport failure, a 5xx or a 429
resolves to `backend_unavailable`: retryable, account-scoped state preserved, last known user kept,
and no navigation. Only a decisive 401 clears the account.

### 3.3 Flow matrix

Columns are deliberately separate. **Local** means verified against the isolated staging stack or by
behavioural test; **Provider** means a real Google/Discord/Apple round trip; **Device** means a real
phone. No row claims provider or device proof, because none exists.

| Flow | Implemented | Local proof | Provider | Device |
| --- | --- | --- | --- | --- |
| Startup / session restore, resolved before protected content | Yes | Yes — 13 behavioural tests | n/a | No |
| Unavailable backend distinct from signed-out | Yes | Yes | n/a | No |
| Expired / revoked / restricted states distinct | Yes | Yes, each code separately | n/a | No |
| Password login | Pre-existing, unchanged | Yes — HTTP | n/a | No |
| Password signup | Pre-existing, unchanged | Partial | n/a | No |
| Provider login (Google/Discord) via system browser | Phase 1, retained | Yes — real Redis | **No** | No |
| **Provider signup (new account)** | **Yes, new** | Yes — real Redis + HTTP | **No** | No |
| Two-factor challenge over the handoff | Fails closed (unchanged) | Yes — negative | **No** | No |
| **Account linking from the app** | **Yes, new** | Yes — real Redis + signed-in HTTP | **No** | No |
| Forgot / reset password | Pre-existing, unchanged | Not re-tested | n/a | No |
| Logout / account switch, late responses rejected | Phase 1, retained | Yes | n/a | No |
| **Deletion initiation, password account** | Unchanged | Yes | n/a | No |
| **Deletion initiation, OAuth-only account** | **Yes, new** | Yes — contract + HTTP | n/a | No |
| Apple sign-in | Code complete, **disabled by configuration** | See §5 | **No** | No |

### 3.4 Handoff changes, and what was not weakened

Phase 1 accepted exactly one outcome. Signup could not pass it **by construction**: the signup
branch never regenerates the session and never sets a user, so the session-rotation proof that makes
a login trustworthy can never be satisfied. Creating an account in the app was impossible, not
merely unfinished.

The existing proof was not loosened. An attempt now records its **intent** and can only ever finish
as the outcome that intent asked for. `completedPendingSignup` is a separate predicate whose
load-bearing condition is the opposite of a login's — there must be **no** session user. A signup
redemption carries no user id and no sealed session, only a pending token, so it cannot be mistaken
for or converted into an account.

The real obstacle was the **age gate**. An eligibility decision is keyed by `sha256(sessionID)` and
its birthday hash is HMAC'd with that session id, so the browser leg arrives with no decision at
all. The app screens the birthday first through the ordinary route; the attempt records that
decision's key; the browser leg copies it onto its own key through the existing
`record_signup_eligibility_v1`, which keeps a live rejection **sticky** and therefore cannot launder
a rejected session into an eligible one. Eligibility is then re-read on the app session at
redemption rather than trusted from the copy. The pending token is read out of the redirect the
callback was about to issue, and only when that redirect is the configured complete-profile
destination, so the ordinary signup branch required no change.

Retained from Phase 1 unchanged: app attempt/verifier binding, provider state, dual cookie-jar
binding, exact callback allowlist, 300s/120s lifetimes, cancellation, and atomic one-time
consumption through the single Lua compare-and-swap.

**Negative and concurrency proof**, against real Redis with zero skips: one successful consume among
ten concurrent redemptions for **both** outcomes; a login attempt refused completion as a signup and
vice versa; a signup attempt without the app's eligibility key refused; a malformed eligibility key
refused; an unimplemented intent refused; a completing browser session that is not the one that
began refused; a signup completion without its sealed token refused; the attempt gone after its one
consume. The marker predicates are tested field-by-field, including a session user present, a
pending 2FA, a wrong bucket, a wrong intent, a wrong provider, and a marker older than the attempt.

---

## 4. Transport

The selected design is **one WebView transport**: the WebView's own stack and the session cookie for
every authenticated surface, with `CapacitorHttp` and `CapacitorCookies` left disabled. Recorded as
**D-042**. Patching native HTTP was rejected because it does not cover `<img>`, `<video>` Range or
`EventSource`, so it would split one transport into two with different credential behaviour.

| Surface | Design | Implementation | Local result |
| --- | --- | --- | --- |
| JSON API | One configured axios singleton, credentials, timeouts, bounded retry | `src/axios.jsx` | 25/25 HTTP checks |
| CSRF / session change | Double-submit; `Secure` now tied to the same flag as the session cookie | `middlewares/csrfDoubleSubmit.js` | Verified over HTTP |
| Exact origins | WebView origins allowed only on a configured non-production trial | `mobileArch/webViewOrigins.js`, `server.js` | Verified over HTTP |
| Uploads / downloads | Per-body idempotency key, stable across retries; no automatic retry that could duplicate a write | `src/axios.jsx` | Pre-existing, retained |
| SSE / realtime | One `EventSource`, shared adapter, bounded backoff, suspend/resume, close on account change | `roraRealtimeAdapter.js` | Pre-existing, retained |
| Images / video / Range | Server-minted URLs, cookie-borne, no `crossOrigin` anywhere | `mediaArch/*` | **Unproven in a WebView** |
| Redirects / external hosts | Exact-origin allowlist; untrusted documents stay out of the bridge | `platform/urlPolicy.js` | Tested |

### Three transport defects repaired

1. **The CSRF cookie was unusable on this tier.** It asked for `SameSite=None` while deriving
   `Secure` from `NODE_ENV`, so a non-production HTTPS deployment — precisely the mobile trial —
   issued a cookie every current browser discards, failing every unsafe mutation while the session
   cookie survived. It now follows the same flag the session cookie uses; the two cannot disagree
   again.
2. **The WebView origin was not allowlisted.** A bundled app serves its document from
   `https://localhost` or `capacitor://localhost`, so every API call is cross-origin, and neither
   origin appeared anywhere. They are now added **only** when the mobile trial config resolves,
   which already demands a non-production tier and a non-production API origin. Confirmed live: the
   booted server's allowed-origin list contains `capacitor://localhost`, and a production tier or a
   production API origin yields an empty list.
3. **Transport failure was a silent logout** (§3.2).

### Precise limitations

- **No WKWebView or Android WebView evidence exists.** Every result above is Node, a browser
  harness, or real HTTP against a staging API. A passing Node cookie test is not WebView behaviour,
  and this report does not present it as such.
- **Media bytes are unproven.** Protected images and video reach the DOM as ordinary `src` values
  carrying the session cookie implicitly, with no `crossOrigin` attribute anywhere in the frontend.
  Whether a given WebView sends that cookie on a cross-origin subresource — and how it behaves under
  third-party-cookie restrictions — is exactly the kind of thing only a device answers. Range, HEAD,
  transformed variants and cache behaviour are likewise unproven.
- **The local media runtime remains closed.** `media-local-design.md`'s explicit mode was not
  enabled: it requires a named isolated fixture database and storage plus an opt-in flag, and
  enabling it without those would be the catch-all fallback that document forbids. No served-byte,
  Range or CDN-purge claim is made.
- **LiveKit is outside this transport.** It uses its own WebSocket URL and JWT and was not changed.

---

## 5. Apple sign-in and OAuth-only deletion

### 5.1 OAuth-only deletion — a real defect, now closed

`accountDeletionService.requestDeletion` proved ownership with the account password. An account
created through Google or Discord has no password row, so the check could only ever answer
`password_login_unavailable`: **an OAuth-only account could not begin deletion at all.** That is a
product defect independent of mobile, and separately something an app store expects to be reachable
from inside the app.

The fix adds a second, equivalent proof the repository already trusts for recovery: a one-time code
to the account's own verified address, through the same `email_verification_codes` table, sender and
keyed limiter as password reset and the email second factor. **No migration was needed** — the
`purpose` column carries no CHECK constraint, verified against the restored production schema rather
than assumed.

The challenge lives in the session exactly as the 2FA one does, and the deletion call reads the user
id from the session, never the body. It is **refused for an account that has a password**, because
offering a weaker second route there would be a downgrade rather than a missing capability. It
authorises only the 30-day hold; retention, cancellation, Verse continuity and the
ownership-transfer precondition are untouched. `GET /account/deletion` gained an additive
`proofMethod` field so the dialog offers the code instead of a password field that account could
never satisfy.

### 5.2 Apple sign-in

Apple is required because Rora offers Google and Discord: App Review expects an equivalent
privacy-focused option. **No Apple sign-in existed anywhere** before this phase — the only
occurrences of the word were `-apple-system` font strings.

It is implemented through the **same** account boundaries as the other providers. Apple goes through
`handleOAuthCallback`, so login, signup and the existing gates behave identically; no parallel
identity path was built. `SUPPORTED_PROVIDERS` — which is what actually decides whether a provider
can reach an account — is now the closed set `apple, discord, google`.

Apple differs in three ways that shaped the implementation:

- **It returns a signed `id_token`, not a profile.** `roraArch/contracts/appleIdentity.js` verifies
  it against Apple's JWKS: RS256 only, with an explicit `alg` check so the token can never choose
  how it is verified (the `alg: "none"` and algorithm-confusion guard); exact issuer match; audience
  against the configured client id; expiry and issued-at with bounded skew; per-attempt nonce; and a
  present `sub`. Keys are cached, refreshed on an unknown `kid` for rotation, throttled so a stream
  of junk `kid`s cannot become a fetch amplifier, and a fetch failure is never cached as success.
  Every refusal is a named reason rather than a bare false.
- **Its client secret is a short-lived ES256 JWT you generate**, not a static string
  (`appleClientSecret.js`), regenerated before expiry and never logged.
- **The callback is a cross-site POST.** Asking Apple for name or email obliges
  `response_mode=form_post`, so Apple auto-submits a form from `appleid.apple.com` to the callback.
  No JavaScript of ours is in that navigation, so double-submit CSRF cannot be satisfied by any
  correct client — only by none. That path is therefore exempted **by exact path match** in
  `csrfDoubleSubmit.js`, and what protects it instead is the same thing that protects the Google and
  Discord callbacks: the single-use, session-bound, timing-safe `OAuthStateStore` plus the
  per-attempt nonce echoed in the `id_token` and consumed once. I verified those two claims in the
  strategy rather than accepting the comment. Google and Discord callbacks are GET, which this
  middleware already treats as safe, so Apple is not in a weaker position than the live providers —
  only an explicitly stated one. This exemption is the one part of Phase 2 I would most want a
  second reviewer to look at.

**Proof:** 44 behavioural tests in `tests/appleIdentity.test.mjs` generate a real RSA keypair, sign
real JWTs and serve a stub JWKS, covering a valid token, wrong audience, wrong issuer, expiry,
tampered signature, unknown `kid` forcing a refresh, nonce missing and mismatched, missing `sub`,
private-relay addresses, a repeat login with no name, and a JWKS failure not being cached as
success. The mocks stand in for Apple's endpoint; they do not bypass the verification code. The
existing OAuth contract grew from 72 to **88** checks and passes.

Separately, the strategy was driven through **real passport** end to end, and that is the evidence
behind the CSRF exemption rather than an argument: start issues a 302 with state and nonce on the
session; the `form_post` callback produces the correct shared profile shape from a private-relay
address; a **replayed state is refused**; a **forged POST is refused**; a replayed nonce is refused;
and a user cancellation is handled. Captured in
[apple-flow-probe.txt](mobile-construction-phase-02-evidence/apple-flow-probe.txt).

**Two gaps this leaves, both named rather than buried.**

1. ~~**Apple token revocation on account deletion is NOT implemented.**~~ **Closed by the closure
   pass** — the token is sealed and revocation runs at purge with a retryable, recorded failure
   path. The original finding is kept below for the record.

   **Apple token revocation on account deletion is NOT implemented.** App Review expects an app that
   offers Sign in with Apple to call `appleid.apple.com/auth/revoke` when an account is deleted. The
   refresh token needed to do that is received and then deliberately discarded — there is no column
   for it and no revocation call. This is a real pre-submission gap, not a deferral of evidence, and
   it needs a bounded design of its own: somewhere to hold the token, a revoke call on the purge
   path, and a decision about what happens when the call fails. It should be closed before
   submission, and it is listed as an owner action.
2. **No Apple button exists yet.** `Login.jsx` and `Register.jsx` list providers explicitly and
   Apple was not added, because Apple's Human Interface Guidelines mandate specific button styling
   that does not exist in this codebase. Nothing is broken — the flag is false, so the provider is
   simply absent — but the button is a required Phase 3 follow-up and is written into the handoff.

   *Corrected by the closure pass:* Settings now has a working, configuration-gated Apple **connect**
   action, driven by the server's connectable-provider list, which includes Apple only when Apple is
   configured. The missing piece is specifically the **sign-in button** on Login and Register. The
   original wording implied the flag surfaced a button it also said was absent; both halves were
   half-right and the combination was wrong.

**Also worth recording.** `oauth_identities.provider` was verified live to be free `text` with no
CHECK constraint, and only `discord` rows exist today, so Apple needs **no migration**. The nonce is
compared verbatim, which is correct for the web OAuth flow; a future iOS-*native* `ASAuthorization`
path uses a SHA-256-hashed nonce and would need that branch. And a local run with
`ALLOW_INSECURE_LOCAL_COOKIES=1` uses `SameSite=Lax`, so an Apple sign-in **cannot** complete there
— a property of the cookie, not a defect.

The tests earned their place: the first implementation parsed Apple's `user` field twice, and
because Apple sends a name exactly once ever, every Apple account would have been created
permanently nameless with no way to recover it. Caught, fixed, and pinned by a regression check.

**Status: code complete, disabled by configuration.** `VITE_AUTH_APPLE_ENABLED` defaults to
**false** and the backend strategy is never registered unless fully configured — the server logs
exactly which values are missing and continues. Confirmed on a live boot.

**Remaining setup values** (names only; no identifier, key or registration was invented, and no live
Apple authorization is claimed): `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`,
`APPLE_PRIVATE_KEY` or `APPLE_PRIVATE_KEY_PATH`, `APPLE_CALLBACK_URL`, and optionally
`APPLE_NATIVE_CLIENT_IDS` (the native app authorizes under the bundle id, which is a different
audience from the web Services ID), plus `VITE_AUTH_APPLE_ENABLED=true` to surface the button.

**Account-holder steps**, all in the Apple Developer console, none performable here: enrol the
seller identity; create the App ID and enable Sign in with Apple; create a Services ID for the web
flow and register the exact return URL; create and download a Sign in with Apple private key,
recording its Key ID; note the Team ID; then supply those values to protected backend configuration
only — never to a client build. Until then the provider stays dark, which is the correct behaviour
rather than a deficiency.

---

## 6. Compatibility and the Phase 3 handoff

Recorded as **D-044**. An installed build declares platform, version, contract revision and the
recipe families it ships renderers for, in `X-Rora-Client`. **A client-declared capability guides
compatibility and never authorization** — the header is caller-supplied, so any other reading would
let a caller grant themselves anything. The descriptor carries no role, scope or allow flag; the
middleware runs before the session and touches neither account nor session; and a forged
capability list is proven by test and over HTTP to buy exactly nothing.

An unknown recipe now receives a verdict: **identity and payload returned untouched**,
`update_required`, recipe-specific mutations withheld, reads and navigation still working. It is
never coerced into a known recipe and never rewritten — a build that cannot render a payload must
not save one. An absent header is the ordinary supported case, not a degraded one: the web client
ships with the server and sends nothing, and **no declaration is deliberately distinct from an empty
declaration**, so older builds behave exactly as before.

The concrete handoff for Fable is [docs/mobile/phase3-handoff.md](../mobile/phase3-handoff.md): the
exact modules and functions, every account status with the screen that owns it, provider
availability and setup-pending behaviour, route continuation, how to call and safely cancel
transport and platform functions, the ownership boundary, and the local scenarios to design each
state against.

---

## 7. Account linking

Implemented after the first pass of this report, which had deferred it.

The obstacle was real: `handleConnectCallback` requires an already-authenticated **browser** session
and compares it to `oauthIntent.initiatingUserId`, while the app's browser leg is anonymous by
design. The wrong fix would have been to sign the system browser in, creating a second live session
just to perform a link.

**What it does instead: the app is the authenticated party throughout.**

1. A signed-in app starts an attempt with `intent: 'link'`. This is the exact inverse of login and
   signup, which require that nobody is signed in. The account is recorded **at that moment**, from
   the session, so nothing downstream can nominate a different one.
2. The browser leg runs an ordinary provider round trip and forks in `handleOAuthCallback` **before
   every account branch**, including the connect fork. It proves the provider identity and does
   nothing else: no session, no identity lookup, no row. The fork is driven by the attempt record
   carried request-scoped from `captureMobileTrialCallback`, never by the query string, so a crafted
   `?intent` cannot turn a sign-in into a silent link.
3. The app redeems on its own authenticated session. The recorded account must still be the one
   signed in, the sealed proof is opened under AAD bound to the attempt id, and the link is
   performed by the app's session.

**The collision rules are not duplicated.** They moved into `linkProviderIdentity`, which the web
redirect flow and the app's JSON flow both call, so both reach the same verdicts from the same
lookups: pressing Connect twice is not an error, an identity held by someone else is never taken,
and `UNIQUE (user_id, provider)` races resolve to a sentence rather than a 500. The web flow's
observable behaviour is unchanged — the 88-check OAuth contract still passes, including the
assertion that a connector write can never undo a durable link.

**Proved, against real Redis and a signed-in HTTP session:** a link attempt from a signed-out app is
refused with `mobile_login_required`; a signed-in app gets an attempt whose browser URL declares the
link intent, uses the *configured* API origin rather than the request host, and carries the attempt
id but never the account id; signing out strands the attempt; a link attempt cannot be completed as
a login or a signup, and a login attempt cannot be completed as a link; a link without an account,
or with a malformed one, is refused at creation; one consume wins among ten concurrent redemptions;
and the three completion markers never accept each other's evidence.

**One limitation, stated plainly.** The Discord *profile import* does not happen over the app path.
It needs the `connections` scope that only the connect start route requests, and this path
deliberately runs an ordinary provider round trip. The sign-in link itself is made and is durable;
the connector card still fills in from the web. `import_result: 'unavailable'` already exists in the
vocabulary for exactly this state.

### Still not attempted

Out of scope and unchanged: full offline sync, background execution, picker/camera work (Phase 4),
wider interruption hardening (Phase 6), production push (Phase 5).

## 8. Verification

| Check | Result |
| --- | --- |
| `mobileArch` suite vs **real Redis**, zero skips | **20/20** |
| Account-state behavioural tests | **13/13** |
| Native boundary tests (incl. `/p/:token` contract) | **11/11** |
| Deletion re-auth contract | **7/7** |
| Installed-client contract | **7/7** |
| Live HTTP transport and boundary evidence, incl. a signed-in link | **35/35** |
| Backend `check:syntax` (extended with the new files) | Pass |
| Frontend lint on every changed file | Pass |
| Frontend lint across `src/` | 14 errors in **5 files, none of them touched here** — pre-existing |
| Apple identity verification (real keypair, real JWTs, stub JWKS) | **44/44** |
| Existing OAuth contract, extended for Apple | **88/88** (was 72) |
| Apple through **real passport** — start, callback, replay, forged POST, nonce replay, cancel | **6/6 legs** |
| Phase 1 privacy regression, re-run on this branch | **9/9 groups** |
| Staging smoke (incl. credentialed SSE, logout invalidation) | **16 PASS** |

**Environment note.** The retained `rora-b2-trial` Compose stack's `api` and `gateway` were
**rebound from the Phase 1 worktree to this one** so the live checks would exercise Phase 2 code
rather than Phase 1's. The named volumes, the restored schema and the synthetic fixtures were reused
untouched — nothing was reset or recaptured. Phase 1 is closed and Track A uses its own disposable
Postgres, so nothing else was using it. Whoever needs Phase 1's bindings back can point the same
compose file at that worktree again.

Evidence: [transport-http.json](mobile-construction-phase-02-evidence/transport-http.json),
[provenance.json](mobile-construction-phase-02-evidence/provenance.json). The live checks ran
against an isolated staging API booted from this worktree on the trial network, against the retained
synthetic schema. No production data was touched and no real account was created or mutated.

### 8.1 Deliberate contract changes

- `tests/authOAuthContract.mjs` asserted the provider allowlist contains **exactly** Google and
  Discord. Apple is a legitimate third provider, so that assertion was updated to the closed set of
  three while keeping the negative check that an arbitrary provider is still rejected. This is a
  contract change, not a weakened test.
- `mobileArch/tests/handoff.test.mjs` was updated because `store.complete` now requires an explicit
  outcome discriminator. The Phase 1 assertions are otherwise intact, including the ten-way
  concurrent redemption.

Repository-wide `eslint src/` reports 14 errors across `collectionAtlasBlock.jsx`,
`exploreBlock.jsx`, `ownerSetupBlock.jsx`, `FeedSection.jsx` and `verseContext.js`. None of those
files appears in this phase's changed-path manifest, so they are pre-existing and are reported as
such rather than attributed here or quietly fixed.

### 8.2 Not run

Frontend production build, native bundle, Capacitor sync and the Android Gradle build were **not**
re-run in this phase. iOS compilation remains deferred with no Mac. Visual suites were not run;
several fail identically on `main` and a cleanup phase owns them.

---

## 9. Residual findings

| Finding | Disposition |
| --- | --- |
| **Deactivation has the identical OAuth-only defect.** `requestDeactivationSchema` requires a password, so an OAuth-only account cannot deactivate either | Deliberately **not** fixed: outside this brief's named scope. The fix is the same shape as §5.1. Owner: account lifecycle |
| Media byte delivery in a WebView | Unproven. Phase 8 device evidence |
| `appleIdentity.js` landed one commit earlier than its siblings | A broad `git add` swept an in-progress file into the compatibility commit. Harmless — the file is additive and was unreferenced until the Apple commit — but it makes that one commit less cleanly reviewable. Recorded rather than hidden |
| uuid advisory through the development CLI/xcode chain | Carried forward unchanged from Phase 1. Owner: Phase 7 release |
| Saved/inbox cursor pagination at scale | Carried forward unchanged from Phase 1. Owner: Phase 6 |

---

## 10. Deferred register

The single register remains [docs/mobile/deferred-evidence.md](../mobile/deferred-evidence.md).
Phase 2 changes these rows:

- **OAuth/provider setup** — Phase 2 has now prepared the implementation for Google, Discord and
  Apple signup/login. Still pending: real console registrations and secrets. Apple additionally
  needs the values in §5.2.
- **Cookie/media/SSE behaviour** — Phase 2 selected and implemented the transport (D-042) and
  repaired three defects in it. The WebView, media-byte and Range rows are unchanged and remain
  Phase 8 device evidence.

Unchanged and not requested now: seller accounts, final application identities, Mac/Xcode/signing,
physical devices, app/universal link association, APNs/FCM, remote cache purge, branding and store
materials, performance and accessibility evidence.

No schema change was introduced, so no migration awaits review and no shared-table approval is
needed. No production database was read or written.

---

## 11. Shared-zone touches

Logged in `/home/iamnaym0ri/projects/docs/coordination/LOG.md`, reviewer `_pending_` on every row:
the CSRF cookie flag; the CORS origin list and the installed-client middleware in `server.js`;
`Auth.jsx` and the new account-state contract; account deletion re-authentication; the `mobileArch`
handoff outcome model and its read-and-re-key use of the signup eligibility gate; `urlPolicy.js` and
Track A's `/p/:token`; and `SettingsDangerZone.jsx` with `main.css`.

`DATA_INVENTORY.md` records that Phase 2 added **no table and no column**: one new value in an
existing free-form `purpose` column, one new session field mirroring the existing 2FA challenge, and
four fields on the transient non-production Redis attempt record. No analytics, SDK, device
identifier or push token was added.

**Decisions:** D-042 and D-044 are recorded in the authoritative log at
`rora-archives/…/variant-layer/DECISIONS.md`, inside Track B's reserved D-041–D-044 block. D-041 and
D-043 remain reserved and unrecorded — D-043's push half belongs to Phase 5, and neither is Phase
2's to write. Track A's D-045–D-051 and its D-052+ range were not touched.

---

## 12. Owner actions

1. **Review the branch** — fourteen focused commits on `track-b/p2-auth-networking`, unpushed and
   unmerged, with the legal fingerprint re-record last.
2. **Route the shared-zone diff** to the actual Track A / Main / auth owners. Review remains
   genuinely pending; this report does not claim sign-off.
3. **Decide one narrow item**: whether deactivation's identical OAuth-only defect should be fixed
   now or tracked separately (§9). Account linking, previously listed here as a decision, was
   implemented and is described in §7.
4. **Give the Apple CSRF exemption a second reader.** Apple's `form_post` callback is exempted from
   double-submit by exact path, because no correct client could satisfy it, and rests instead on the
   session-bound single-use state plus the per-attempt nonce. I verified both claims in the
   strategy, and the Google and Discord callbacks already sit in the same position by being GET —
   but it is the one deliberate loosening in this phase and deserves another set of eyes (§5.2).
5. **Apple registration** when ready — the exact console steps and configuration names are in §5.2.
   No identifiers were invented and no live integration is claimed. Note step 7: Apple's email
   relay service must be configured or mail to private-relay users can be blocked.
6. **Schedule the Apple revocation work before submission** (§5.2). It is a genuine gap, small but
   not skippable, and it touches the account purge path.

**No hardware acquisition or account enrollment is requested.** Nothing here authorises a merge, a
deployment, a store submission or Phase 3 execution.
