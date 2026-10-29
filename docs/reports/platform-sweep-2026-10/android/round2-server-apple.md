# Round 2 — server contracts and Apple client eligibility

Task `android-incorporate-server`, execution `android-mvtxmmk2-nmop6`, PLATFORM-SWEEP revision 2. Publication is **client-work**. This is source and local fixture evidence, not a deployment, native OAuth pass or store-readiness verdict.

## Source and ownership

Started at `0dd24a7621ea79c6028bcd377188eef71c91d1dd` (completed handoff #1195). Fetched the validated server source #1189, `bd51af75259bda440e1f469b8e3637b13f1587bf`, from origin. Both supplied artifact hashes match: server `phase3-round2.md` = `87dfa1b0f598cd89f4b8e5ef639fc504832762216cacba79ade2aed388962c53`; server `context.md` = `5d6bb04660ddae0b3584d4c134d1f025a2872ed0dbb9d006778f2af1ec2d6d99`.

Merge `5cc198735f8184eba81d49e30f6d3d02b8482fd9` has those exact two parents. Its 49 imported files are the published server changes, including the six requested source bindings. No backend, portal, contract, legal or iOS file was authored by Android. The newer server-work `24dd6cee` was not incorporated. Imported migration files remain the server's release responsibility; Android applied no SQL.

## Changes and proposed states

| Finding | Delta | Proposed state and limit |
| --- | --- | --- |
| PS-STORE-IOS-703 | `src/main/utils/authProviders.js` makes Apple eligible by default in the shared build. Existing provider readiness still controls whether the button appears. Explicit `VITE_AUTH_APPLE_ENABLED=false` still disables it. | Shared-client implementation and fixture proof complete; canonical finding stays open for O-15, native/provider flow, revocation and independent review. No duplicate Android finding. |
| PS-SAFE-API-011 | Consumed published receipt-before-screening retry rule. Added tests around the existing durable-action controller: successful receipt after restart, 409 conflict, 410 expiry and 503 receipt lookup failure. | Client contract regression pass only; canonical finding stays open. Existing safe retry behavior required no production change. |
| PS-SAFE-API-012 / PS-SAFE-WEB-030 | Published intake/form/document contracts remain unchanged for the client. Imported six legal bindings now match this client tree. | Previous implementation carries; no new live closure. |
| PS-STORE-ANDROID-405 / PS-AGE-API-031 / PS-AGE-API-903 | Inspected published age and quiet-hours contract modules, with review #1194. | Open. No native bridge wired against the disputed schema or unconfirmed school window. |

703 uses the existing implementation instead of introducing another OAuth path. Login and Register require an explicit `providers.apple.available === true`; unavailable, malformed and failed responses hide Apple. Their existing callbacks preserve login/signup intent and the safe return path. Signup still screens the birthday before opening OAuth. Settings retains its separate server-projected Apple availability gate; RegisterComplete retains server-issued signup-token, birthday and legal submission requirements. Those latter two consumers were source-traced, not given new runtime proof. Existing mobile system-browser, PKCE, callback validation and account-link handlers are unchanged.

**MAIN UI TOUCHED:** the owner-approved 703 Apple eligibility on Login/Register, Apple signup completion and Settings' linked-account row. Those existing controls become eligible when their server prerequisites are met. No layout, styling, copy or callback behavior was changed.

## Verification

- `node --test src/main/contracts/authProviderVisibility.test.mjs src/platform/textScreeningOutcome.test.mjs src/platform/sendRefusalRelease.test.mjs`: **15/15 passed**. Explicit build-off behavior is covered. Retry tests use memory-only storage and the nonsense canary; no message was sent.
- Playwright CLI against the actual Login/Register components: **26/26 checks passed**. Eight screen/provider combinations cover ready, unavailable, malformed and failed responses. Apple leads the existing order when ready. Login reaches the mocked Apple start path with login intent and safe next; signup without a birthday never requests eligibility, a server refusal prevents OAuth, and an adult fixture reaches signup OAuth only after eligibility succeeds. Two mocked OAuth starts, two eligibility requests, zero unexpected API routes, zero external requests. No credentials or accounts were created. Full result: [verification.json](evidence/round2-server-apple/verification.json).
- ESLint on the changed production utility, two test files and fixture JSX: **0 errors / 0 warnings**. `git diff --check` passes.
- `assertLegalArtifactIntegrity()` **passes**, including source hashes. `activationAllowed` remains false. All three Vercel deployment guards remain false.
- The auth fixture is a separate HTML entry under `tests/fixtures`, guarded to local development origins; no application import or Vite release input points to it. Built-artifact exclusion remains unverified because the ordinary build stops before Vite.

## Ordinary build: server baseline refresh required

`check_go("android-build")` returned GO for this execution. `npm run build` ran the ordinary prebuild, without a bypass. Command Panel operations isolation passed and operations contracts passed **18/18**. The freeze check passed **9812/9813** and stopped the build before Vite. The legal mismatch is resolved; the one remaining failure is the intentional resource-navigation protection from prior client source `0dd24a76`.

Server request: refresh the `embedded.resources.http.viaImportedHelper` inventory in `backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json` for the two approved helpers **`externalHttp`** and **`openResourceUrl`**, using the combined client tree and the existing deliberate regeneration procedure. The `direct` and `viaClient` arrays are unchanged. Preserve the rest of the freeze contract. Android did not edit the server-owned baseline or bypass the check. [Build output](evidence/round2-server-apple/build.txt).

This is an agent-resolvable dependency, not an owner stop. No APK, install, compiled native validation or phone flow was attempted. No environment variable was changed.

## Review limits and continuation

The iMac's #1194 changes-required applies to exact `bd51af75`: 011 profile normalization/Channel Hub screening; 010 final authority/object checks and reveal state; 002 recovery pagination and dispatch; 031 install correlation and current signal mapping. Android imports its published contract shapes only and does not certify those server implementations. Server must republish corrections; accepted #1168 subsets carry. Age/quiet-hours endpoints and source in later server-work are not treated as reviewed or deployed.

O-15 Apple Developer provider setup remains an owner prerequisite for the iMac's real sign-in/revocation pass. No new owner action is needed to continue Android's independent 400 CSP/headers and 717 draft/upload recovery work. 717 requires coordinated server upload-receipt reconciliation; never erase or resend its uncertain upload to force a result. Country/state/birthday/quiet-hours/update screens still need consumable server contracts. Both phones, client-contract/client-parity and the final combined build remain outstanding.

23 Android findings retain their prior dispositions: 9 open, 12 fixed-unverified, 1 verified, 1 deferred. This report moves no whole finding to verified or accepted. Pinboard PS-3.04, PS-3.09 and PS-3.16 remain/move **in_progress** for the client work above.

SWEEP-SOCIAL ledger delta **zero**; ledger bytes unchanged. No phone access, fresh preservation claim, social action, production request, deploy, migration application or legal activation. Original 12 untracked entries preserved. The private Chromium session and Vite on 4207 were closed; the occupied 4199 listener was left untouched.

Skills used: **Playwright CLI**, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`, for the isolated actual-screen checks. No phone or design skill used this turn. Context file: `docs/reports/platform-sweep-2026-10/android/context.md` at the publication commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-server-apple.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-server-apple/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/social-ledger.md
