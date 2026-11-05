# Release 2.2 iPhone parity — saved artifact, physical check blocked

PLATFORM-SWEEP r3, task `imac-parity-client`, execution `imac-mvxdqk0f-qpi0y`.
Input client-source #1673 / `1a082ad4-b291-4eac-90a3-8cc1b9adcd6e`:
`9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`, `android/platform-sweep`.
Native source: `35b27392b4df3f7147fbccf2111988492968991c` (R2.1 iOS).
Cumulative client base: `cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab`.

**BLOCKED by the iPhone's XCTest passcode prerequisite. No parity verdict,
install or social test is complete.** The host-only ordinary signed Debug
artifact is ready and verified, so a retry should reuse it after hash checks.
This task supersedes the blocked R2.1 phone-smoke task; do not run both chains.

## Physical prerequisite and preservation

After `check_go(ios-build)` returned GO, WDA startup reached an OS prompt:
“Enter iPhone Passcode for XCTest / Enable UI Automation.” Native DVT screenshot
`evidence/client-parity-9b6e919c/ui-automation-passcode.png` records it.
No tap, text input, install, sign-in, consent, call or social action occurred.
The Wi-Fi icon is visible; that is not proof that Rora reaches its API.

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) says:
“If the phone is locked or shows an OS passcode/trust prompt, stop and request
that one owner prerequisite.” Device interaction stopped. WDA and both USB
forwards are stopped, confirmed by the final status read. Host-only build and
fixture checks completed without interacting with the phone.

Fresh account28/session/draft/failed-action/pending-work and installed-build
preservation reads were not possible. Last known installed R2.1 and the six
saved recovery entries remain historical evidence, not a new preservation
claim. No networking, accessibility, storage or account setting was changed.

**Owner action:** enable XCTest UI Automation by entering the passcode on the
iPhone itself when prompted; leave it unlocked, idle and showing Rora Feed,
with Wi-Fi already on. Then run `admin retry imac imac-mvxdqk0f-qpi0y` and be
available to approve the XCTest prompt if it appears again. Never send the
passcode in a message. A review task has no progress handoff alternative here,
so the task's blocked fallback applies.

## Source, build and fixture evidence

C: fetched the exact client from origin; all four input artifact hashes match.
Its 42 tracked native files exactly equal approved native35b27392 before and
after Capacitor sync. Isolated snapshot: 5,045 selected files, all349 legal
bindings match; activationAllowed=false. No source edit or fixture injection.
Three Vercel deploy guards remain false. Frontend lock SHA-256:
`2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.

Each build stage had fresh `check_go(ios-build)` approval. Exact-lock npm ci,
ordinary `build:mobile`, Capacitor sync and ONE Xcode signed Debug build pass.
Xcode26.3 / iOS SDK26.2, com.rorasocial.app, version1.0.0(1), iPhone family[1],
normal site origin https://rorasocial.com. Automatic development provisioning
used `-allowProvisioningUpdates`; no store record, distribution or upload.
Strict/deep signature verification passes; both Apple sign-in and Declared Age
Range entitlements are present. The manifest has15 collected types including
PhoneNumber and exactly matches the reviewed native manifest.

Saved artifact:
`.b6-builds/platform-sweep-client-parity-9b6e919c/Rora-9b6e919c.app.zip`.
SHA-256 `13c01515f2b35364b62dbd3c4d2148f4a00c4d54736152fa99f705c722f40730`.
App binary SHA `0beef42e8dde81d48d3e7c24f082ec7080bc438e703cdc81ff14477e39dfab35`.
Debug dylib SHA `2688a4256f3b1da835d47702d9e449f5052e8669187fbf43d0ee8b57981f7454`.
Full asset hashes are in `signed-build.json`. This is a development review
artifact, not a release install receipt or validated store archive.

I:164 focused tests pass: Hub unknown/terminal exits and admission/review
recovery, composing stages, room operations, multipart deadline and upcoming
policy. Initial snapshot omitted the room contract JSON, so136 passed and that
suite could not load; copying its exact Git blob allowed the room28/28 rerun.
This was a reviewer snapshot setup error, not a client failure. No network or
phone fixture was used. Earlier server-accepted unknown-exit facets carry;
the latest terminal source review remains the server's independent verdict.

C: fresh exact-head CI: Baseline run41276172658 and Secret Scan run41276172652.
Frontend build/lint, backend syntax, portal, codec and both secret scans succeed.
Public Schema retains its role-push conditional skip. No CI rerun triggered.
Combined release assembly still requires its full CI gate.

## Scope and next physical checks

The source includes the multipart120-second inactivity/900-second absolute
deadline without automatic retry, Main DM pick-time staging, R3C-4's
“Verse one-to-one direct messages” copy, and interim notices in upcoming policy.
Hub Dismiss has48px controls and status semantics in source. These facts and
fixtures do not prove keyboard, safe areas, edge Back, VoiceOver or large text.

On the owner retry, read the current screen and preservation afresh. Stop if
another app or a call screen is in front. Under fresh ios-build/ios-install
guards, reuse the saved artifact and install in place ONCE; no rebuild needed
while source/native/artifact identity matches. The live API is R2.1; 2.2 server
routes are not live. Perform only the coordinator-authorized checks:

1. ONE new benign generated Only-me Aesthetic post, `[sweep-test]` caption;
   record timing, observe release, remove and ledger. Stop on another timeout;
   no third attempt.
2. ONE benign image DM in the existing account30 thread; establish that upload
   starts at selection, then send, observe release, unsend and ledger.
3. Settings R3C-4 copy and upcoming-policy interim notices, including touched
   screen accessibility/navigation checks. Restore any temporary text size or
   VoiceOver change; finish on Feed.

Room retry and Hub receipt remain source/fixture parity only until server2.2 is
live. Never exercise those new routes against R2.1 or install a fixture harness
on the owner's phone. No Apple sign-in/consent or call. No user email.

PS-FUNC-IOS-722 attempt1 is now recorded in the ledger as **not received, no
server write**, from authoritative server#1632 (only preflight; zero stages,
admissions and jobs). No server cleanup is needed. Preserve its old draft and
the original717 mutation; do not reuse the earlier publish-once/install-once
scripts.722 remains open for physical proof; timeout fixtures do not establish
durable Aesthetic recovery.064/912 fixture results are not installed/live claims.
PS-3.01/3.11/3.26 remain in_progress. Owner acceptance is not claimed.

MAIN UI TOUCHED: none authored by iMac. Candidate's approved Main delta covers
DM/Look Into attachment staging/recovery, multipart deadlines, Settings copy
and upcoming notices. No backend/shared/native product edit, production access,
deploy, environment change, migration or social mutation. Five inherited
untracked entries preserved. Skills used: rora-iphone; GitHub connector read-only.
Evidence codes: C/I above; P2 only OS screenshot, no app-flow proof; D none new;
O required physical automation approval, not acceptance.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-9b6e919c.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-9b6e919c/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
