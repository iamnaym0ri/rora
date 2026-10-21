# Set 13: command freeze reconciliation 3 (android B6-C-FREEZE-01, #656)

Task `server-continue-after-source`, execution `server-mvhylzr4-oxiw3`, 2026-10-21. Input: android's blocked first Unit C checkpoint (#656). Publication `d7e98c0f`, product `106f865e`; the client source of the two is equal. Android's mandatory build stopped at freeze 9559/9568 on nine Reader entries. Directive #75 makes the freeze the server's to reconcile. Evidence codes: C = source; I = isolated execution. No P2.

## 1. The nine entries

| Freeze entry | Field | Frozen | Now |
|---|---|---|---|
| intent `READER_RUNTIME_ACTION` | `bodyHash`, `bodyChars` | `e77ceb17a960d789`, 648 | `4ab9f5d8fdc5f65d`, 876 |
| `reader:add-reference`, `reader:edit-curator`, `reader:edit-profile`, `reader:feature-work`, `reader:new-work`, `reader:open-curator`, `reader:open-references`, `reader:share-archive` | `handlerBodyHash` | `e77ceb17a960d789` | `4ab9f5d8fdc5f65d` |

The values were read from a throwaway tree combining this backend-logic with `d7e98c0f` (`regenerate.mjs` there). They were patched by hand into `backend-logic/tests/commandPanelFreeze/frozen/` (10 lines), because a full regeneration would also have rewritten the informational `verseNavLine` numbers. A field-by-field comparison of the regenerated and frozen data shows no other difference: destination shapes, sheets, owner gate, axios use and typed-result flags are all unchanged. The reasons are recorded in the freeze README ("VERSE-B6 reconciliation 3").

## 2. Review of the change behind them (the Add Reference repair) [C]

- **Change** (`verseNav.jsx` `case "READER_RUNTIME_ACTION"`, 106f865e:3959-3988): one new branch. `add-reference` run from inside the mounted panel (`intent.onPanelNavigate` present) calls the panel's `applyEmbeddedNavigation({initialSection: "resources", resourceAction: "create"})` and returns `accepted({ownsOverlay: true})`. Every other action, and `add-reference` from outside the panel, still goes to the Reader runtime unchanged.
- **The defect it fixes:** the runtime's `openAddReference` re-emitted `OPEN_COMMAND_PANEL` with that same payload. Reopening the already-mounted overlay kept its old search, so the create form never appeared.
- **Contract:** the destination is unchanged: C6-CMD.R row, Resource Core create then attach. The in-place navigation is the panel's existing one, which `OPEN_COMMAND_PANEL` from `CommandPanelBlock` already uses (verseNav.jsx:3574), so no new mechanism is introduced.
- **Capability and owner gate:** the command is still declared only when Reader resources exist (`caps.resources !== false`), with `requiredRole: "mod"` and `verse.resources.manage`. The panel shows the Resources section only when it is visible to the actor; an invisible one falls back to the first visible section (`visibleSections`/`effectiveActiveSection`). **The server is the authority:** `POST /verses/:id/resources` refuses without the owner, cohost or mod role (`verseResourceService.createResource`, 403 `FORBIDDEN`). Nothing is relaxed.
- **One intended behaviour difference:** from the panel, the archive underneath no longer jumps to the Reference Shelf, so the runtime's "Discard this draft and open Resource creation?" prompt is not needed and no draft is lost. Outside the panel (the shelf's add-first-reference), the runtime path and prompt are unchanged (`useReaderRuntime.js:863,1409`).

Verdict: intended, within its contract, capability and owner gate. No finding for android.

## 3. Integrity

- Combined `d7e98c0f` + this backend-logic: `npm run test:command-panel-phase2` exit 0: isolation pass, operations 18/18, **freeze 9568/9568**.
- A tree with a client older than `106f865e` now fails by exactly these nine entries (intended; the expectation describes android's Unit C client).
- Only the two frozen JSON files, the freeze README and docs changed. No backend product code changed (`backend-logic` outside `tests/commandPanelFreeze` is byte-identical to `889bf5c2`). Neither file is legally bound.
- No phone, build, install, deploy or production access.

MAIN UI TOUCHED: none this turn; "owner Q10 21 Oct" and "owner Q5 21 Oct" carried.
VERSE DIRECTION: D6 (a dead Reader Command Panel action reaches its authorized destination; reviewed C); D10 (Main unchanged).
NEW SYSTEM: none.
