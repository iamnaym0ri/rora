# Overview actions and CRUD closure

Date: 2026-08-26  
Status: implemented, production identity/provenance repairs applied, focused verification passed

## Outcome

This pass closed the remaining mounted comment-CRUD gap, safely attached storage provenance to legacy Main media that could be proven owned, repaired legacy predefined Verse identities that had a subaccount but no membership, and traced every Overview membership action through UI, API, persistence, and the next visible projection.

The Overview actions are now exact-Verb-instance operations. Two user-visible gaps were substantive:

1. Overview mute wrote a membership metadata flag that the notification system did not consume. The notification resolver also discarded the direct subaccount row returned by its model, so per-Verse notification preferences were never enforced.
2. Invite people only navigated to the Verse. It did not open an invitation surface.

Both are fixed. Pin/default also refresh the shared Main priority state immediately and no longer collapse multiple Verse instances that use the same recipe/template.

The earlier Verse Hub carousel, native Command Panel visuals, Create Verse visual previews, and broad platform CRUD work remain documented in:

- `docs/reports/verse-hub-carousel-native-design-settings-2026-08-26.md`
- `docs/reports/platform-crud-coverage-implementation-2026-08-26.md`
- `docs/reports/recipe-message-work-crud-2026-08-26.md`

## Overview action map

| Action | Exact scope and persisted change | Visible effect after the change | Result |
| --- | --- | --- | --- |
| Mute / unmute | Resolves the actor's active `verse_memberships` row, follows its exact `subaccount_id`, and writes `verse_sub_accounts.acc_settings.verse_settings.notifications.muted` under the same user and `verse_id`. | Membership chip changes to Muted; the Overview poll suppresses that Verse's unread badge without marking data read; the inbox notification gate suppresses new Verse-scoped categories. Unmute can reveal the unread backlog again. | Fixed end to end. |
| Make default | Sends exact `verseId`; backend validates the joined instance, persists `settings.verses.defaultVerseId`, mirrors one `is_default` subaccount flag, and clears the previous flag. | Overview selection priority and Default chip update after the poll; Main's shared priority context refreshes immediately. Sibling Verses using the same template are no longer all treated as default. | Working, instance-correct. |
| Pin / unpin | Sends exact `verseId` plus an explicit boolean, persists `settings.platform.quickSwitchPinnedVerseIds`, and mirrors `is_pinned` only to the exact subaccount. | Pinned chip updates, pinned rows sort first in phone Overview, and exact Verse instances appear/disappear in Main Quick Access. Multiple same-recipe Verses no longer overwrite/collapse one another. | Working, instance-correct. |
| Invite people | Overview carries a one-shot `overviewIntent: "invite"` to the exact Verse. The runtime waits for the actor subaccount, uses the existing `SHARE_VERSE_INVITE` authority, proves owner role, mints the revocable invite, and opens the canonical Rora share sheet. | The actual people/share surface opens instead of stopping at Verse navigation. Router state is consumed before minting so refresh/back does not create another invite. | Fixed end to end. |
| Go dormant / deactivate | Existing exact `subaccountId` cockpit mutation remains authoritative and preserves content as a soft lifecycle change. | Subaccount moves from active cockpit rows to deactivated rows after the poll. Owners remain ineligible, matching backend policy. | Existing path verified structurally; unchanged. |
| Come back / reactivate | Existing exact `subaccountId` cockpit mutation clears the deactivation state. | Subaccount returns to the active cockpit after the poll and success feedback is shown. | Existing path verified structurally; feedback clarified. |
| Leave Verse | Sends exact `verseId`; backend rejects canonical owners, deactivates the membership/subaccount lifecycle unit, and cleans instance references from user priority settings. | Card disappears from active membership views; Overview poll and Main priority context refresh. | Working, instance-correct. |
| Enter / attention rows | Navigation-only by design. Attention rows never perform moderation or Verse mutation from the summary card. | Opens the exact Verse/declared surface where the contextual action belongs. | Existing control boundary preserved. |
| Edit Overview slots | Sends a complete exact-subaccount `slotMap`; omitted positions are deliberately cleared. | Desktop's five explicit cockpit slots reflect the saved map after polling. | Existing path verified; separate from pinning. |

### Pin versus slot placement

`is_pinned` is a priority/Quick Access flag. It is not an implicit claim on one of the five desktop cockpit slots; explicit Edit Slots remains the authority for those positions. The visible pin result is the Pinned chip, phone priority, initial-selection priority, and Main Quick Access entry. This distinction prevents a pin from silently displacing a user-selected cockpit layout.

## Overview fixes

### Canonical mute enforcement

- `verseMembershipPayloadService` now reads and writes the same subaccount notification document used by Verse Settings and the inbox gate.
- Membership metadata is retained only as a read fallback for older writes; an explicit canonical value wins over it.
- The notification preference contract now accepts the direct subaccount row returned by `findSubaccountByVerseId`. Previously it looked only for wrapper fields and silently failed open for every direct-row result.
- Cockpit snapshots carry `isMuted`; badge folding returns a shaped zero summary for muted slots.
- Mute does not destroy activity/messages or mark them read. It changes delivery/attention behavior, which makes unmute reversible.

Primary files:

- `backend-logic/roraArch/contracts/verseNotificationPreference.js`
- `backend-logic/roraArch/contracts/subaccountCockpit.js`
- `backend-logic/roraArch/services/verseMembershipPayloadService.js`
- `backend-logic/roraArch/services/overviewService.js`
- `rora-frontend/src/main/components/renderers/VerseMembershipWidget.jsx`

### Exact instance priority and visible refresh

- Overview initial selection now prefers `defaultVerseId`, row `isDefault`, exact `pinnedVerseIds`, row `isPinned`, and exact favourite ids before legacy template-key priority.
- Default rendering no longer treats every sibling sharing a template key as default.
- Pin controls send the intended final boolean instead of asking the backend to infer a toggle from possibly stale settings.
- Default, pin, and leave refresh both the Overview poll and Main's shared priority context.
- Main Quick Access is derived from exact joined rows carrying `isPinned`, keyed by `verseId`; it no longer maps a template-key list back to only one sibling row.

Primary files:

- `rora-frontend/src/main/sections/OverviewSection.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/components/renderers/VerseMembershipWidget.jsx`

### Invite handoff

Overview does not duplicate invite authorization or link construction. It hands off to the existing Verse runtime flow, which remains the single authority for owner proof, invite token creation, canonical server URL use, and share-sheet rendering.

Primary file: `rora-frontend/src/verseNav.jsx`.

### Poll efficiency

The two reads independent of cockpit construction (Main unread threads and membership payloads) now start immediately. Once cockpit slots resolve, badge folding, selected-panel data, unread count, and membership payloads are awaited together. Poll latency is therefore bounded by the slowest branch instead of the sum of four serial branches. Existing grouped badge reads remain constant-cost with respect to subaccount count.

Primary file: `backend-logic/roraArch/services/overviewService.js`.

## CRUD closure

### Fixed: mounted shared Aesthetic profile comments

The shared profile post viewer mounted by Aesthetic tablet and expanded layouts still allowed comment/reply creation without owner edit/delete. It now receives the current viewer's user/subaccount/username identity and exposes:

- owner-only inline text editing;
- confirmation before removal;
- root removal with descendant reconciliation and root-count decrement;
- `(edited)` rendering;
- the same authenticated, exact-owner backend routes used by Post Focus.

The phone profile's small comment list is a read-only preview and does not create data. Phone mutations remain in its canonical Post Focus comment sheet, which already has full CRUD.

Primary files:

- `rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletViewerBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`
- `rora-frontend/src/verse.css`

### Fixed: provable legacy Main media cleanup coordinates

A read-first backfill was added for legacy Main messages/posts. It accepts only:

- the exact configured Supabase origin and media bucket;
- an ownership-encoded object prefix;
- a path without traversal/null segments;
- an object proven to exist in storage.

Production apply result:

- 1 legacy Main message row / 1 object gained provider, bucket, and object-key provenance;
- 7 legacy Main post rows / 9 objects gained `metadata.storageObjects` coordinates;
- post-apply audit reports zero remaining eligible Main message/post rows and zero missing objects.

This makes those ten previously orphan-prone managed objects eligible for the normal trusted cleanup path when their owning record is deleted.

Script: `backend-logic/scripts/backfillLegacyMediaProvenance.mjs`.

### Fixed: legacy predefined identities without memberships

Overview's membership widget depends on one exact membership/subaccount pair. Production contained seven active predefined Verse subaccounts with no membership row, so their cards could render synthetically but membership controls could not prove membership.

The repair inserted only active, non-purged, predefined, non-owner rows with no existing membership, using the unique `(verse_id, user_id)` constraint and `ON CONFLICT DO NOTHING`.

Post-repair production audit:

- active subaccounts without membership: `0`;
- active memberships without subaccount: `0`;
- users with multiple active defaults: `0`;
- missing membership roles: none;
- legacy/canonical muted rows at audit time: `0 / 0`.

Script: `backend-logic/scripts/auditOverviewMembershipIntegrity.mjs`.

## System impact map

```text
Overview control
  -> exact Verse/subaccount API coordinate
     -> user-scoped persistence
        -> Overview poll projection
        -> Main shared priority projection
        -> Verse runtime/inbox behavior (where applicable)

Authored data delete
  -> exact owner/sender/member-seat proof
     -> row/reference removal
        -> managed storage cleanup only with trusted provenance
        -> realtime/poll/renderer reconciliation
```

The broad CRUD behavior from the earlier pass remains:

- Main and Verse DMs/chat: text edit plus author unsend for all message shapes;
- Main/Verse comments and replies: author edit/delete with edited marker;
- Main/Verse posts, Reader works, Showcase works: owner edit/delete;
- boards/resources: owner removal and trusted storage cleanup;
- Prompt answers, Hearth traces/drops: author edit/delete where text-bearing, otherwise delete;
- reversible relationships (likes, saves, follows, joins) retain toggle/revoke semantics.

## Production changes

Per repository instructions, the two small/medium data repairs were executed directly with backend `.env` credentials rather than represented as migration files:

1. inserted seven missing predefined membership identities;
2. attached trusted storage provenance to one Main message row and seven Main post rows (ten objects total).

Both scripts default to audit mode. Their write flags are explicit, and the post-write read-only audits are clean.

## Verification

Passed:

- backend syntax checks for the Overview mute contracts/services and both audit scripts;
- `overviewPollEfficiency.contract.mjs`: `13/13`;
- `verseMembershipPayload.contract.mjs`: `51/51`;
- new `overviewActionIntegrity.contract.mjs`: `7/7`;
- Recipe content CRUD contract: `7/7`;
- Recipe message production PostgreSQL proof: `4/4`;
- Verse native visual settings/carousel contract: `7/7`;
- Verse Resources contract: `130/130`;
- Command Panel operations contract: `18/18`;
- Command Panel freeze: `9400/9400`;
- frontend production build: `2429` modules transformed successfully;
- focused ESLint on the Overview and changed mounted CRUD surfaces: zero errors;
- `git diff --check`.

The Resource contract intentionally exercises non-fatal event emission against `example.invalid`, which produces expected swallowed error logs while the `130/130` assertions pass.

Focused ESLint retains pre-existing warnings in mixed helper/component exports and broad VerseNav hook dependency lists. No lint errors remain in the checked surfaces.

## Partially fixed

### Legacy Verse DM/chat media without provable uploader identity

Legacy Verse DM/chat paths use shared thread/channel folders that do not encode the uploader. A public URL alone can be a client-supplied reference to another sender's object. Those message rows can be unsent and disappear everywhere, but raw bytes are not deleted unless the row has trusted storage provenance. New uploads do carry it.

### Externally hosted media

Deleting a GIF/link/video/image reference removes it from Rora data and UI. Rora cannot delete bytes owned by an external CDN/provider and does not report that it did.

## Deferred

### Configuration and lifecycle records

Verse, room, channel, host Prompt/cadence, membership, moderation, and audit records retain archive/close/revoke semantics where already designed. Turning all of these into hard delete would cascade through membership, scheduling, moderation, and audit history and is a separate lifecycle/security product decision. User-authored additive content within those systems remains deletable.

## Audit mismatches

- `Pin to Overview` is a priority/Quick Access pin, not automatic placement into a five-slot desktop layout. The explicit slot editor remains the layout authority. The UI now makes the pin visible through chips, phone ordering, selection priority, and Quick Access.
- `AestheticProfileExpandedBlock.jsx` still contains an unmounted local legacy `PostViewerPane`/comment implementation below the active shared viewer. The mounted path is `SharedPostViewerPane` and now has CRUD. The dead duplicate is not user-facing but should be deleted in a dedicated de-duplication cleanup rather than expanded with another mutation controller.
- The production build retains the existing large-chunk advisory; this pass did not change chunking policy.
