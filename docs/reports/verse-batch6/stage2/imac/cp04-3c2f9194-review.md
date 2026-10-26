# CP-04 iPhone round review — 3c2f9194

26 October 2026. **CHANGES-REQUIRED**, scoped to the client delta from `cc688ebc8c7c3e79c0fe5a8be4549bce8afda64f` (#873) through `3c2f91942895f242e59778b71b66d96ba0c0dd0d` (#899). CP-04, CP-03 operation consumers and CP-09. No native or shared product edit. The accepted shell and unchanged checks carry by exact source equality; this is not a new recipe review or release acceptance.

## Exact composition and provenance

- Shared client tree `ddbc855f03a05d779465a583bea4b51d169c5609`, product `ff4525b8990aa0fa5422b4254e25ffefb7e6e2c9`; backend contracts `8952c651ebfa1cb74326304c8f929cf4f1ac2646` (S2-19).
- Native tree `3c19c1672ae73f92c270ef583e5d9100c39490c8` is identical in the client commit and iOS parent `2d0b00ef94846489346cecfb97b7cb0f75ea75b0`. Composition uses the exact client archive with that native tree. The managed branch has only review documents/evidence and the expressly requested iOS proof column.
- All four supplied artifact hashes match. All 26 supplied A16 capture hashes match; the large-text role editor and custom-role assignment captures were independently inspected. A16 actions remain attributed to android, not performed by this reviewer.
- Impeccable kit123/123 and manifest hash match. Input hashes, source trees, changed file list, kit verification, build scripts and receipts are in the evidence directory below.

## Findings requiring android

### CP04-IOS-01 — role refusal/conflict is outside the visible editor

Canonical IDs: **UX-ALL-RCPT-01, UX-ALL-members-05, LG-ALL-members-03/04/05**. Proposed finding state **reproduced**. Functional CAS/copy subchecks pass; usable outcome presentation does not.

**Installed fixture**, iPhone414×896, Reader100% and Hub200% CSS text. Open Roles → Helper, type a name, scroll to Save and submit a 400 role refusal, ROLE_IN_USE409 or REVISION_CONFLICT409. The draft stays, and the conflict reload sends one GET with no automatic resend. However, Save leaves the scroll at the bottom of the permission list while the notice is rendered at its top. At normal size the conflict and in-use notices are at y=-386..-314 with panel body starting y113. No visible outcome or next action appears until the user manually scrolls up. At200% the same problem persists. The server correctly refuses; the user cannot see why.

Source: `rora-frontend/src/commands/pages/CommandRolesPage.jsx:83` sets the notice; line100 places it before the long form. Request: reveal the outcome within the active scroll viewport, or place it by the submit controls, after settlement. Keep the draft, current revision reload, explicit reapply and stable typing focus. Do not reintroduce heading-focus on every keystroke.

Evidence: `revision-conflict-after-save.{png,json}`, `role-in-use-after-save.{png,json}`, `role-refused-after-save.{png,json}`, corresponding `*-notice-revealed.*`, `role-200-conflict.*`, `physical-role-refusals.txt`, exact synthetic request receipts. The Android browser copy harness scrolls the notice into view before its capture, so that capture alone does not establish automatic visibility after Save.

### CP04-IOS-02 — decided-report content action offers a note and discards it

Canonical IDs: **LG-C-mod-03/05, UX-C-moderation-03/04, UX-ALL-RCPT-01**. Proposed state **reproduced**. Shared client behavior, not an iOS-native defect.

**Installed fixture**, Showcase: resolve the Price list report, open Remove resource, enter “Keep this fixture content-action note” into the offered Optional note, then confirm. The request is correctly action-only `{resolution_action: "remove_target"}` because the report is already decided; its prior status/note must remain intact. However, the UI lets the user compose a new note, reports the resource result, and deletes the local note after success. A fresh detail read and reopening Restore show no note and an empty field. The user’s entered explanation has silently disappeared.

Source: `ModerationReportsPage.jsx:206` always offers the textarea; `governanceContract.js:127` omits notes for a decided content action; `ModerationReportsPage.jsx:153` clears the local draft after success. Request: hide the note field or explain that this action cannot add/change the decision note when already decided. Preserve the existing action-only contract and prior decision. Do not add a second undocumented write or weaken server conflict protection.

Evidence: `decided-resource-note-keyboard.*`, `decided-resource-note-result.*`, `decided-resource-note-reentry.*`, request/data receipts and `physical-decided-note.txt`. The “PASS … drops the offered note” line is a **successful reproduction of the defect**, not a product pass.

### CP04-IOS-PROOF-01 — remaining per-setting chain gaps

Proposed state **reported**, CP-09 tracking, linked to the canonical IDs on the40 table rows. The iOS column explicitly identifies unobserved full intake/host paths, pagination, role assignment, access writes and tier coverage. Android supplies a fixture that actually exercises those missing full components; server owns the remaining DB links. These known gaps do not invalidate the narrower observed passes, and they must not be marked complete in CP-09. No real-account writes are an acceptable substitute.

## Independently reviewed behavior

**C/source and I/fixture:** 21 changed client files. Members, role editor, governance declaration/contract/provider boundaries, report page, access page, operation recovery, dirty guard and their consumers were read. Invite/report controls require declaration and capability; old stored manifests do not gain authority by merely rendering a new page. Owner notes/history stay owner-only; moderator peer/higher/self safeguards and owner-only bans/assignment stay intact. Roles require a revision before PUT, reload conflicts without overwriting the draft and require an explicit subsequent submit. Finalized-report content actions omit status/note to protect the prior decision. No Main UI or native source changed. Legal activation remains false. Server-side managed-asset/byte/access/migration proofs carry with their exact source limits; this task does not deploy them.

**P2/installed fixture:** real native tap, type, scroll, edge and keyboard dismissal, paired with read-only Inspector geometry. All fixture requests use synthetic account999071 on `capacitor://b6-reader-fixture.local`, intercepted by android's exact fixture with restrictive CSP. The real account28 origin remains untouched by these mutations.

| Surface | Observed iPhone delta | Evidence |
|---|---|---|
| Roster and member context | Refresh/search → member → edge Back preserves query. Owner, moderator peer/member, ordinary member and visitor views; visitor makes zero member/role requests. | `roster-query-return.*`, `member-detail.*`, `moderator-*`, `member-tier-report-entry.*`, `visitor-no-members.*` |
| Roles | Create immutable role, edit name, toggle grouped permission, save/fresh list. All three400 refusal sentences and named409roles[] exist. CAS onePUT→GET, draft retained; explicit reapply retains concurrent Greeter. Remove consequence/Keep no write; explicit remove sends revision+removeRoleIds then reads. | `physical-roles.txt`, `physical-role-refusals.txt`, role receipts/captures |
| Keyboard/focus | Stable Helper heading while typing; input retained at130% (bottom329.38) and200% (bottom398.19), keyboardtop508; outer scroll0. Report note bottom500.63 and member note bottom500 remain above keyboard. At200%, native internal scroll reveals the entire Save button above keyboardtop508 (role-200-full-save-keyboard); the active field remains focused and outer scroll stays0. CSS stress is not OS Dynamic Type. | `role-130-keyboard.*`, `role-200-typing.*`, `role-200-rescaled-keyboard.*`, `report-note-keyboard.*`, `owner-note-keyboard.*` |
| Member decisions | Timeout with typed note, end timeout, remove, ban and unban: each consequence/Keep cancels without POST; explicit confirm sends onePOST and fresh reads. Owner note appears in filtered history; nested/edge Back returns correctly. | `physical-members.txt`, `physical-members-resume.txt`, `member-*-receipts.json`, `owner-history-verified.*` |
| Reports | Queue→target/reason→review/escalate/resolve/dismiss. Cancellation sends noPATCH. Remove/restore on a decided report sends action-only and exact detail reload; target effects and report result remain distinct. Edge Back returns queue. Review-only controls absent. | `physical-reports.txt`, `reports-decisions-receipts.json`, `report-dismissed-receipts.json`, `report-*.{png,json}` |
| Invitations | Hub form field/create/result, list, native Cancel0DELETE, explicit confirm1DELETE→GET revoked. | `physical-invites-corrected.txt`, `physical-revoke-resume.txt`, invite captures/receipts |
| Grants | Unknown access and retry remain unknown, never a false empty list. | `access-unknown.*`, `access-unknown-retry.*`, receipts |
| Leave sheet | Hub200% Rora sheet, Keep preserves draft, explicit Discard returns roles without PUT. | `dirty-sheet-200.*`, `dirty-discard-200.*`, `physical-dirty-tiers.txt` |

## Proof boundary and remaining chains

The accompanying `android/cp04-setting-proof-table.md` retains android's cells and adds the independent iOS column. **P means an installed synthetic path**, not production persistence. The existing DB/route evidence is separately labeled D/F; server8952 CAS22/22 and writes64/64 were independently reviewed in the preceding server task, not rerun here.

CP-09 still needs the full composed report intake, stored-manifest deployment, invite host Back, access request/approve/decline and remaining grant paths, built-in/custom role assignment iOS, older history/report pagination, restricted channel page, pending member reconciliation, broader tier population and OS text scaling where permitted. Prior exact-source access/report recovery phone passes carry only for their previously observed paths. These gaps are not silently converted into installed passes. No repeated72-permutation claim.

The unmodified CP04 fixture's debug bar occupies the top status area and lacks the ordinary host safe-area composition. Its200% debug text grows beyond its fixed44px allocation. This is a fixture limitation; the accepted outer shell/source-equal ordinary safe-area proof carries. The new task bodies, controls, inner scrolling and native keyboard were exercised here. Fixture setup query changes and CSS scaling are labeled setup, never touch navigation or OS-setting proof. The fixture does not wire the complete invite Back host; no full-host Back pass is claimed.

## Build, install and preservation receipt

Two gated in-place installs: the exact isolated fixture, then the ordinary CP04 development build. No uninstall, data clearing, logout, account switch or network change. All build/install `check_go` responses allowed the action. Account28 was preserved at each real boundary; no passcode prompt or owner-use interruption occurred.

- Ordinary ZIP SHA256 **21f2f0dc9c023391280e325faff97e5f29ea5b64160858b7c74708322bedbbcf**. Final152/152 installed asset hashes match, fixture hook absent, normal origin `capacitor://app.rorasocial.com` and site origin `https://rorasocial.com`.
- Fixture ZIP SHA256 **eb2e64f480890ea1f815e3e34658d107a2fb03b3d5b4466341fea97690ba9696**.97/98 served files match; the extensionless website apple-app-site-association route returns the fixture SPA index (known harness limitation). Every executable JS/CSS asset matches.
- Signing/entitlements preserved: **1c64f49fad4e0126a1d006d2a98019434d3640a9d7e615c5e817008a71adb6e0**. Both app identifiers remain `com.rorasocial.app`; no signing/native capability change.
- Real account28 authenticated before and after. All3drafts +3failed actions, zero pending mutations, all6row hashes, whole recovery journal **eaa5cfb7a44a336be376c9f0e20ee00ae96a9cd707c7409aaf6c708c43747070**, durable copy and push hashes match. A fresh read-only copied WebKit snapshot before ordinary restoration proves the real origin stayed unchanged while fixtures ran. No TTL reconciliation was needed.
- The ordinary app initially restored its remembered Profile route; one native Feed-tab tap returned it to Feed. Final414×896 viewport, no keyboard/dialog, no fixture. WDA and both owned8100/9100 forwards stopped; lock holder null. No new real Verse entry or social/moderation/settings write.
-171 logged native inputs (including the single ordinary Feed navigation),67 paired fixture captures with outer scroll0. Raw per-step native receipts remain in `native-events.jsonl`; fixture setup/Inspector reads are not counted as touch. An offline24-check receipt audit reconciles the installation, preservation and changed behaviors, including explicit negative observations for the two defects.
- Android supplied ordinary APK **f24ee79bbfee677c63e190edee217dc66618f5874fcb8db46720cf44b3fb2f0e** and final fixture **c98abf6608ade885210d7f9ff5ee82ca2350425010fc8fda2e8dd4ef04800c7a**, account30 preservation. Shared source tree equals this iPhone composition; these are attributed Android observations, not iMac-operated Android inputs.

Artifacts: `build-artifacts.json`, `install-receipt.json`, both installed-asset manifests, `preservation-before.json`, `preservation-preinstall.json`, `preservation-before-restore.json`, `preservation-final-receipt.json`, `physical-summary.json`, `review-checks.json`, `phone-stop.json`, `phone-lock-final.json`. Private live screenshots, raw storage copies and app packages stay outside git. **Implemented**, **independently reviewed**, **installed synthetic proof**, **live dependencies**, and **owner acceptance** remain separate; this is not a release candidate.

## Validation and retained failures

- Exact ordinary build: isolation17 clean, operations18/18, freeze9813/9813, Vite, native sync and Xcode pass. Ordinary bundle guard0 findings. No frozen value change or regeneration.
- Independent focused Node tests: role revision/copy/family **30/30**; preflight+CP04 negatives **15/15**. Earlier baseline failures and server tests carry under their published classification; no whole-suite rerun or relabeling.
- Initial ordinary build failed because the isolated archive omitted50 legally bound out-of-scope source blobs. The exact missing paths were recovered from the same client commit, verified against the manifest, and the normal gated build passed. Original failure retained; no guard bypass.
- A member-history assertion assumed every log entry was an HTTP request; one was a UI intent. It stopped after the successful synthetic note. The optional-url correction inspected saved state without resending it. Raw failure and resumed proof retained.
- An invite harness assertion expected “Create invite link”; the declared surface heading is “Invite members”. It stopped before any request; corrected literal and raw failure retained. Neither is a product fix or a renamed pass.
- Native revoke confirmation used label “Ok”, while the first harness lookup expected “OK”. No element was tapped. A fresh screenshot/AX tree confirmed the same dialog remained; its existing confirmation was accepted once, with oneDELETE. Raw failure and resumed proof retained.
- An early metadata probe used the nonexistent RoraLinkHost key; the unchanged native implementation reads RoraWebViewHost. The correct host was verified before installation. No installed mis-hosted build.

## Register proposals, ownership and skills

- CP04-ROLE-FOCUS-01 → **reviewed / installed fixture** for stable title, continuous typing, viewport at130/200. Canonical UX-ALL-members-05 remains open for CP04-IOS-01.
- CP04-ROLES-COPY-01 and SR-ROLES-CAS-01 client behavior → **reviewed / installed fixture**, subject to CP04-IOS-01 presentation finding. Server dependency is not live by implication.
- C5, applicable members/report/unknown-grant subpaths → **reviewed / installed fixture**, precisely as the table identifies; whole register rows/families are not closed.
- MAIN UI TOUCHED: **none**. VERSE DIRECTION: nested Back, scheme preservation, stable focus, in-place errors and worded confirmations advanced on the scoped physical paths; no redesign or new native dependency.
- Skills used: Impeccable **08d5b470**, `operate`, `adapt.native`/`ios`, `layout`, `typeset`, `harden`, `audit.native` (text only; kit123/123). Native/focus guidance changed the validation to sustained typing plus scroll/edge/keyboard captures; harden changed the review from copy-presence to visible result and refusal/draft behavior, exposing CP04-IOS-01/02. Artifacts are the paired PNG/geometry/requests. The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) supplied native input with fresh screen/target and exclusive `imac-managed` lock. No native UI edits, launcher, hooks or extra dependency.

## Delivery

Report and proof column are for android to address the consolidated findings and preserve the independently confirmed delta. The next review should cover the changed result/note behavior plus affected keyboard/scroll consumers. No owner permission is required for these shared-client repairs. The coordinator owns milestone completion. No owner acceptance, final candidate, deploy, batch completion or store-readiness claim.

CONTEXT FILE: `docs/batch6/agent-context/imac.md` at this report's publication commit (full hash in relay handoff).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp04-3c2f9194-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp04-3c2f9194-evidence/
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/android/cp04-setting-proof-table.md
