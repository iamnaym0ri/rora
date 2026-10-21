# Bounded server review — ad661a16

**REVIEW-PASS. SR6-09 is closed.** Exact reviewed source: **ad661a16398d68ed4161e6e840d2ce7a45274da5**, delta from **c9963f5161304e60a89c52dc2b8de4c6da66cfdc**. The upload contract now matches the already-reviewed handlers. Freeze reconciliation 3 matches Android's exact Add Reference repair. No product code changed in this server delta.

21 October 2026. Task `imac-review-server`, execution `imac-mvhzksj4-9vjqi`; input #658 (`86035a98-1697-47e3-b605-cb8f4d4857fb`), also incorporating #655. B6-1.25 advances, remains in progress. **C** = source/integrity; **I** = isolated execution. No phone, build, install, production access or deployment occurred. This is a server-source review, not Unit C client certification or Stage 1 completion.

## SR6-09 — closed [C, carried I]

Contracts revision 13 and set12 §2/§6 correct the two discrepancies from [the c9963f51 review](server-review-c9963f51.md). Revision 14 retains that correction. The reviewer read the exact handlers again and compared the new wording with the prior actual-handler probe responses; those executable files are blob-identical.

| Surface | Corrected contract and unchanged source |
| --- | --- |
| Main DM inline send | Prepare refusal returns400 `invalid_media_bytes` with `definite:true` and `operation.state:not_committed`; no message insertion. `messagingService.js:1099–1102` supplies the receipt option. |
| Look Into inline send | Returns400 `{code,message,reason,error}` without `definite` or `operation`; no message insertion. `lookIntoService.js:1078–1083` calls `mediaErrorResponse` without that option. The client must not interpret absent receipt fields as an unknown result. |
| Group update | `updateThread` saves requested name/description before avatar upload (`messagingService.js:1793–1803`). Avatar400 does not roll that save back; the client re-reads the group. |
| Group creation | Group creation retains201 and the separate refused-avatar admission result (`messagingService.js:1723–1749`). No repeat group creation is implied. |
| Multiple files/profile slots | The no-reservation/upload/admission promise is scoped to the refused file. Earlier files can already be staged; profile picture/banner/background slots are admitted sequentially (`identityService.js:513–519`). An earlier pending admission can exist although live profile fields have not been written. |

The new [contract copy](evidence/server-review-ad661a16/received-contracts.md) and [set12 copy](evidence/server-review-ad661a16/received-set12.md) agree. No response field was added to make the documentation true. Prior three actual inline/group probes, Q10 tests, Q11 proof scope and all SR6-01–08 passes carry unchanged. No redundant upload, deletion or PostgreSQL execution was needed for this docs/test-data delta.

## Freeze reconciliation 3 — pass [C/I]

Android publication **d7e98c0f211e3d6c990a24d26839b273c3a8a605** has the same frontend tree as product **106f865e7eff49d7319978dfdf5dffe606ac7715**. The reviewer fetched these commits, built a disposable source snapshot under the managed checkout, and ran the existing pure contract suite against exact server ad661a16 plus that client. No web/native compilation, dependency installation or frozen-file regeneration occurred.

- `npm run test:command-panel-phase2`: **exit0, isolation pass, operations18/18, freeze9568/9568**. [Local output](evidence/server-review-ad661a16/combined-command-panel.txt).
- Independent full JSON comparison finds exactly **ten changed values in nine entries**: `READER_RUNTIME_ACTION.bodyHash` changes `e77ceb17a960d789 → 4ab9f5d8fdc5f65d`, its `bodyChars` changes648→876, and the eight Reader command `handlerBodyHash` values change to that same hash. Command IDs: add-reference, edit-curator, edit-profile, feature-work, new-work, open-curator, open-references and share-archive. No other frozen property changes, including informational line numbers.
- Read-only `buildAll()` derivation matches **all five** committed frozen structures, excluding informational `line`/`verseNavLine` positions. Compared in memory with the old c9963f51 baseline, it differs in precisely those ten values. This supplies a sensitivity control without changing either source tree. [Comparison](evidence/server-review-ad661a16/freeze-comparison.json).

The [recorded reconciliation reasons](evidence/server-review-ad661a16/received-freeze-readme.md) match source inspection:

1. At `106f865e:rora-frontend/src/verseNav.jsx:3967–3971`, only `add-reference` with an existing `intent.onPanelNavigate` gets the new branch. Its payload is `{initialSection:"resources", resourceAction:"create"}` and it returns accepted with overlay ownership. Other Reader actions and the external-panel path retain runtime dispatch.
2. The payload matches `useReaderRuntime.js:863–867`. `commandPanelBlock.jsx:570–578` already applies this embedded navigation, changes the section/payload and clears old search. The previous runtime path reopened the mounted panel; the new branch reaches its existing create form directly.
3. `readerCommands.js:68–81` retains the resources capability condition, mod requirement and `RESOURCES_MANAGE`. `commandPanelBlock.jsx:378–382` still falls back if the requested section is not visible. Server `verseArch/resources/verseResourceService.js:1343–1347` retains context loading and403 unless resource creation is authorized for owner/cohost/mod. The server gate is unchanged.
4. The documented behavior difference is intentional: the panel path does not move the archive underneath to the Reference Shelf, so it need not discard the Reader draft. The external runtime path retains its transition/prompt. This is source review of the freeze rationale, **not new physical proof** of the Unit C command.

## Integrity and carried limits [C]

[Source receipt](evidence/server-review-ad661a16/source-verification.json) establishes:

- Remote `server/verse-b6` fetched at exact ad661a16. Seven changed files: four docs, freeze README and two frozen JSON files. Intermediate c9963f51→889bf5c2 is docs only.
- Backend outside `tests/commandPanelFreeze` is unchanged. Shared, frontend and admin tree IDs are identical to c9963f51. No migrations, authorization, media projection, account-deletion manifest, dependency locks or legal bindings changed; activationAllowed=false and its four inherited readiness issues carry.
- **2,116 server/root/shared blobs and1,370 frontend blobs** in the isolated test snapshot are byte-identical to their exact Git sources. Existing backend dependencies match the unchanged lock. Both supplied artifact SHA256 values match.
- The source-only review leaves all existing untracked files and other checkouts untouched. It authors only this report, its evidence and the iMac index section.

**No new blocking findings.** Earlier executable/Q11 and SR6-01–08 passes carry. The Channel Hub grants migration remains an owner-granted SENSITIVE item BEFORE API; the report index remains AFTER API. Both remain unapplied. Q11 remains its separate SENSITIVE account-deletion release item; rollback cannot restore already-anonymised identifiers. Existing sibling Track A/wider deletion-census and Main post/legacy Feed error mapping questions remain outside this bounded review for owner disposition. No server-complete, release or owner acceptance is inferred.

Unit B remains cleared at a4662cfa by [the paired slice review](slice-review-a4662cfa.md). Unit C physical review is pending its consumable client slice; this freeze pass does not close I6-C-CMD-01 or certify new Reader layouts, creator or Design Studio.

MAIN UI TOUCHED: **none this delta**; approved **owner Q10 21 Oct** and **owner Q5 21 Oct** carry from earlier source.

VERSE DIRECTION: **D6** advances through verified authorized Add Reference destination/freeze rationale [C/I]; **D8** through precise per-surface upload outcomes [C, carried I]; **D10** through unchanged Main product source [C]. No new phone/visual certification.

NEW SYSTEM: none.

Next: server consumes this exact-source review-pass and carries earlier passes into later assembly inputs; no production action. Android continues the authorized Unit C work, with physical review still required. Fresh context: [iMac index](../index.md#imac).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/server-review-ad661a16.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/server-review-ad661a16/

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md
