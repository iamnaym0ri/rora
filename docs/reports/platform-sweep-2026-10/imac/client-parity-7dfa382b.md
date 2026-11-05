# Release 2.2.2 — cumulative iPhone client parity

Task `imac-parity-client`, execution `imac-mvym3ilf-xyl8y`, input #1739
(`fb15f159-118a-46a4-a949-af78ed96d106`). Review source:
`7dfa382b983809ab185d643ccb4bc4066b3ffba0`, `android/platform-sweep`.
Delta base: `9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`.
Native composition: `35b27392b4df3f7147fbccf2111988492968991c`.
Coordinator scope: one signed Debug build and one in-place install, with
physical checks limited to behavior supported by live R2.2.1.

## Verdict and limits

**REVIEW-PASS for the authorized client-parity scope.** No new client defect
found. The cumulative post, room and Reader changes are independently reviewed
with source and fixture evidence. The installed candidate runs with account 28
preserved; R3C-4 copy and the upcoming Privacy notice are physically observed.
This is a development parity install, not the final combined release receipt.

065 / 066 / 912, owner #286 and R221-A2 remain **fixed-unverified for live
2.2.2 behavior**. Post/room composer staging, Reader pending-file publication,
invisible author holds, release/removal and Look Into prescreen reuse cannot be
certified against the older R2.2.1 API. Both phones must prove these after the
reviewed 2.2.2 release is deployed under the owner's grant. Look Into specifically
needs a generated image, upload beginning at pick, server-correlated prescreen
reuse at Send, and reversal. No new live post, room message or Look Into send
was attempted in this turn.

## Source and fixture evidence (C / I)

- Exact source fetched from origin; all four supplied artifact hashes match.
  The 41-file cumulative client delta is recorded in `delta-stat.txt`.
- All 352 legal bindings match the raw composed source; `activationAllowed`
  remains false. Reader stage contract `.2` and server 700de4fb are incorporated.
  Server passes #1731 and #1738 carry by source identity, including 729's real
  moderator-RPC release guard and 730's preserving rollback. No migration was
  written or applied here.
- #286: accepted automated, human, uncertain and missing-stage holds complete
  normally for the author; no review notice or Done step. Removal takes
  precedence. Client projection does not grant another viewer authority.
- 066: composer selection starts staging; create consumes ordered staged
  references without multipart media. Unknown outcomes retain the durable
  submission fence. Only the explicit no-write text refusal releases it.
- Reader: private Resource Core staging preserves exact operation/bytes,
  status-first recovery and local prose/File on missing or fenced routes;
  no generic/public fallback. Pending file creates carry text-only metadata
  and resource IDs. Pending edits retry only on the documented no-write
  response after clearance, with the same operation, version and payload.
- Rooms preserve receipt-first recovery, replacement identity and no resend
  on unknown. R221-A2 removes only the confirmed deleted post's focus/stack;
  failed deletion and other focused content remain.
- Independent tests: 72 staging/composer/rendering cases, 70 touched
  admission/edit/profile-link/room cases and 12 accessibility helper/source
  cases all pass (154 total). The initial test invocation missed an extracted
  fixture path; correcting that isolated snapshot setup made the rerun pass.
  No product file was altered. Android's unchanged wider suites and negative
  controls carry; they were not rerun or relabelled as this review's tests.
- Read the candidate's supplied CI runs 41374966633 and 41374966627: six
  executed jobs succeed; Public Schema Exposure Gate is conditionally skipped
  by the existing role-branch workflow. Full release CI remains an assembly
  prerequisite. No guard exception or bypass was used for the client build.

## Build and install identity (C / P2)

The managed checkout stays on `ios/platform-sweep`. An isolated snapshot under
`.b6-builds/platform-sweep-client-parity-7dfa382b/source` contains exact client
and native blobs; no shared-client/backend edit or branch checkout occurred.
All 42 tracked native files remain byte-identical after Capacitor sync.

`check_go(ios-build)` allowed dependency preparation, mobile build, sync and the
single Xcode build; fresh build/install guards allowed the single installation.
Clean `npm ci` used frontend lock SHA-256
`2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.
Ordinary `build:mobile` passed: operations 18/18, Command Panel freeze 9813/9813,
Vite legal guard, private-data assertion 69 text assets / 8,955,815 bytes /
zero forbidden findings. Capacitor sync and Xcode Debug build passed.

- Xcode 26.3 / iOS SDK 26.2; iPhone family only; normal Rora API/site origins.
- Debug 1.0.0 (1), ordinary development signing. Strict deep codesign passes.
  Sign in with Apple and Declared Age Range entitlements are present.
- All 15 privacy collected types remain, including PhoneNumber; manifest
  SHA-256 `2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee`.
- ZIP SHA-256 `be416a427e1cbdd1a1d01878659db3e55a3dd87721c275f99c541cd7f2e855c1`.
  Executable `90b082eb5c228ac39d8b5581ad1260fe72ffd1aec6f54feb74f3b7a37f6dc628`;
  Debug dylib `fd0e5e11fc39357d70f680482b07cab2be44bbfc3615612ed3c62d77934ea30d`.
- One devicectl in-place install succeeded; container
  `3F427D26-8A23-4544-8531-DE73CB264CCE/App.app`. All **154/154 installed local
  web assets** match the signed app. Entry is `index-BvQG5IQV.js`.

## Physical observations and preservation (P2, with I explicitly separated)

Fresh before-install reads found account 28, API `/me` 200, Feed idle, no dialog
or input focus. Screenshot showed Rora foreground and Wi-Fi already on. No
network setting changed. One draft, three failed actions and original 717
mutation were preserved in full; working and durable journal SHA-256:
`a834ed0b15328b3c3d6bbbcdce72b7e2d6ff3daccc842cfcadbf436f54bb0757`.
Post-install account, all five full row hashes and push hashes match.

Native navigation: menu → Settings → Privacy, Back → Legal → Privacy →
Upcoming summary → specific Privacy r9 document. Fresh target geometry and
foreground were checked before every native tap. R3C-4's full paragraph is
visible at width 414, outer scroll 0. The existing favourite-Verse lowercase-key
validation banner carries unchanged; no setting was edited. It is an inherited
limitation, not a new regression or a claim that all settings are error-free.

Upcoming Privacy r9 visibly says **Not in effect** and that reading does not
record agreement or acknowledgment. The backups interim section is rendered.
Width and scrollWidth are both 414, outer scroll 0; headers and native Back
remain accessible. Screenshots are physical evidence. DOM geometry and local
asset hashing are Inspector evidence. Native accessibility tree exposes Back,
the contents control, policy title/status and interim-section heading; this is
not a new VoiceOver traversal.

The first legal capture selected the summary rather than a document. A later
native scroll returned a transport error; a fresh screenshot showed the
completed scroll, Rora foreground and no prompt. The visible document link was
located afresh. Neither issue required a mutation replay or a product change.

Main DM picker/controller source and the Settings/UpcomingPolicy source are
byte-identical to accepted 9b6e919c (`carried-source.json`). Earlier DM344
pick-time stage/send/Unsend, keyboard/edge-Back, VoiceOver and largest-standard-
text proofs carry; no new social send or system accessibility change was needed.
New composer physical checks stay with the 2.2.2 release, as directed.

Final preservation and automation-stop receipts are in this evidence folder.
No Apple ID login, consent tap, call, account switch, logout, data clear, user
email, production change, archive or upload occurred. No new social ledger
residue was created. The earlier 3494 reversal and 722 cleanup remain closed.

## Handoff

PS-3.11 and PS-3.26 remain in_progress. Server completes the client-contract
review and assembles the reviewed sources with full release CI and proposal.
The final combined installation and live proofs remain required; no seal or
owner acceptance is claimed. Other native/store/age open items carry unchanged.

MAIN UI TOUCHED: none authored by iMac. Reviewed owner-approved shared changes:
Main post staging and immediate author completion, author held-post links and
publication metadata; related Verse composer and delete-focus corrections.
Criteria carried: MASVS v2.1.0, WCAG 2.2 AA, Apple criteria pinned 28 Oct 2026,
plus owner #286–#290. No new finding ID or relaxed authorization.

Skills used: rora-iphone (`/Users/josh/.codex/skills/rora-iphone/SKILL.md`).

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-7dfa382b.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-7dfa382b/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
