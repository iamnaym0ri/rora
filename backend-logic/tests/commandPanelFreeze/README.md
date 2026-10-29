# Command Panel freeze — Phase 0a

The baseline that makes Phase 0 provable.

Phase 0 replaces the Command Panel's execution seam. Today a command reports
nothing when it runs, so a command that *stops* working looks exactly like one
that works. "We clicked around and it seemed fine" is not evidence. This is.

## Run

```
node tests/commandPanelFreeze.contract.mjs      # the freeze suite — must be green
node tests/readerCommandsContract.mjs           # Reader's command inventory
node tests/commandPanelFreeze/regenerate.mjs    # rewrite frozen/ — DELIBERATE changes only
```

## What is derived and what is testimony

| Layer | How it is produced | If the freeze fails on it |
|---|---|---|
| `inventory.mjs` | Executes the real providers through `getVerseCommands` | the product changed |
| `intentSurface.mjs` | Brace-walks `verseNav`'s switch; reads the sheet registry | the product changed |
| `destinations.mjs` | Reads the destination component's own source | the product changed |
| `contexts.mjs` | Imports the layout catalogs, lifecycle statuses, binding states, role table | the vocabulary changed |
| `annotations.mjs` | **Hand-written from the deep recon** | someone edited that file |

Only `annotations.mjs` is testimony, and it holds only what leaves the file —
the backend service behind an HTTP call and the authority it enforces. A backend
refactor can invalidate it without failing this suite. That gap is named in the
Phase 0a report §F and is the one thing here Phase 0 should not lean on.

## The freeze records what IS

The panel has confirmed defects. A resource attach that sends the literal string
`"null"`, an access approval that always 409s, a roster that never refreshes:
all frozen as they are, tagged with their ledger id in `knownDefects`.

Phase 0 will change them on purpose. The diff has to show that as intended
repair — which it cannot do if the baseline was quietly tidied first.

## Regenerating is not a fix

If this suite fails and the change was not intended, the change is the bug.
Regenerating to get back to green deletes the only baseline that exists.

## Phase 1 additions

Two axes changed and one was added; the reasons are in
`doc_key='command_panel_phase_1_report'` §H3.

* **The role axis is re-derived.** It came from `commandNormalize.ROLE_RANK`,
  which Phase 1 deleted. It now derives from `rora-frontend/src/commands/verseAuthority.js`
  and deliberately keeps the SAME fourteen inputs, so the axis stays comparable
  across the phase boundary and the diff lands in the states rather than in the
  columns. `contexts.mjs` fails if a canonical role or a withdrawn spelling
  leaves the axis, or if a new alias appears.
* **`requiredRoleRank` → `requiredCapability`.** The rank model is gone, so the
  field that recorded it is gone. A row still gated only by a `requiredRole`
  string freezes `null` here, and that list is Phase 4's provider-conversion
  worklist.
* **`ownerMembershipStates` is new.** Each row's state for a canonical owner
  whose membership row is present (`owner_active`) versus absent
  (`owner_drifted`). This is the H17 repair as a measurement: 130 rows behave
  identically, 66 render disabled with a reason because their backends require
  an active membership that canonical ownership alone does not satisfy.
  `buildContext` takes an `ownership` argument for it, and the owner sweep runs
  separately from the role sweep so the two diffs never blur.

## VERSE-B6 reconciliation (B6-FRAME-01, 2026-10-21)

One deliberate change, reconciled by hand rather than by `regenerate.mjs` (a
full regeneration would also rewrite every positional `line`, which the suite
deliberately does not compare and which was already stale at the B6 base, and
would bury this diff):

* **`EXIT_VERSE` `bodyHash` `00e6b195c6899b75` → `916f17fd37f68b53`** (`bodyChars`
  778 → 811). Android's B6 Reader phone frame (executable `f08d42f7`) adds one
  sender, `intent.from === "ReaderFrame"`, to the panel's own exemption, so the
  frame's explicit exit runs the same exit tail as the Command Panel's: stored
  Main origin (`returnToDeepLinkOrigin`), else the Verses hub, with the same
  history cleanup. The sender is the frame's `exitToMain`, which goes through
  the Reader's draft guard ("Discard this draft and exit the Verse?") first.
  Every other recipe still opens the panel before leaving. Destination shapes,
  sheets, owner gate, axios use and typed-result flags are unchanged. Reviewed
  against the owner's rule (an explicit, obvious exit to the Main origin; root
  Back to the stored origin): correct. Server review in
  `docs/reports/verse-batch6/contracts.md` (C6-FRAME-01).

  The expectation now describes the B6 client. A tree that combines this
  backend-logic with a client older than `f08d42f7` fails here by exactly this
  one entry, which is the point of the freeze.

## VERSE-B6 reconciliation 2 (android client `3f124096`, 2026-10-21)

Three deliberate changes, reconciled by hand from the live values of a tree combining this backend-logic with android's `3f124096`. Only the entries named below changed; the command order is otherwise identical. `regenerate.mjs` was not run.

* **`reader:feature-work` added** (count 200 → 201). This is the contract's L1 row: owner, `verse.content.publish`; `READER_RUNTIME_ACTION {action: "feature-work"}` → the Reader runtime opens the works list, where Feature lives (`useReaderRuntime.js` `case "feature-work"`). The server's setup map (`READER_SETUP_TASK_COMMANDS["feature-work"]`) names exactly this id. The feature write itself stays the owner-checked `…/reader/works/:workId/feature` CAS.
* **`reader:view-setup` → `OPEN_COMMAND_PANEL {initialSection: "setup"}`.** It is now an embedded `CommandPanelSetupSection` instead of a runtime dispatch, so `intent`, `payloadShape`, `embeddedSection`, `destinationShapes`, `destinationSheets`, `destinationComponents`, `handlerBodyHash` and `terminalAuthority` (client-only: the section's own reads carry authority) all changed. It is the same pattern fresh creation and Channel Hub already use. The section reads the server's owner-only `setup_progress` with its `commandId`s (C6-SETUP). Owner gate and `verse.settings.manage` are unchanged.
* **`embedded.setup` `http.viaImportedHelper` += `usesObservedSetupCompletion`.** This is a pure recipe-policy function (no network) that makes Reader completion server-observed only (C6-SETUP, set 7 note).

Combined result: freeze 9568/9568, operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0). This backend-logic alone, against the base client, now fails by these entries plus EXIT_VERSE. That is intended: the expectation describes the B6 client from `3f124096` on.

## VERSE-B6 reconciliation 3 (android product `106f865e`, publication `d7e98c0f`, 2026-10-21)

One deliberate change, android's B6-C-FREEZE-01. Reconciled by hand from the live values of a tree combining this backend-logic with android's `d7e98c0f`. Its client source equals product `106f865e` (`git diff 106f865e d7e98c0f -- rora-frontend` is empty). `regenerate.mjs` was run only in that throwaway tree, to read the live values; its output was not copied, because it would also rewrite the informational `verseNavLine` numbers. Exactly these ten values changed:

* **`READER_RUNTIME_ACTION`** (intent surface): `bodyHash` `e77ceb17a960d789` → `4ab9f5d8fdc5f65d`, `bodyChars` 648 → 876.
* **The eight Reader commands routed through that intent**, `handlerBodyHash` (same value): `reader:add-reference`, `reader:edit-curator`, `reader:edit-profile`, `reader:feature-work`, `reader:new-work`, `reader:open-curator`, `reader:open-references`, `reader:share-archive`. Seven of them share the changed arm and nothing about them changed: the arm still dispatches them to the Reader runtime exactly as before.

**Why it is intended (the Add Reference repair).** The arm gains one branch. When `reader:add-reference` runs from inside the mounted panel (`intent.onPanelNavigate` present), it moves the current panel to `{initialSection: "resources", resourceAction: "create"}` and returns `accepted({ownsOverlay: true})`. The old path dispatched to the runtime, which re-emitted `OPEN_COMMAND_PANEL` with the same payload (`useReaderRuntime.js` `openAddReference`). Reopening the mounted overlay kept its old search, so the create form never showed: the command was dead.
- **Destination unchanged.** The payload is identical, the panel's own in-place navigation is the one `OPEN_COMMAND_PANEL` from `CommandPanelBlock` already uses (`applyEmbeddedNavigation`), and destination shapes, sheets, owner gate, axios use and typed-result flags are unchanged in the frozen data.
- **Gates unchanged.** The command is still declared only when Reader resources exist, with `requiredRole: "mod"` and `verse.resources.manage`. The panel still shows Resources only to an actor whose section is visible (`visibleSections`; an invisible section falls back to the first visible one). The server still refuses resource creation without the owner, cohost or mod role (`verseResourceService.createResource`, 403 `FORBIDDEN`).
- **One behaviour difference, by design.** From the panel, the archive underneath no longer switches to the Reference Shelf, so the runtime's draft-discard prompt no longer runs: no draft is discarded. Outside the panel (e.g. the shelf's "add first reference"), the runtime path and its prompt are unchanged.

Combined result: freeze 9568/9568, operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0). A tree combining this backend-logic with a client older than `106f865e` now fails by exactly these nine entries. That is intended.

## VERSE-B6 reconciliation 4 (android product `ac59d5dc`, publication `c82b5c19`, 2026-10-21)

Android's B6-C-FREEZE-02. Reconciled by hand from the live values of a tree combining this backend-logic with `c82b5c19`, whose client source equals `ac59d5dc`. A field-by-field comparison with a throwaway regeneration shows exactly these two changes, besides the informational line numbers:

* **`reader:design` `payloadShape`:** `{recipe: string}` → `{designControls: [string], recipe: string}`. The command now sends `designControls: ["accent"]`. The recipe-neutral `DesignCustomizeSheet` intersects the manifest's `allowedDesignControls` with that list, so an unbound Reader archive's editor shows only the coordinate Reader paints (contract C6-CMD.L10: five selectors had no Reader effect). This is presentation only:
  * the sheet still submits the whole stored `designProfile` (`{...profile}`, initialised from it), and the server shallow-merges `builder_config`, so hidden stored values, including a stored preset, survive unchanged;
  * the accent-only Reset clears just the local accent and needs Apply;
  * other recipes send no `designControls` and are unchanged.
* **`sheets.designCustomize.http.viaImportedHelper` += `useEffect`:** one effect clears a stale "Design updated." when the profile or preset changes after a save. The same sheet's 404/501 copy no longer claims a local save that never happened. The write path is unchanged: the direct `PATCH /verses/:x/admin/config`, or the structured owner config mutation with its idempotency key.

Gates and locks are unchanged:
- the command is still owner-only with `verse.settings.manage`, and only for an unbound archive (`isLegacyRecipeDesignRetired`);
- the sheet's `ctx.isOwner` lock view is unchanged;
- the server still refuses a non-owner (`updateVerseAdminConfig`, 403);
- a design write cannot change recipe identity or the creation-time layout lock (`detectRecipeIdentityChange`; `designProfile` only stamps tokens). No stored data or lock changes (V4).

Combined result: freeze 9568/9568, operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0). A client older than `ac59d5dc` now fails by exactly these two entries. That is intended.

## VERSE-B6 reconciliation 5 (android product `c820d5ac`, publication `af417060`, 2026-10-21)

Android's B6-D-FREEZE-01, the first Unit D checkpoint (Channel Hub). The values were read from a throwaway regeneration of a tree combining this backend-logic with `af417060`, whose client source equals `c820d5ac`. They were applied structurally: every other frozen value and every informational line number is kept. The eleven failed comparisons, and why each is intended:

* **`channel_hub` `design:customize` `payloadShape`** `{}` → `{designControls: [string], iconUtilities: boolean, recipe: string}`. This is contract CH-4: an unbound Channel Hub's legacy design sheet shows only the accent, the one coordinate the three layouts paint. It is the same sheet mechanism as Reader's L10 (reconciliation 4), now driven by the declared payload rather than a recipe test; `iconUtilities` makes "Custom" an icon with a label. The whole stored `designProfile` is still submitted (shallow `builder_config` merge), so hidden values survive. Owner-only, `verse.settings.manage`, server 403 for non-owners: all unchanged.
* **`moderation:queue` and `moderation:restricted-channels` `payloadShape` += `moderationPage`** (`"reports"` / `"restricted"`); restricted-channels' **description** becomes user-facing policy copy. Both open the extracted `ModerationReportsPage` on the right tab, replacing the old shared section with no selector. Gates are unchanged:
  * queue: `mod`, `verse.moderation.review`; server `GET`/`PATCH /verses/:id/moderation/reports…` allow owner or mod only;
  * restricted: `owner`, `verse.rooms.manage`; server `GET /verses/:id/channels/restricted` allows the owner only, and the page hides that tab from non-owners.
* **`stats:channel-activity` `payloadShape` += `channelId`**, with selected-channel **description** copy. It opens `ChannelActivityPage` for that channel (`GET /verses/:id/channels/:channelId/analytics`, owner or mod on the server) instead of the Verse-wide summary, which is what the command always said it showed. Enabled only with a selected channel, for owners and mods, as before.
* **`EXIT_VERSE` `bodyHash`** `916f17fd37f68b53` → `f946edd0dfa0b99b` (`bodyChars` 811 → 848). The arm adds the sender `ChannelHubPhone` to the direct-exit exemption (`CommandPanelBlock`, `ReaderFrame`). The phone's root Back, on the floor only, now leaves straight for the stored Main origin with the same history cleanup, instead of opening the panel first. In a channel or search, Back still goes back. This is the owner's Exit Verse rule (root Back returns to the Main origin), exactly as C6-FRAME-01 for Reader. The worded Exit Verse stays the last Menu entry.
* **`APPROVE_ACCESS_REQUEST` / `DENY_ACCESS_REQUEST`**, three comparisons: two arm reshapes and `armCount` 128 → 127. The two arms are now one: an owner check (`actorIsVerseOwner`), a positive safe-integer request id, then `resolveChannelAccess` (`PATCH /verses/:id/accessRequests/:requestId {status}`), then `refreshRecipeState` on a confirmed receipt. Approval is now real (owner Q6, C6-CH-GRANT), so the old "approval can't grant access" refusal is gone. The helper sends ONE request with no automatic resend. It reports success only on the receipt: approve needs `request.status === "approved"` and `grant.status === "active"`; deny needs `request.status === "denied"`. 5xx and transport failures are "could not be confirmed, refresh". The typed codes `ACCESS_APPROVAL_UNSUPPORTED` (pre-migration), `ACCESS_REQUEST_UNAVAILABLE` and 403 keep their own copy. The server remains the authority (`_requireVerseOwner`).
* **`sheets.accessRequests` `http.viaImportedHelper`** `[useCallback, useMemo, useVerse]` → `[]`. The sheet is now a wrapper around `ChannelAccessPage` (`src/commands/pages/`), so the shallow census no longer sees the page's own calls. They were reviewed by hand at `c820d5ac`:
  * approve/deny through `resolveChannelAccess` (above);
  * withdraw through `withdrawChannelAccess` (`DELETE /verses/:id/channels/:channelId/grants/:userId`): success only on `revoked: true` and `grant.status === "revoked"`; `CHANNEL_GRANT_NOT_FOUND` and 403 typed;
  * the read is the owner-only `recipeState.access_requests` / `channel_grants`. The page is inert until both arrays are loaded. An uncertain outcome blocks further writes until a refresh succeeds. Every change asks for confirmation first. Non-owners see the locked text.

  The field names match the server exactly (`channel_grants: [{id, channelId, userId, accessRequestId, grantedAt}]`). Before the grants migration, `channel_grants` is `[]` and approval answers the typed 409.

V4: no stored data, lock or permission changes. The grants migration stays unapplied (owner grant, before the API).

Combined result: freeze **9561/9561** (fewer comparisons: two arms became one), operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0). A client older than `c820d5ac` now fails by exactly these comparisons. That is intended.

## VERSE-B6 reconciliation 6 (android product `8e0cb7f4`, publication `c4cd7579`, 2026-10-21)

Android's B6-D-FREEZE-02. One comparison: **`sheets.commandPanel.http.viaImportedHelper` += `authorizeRequiredRole`**, read from a throwaway regeneration of this backend-logic + `c4cd7579` and applied alone. The panel's `direct` (`GET /verses/:x/members`) and `viaClient` calls are unchanged, and no other entry moved.

**Why it is intended.** The panel's command list now omits rows the actor cannot use (D6: a role-filtered Command Panel, no dead rows; android's D-TEST-02 found a custom reviewer shown a disabled access row). The filter is presentation only:
- a command declaring `requiredCapability` stays only if `can(actor, capability)`;
- otherwise one declaring `requiredRole` stays only if `authorizeRequiredRole(actor, role).allowed`;
- commands with neither always stay.

Both functions already existed in `verseAuthority.js` (unchanged at `8e0cb7f4`), and they are the panel's existing execution-time authority. `authorizeRequiredRole` maps a legacy role onto the capability model and fails closed on an unknown role.

The filter can only remove rows; it grants nothing. The server stays the authority for every operation. Exit Verse is panel chrome, not a command row, so it stays reachable for everyone. No stored data, lock or permission changes (V4).

Combined result: freeze 9561/9561, operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0). A client older than `8e0cb7f4` now fails by this one comparison. That is intended.

## VERSE-B6 reconciliation 7 (android product `57418695`, publication `ecac83fc`, 2026-10-21)

Android's B6-D-FREEZE-03: nine comparisons, read from a throwaway regeneration of this backend-logic + `ecac83fc` and applied structurally (line numbers kept, nothing else moved).

* **`channel_hub` `owner:access-requests`**, eight fields:
  * `intent` `OPEN_ACCESS_REQUESTS_SHEET` → `OPEN_COMMAND_PANEL`;
  * `payloadShape` `{}` → `{initialSection, moderationPage}` (`"moderation"`, `"access"`);
  * `embeddedSection` → `moderation`;
  * `destinationShapes` sheet → embedded;
  * `destinationSheets` `accessRequests` → `commandPanel`;
  * `destinationComponents` `AccessRequestsSheet` → `CommandPanelBlock`;
  * `handlerBodyHash` `c70bf75c…` → `edfb6d6c…`;
  * `terminalAuthority` → client-only (the section's own calls carry the authority).

  The command now opens the access page nested inside the panel (Menu → Moderation → Access) instead of a separate sheet. On a phone, the page renders without the generic panel controls around it.
* **`intentsWithNoCommand` += `OPEN_ACCESS_REQUESTS_SHEET`.** No command emits it any more. The arm stays because the Verse strip (`verseStripBlock.jsx`) still emits it, and that sheet's wrapper renders the same `ChannelAccessPage` (reconciliation 5). Both entry points therefore converge on one page.

**Traced beyond the shallow census** (`8e0cb7f4..57418695`):
- **Gates.** The command is unchanged: `verse.access.manage`, and since reconciliation 6 it is omitted for actors without it. The page renders nothing unless `ctx.isOwner` (`actor.role === 'owner'`), and its `recipeState` read runs only for the owner. The server stays the authority: `_requireVerseOwner` for approve/deny, the owner check on withdraw, and the owner-only `recipeState` lists.
- **`channelAccessOperations.js`.** Approve, deny and withdraw semantics are unchanged: one request, success only on the receipt. Only copy changed, plus a `denied` flag (401/403/404) that clears the page.
- **New `commandPageGuard.js`, `useCommandOperation.js` and `useCommandRead.js`.** Client-side flight, confirmation and read-state helpers only: no new endpoint, no authority.
- **`axios.jsx`.** A scoped opt-out of the global failure notice for four explicit Verse GET paths (the page shows its own Retry). It is not a permission.

No permission is relaxed and no stored data or lock changes (V4).

Combined result: freeze 9561/9561, operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0). A client older than `57418695` now fails by exactly these comparisons. That is intended.

## VERSE-B6 reconciliation 8 (android product `583d8b02`, publication `2f401275`, 2026-10-21)

Android's B6-E-FREEZE-01 (Unit E foundation, Showcase): nine comparisons, read from a throwaway regeneration of this backend-logic + `2f401275` and applied structurally (line numbers kept; nothing else moved).

* **`showcase_wall` `showcase:view-setup`**, eight fields:
  * `intent` `SHOWCASE_RUNTIME_ACTION` → `OPEN_COMMAND_PANEL`;
  * `payloadShape` `{action, recipe, source}` → `{initialSection}` (`"setup"`);
  * `embeddedSection` → `setup`;
  * `destinationShapes` runtime-dispatch → embedded;
  * `destinationSheets` += `commandPanel`;
  * `destinationComponents` += `CommandPanelSetupSection`;
  * `handlerBodyHash` `bb5bb9d4…` → `edfb6d6c…`;
  * `terminalAuthority` → client-only (the section's own reads carry the authority).

  This is Reader's reconciliation 2 for Showcase. Setup was a window event to the mounted wall, with no listener count, acknowledgement or rejection, and nothing at all when the wall was unmounted. It is now the embedded `CommandPanelSetupSection`, which reads the server's owner-only `setup_progress` (C6-SETUP; Showcase existence reads, SC-4). The gate is unchanged: `requiredRole: "owner"`, `verse.settings.manage`.
* **`EXIT_VERSE` `bodyHash`** `f946edd0dfa0b99b` → `030c6f51e47e07ae` (`bodyChars` 848 → 883). The arm adds the sender `ShowcaseFrame` to the direct-exit exemption (`CommandPanelBlock`, `ReaderFrame`, `ChannelHubPhone`). The Showcase phone frame emits it only at the root, after its own steps back: composer, open work, series filter, then non-wall section. It leaves for the stored Main origin; a signed-out visitor goes to `/main` without the intent. This is the owner's Exit Verse rule, the same as C6-FRAME-01. The worded Exit Verse stays the last Menu entry.

No permission is relaxed and no stored data or lock changes (V4).

Combined result: freeze 9561/9561, operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0). A client older than `583d8b02` now fails by exactly these comparisons. That is intended.

## VERSE-B6 reconciliation 9 (android product `dbd2bca8`, publication `dea5618a`, 2026-10-21)

Android's B6-E-FREEZE-02 (D corrections plus Unit E): six comparisons, read from a throwaway regeneration of this backend-logic + `dea5618a` and applied structurally. The new entry sits at its regenerated position; every other value and line number is kept.

* **Command added: `showcase_wall` `showcase:edit-statement`** ("Edit wall statement"), and **`commandCount` 201 → 202**. This is contract **SC-3**, which named this exact row: the statement had no editor after creation. The command dispatches `SHOWCASE_RUNTIME_ACTION {action: "edit-statement"}`; the wall host opens its statement editor only when `canEditWallIdentity` (owner). The editor saves `PATCH /verses/:id/admin/config` with `builder_config: { tagline }` and an `idempotencyKey`, re-reading the runtime before an exact keyed retry. It never sends a partial `showcase` object (the shallow merge would drop the visuals).
  * **Gates:** the command is `requiredRole: "owner"`, `verse.settings.manage`; the server is `updateVerseAdminConfig`, which refuses non-owners with 403; `tagline` is an existing top-level builder field (`compiler.cjs`).
  * **Frozen annotation:** the `terminalAuthority` text is the generic note for every Showcase runtime action. It names `showcaseRuntimeService`, but this command's write is the owner-checked `admin/config` above. The frozen value is kept as regenerated.
* **`sheets.createChatroom`, `editChatroom`, `createChannel` and `editChannel` `http.viaImportedHelper` += `useId`.** Labels are tied to their inputs (`htmlFor`/`id`) for accessibility. The direct calls (`POST /verses/:x/rooms`, `POST …/rooms/:x/channels`, `PATCH`/`DELETE` of rooms and channels) are unchanged.

No permission is relaxed and no stored data or lock changes (V4).

Combined result: freeze **9603/9603** (the new command adds comparisons), operations 18/18, isolation pass (`npm run test:command-panel-phase2`, exit 0). A client older than `dbd2bca8` now fails by exactly these comparisons. That is intended.

## PLATFORM-SWEEP reconciliation 1 (android `51f07743`, 2026-10-29)

Android's #1199: the approved resource-URL guard (PS-SEC-WEB-402, `0dd24a76` "guard resource URLs"). One comparison, read from a throwaway regeneration of this backend-logic + `51f07743` and applied structurally (every other value and every informational line number is kept; the regeneration also moved 127 `line` and 207 `verseNavLine` numbers only, not applied):

* **`embedded.resources.http.viaImportedHelper` += `externalHttp`, `openResourceUrl`.** `CommandPanelResourcesSection` now validates a link at creation (`externalHttp`, `RESOURCE_URL_ERROR`) and again at navigation (`openResourceUrl` → `externalHttp`: http/https only, no credentials; `window.open` with `noopener,noreferrer`). It is a client-side check before navigation; it adds no request. The direct calls and `viaClient` are unchanged.

No permission is relaxed and no stored data or lock changes.
