# Targeted iPhone parity — b97b798a

**CHANGES-REQUIRED: PS-FUNC-IOS-747 remains open.** PS-UX-IOS-748 and
PS-FUNC-IOS-749 pass installed/native verification. Both confirmed test posts,
3511 and 3512, are reversed with one DELETE each and authenticated 404 proofs.
C-731 cold-entry deletion remains unverified because native links lose the post
identifier before the post view opens. Ordinary internal deletion closes the view.

Execution: `imac-mw402jwa-q2jd1`, PLATFORM-SWEEP revision 3, 5 November 2026.
Input Android #2087 / `ce6e7d33-3f01-4e65-99a7-a89435e42aa0`:
`b97b798a0b6105a57be60812b2470e1a6dbf5918`, reviewed from
`0d67f0b2410219f02902ca128037e7b74542ea96` (#2079).
Native source remains `d2c298e715dafa0a30bcee6260f50e8eefd36601`.
Server trees equal reviewed `e942f689152ea1e36d90f840b0f62403662b2564` (#2086).
Criteria: current coordinator's targeted 747/748/749/C-731 note, PLATFORM-SWEEP
r3; Apple HIG pinned 28 October 2026 and WCAG 2.2 AA where applicable.

## Results and required correction

| Check | Evidence and disposition |
| --- | --- |
| 748 action reachability | **PASS installed/native.** Close, Edit, Remove, Like, Comments, Board Saves, Share, Insight and Save to board all reachable after native scrolling, with positive hit tests. Targets are at least 48 points high. No Like/Save/Share action submitted. Native accessibility tree exposes Close post, Edit post, Keep, Remove and named action controls. |
| 3511 reversal | **PASS live.** Exact account 28/Grunge V 138 post/caption verified before real Remove. One DELETE at 20:53:37.601635Z host, HTTP 200 at 20:53:38.668797Z; response `ok=true, postId=3511`. Authenticated detail GET at 20:53:47.727Z returns 404, `Post not found`; focus closed. Own profile subsequently shows zero posts. |
| 749 internal edge Back | **PASS native.** Opened 3511 by its feed-title tap. Swipe `(20,560)` to `(355,560)` over 450ms changes focus present to absent, remains `/verse/grunge-v/feed`, no dialog and no Verse exit. Native recording plus before/after observations. |
| 747 warm and cold focused links | **FAIL installed/native.** Fresh Private 3512 was confirmed created. Both OS deliveries of `/verse/grunge-v/feed?focusPostId=3512` settle at bare `/verse/grunge-v/feed`, without focus. Same result for the earlier warm 3511 check. |
| 747 nested link | **Partially fixed.** `/verse/grunge-v/feed/item?postId=3512` settles at the usable bare feed; the previous repeated relative redirect/black-screen failure is not observed. It still fails to open the intended post. |
| C-731 | **Fixed-unverified carried.** Native cold entry never reaches focus, so no cold-entry deletion pass is claimed. Both internal feed-open deletion views close after success. |

The remaining cause is independently reproduced with the exact built source's
real `parseInternalDestination` in
`rora-frontend/src/platform/urlPolicy.js:40-54`: its query allowlist omits both
`focusPostId` and `postId`. The real function returns `/verse/grunge-v/feed` and
`/verse/grunge-v/feed/item` respectively. `linkDelivery.js` uses that parser at
receipt and dispatch. This explains the native entry loss before the corrected
router can consume the identifier; the actual router behavior with a preserved
identifier is still unverified on the phone.

**Android correction:** preserve the appropriate post identifier on supported
Verse routes through both URL-policy passes, with bounded numeric validation and
duplicate-parameter rejection, retaining exact-origin and unsafe-query rejection.
Exercise the real OS-delivery/dispatch boundary in fixtures, then publish one
corrected buildable client source with required CI green. Do not relax the URL
guard or replay either historical unknown. No iOS-native fix is indicated here.

## Source, build and installation

Independent checks verified all eight supplied artifact hashes, 25 requested
source hashes and 357 combined legal bindings. Client source/tests equal b65dda02,
server source equals e942f689, native source equals d2c298e7, lockfile unchanged;
activationAllowed remains false. The behavioral diff is four source files and
six fixture/test files. Android's unchanged 82 Node and 27 real-component Chromium
plus six rechecks carry as peer fixture evidence, not installed proof.

Fresh GitHub job reads show all ten required jobs successful on exact b97b798a:
42102437541, 42102436400 and 42102436494. The configured optional Public Schema
Exposure Gate is skipped. No hosted rerun or exception requested.

One `check_go`-authorized ordinary build and one authorized in-place install:
exact `npm ci`, unmodified mobile build (17 isolation / 18 operations / 9813
freeze checks), 69 text assets / 9,155,533 bytes / zero forbidden findings,
Capacitor sync, signed Xcode 26.3 Debug build with iOS SDK 26.2 and development
provisioning refresh. Native entitlement, signature and privacy checks pass.
Installed version 1.0.0(1), bundle com.rorasocial.app; **154/154 installed asset
hashes match**, entry `index-CO_pSSRt.js`. No archive or store action.

Local signed ZIP:
`.b6-builds/platform-sweep-parity225-focus-b97b798a/Rora-b97b798a.app.zip`;
SHA256 `f27d2420d94501231f0f09b556ed01fed68ec9d1b9fa00e2d3e178f3e1f8326e`.

The first WDA initialization timed out before any product build/install. The
owner then said “pass entered”; the second initialization succeeded in this same
turn. This resolved historical setup failure is not the verdict or a current block.

## Social actions, preservation and limits

The current coordinator explicitly authorized one fresh text-only Private post
for link testing after 3511 cleanup. Post **3512**, caption
`[sweep-test] iPhone 225 focus links 20261105 b97`, operation
`b42b2a20-4eef-49fb-aea3-022f2882081d`, was created from an empty canonical scope.
One create POST at 20:55:54.645477Z host, 571 bytes, HTTP 200 at
20:55:55.673016Z; authoritative receipt supplies 3512. The author view appears
without progress/scanning text and reconciles; canonical action/draft clear.
No replay. This supports the carried scoped 742/745/746 passes.

After link checks, native feed-title navigation opened that exact post for
reversal. One DELETE, HTTP 200, then authenticated detail 404 at
20:59:45.926Z; focus closed. Exact timings/receipts are in `social-reversal.json`.
No media, other counterparty, report, message, call, email or other social action.
Ordinary navigation can emit enter/view/realtime/activity requests; those are
distinguished from the single create and two explicit deletions.

Fresh preservation was read before build, before install, after install and at
flow boundaries. Final **21:00:33.234Z**: account28, `/me` 200, Main Feed, BODY,
zero dialogs. All twelve original rows are byte-identical: seven drafts, four
actions, one mutation; working and durable journal SHA256 both
`61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6`.
Both retained unknowns are untouched. No account/network/VoiceOver/text-size
settings changed. Native accessibility labels were inspected; no new full
VoiceOver or largest-text interaction pass is claimed. Keyboard dismissal used
the native accessory Done. Other accepted facets carry at their recorded scope.
Owned WDA runner 78714 and forwards 78712/78713 stopped; final status has none.

No product files edited; **MAIN UI TOUCHED: none**. No deploy, environment,
migration, user email, store upload or main push. The five inherited untracked
paths remain preserved. Other phone rows and real calls remain post-release
proofs; historical account28 reconciliation and PS466 stay separate.

Evidence: [evidence/client-parity-b97b798a/](evidence/client-parity-b97b798a/).
Native screenshots and recordings stay local; committed index contains hashes.
Source fixture, Inspector inspection, native input, installed assets and live
receipts are explicitly distinguished. Skill used:
[/Users/josh/.codex/skills/rora-iphone/SKILL.md](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
SWEEP-SOCIAL/current coordinator authorization governs the two reversals and
the single fresh Private fixture. Context: [context.md](context.md).
