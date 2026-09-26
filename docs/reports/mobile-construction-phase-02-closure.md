# Phase 2 closure pass — addendum

Addendum to [mobile-construction-phase-02.md](mobile-construction-phase-02.md). Four named gaps,
all four closed in software. **Phase 2 construction is complete; provider and device verification
remain the Phase 8 gate.**

## Provenance

| Item | Value |
| --- | --- |
| Branch / worktree | `track-b/p2-auth-networking` · `/home/iamnaym0ri/projects/rora-p2-auth-networking` |
| Phase 2 HEAD before this pass | `b0421b19` |
| Final implementation commit | **`fb50d68c`** (`41632347` 2FA · `d95af5df` Apple lifecycle · `fb50d68c` transport) |
| Track A refreshed at | `51d60583` on `track-a/a2c-founding-metrics` (was `876532b5` at first inspection) |

Track A has moved twice since the overlap analysis was computed. The five-file overlap in the main
report is against the first inspection point and **must be recomputed at integration**. This pass
added no new overlap: it touched no Main audience code, no Verse creation path and no Track A file.

### Changed paths

**Added** — `mobileArch/tests/twoFactorHandoff.test.mjs`, `roraArch/contracts/appleConfig.js`,
`roraArch/services/appleRevocationService.js`,
`scripts/sql/TRACK_B_2026-09-22_apple_revocation_token.sql`, `tests/appleRevocation.test.mjs`,
`rora-frontend/src/platform/nativeMedia.js`.

**Modified** — `mobileArch/{handoffStore,handoffAccountState,mobileTrial,webViewOrigins}.js`,
`mobileArch/tests/transport.test.mjs`, `mediaArch/{mediaRouter,ownedMedia}.js`,
`roraArch/services/{passportSetup,authOnboardingService,accountDeletionService}.js`,
`rora-frontend/src/platform/{mobileOAuth.js,NativePlatformBridge.jsx}`,
`rora-frontend/src/main/settings/SettingsPage.jsx`, `shared/legal/release.json`.

---

## 1. The 2FA return path — **implemented, locally verified**

The earlier report said pending 2FA is rejected. That was true and was not the whole story: tracing
the successful path showed **there wasn't one**.

`beginTwoFactorChallenge` writes `pendingTwoFactor` into the **browser** session and emails a code,
then redirects. The handoff correctly refused it — no success marker exists — but the challenge was
then stranded in a system browser the app cannot reach and has no way to submit a code to. **An
account with 2FA enabled could not complete provider sign-in on a phone at all.** That is a missing
continuation, not a working refusal.

A login attempt may now settle as **either** a session or a challenge — the only intent with two
outcomes, because a correct provider round trip on a second-factor account legitimately ends in one.
Every other intent still has exactly one, so a browser leg still cannot turn a signup or a link into
something else.

`completedTwoFactorChallenge` is a separate predicate and is deliberately the inverse of success: no
session user, a `pendingTwoFactor` present and unexpired on its own terms, and a marker naming the
**same account** the challenge is for. Redemption moves the *challenge* — never a session — onto a
freshly regenerated app session and destroys the browser's copy. The emailed code is still required,
and the ordinary verify route still establishes the session and re-runs every age, legal and account
gate. Attempt binding, expiry, single-use consumption and cancellation are unchanged.

The 2FA branch now also records a marker. It was the one outcome that wrote none, which is why
"challenge issued" and "provider failed" were indistinguishable from outside.

**Local evidence:** 7 behavioural tests. Refusal cases cover a session user present, an expired or
malformed challenge, a marker for a different account, a success/signup bucket, the connect intent,
a wrong provider, and a marker older than the attempt. Store-level: a login settles as either
outcome but never as a signup or link, and a signup or link attempt can never settle as a challenge.

**Awaiting final gate:** a live Google/Discord round trip through a real second factor on a device.

---

## 2. Apple lifecycle — **implemented, locally verified; one migration awaiting review**

**The token now survives.** It rides the profile to the branch that knows the account id and is
sealed under purpose `apple-refresh-token` with the row's own `<user_id>:apple` as additional
authenticated data, so a ciphertext moved to another row will not open. Apple only — Google and
Discord carry no obligation of this shape, and holding a credential nothing will use is a liability.

**Revocation runs at purge, never at request.** Deletion has a 30-day hold that can be cancelled,
and an account that comes back must still be able to sign in; revoking when the clock starts would
break an account for a decision the person is still allowed to reverse. It sits in the cleanup
prerequisites — the last moment the identity row exists, immediately before
`purge_account_database_v2` deletes it.

**An outage is not a success.** Unreachable, timed out and refused all throw; the step is recorded
and the claim retries with **nothing erased**. Only Apple's own `invalid_grant` — a token already
dead — counts as done. The client secret is minted per call; no logged field carries the token or
the secret, which the tests verify by inspecting the structured log objects rather than the message
text.

**Schema.** `oauth_identities` has no column for this, so
`TRACK_B_2026-09-22_apple_revocation_token.sql` is **written and NOT applied** — a shared table
needs sign-off from both strategies. Every read and write tolerates its absence: with the migration
unapplied, revocation reports `nothing_to_revoke` and the purge proceeds exactly as before. Nothing
in this pass waits on that review.

**The UI claim is corrected.** The earlier report said the flag surfaces a button while also saying
the button is absent. Both halves were half-right and the combination was wrong. What is true now:

- **Settings has a working, configuration-gated Apple connect action.** It is driven by the server's
  own connectable-provider list, which includes Apple **only when Apple is actually configured**, so
  an unconfigured deployment shows no Apple affordance at all rather than one that cannot complete.
- **Login and Register still have no Apple sign-in button.** Apple's HIG mandates specific button
  styling this codebase does not have, and that is genuine Phase 3 work — recorded as such in the
  handoff, not as a configuration gap.

**CSRF exemption reviewed, unchanged.** Apple's `form_post` callback stays exempt by exact path
match, resting on the single-use session-bound `OAuthStateStore` plus the per-attempt nonce. The
real-passport probe still shows a forged POST and a replayed state both refused. It remains the one
deliberate loosening in Phase 2 and still deserves the independent reader the report asks for.

**Local evidence:** 8 revocation tests (unconfigured never reaches the network; an unmigrated column
reports nothing to revoke; no identity and no stored token both report nothing to revoke; an
unreadable row stops the purge rather than assuming success; the cleanup step records success and
failure, and rethrows on failure so the claim retries; endpoint, token hint and secret handling
pinned). Plus 44 Apple identity tests and 13 real-passport flow tests, unchanged.

**Awaiting final gate:** a real Apple registration, a real revocation call, and confirmation that
Apple accepts the generated client secret.

---

## 3. Transport — **implemented, locally verified; one narrow gap stated**

### The CORP incompatibility was real, and it is a code problem

Private media answers `Cross-Origin-Resource-Policy: same-site`. A bundled document is
`https://localhost` or `capacitor://localhost`; the bytes come from the API origin. Those are **not
the same site**, so the WebView drops the response before anything else is considered.

Cookie availability and resource-policy enforcement are **separate gates**, and this is the part
worth stating plainly: an `<img src>` in the app can carry a perfectly good session cookie and still
be refused on CORP alone. "Cookies on device" was never going to be the answer, and deferring to
device testing would not have closed it.

**The fix.** CORP governs `no-cors` subresource loads, which is what `<img src>` is. A credentialed
`fetch` is a CORS request, governed by CORS instead — and CORS already has an exact, credentialed
allowlist the app's origin is in. `platform/nativeMedia.js` asks in a mode the browser will answer
and renders from a revocable blob, reusing the pattern Channel Hub attachments already use.
**Nothing is relaxed:** the backend keeps `same-site` for everyone, objects stay private, the
audience check still runs per request, and no credential moves into JavaScript storage.

**The narrow gap, stated rather than papered over.** This does **not** solve video. A blob is the
whole resource in memory, so it cannot serve Range and cannot stream; loading a long video that way
is a memory problem, not a fix. `nativeMediaMode()` returns `unsupported` for video precisely so a
caller cannot quietly get it wrong. Closing it needs an architectural choice — a dedicated
authenticated media path with its own resource policy, or a native streaming adapter — and that
choice is not this pass's to make. **Images are closed; video is an open decision.**

### A configuration that was silently dead

`privateCorpPolicy()` — the `RORA_MEDIA_PRIVATE_CORP` override — was honoured by
`verseResourceController` and `attachmentHandler` but **not** by `mediaRouter.js` or
`ownedMedia.js`, which hardcoded the value. An operator could set it and the two main byte routes
would ignore it. Now consistent.

### A release path that is not the trial

The native origin allowlist was gated only on the trial config, so **no production-capable path
existed**. `RORA_NATIVE_APP_ORIGINS` is an explicit operator list, **empty by default**, kept
separate from the trial gate — the trial also switches on development-only endpoints, and needing
those in production to make media load would be backwards. Origins are parsed strictly (scheme, host
and port only; no path, query, fragment or credentials) and a wildcard can never reach the
allowlist. **Prepared, not enabled and not deployed.**

One trap earned its comment: `capacitor:` is a non-special scheme, so `url.origin` is the literal
string `"null"`. Comparing that to an `Origin` header would match nothing — or match a sandboxed
frame's `null`. The origin is built from the parts instead.

**Local evidence:** 11 transport tests, including that the release and trial paths are independent,
that a wildcard is refused, that duplicates collapse, and that a production deployment with no
configuration allows nothing.

**Awaiting final gate:** actual WKWebView and Android WebView cookie behaviour, served media through
external providers, Range and cache behaviour on devices, and remote invalidation.

---

## 4. Build checks

| Check | Result |
| --- | --- |
| Ordinary web build + private-data-plane guard | **Pass** — 66 text assets, 0 forbidden findings |
| Native bundle + same guard | **Pass** — 65 text assets, 0 forbidden findings |
| `npx cap sync` | **Pass** — android, ios and web |
| Android compilation | **Not run — toolchain absent.** No JDK (`java` not found) and no Android SDK in this environment. Final gate |
| iOS compilation / signing | **Not run** — no Mac. Final gate |
| Backend `check:syntax` | Pass |
| OAuth contract | **88/88** |
| Backend node contracts (deletion re-auth, capability, Apple identity, Apple flow, Apple revocation) | **79/79** |
| `mobileArch` vs **real Redis**, zero skips | **32/32** |
| Account-state / native boundaries | **14/14**, **11/11** |
| Live HTTP transport + signed-in link | **35/35** |
| Phase 1 privacy regression | **9/9 groups** |

Back-to-back runs of the live HTTP script can trip the handoff rate limiter (20 per 5 minutes per
IP) and report one failure. That is the limiter working; a clean run is 35/35.

No lint or visual-suite cleanup was started. The 14 repository-wide lint errors remain in five files
this work never touched.

---

## Disposition summary

| Item | Implemented | Verified locally | Awaiting final gate |
| --- | --- | --- | --- |
| 2FA return path | Yes | Yes | Live provider round trip on a device |
| Apple token lifecycle + revocation | Yes | Yes | Real registration and a real revoke call |
| Apple connect action in Settings | Yes | Build + lint | Live provider |
| Native media (images) | Yes | Yes | WebView byte behaviour |
| Release native-origin path | Yes, not enabled | Yes | Enabling it on a real deployment |
| CORP configuration consistency | Yes | Yes | — |

**Genuinely unfinished software, named separately:**

1. **Video and Range in a bundled WebView.** Blob delivery cannot stream. Needs an architectural
   decision (dedicated authenticated media path with its own resource policy, or a native streaming
   adapter). Images are closed; this is not.
2. **The Apple sign-in button** on Login and Register — Phase 3, per Apple's HIG.
3. **OAuth-only deactivation** — carried as a separate follow-up, deliberately untouched, exactly as
   the closure brief directs.

---

## Shared-zone and coordination

Logged in `/home/iamnaym0ri/projects/docs/coordination/LOG.md`, reviewer `_pending_`. One migration
is written and unapplied and needs both strategies' sign-off before anyone runs it; independent work
continued without it and does not depend on it.

Nothing was merged, deployed or enabled. No production database was read or written.
