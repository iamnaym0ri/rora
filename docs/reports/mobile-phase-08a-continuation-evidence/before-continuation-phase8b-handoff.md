# Phase 8B handoff — native compilation, signing, devices, release

**September 27 prerequisite audit: 8A INCOMPLETE. Do not start the device
checklist below yet.** Read [the current audit](../reports/mobile-phase-08a-prerequisite-audit.md)
and its operator actions. They supersede this historical handoff's claims of
completed integration. In particular, native CORS is absent in production,
moderation has local repairs and remaining worker defects, and required
authenticated/operational proof is missing. The connected AAB/APK below are
historical unsigned artifacts, not verified device-installable candidates.

The later 8A report superseded this handoff's empty-text-rules and gate-mode
items: it records policy 1.1.0 with 15 terms and default enforce. Those live
settings need a fresh receipt, not another SQL activation. Mac/Xcode is now
available. Personal Team installation, paid capability support and store
distribution are distinct; paid enrollment is not a blanket prerequisite for
every possible local iPhone build. Play testing obligations depend on the
actual account. Read actual Play signing fingerprints; no fixed count is
established here. Unsigned APKs require signing before installation.

Historical September 26 checklist follows, retained for provenance.

Written at the end of Phase 8A (2026-09-26). Phase 8A reconciled the mobile line with
Rora/Track A, applied and verified the production schema it needs, and produced a
connected, unsigned Android pair. 8B owns everything that needs a Mac, a phone, a
store account or a paid enrolment.

Read first: `docs/reports/mobile-construction-phase-08a.md` and its evidence directory,
then `docs/mobile/deferred-evidence.md` (the single register — update it, do not start
a competing checklist).

---

## 1. What you are starting from

| | |
| --- | --- |
| Branch | `main` (fast-forwarded; the integration branch `integration/phase-8a` is the same commit) |
| Integrated commit | `41282346` (the merge), `2cc5ada7` (bindings fix) |
| Production schema | 240 base tables; all seven Track B migrations applied and verified 2026-09-26 |
| Deletion manifest | 104 entries / 110 columns, **6/6 live** against production |
| Mobile preflight | passes against production (`phase7-recovery-v1`) |
| App identity | `com.rorasocial.app` — **decided by the owner in 8A, permanent once published** |
| App name / version / build | `Rora` / `1.0.0` / `1` |
| Link host | `app.rorasocial.com` — **decided, not yet provisioned** |
| API / site origins | `https://api.rorasocial.com` / `https://rorasocial.com` |
| Artifacts | `app-release.aab` `dda11bf9…`, `app-release-unsigned.apk` `45990396…` — both **unsigned**, 159 web assets, 4 native libraries all 16 KB aligned, 0 forbidden findings |

The APK is built for exactly your first job: sideload it and see the app run against
real production.

---

## 2. The checklist

### 2.1 First compilation and signing
- [ ] **iOS has never been compiled.** Mac + Xcode, `npx cap sync ios`, first build. Expect ordinary first-compile breakage; it has never been attempted, so nothing about it is proven.
- [ ] Apple Developer Program enrolment (paid) — **owner action**; nothing signed can happen before it.
- [ ] Google Play developer account — **owner action**. A personal account created after 2023-11-13 triggers the closed-testing rule in §2.5.
- [ ] Generate/register the Android upload keystore. `RORA_ANDROID_KEYSTORE*` / `RORA_KEY_*` are read by the release runner; keep them out of Git. `RORA_REQUIRE_SIGNING=1` turns "unsigned" from a note into a build failure — set it once signing works.
- [ ] iOS provisioning profiles, entitlements, `aps-environment` (the generator defaults to `development`; a production claim on an unenrolled build would be a lie).

### 2.2 Deep links — one real decision left
`associations.mjs` takes a **single** host and generates `assetlinks.json`, the Apple
association file and the entitlements. The owner chose `app.rorasocial.com` as the app's
link domain, with `rorasocial.com` remaining the web app.

- [ ] Provision `app.rorasocial.com`: DNS record + attach the domain in Vercel, and serve `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association`.
- [ ] **Decide what happens to existing `rorasocial.com` links.** Today's share links use the `/s` contract on `rorasocial.com`. With a single associated host they will open the browser, not the app. Either move emitted links to `app.rorasocial.com`, or extend `associations.mjs` to associate both hosts (the entitlements array and `assetlinks.json` both need each one).
- [ ] Register **every** Play App Signing fingerprint — new apps get quantum-ready hybrid signing, so there are three, and `assetlinks.json` carrying one of them fails silently and looks like a routing bug weeks later. Read them out of Play Console; do not assume the count.
- [ ] Real Apple Team ID. Until it exists, do not publish invented associations.

### 2.3 Push, on real devices
Phase 8A left push **configured-but-not-sending**, which is the correct state.
- [ ] APNs `.p8` auth key, Firebase project, `google-services.json`, FCM service-account key. Server-side files mode 0600, outside Git.
- [ ] Follow `docs/mobile/phase5-push-configuration.md` §6 **in order**; nothing sends before its step 6.
- [ ] Open egress 443 from the **worker environment only** to `api.sandbox.push.apple.com`, `api.push.apple.com`, `fcm.googleapis.com`, `oauth2.googleapis.com`. The internal Docker network deliberately has none.
- [ ] Only then: real token registration, delivery, tap-through, and per-environment refusal (a `development` token is refused by the production host with `BadDeviceToken`).
- [ ] Before enabling processing, inspect the existing queue and event eligibility so a rollout does not fire stale notifications at real members.

### 2.4 Device behaviour to test–fix–retest
- [ ] Install the APK, sign in, legal gate, tutorial, refresh, account switching.
- [ ] Main Create end to end on a phone: open the composer, publish ordinary content, publish marked content, confirm the adult/minor read split and attachment-byte restriction.
- [ ] Native permissions: camera, photo library, notifications. Denial and re-grant paths.
- [ ] Private video/range/download through the native WebView — verified only in Chromium so far.
- [ ] Process death and draft restoration; back stack; deep-link cold start.
- [ ] Calls, keyboard behaviour, accessibility (VoiceOver/TalkBack), 125–150% text, reduced motion, long feeds, offline/reconnect.
- [ ] iPad (D-10): `TARGETED_DEVICE_FAMILY = "1,2"` still makes iPad screenshots and iPad review mandatory with no iPad layout work done. Setting it to `"1"` is one line at two configurations — **decide before submission**.

### 2.5 Store gates that set the calendar, not the code
- [ ] **Named child safety contact in Play Console + an established NCMEC reporting process.** The software works (`child_safety_cases` and both functions are now live in production); the process has no appointed owner and no report has ever been submitted. This is the blocking Play gap, and the runbook is inert without it.
- [ ] Play closed testing: 12 testers opted in **continuously for 14 days**, then up to 7 days' review. This, not the code, sets the earliest possible submission date.
- [ ] Apple age-rating social-media questions (mandatory since September 2026) with *Override to Higher Age Rating* — UGC alone does not calculate to 16+.
- [ ] Encryption export declaration (`ITSAppUsesNonExemptEncryption`) confirmed by the account holder.

### 2.6 Carried over, still open
- [ ] `TRACK_B_2026-09-22_apple_revocation_token.sql` — unapplied by design; needs both strategies' sign-off, then storage readiness, before Apple sign-in is enabled.
- [ ] `RORA_PUBLICATION_GATE` mode is an **owner decision** (see the 8A report §7). `enforce` is store-compliant and floods a human queue without Cloud Vision; `observe` measures only and does not meet the requirement.
- [ ] `textBlocklist` ships empty; the gate records that as `vacuous`, not a pass. Authoring rules is an owner act.
- [ ] Legacy content is `never_gated` — unassessed, not approved. `scripts/reconcileMediaRestrictions.mjs` is the bounded restartable pass.
- [ ] Legal `activationAllowed` is **false**; five flows have no disclosure draft, including Unsplash.
- [ ] OAuth-only accounts still cannot use password-required deactivation.
- [ ] Giphy thumbnails and chosen GIF bytes still go direct from `media*.giphy.com` — disclose or proxy.
- [ ] `test:onboarding` is 56/57; the failing check ("nothing is bold") predates the merge and is unrelated to mobile.

---

## 3. Things that will bite you

- **Re-record legal bindings as the LAST step** of any change. Phase 8A regenerated them mid-merge and the Vite build refused with `source_mismatch`. `shared/legal/release.json` binds source hashes; any edit to a bound file invalidates the build until re-recorded.
- **`PGOPTIONS` is ignored through Supavisor.** A connection-time `lock_timeout` reads back as `0`. Put `SET LOCAL` inside the transaction.
- **`accountLifecycleWorker.pgproof.mjs` is single-use per database** — fixed ids, a fixed operator username, and `session` rows that survive the account delete. Build a fresh database rather than re-running it.
- **A string check is not a verification.** The pre-8A artifact receipt recorded the sensitivity control's strings and described a build whose composer could not be opened. `scripts/mobile/assertPhase75Fixes.mjs` asserts the two things that actually differ, against packaged bytes; run it against the artifact, never the source (the source still quotes the deleted CSS rule in a comment).
- **Migration headers lie.** Five `TRACK_A_*` files say "WRITTEN, NOT APPLIED" and are applied; `TRACK_A_2026-09-23_account_copy_review_record.sql` says the operator applies it and it is already in production. Derive state from the catalog, not the comments. Grep the `.mjs` runners too — nine migrations live in `repairRiskContracts.mjs` as template literals.
- **Deploy = push to `main`.** Railway and three Vercel projects auto-build. There is no separate deploy step, so a documentation commit to `main` redeploys everything.
