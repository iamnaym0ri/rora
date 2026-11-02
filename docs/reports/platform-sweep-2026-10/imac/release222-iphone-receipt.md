# Release 2.2.2 — iPhone install and live staging receipt

Execution `imac-mvytl00z-diuzv`, PLATFORM-SWEEP r3 / `ios-release`.
Phone observations on 1 November local / 2 November 2026 UTC. Inputs release-source #1757,
deploy-verified #1760 and standing phones-available #1395. The user's
“passcode entered” message cleared the physical automation prerequisite.

**Installed:** exact release `a69e98682a25c5ad6f5e21218ba994c8e9228e5b`.
**Outcome:** all three generated test items were created once and removed.
Pick-time staging and stored-stage consumption were observed on all three
surfaces. Look Into's released remote image returned HTTP 200. The native room
image returned HTTP 404 after release. The deleted post remained in its direct
focus view. Native room keyboard coverage also reproduced. This is an install
receipt with findings, not an all-flows pass or owner acceptance.

## Exact source, build and install

- Release fetched from `origin/server/platform-sweep-22-r`; six input artifact
  SHA-256 values verified (`evidence/release222/input-artifacts.json`).
- Shared client equals `65c5bb7a531aeea579dd32947528dc7ada789c1c`; all 42 native
  source files equal reviewed `35b27392b4df3f7147fbccf2111988492968991c`.
  Frontend tree `64be33188ae85f55c8720728d4f7fedcd83846fc`; native tree
  `50736967b4959a3030f30445692a191f430d2867`. No product changes made here.
- 352 raw legal binding hashes matched; `activationAllowed=false`. Exact
  frontend lock SHA-256
  `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.
- `check_go(ios-build)` and `check_go(ios-install)` both returned go. One
  ordinary signed build, one in-place install. `npm ci`, mobile build,
  Capacitor sync and Xcode build succeeded. Xcode 26.3 / iOS SDK 26.2,
  Debug 1.0.0 (1), `com.rorasocial.app`, iPhone-only family `[1]`.
  Automatic development provisioning used the existing signed-in Xcode
  account. Strict/deep codesign verified; Apple sign-in and declared-age-range
  entitlements present. No App Store record, distribution or upload.
- Privacy manifest has 15 collected types including PhoneNumber; SHA-256
  `2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee`.
- ZIP SHA-256
  `a4763515deb86f6b1d1ba531c7d4fff3a11e483eae38fd06d6ee0ff11d4ff466`:
  `/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-release222-a69e9868/Rora-a69e9868.app.zip`.
  App executable `4be69e645d0946da960bf1c9d2fe7d10e92407cd963ad24d05c979c83ba12772`;
  debug dylib `16a2db5cf3c1f1ff03ccd04ec8b51fac5e00437506f0383d2150fccf880311be`.
- All **154/154 installed asset hashes** match the build; entry
  `index-v54Sc26e.js`. Phone `/health` read returned 200 with exact deployed
  SHA `a69e98682a25c5ad6f5e21218ba994c8e9228e5b` at 05:55:53.946Z.

## Preservation and proof boundaries

Physical device: iPhone 11, iOS 27.0, account 28. Fresh reads before build,
before install and after install preserved all five original full recovery
rows: three failed share actions, original 717 mutation and legitimate empty
Main thread-2 draft. The original journal hash was
`a834ed0b15328b3c3d6bbbcdce72b7e2d6ff3daccc842cfcadbf436f54bb0757`.

Final read at **05:55:41.230Z**: account 28 / me 200, Feed, BODY focus, no
dialog. **All five original rows and all push hashes are unchanged.** Working
and durable journals agree. Three new local rows remain: empty native-room
draft, empty Look Into draft, and the deleted room message's original recovery
metadata (`fields/sources/self`). These are bookkeeping residue, not pending
social content. They were not erased through Inspector. Final journal hash
`b93869022ae9ede0f06add4c99b640ec2e82aa624f750a54d206e2be26bb60d8`.
Exact keys and hashes: `preservation-comparison.json`.

P2 denotes native screenshots/taps/typing on the physical phone. I denotes
Inspector state, passive network capture or ordinary authenticated read-only
API checks. C denotes source identity/carry-forward evidence. **File selection
used Inspector File/DataTransfer at the ordinary input change boundary**, then
ordinary native Send/Post/Delete controls. It does not certify the native
photo/file picker. No fixture code was added to the release. Before every tap,
the current screen and target were read and Rora foreground identity checked.

All images were new PNGs containing two flat rectangles. Fixtures and exact
byte hashes are in `fixtures.json`. No calls, Apple ID sign-in, consent,
account switch, logout, network change, accessibility-setting change, user
email or production configuration action occurred. WDA and both owned forwards
were stopped. No other daemon was restarted.

## Live results

All times below are UTC. Request durations use one clock per request. The
Mac's passive capture timestamps and iPhone timestamps are kept separate;
`admission.since` is not treated as the exact clearance time. Operator reads,
typing and keyboard dismissal deliberately separate pick and Send; that gap
is not scanner latency. There was no app/request timeout and no repeated send.

| Surface | Stage operation, slot 0 | Pick / stored observation | Upload / Create-or-Send request |
|---|---|---|---|
| Only-me Aesthetic post | `96229ebc-3ebc-456a-82bb-204a789b89f6` | 05:37:33.856 / 05:37:52.304 | 1.821 s / 1.371 s |
| Aesthetic native room 2, #main | `0aba5344-ec45-48b4-aa35-9f72954c5fa4` | 05:42:50.384 / 05:42:53.498 | 1.822 s / 1.516 s |
| Look Into, owner 30 | `fd41b502-de6f-4101-91d3-df53a14d9f6c` | 05:53:39.827 / 05:53:43.588 | 2.044 s / 1.426 s |

### Only-me post / 066 / #286 / R221-A2

Native Aesthetic entry and composer, tagged caption, visibility **Only me**.
Pick initiated stage status then upload before Create. Resource timing records
upload completion at 05:37:36.589Z, well before Create. Create consumed the
stored stage; no second file upload. One create returned post **3500**, owned
by account 28 / persona 1 / Verse 1, private visibility.

After completion the composer was closed with no review notice, scan state or
Done step. Own post detail later rendered the generated 156×156 image normally.
Own detail projection at 05:39:27.096Z was released/full. The earliest held
render and precise “at once” transition were not continuously captured, so
this smoke does not certify that timing or a human-held variant. Prior #286
source/fixture parity carries for those states. No other-account visibility
claim is made for an Only-me post.

The profile viewer lacked the removal action, so the same owned post's valid
direct-focus route `/verse/aesthetics/feed/item?postId=3500` was opened through
Inspector route setup. That route entry is not native navigation proof.
Native Post actions → Remove post → Remove sent one DELETE: 200 at
05:40:24.735359Z (Mac). Canonical detail returned 404 and own list had zero
ID/caption matches at 05:40:45.127Z. **Removal succeeded.** However, the focus
view still displayed the removed image and caption until native Close post.
This is **PS-FUNC-IOS-731**, the remaining direct-route case of R221-A2.

### Native Aesthetic room / 066

Existing joined Verse 1 / room 2 / #main; no reply, mention or third-party
content interaction. One generated attachment staged at pick, HTTP 201 stored
before Send. The first attempt to locate Send found the keyboard covering it;
no native tap/request was issued. After fresh keyboard dismissal, **one actual
Send** consumed the same stage and returned message
**`fb50206e-619a-4715-92de-7c4737334b95`**. Committed normal message observed
05:44:06.781Z; own API projection released/full at 05:44:32.144Z. No review or
scan state appeared.

The image displayed **“Image unavailable.”** At 05:45:02.353Z the exact
server-minted media URL, used unchanged with the phone session, returned
**404 application/json, 38 bytes**. Signed path is withheld from published
evidence; response hash and path hash are recorded. This is
**PS-FUNC-IOS-732 (P1)**; server needs to correlate the stage/object path and
media gateway projection. The same symptom did not occur on Look Into.

Native deletion of only this test message returned 200 at 05:46:00.641852Z
(Mac); room read at 05:46:02.087Z had zero ID/caption matches. After removal,
a fresh native tap of the **empty** composer, without file injection or typing,
again put its y=808.89–852 controls below the keyboard-visible viewport of 508.
Outer scroll stayed zero. Screenshot corroborates the hidden composer.
**PS-UX-IOS-733 (P2)** is distinct from the previously verified Settings fix.
Keyboard was dismissed and the room exited normally.

### Look Into / 912

Selected the existing Aesthetic conversation
`50a596f5-9edb-40b9-8550-f450a7908417`, counterpart persona 12 / account 30.
Fresh main-profile and Verse-profile projection bind the owner handle; no
other conversation or Everyone send was used. Initial disabled placeholder
was a loading state and resolved before any attachment action.

Pick started the upload before Send. Stage was stored at 05:53:43.588Z. Send
read the same stage's stored status and consumed it: **no file re-upload**.
One send returned **`de144e99-e079-4841-b123-e54ec718cdfa`**, committed normal
message observed 05:54:13.364Z, released/full projection at 05:54:46.548Z.
The local 164×164 preview rendered. Independently fetching the exact remote
attachment URL at 05:55:08.563Z returned **200 image/png, 1166 bytes**, SHA-256
`6d9b69fd23766d8d4294538bbc849a141e61b72e5ddc966543f7c7f8f64f7130`.
The delivery image is normalized by the server; its hash need not equal the
465-byte source fixture.

Native Delete message → Confirm returned 200 at 05:55:17.116822Z (Mac).
Thread read at 05:55:19.009Z contained zero exact ID/caption matches. Reversal
is complete. Native Back to conversations and Feed succeeded.

**Prescreen reuse:** the phone proves pick-time upload, stored receipt reuse
and absence of a Send-time file upload. The server source composes the owner /
SHA-256 prescreen with the parent admission. The exact live L2 cache-hit/result
must still be correlated server-side using the operation IDs above. No phone
read proves the worker execution or a recipient-device render.

## Findings and carried states

- **PS-FUNC-IOS-731 — open, P2:** direct-focus deletion leaves a stale post.
  `verseNav.jsx:5144` compares only `baseState.postFocus?.postId`; a valid
  query-based focus can remain when that field is absent. Android should
  reconcile the active routed post identity as well, preserving the guard
  against a late delete closing a different post. No shared edit here.
- **PS-FUNC-IOS-732 — open, P1:** released staged native-room image returns
  404. Evidence is live; root cause is not yet established. Correlate
  `composerStagedMedia.js:38,155`, room send and the original media projection.
- **PS-UX-IOS-733 — open, P2:** native room composer is covered by the keyboard.
  Shared composer `AestheticPhoneMessages.jsx:2122,2139`; geometry above.
  Preserve native outer-scroll hold. Investigate the shared viewport/keyboard
  placement before changing native code.
- **PS-FUNC-IOS-722 — proposed fixed-unverified:** staged source and 068
  uncertainty recovery now have accepted source/fixture parity, and this
  ordinary successful staged create did not reproduce the earlier timeout.
  No forced timeout/replay on the owner phone. Historical root cause and
  accepted #1632 “not received, no server write” remain unchanged.
- Reader files, 068, human `awaiting_attached_file` rendering: carry #1755
  source + fixture parity (76/76 Node, 31/31 desktop WebKit); no new Reader live
  claim. Android owns the Reader live proof under this turn's guidance.
- Native 700/701 and prior signed capability proofs carry. 703 Apple login /
  O-16 deletion-revocation, store validation, and consent-dependent age checks
  are not performed here. No store or seal completion claim.

The two full-screen composer `role=dialog` matches in helper assertions were
ordinary composer UI, not native permission prompts. They stopped helpers
before any repeated action. A source read and fresh screen resolved each.
The room locator failure also preceded the actual Send. These instrumentation
events are not app timeouts or failed social submissions.

## Handoff

Publish `installed / ios-installed`, source exact release a69e9868 and ZIP
hash above. PS-3.11 and PS-3.26 remain **in_progress** because the new findings
and exact prescreen correlation remain. Server: correlate the three stages,
especially room media 404 and live prescreen reuse; reconcile cleanup residue.
Coordinator: route 731 and 733 to Android and group the release findings.
No more test uploads, installs or deletion attempts are requested for this
completed smoke. All server-visible test content has been reversed.

MAIN UI TOUCHED: none authored in this turn. Skills used:
`/Users/josh/.codex/skills/rora-iphone/SKILL.md` (native device input and lock).
Machine-readable receipt: `evidence/release222/receipt.json`. Raw screenshots,
unscoped reads, build logs and one-use automation remain private under the
build directory. `private-screenshot-index.json` records capture hashes.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release222-iphone-receipt.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release222/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
