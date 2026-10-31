# CS-6: Verse phone and legacy desktop conversation display

Phase 3, PLATFORM-SWEEP r3. Task `android-fix-continue`, execution `android-mvw3suob-u3458`; base `2957cbd4e74f0d8712af6c71493658acb3aab0dc` (#1502). The containing commit is CLIENT-WORK. This is source and isolated fixture evidence, not installed or live verification.

## Result and scope

PS-SAFE-API-912 / PS-3.26 remains **in progress**. The Verse phone and legacy desktop DM/room committed-media display subset is **fixed-unverified**. Criterion: owner CS-6 item-2 decision of 31 October 2026, contract `cs6-send-2026-10-31.3`; supporting verification baseline ASVS 5.0.0 L2 and WCAG 2.2 AA. Canonical finding 912 belongs to the coordinator; no duplicate finding is created and Android's 23 findings are unchanged.

Both renderers previously discarded `_moderation` during normalization. A removal response could therefore leave the original content and attachment actions visible. They now retain that owner projection and use the existing `senderMediaView` helper. Committed checking, awaiting-review, released and ordinary rows display as ordinary messages, with no scanner badge. Held image access returning 404 retains the existing image loading frame. This is not a claim that bytes unavailable from the server are immediately visible.

Removed own rows hide the old body, attachments, quotes, editor and action menu, and show `This message was removed.` Only the public `adult_policy_violation` reason adds the community-guidelines link. Other reason strings never become UI copy. Loaded replies to a removed own message and the active reply preview use the generic removal wording. The original durable reply identity and newer composer text remain intact. The phone's open image viewer closes when its source row is removed.

The changes reuse the existing media component and message-row primitives, without CSS or route changes. Main is unchanged. Non-image attachment links keep their existing access path. Recipient visibility remains server-authorized; these client changes do not grant access or send a mutation on removal.

## Source evidence

| File | Evidence |
|---|---|
| `rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx:331` | Preserve `_moderation` in normalized rows. |
| Same file, line 1270 | Loaded reply lookup and viewer removal/release effect. |
| Same file, line 1823 | Own-row projection; removed action/content suppression; public L2 link; protected image rendering. |
| `rora-frontend/src/blocks/features/chatBlock.jsx:406` | Preserve `_moderation` in the legacy DM/room row. |
| Same file, line 509 | Current reply lookup and removed-reply guard. |
| Same file, line 1413 | Owner-only removal rendering, actions and reply preview handling. |
| `rora-frontend/tests/fixtures/platform-sweep-held-verse.jsx` | Optional CS-6 fixture using published contract examples; existing text-hold fixture remains available. |
| `rora-frontend/tests/fixtures/platform-sweep-cs6-verse.browser.mjs` | Actual-component browser interaction for four flows. |

Source hashes are in `evidence/cs6-verse/verification.json`.

## Verification

- **P2/source:** Read context first, verified the four #1502 artifact hashes from fetched git blobs, and consumed the combined group updates once. Server `42359007926f07ca86b299a140215aa0233d053f` was already incorporated once; no new merge or server-owned edit. The CS-6 fixture matches the published contract SHA-256 `f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c`.
- **I/C, local browser:** 167 assertions on actual components at widths 412 and 1280, for phone DM/room and legacy desktop DM/room. Covered ordinary committed display, held image 404, generic L1/public L2 removal, private reason suppression, action removal, a removal arriving while the phone viewer is open, existing and active reply previews, newer-draft preservation, and release to ordinary display. No content mutation or retry was emitted. Zero runtime errors, external requests or real API requests.
- **I/C regression:** Existing held-text browser fixture: 84 checks, no errors, external or real API requests. Its held-text receipts and draft behavior remain separate from CS-6 media rendering.
- **C:** `node --test src/platform/mediaAdmissionClient.test.mjs src/platform/verseHeldMessages.test.mjs`: 21/21 pass. Four-file ESLint passed with no warnings/errors. Diff whitespace check passed.
- **I:** Inspected `phone-dm.png` and `desktop-room.png`; the removal rows and retained reply/composer are visible. All four fixture screenshots are retained. These are desktop Chromium fixture screenshots, not physical phone evidence.
- **C:** All 349 legal bindings match and all 13 cumulative requested hashes are current. `activationAllowed=false`; all three Vercel deployment guards remain false. No bound file changed. **BOUND FILES FINAL: no**, because remaining consumers may require changes. No intermediate refresh requested.
- **Build:** `check_go(android-build)` allowed the local fixture server. The ordinary build was not repeated: the previous source's server-owned CP freeze check is still unresolved (9812/9813, `CS-INC-FREEZE`). No guard bypass, production build, install or release artifact in this turn.
- **Cleanup:** Closed only the owned `sweepcs6verse` browser and Vite PID 34996. Its esbuild child 40512 exited; port 4231 has no listener. The 12 inherited untracked entries are preserved.

## Open work and carried review findings

1. Terminal `failed` rendering and recovery remain open for Verse, Look Into and Hub. iMac #1500 R4 found that scanner exhaustion can conflict with a separate text quarantine. Do not infer that a terminal media failure permits bypassing the text hold. The server is correcting it; this turn deliberately does not change failure semantics or retry behavior.
2. Native Channel Hub Switchboard, post-author consumers, and the CP sender scan-label inventory still need their CS-6 pass. `chatBlock.jsx` is the legacy renderer, not the native Switchboard renderer. Main and Look Into normal/held/removal evidence carries from earlier commits.
3. Server follow-ups remain in `cs-incorporation-followups.json`: precise `CS-INC-FREEZE` baseline reconciliation and `CS-GROOMING-VERSE-LOCAL` restricted route/identity mappings. The global shared grooming report reason is already implemented; the separate local Verse endpoint must not route that reason into an ordinary Verse moderator queue.
4. iMac #1500 also requests server corrections for PDF extraction coverage, durable DM preservation failure, and matched-part cache invalidation. Those are server-owned. Its accepted facets carry; there is no whole-CS-source review pass.
5. Incorporate only returned narrow corrections, complete remaining consumers, then run the guarded ordinary build on the exact lockfile and publish one combined R3C + CS + 719 client-source delta from `3eef61b3`. No client-source while the known freeze check is red. Physical parity follows the current owner grant/phone terms.

Scan-on-attach and rolling re-scan are deferred until after release 2. No new owner action is needed for this chunk. Source contracts are not deployed contracts.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0. No phone access, calls, report submissions, real account mutations, production writes, migrations, environment changes or deployments. Skills used: Playwright (CLI-driven local fixture interaction and screenshots). No subagents.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-verse.md

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-verse/verification.json
