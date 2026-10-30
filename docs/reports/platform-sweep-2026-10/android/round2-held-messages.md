# Round 2 — held Main DM submissions

PLATFORM-SWEEP revision 2; android-fix-continue / android-mvuadu5e-c2d60.a1. Exact base **6207a371a07bf741a6a1ef45bdbcbcd637cfd9bb**, client-work #1275 (6aec3362-1221-4100-91d5-0b12e146990e). Source is the containing commit on android/platform-sweep. This is one client-work checkpoint, not the cumulative client-source candidate.

**PS-SAFE-API-011 remains open.** The Main DM held-text client facet is implemented with source/fixture evidence, contributing to PS-3.04 (in_progress). No new finding, severity change or duplicate Android ID. Pinned criteria: Apple 1.2 and Play UGC policies as specified on 28 October 2026; ASVS 5.0.0 L2 and MASVS 2.1.0 for response validation and account isolation. Owner Part 4 authorizes this text-filter integration and its Main UI changes.

## Start check and consumed inputs

Fetched android/platform-sweep, checked exact HEAD/base, and verified all four dispatched artifact hashes against Git objects (verification.json). Previous #1275 work and its handoff were complete. Tracked tree was clean and the original 12 untracked entries remain. No reset, clean or other-checkout change.

Implementation uses the already incorporated `held-text-2026-10-29.1` contract at server **35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5**, SHA256 eee51de153406c45babb49f326c671c157f73dc58dc5c2d2c170d770fe34fc93. Every 202/list/receipt result here is a fixture. No claim that this server version emits holds, or that held results currently appear in the operation endpoint.

Grouped updates through #1276 were consumed as context. #1270 accepts 903 generation fencing and 717 receipt corrections on source, while requiring 901 sign-in fallback and 054 audit corrections. #1273/fc6c3cf7 supplies those corrections and the v4 sign-in fallback contract; #1271 describes the partial held-text server implementation (files still refused, decisions pending). These newer sources were **not merged or independently reviewed here**. Incorporation is separately dispatched. Release1 #1254 remains verified; no repeated upload or cleanup.

## Implemented

- Main DM sends validate the 202 envelope, UUID, surface and exact `main_thread` target before clearing the saved submission. The sender sees a separate waiting-for-review section with local copy and a fixed guidelines link. It is not a message row: no delivered ID, thread preview, read credit or recipient delivery is invented.
- Original submission text comes from the immutable payload or saved snapshot, including a recovered operation. It is never correlated by matching text. Valid holds remove the corresponding optimistic/failed copy and preserve any newer composer draft.
- The existing reliable queue recovers a lost acknowledgement through the original operation receipt. Confirmed journals now get a read-only receipt check after restart, rather than being silently forgotten; missing or malformed receipts retain evidence and never trigger a new send of a confirmed operation.
- Own held-list reads are scoped to account/thread, after the authorized conversation read. They use the existing refresh cadence and a read-only Check review status control. A newer acknowledgement wins over an older GET; denied reads clear held text; transient read failures mark existing information stale. Session and thread changes retire the old view. The shared hook also validates an accepted item against its current scope.
- A held edit leaves the current message and thread summary unchanged. Only the acknowledged edit draft closes; newer typing is retained. Late responses from a retired account/thread do not apply to the new view.
- Removing an uncertain local submission can return an already-held result. It now says the message is waiting for review and explicitly states that local cleanup did not cancel review. The shared cancellation engine accepts an optional receipt validator before deleting the journal. Malformed outcomes retain the original ID, payload and no-send removal state; another cleanup attempt re-reads the outcome. Storage-failure copy says the submission was received, without asserting delivery.
- Ordinary 201 sends, 200 edits and exact 422/503 screening refusals retain their established paths. The existing cancellation wiring assertion was updated narrowly to require the new receipt validator; its behavioral boundaries are also covered by executable tests.

**MAIN UI TOUCHED:** owner-approved 011 sender-only DM review section and guidelines/status control; held-edit draft handling; saved-submission recovery and local-removal copy. No other Main layout, controls or design changes.

## Verification

Proof codes: **C** source/contract traces and exact byte checks; **I** isolated Node and Chromium fixtures. **P2** physical: none. **D** disposable DB: none in this client turn. **O** owner acceptance: none claimed.

| Check | Result |
| --- | --- |
| Focused Node: receipt parser, journal, send policy, staged Main/native attachment recovery | 65 passed, 0 failed |
| Actual MessagesSection + Axios + journal + UI, isolated browser | 64 assertions passed |
| Existing actual comment-controller browser suite after shared-hook/engine changes | 116 assertions passed |
| External / real API requests, both browser runs | 0 / 0 |
| Focused ESLint, 11 files | 0 errors, 0 warnings |
| Broader related Node suites | 100 tests: 94 passed, 6 inherited failures |
| Same broader suites on exact base (without 4 new tests) | 96 tests: 90 passed, same 6 failures |
| Source/test hashes | 12; verified against staged bytes before commit |

Messages checks cover desktop and phone-width fixtures; direct 202 and reload; distinct operation IDs; stale reads; newer drafts; release/refusal readbacks; another thread during an in-flight send; denied reads; lost acknowledgement recovery; malformed acknowledgement and explicit recovery; confirmed/removal journals after restart; missing confirmed receipt without resend; direct held edits and newer edit typing; ordinary 201/200 and 422/503; account retirement during send/read. Node tests additionally cover multipart snapshot parsing, original reply identity, malformed cancellation followed by corrected receipt, and prevention of sending while removal is unresolved.

The six inherited broader failures are four obsolete source-pattern assertions in `failedSendsPersist.test.mjs` and two copy assertions in `mediaAdmissionClient.test.mjs`. Their exact names and counts match the base in verification.json. Base bytes were extracted with `git archive` into this worktree's ignored `output/platform-sweep-held-messages-base`; dependencies were linked read-only to the existing local installation. No dependency installation or other checkout. One additional wiring assertion initially failed because it expected `remove()` without the new validator; it was updated and passes. No new failure remains in the compared suite. The six inherited items are carried, not marked fixed.

Fixture corrections: the first phone-width screenshot omitted the Main shell's `is-phone` class. Corrected the fixture wrapper and visually inspected the final screenshot. A later run exposed a restart-test race: the still-mounted component could consume the seeded journal before reload. The seed now unmounts that component first, so the assertion proves recovery after restart. Reran the complete Messages check. These are fixture corrections, not product layout changes. The screenshot illustrates the isolated view; it does not certify touch, hardware Back, keyboard or safe areas on either phone.

Commands and raw evidence: `evidence/round2-held-messages/{node-focused.txt,node.txt,node-base.txt,browser.txt,comments-regression.txt,eslint.json}`. Reproduce with serve-only `npx --offline vite --config tests/fixtures/platform-sweep-held-messages.vite.mjs`, then Playwright CLI `run-code --filename tests/fixtures/platform-sweep-held-messages.browser.mjs`. The existing comment runner was reused unchanged except local origin 4228→4229. Run `node docs/reports/platform-sweep-2026-10/android/evidence/round2-held-messages/verify.mjs --staged` after staging.

Focused Node command from `rora-frontend`: `node --test src/main/contracts/mainAttachmentActions.test.mjs src/main/contracts/nativeAttachmentActions.test.mjs src/main/messages/lib/heldMainMessage.test.mjs src/platform/heldText.test.mjs src/platform/recovery.test.mjs src/platform/reliableSendPolicy.test.mjs`. Broader comparison adds `src/main/contracts/failedSendsPersist.test.mjs src/platform/mediaAdmissionClient.test.mjs`; the base omits the new heldMainMessage tests. Final parser tests also prove that a committed receipt missing its result keeps the no-send journal until a valid readback.

`check_go(android-build)` returned go=true before Vite. No ordinary artifact or install was attempted. The legal guard rejects the same nine source mismatches as #1267; no new bound file changed and all required hashes are unchanged. `android/legal-binding-request.json` is the single active cumulative tracking file. **Per coordinator cadence, do not request another intermediate refresh; send it with client-source.** All three Vercel deploy guards and activationAllowed remain false. No bypass.

## Remaining work and precise limits

1. **011 server receipts:** confirm how GET `/rora/main/actions/main_message/:operationId` and cancellation return a held outcome, including after release/refusal/expiry. Current client tests use the published hold envelope in that receipt. The server's newer hold gate writes a separate table; cross-store recovery must be established by its contract and tests, not inferred from the 202 response. Direct holds are UI-proven here; live receipt compatibility remains unverified.
2. **011 unkeyed edits:** Main DM PATCH, like the carried native discussion edits, lacks a published operation/correlation contract for a lost 202. This increment handles a direct acknowledgement and preserves a failed edit draft; it does not invent a new key, correlate by text or automatically resend an edit. Exact server semantics are still needed for durable lost-edit recovery.
3. **Other 011 clients:** Verse DM, chat, bio and remaining legacy comment controllers still need integration. Initial profile tracing found combined saves in `/verses/settings`, Channel Hub profile patches and Main profile/media saves. Contract needs exact profile target IDs, which portions of mixed text/settings/media requests are held, and keyed recovery/release semantics before a whole draft can truthfully be cleared. No profile code changed in this increment.
4. Incorporate the separately dispatched corrected server source, including 717 v2 and 901 sign-in fallback/password/2FA/OAuth state picker. The remaining generic hold implementation, moderator decisions/events, D8 held-DM disclosure, source reviews and client parity remain required. Do not treat peer progress or source tests as live evidence.
5. Cumulative ordinary build after bindings match, guarded A16 in-place install with fresh preservation, iPhone parity and final combined release proof remain. No physical claim, installed status, store readiness or owner acceptance is inferred.

SWEEP-SOCIAL ledger delta **zero**. Phone untouched; no fresh preservation claim. Findings/social-ledger bytes and protected territories match the base. Original 12 untracked entries remain. Own named browser session and Vite4229 are closed before handoff. No backend/portal/iOS/shared-legal edits, migration, production write, environment change, deploy, store operation or subagent.

Skills used: **playwright**, C:/Users/Joshua/.codex/skills/playwright/SKILL.md, for isolated actual-component browser checks. No phone/design skill this turn. Resume from context.md at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-messages.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-messages/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
