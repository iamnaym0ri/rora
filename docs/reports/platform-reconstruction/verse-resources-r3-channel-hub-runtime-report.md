# Verse Resources R3 — Channel Hub Runtime Resource Adapter Report

Date: 2026-06-20
Phase: R3 — Channel Hub runtime resource shelf + channel-delete cleanup wiring
Report path: `docs/reports/platform-reconstruction/verse-resources-r3-channel-hub-runtime-report.md`

## 1. Verdict

**GREEN**

Channel Hub runtime now displays channel-scoped resources, loaded through the
R1/R2 resource APIs/client. Managers can attach (from library or a create-and-
attach link shortcut) and detach; members get a read-only shelf; visitors/empty
channels stay quiet. The public-safe file warning appears in runtime. Channel
deletion (archive) is wired to `removeResourceLinksForScope`, proven to remove
only the deleted channel's links while preserving resource rows. All channel
placement uses `verse_resource_links` with `scope_type = "channel"`; no ad hoc
ids are stored in channel/pin/message metadata. Backend + frontend contracts,
build, and Playwright visual proof pass.

## 2. Executive Summary

Built the first runtime adapter over the R1 substrate + R2 client:

- A compact, collapsible **channel resource shelf** ("shared materials for this
  channel") rendered above the chat in `ChannelStageBlock`, scoped to the active
  channel.
- A narrow backend read route `GET /verses/:id/channels/:channelId/resources`
  returning `{ items: [{ link, resource }] }` (the link id rides along so
  managers can detach), filtered through the existing R1 permission evaluator.
- Manager **attach from library** picker, a **create-link-and-attach** shortcut,
  **detach**, and a **Manage** handoff that opens the Command Panel Resources
  section via `OPEN_COMMAND_PANEL { initialSection: "resources" }`.
- Member read-only view; quiet empty/unavailable behavior for non-managers.
- The R2 public-safe storage warning, preserved (shortened) in runtime.
- **Channel-delete cleanup**: `archiveVerseChannelHandler` (the `DELETE
  /verses/:id/channels/:channelId` path) now calls `removeResourceLinksForScope`
  as a non-fatal side effect.

No Hearth, Open Hours, boards, saved/share, moderation report flow, signed/
private files, analytics, semantic search, dedup/versioning, or Verse Studio
resource manager was built.

## 3. Context Re-Gathered

Reports inspected:

- `docs/parking3.md` (this R3 brief) — binding
- `docs/reports/platform-reconstruction/verse-resources-r0-decision-lock-report.md` (PRESENT)
- `docs/reports/platform-reconstruction/verse-resources-r2-command-panel-library-report.md` (PRESENT)
- `docs/reports/platform-context/verse-resources-current-state-report.md` (PRESENT)
- `docs/reports/platform-reconstruction/command-panel-final-certification-report.md` (PRESENT)
- `docs/reports/platform-reconstruction/command-panel-admin-visual-refinement-report.md` (PRESENT)
- `docs/reports/platform-reconstruction/verse-resources-r1-core-backend-report.md` — **PRESENT but malformed** (single token `app`, 0 newlines). As in R2, R3 bound itself to the R1 **code** and `backend-logic/tests/verseResourcesContract.mjs` as the contract truth.
- `docs/reports/self-verse-recipe-construction/channel_hub_v3a_blueprint_compliance_audit.md` — **MISSING** (not present in repo). Channel Hub runtime structure was re-derived from code instead.

Code inspected (R1/R2 substrate): `backend-logic/verseArch/resources/*`
(service/model/controller/routes/permissions/schemas/registry),
`backend-logic/tests/verseResourcesContract.mjs`,
`rora-frontend/src/api/verseResources.js` + `verseResourcesCore.js`,
`rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx`,
`rora-frontend/src/commands/providers/resourceCommands.js`.

Code inspected (Channel Hub runtime + backend): `channelStageBlock.jsx`,
`chatBlock.jsx`, `commandPanelBlock.jsx`, `verseContext.js`, `verseNav.jsx`
(`OPEN_COMMAND_PANEL` handler), `verse-channel-hub.css`,
`backend-logic/verseArch/verseController.js` (route table),
`backend-logic/verseArch/verseService.js` (`archiveVerseChannelHandler`),
the channel-hub visual harness + fixture.

## 4. Files Changed

Backend:

- `backend-logic/verseArch/resources/verseResourceController.js` — added `listChannelResources`.
- `backend-logic/verseArch/resources/verseResourceRoutes.js` — added `GET /:id/channels/:channelId/resources`.
- `backend-logic/verseArch/verseService.js` — imported `removeResourceLinksForScope`; wired channel-delete cleanup into `archiveVerseChannelHandler`.
- `backend-logic/tests/verseChannelResourceCleanup.contract.mjs` — **new** (cleanup behaviour + handler wiring proof).

Frontend:

- `rora-frontend/src/api/verseResourcesCore.js` — added `listChannelResources` client method.
- `rora-frontend/src/api/channelResourceShelf.js` — **new** pure view helpers.
- `rora-frontend/src/blocks/features/channelResourceShelf.jsx` — **new** runtime shelf component.
- `rora-frontend/src/blocks/features/channelStageBlock.jsx` — renders the shelf above the chat when a channel is active.
- `rora-frontend/src/verse-channel-hub.css` — shelf styles (incl. mobile).
- `rora-frontend/src/commands/__tests__/channelResources.contract.mjs` — **new** frontend contract.
- `rora-frontend/tests/visual/verse-resources-channel-hub.spec.ts` — **new** Playwright visual proof.

Screenshots written under `docs/reports/platform-reconstruction/` (see §12).

## 5. Channel Hub Runtime Integration

**Placement.** The shelf lives in `ChannelStageBlock`, between the (recipe-
gated) pinned strip and `ChatBlock`. It renders only when `activeChannelId !=
null`. The stage already resolves the active channel from `routeState`
(`activeChannelId`, `activeChannel`, `activeChannelSlug`); those flow into the
shelf as props, so it re-loads when the user switches channels. It is a compact
collapsible strip — `flex: 0 0 auto`, body height-capped + scrollable — so it
never steals the conversation's scroll height (verified on mobile 390×844).

**Resource shelf/list.** Each channel resource is a card: type icon + label,
title (open action), visibility badge, a `public file` chip for file-backed
resources, optional link label, and a host/description/note sub-line. Link cards
open the URL in a new tab (`noopener,noreferrer`); text notes expand their body
inline; file-backed cards open the public URL. Managers see a detach (×) per
card.

**Member vs manager.**
- Managers (owner/cohost/host/steward/mod/admin by role) see the header
  Attach + Manage actions, the empty-state affordance, detach controls, and the
  attach panel.
- Members/visitors see a read-only shelf (cards + open only) and only when there
  is something to show; empty channels render nothing for them.

**Empty state.** Managers always get the shelf header (with Attach/Manage), so
the affordance is reachable without heavy UI; expanding shows a one-line
"No shared materials … / Attach from library" hint. Non-managers get no shelf on
empty channels.

## 6. API Usage

Reused the R2 client (`rora-frontend/src/api/verseResources.js` →
`verseResourcesCore.js`) — no duplicate fetch logic. Added one narrow client
method, `listChannelResources(verseId, channelId)`.

Endpoints used by the runtime shelf:

- `GET /verses/:id/channels/:channelId/resources` — **new** R3 read; returns `{ items: [{ link, resource }] }` (channel-scoped, permission-filtered).
- `GET /verses/:id/resources` — library list for the attach picker (R1/R2).
- `POST /verses/:id/resources/:resourceId/links` — attach (`scope_type: "channel"`, `scope_id`).
- `DELETE /verses/:id/resources/:resourceId/links/:linkId` — detach.
- `POST /verses/:id/resources` — create-link-and-attach shortcut (`scope_type: "channel"`, `scope_id`) reusing the R1 attach-on-create path.
- `OPEN_COMMAND_PANEL { initialSection: "resources" }` — Manage handoff.

The new GET route is mounted in `verseResourceRoutes` (before the
`verseController` channel routes) and delegates to the existing
`service.listScopeResources(ctx, "channel", channelId)` — it is **not** a
privileged shortcut around the R1 evaluator; visibility/narrow-only access is
enforced per row by `canViewResource`.

## 7. Resource Link Semantics

- Channel placement uses `verse_resource_links` exclusively, with
  `scope_type = "channel"` and `scope_id = String(activeChannelId)`.
- No resource ids are written to channel metadata, message metadata,
  `verse_channel_pins`, or recipe state. `verse_channel_pins` was not touched.
- `access_restriction` is read-through: the runtime never sends a widening value.
  Attach payloads carry only `scope_type` + `scope_id` (and, for the create
  shortcut, the link rides on create). Narrowing is preserved by the R1
  evaluator (`computeEffectiveAccess`): an `owner_only`/`members` resource stays
  restricted regardless of the channel it is placed in, and the channel's own
  access policy further gates the surface. The frontend never recomputes
  effective visibility; it shows the resource's declared visibility badge and
  lets the backend decide what is returned.

## 8. Channel Delete Cleanup

**Channel delete path found.** `DELETE /verses/:id/channels/:channelId`
(`verseController.js:128`) → `verseService.archiveVerseChannelHandler`
(`verseService.js`). Deletion is a **soft archive** (`verseModel.archiveVerseChannel`).

**Where cleanup is called.** Immediately after the channel is archived and
before the channel-archived audit event, `archiveVerseChannelHandler` now calls:

```js
removeResourceLinksForScope({
  verseId,
  scopeType: "channel",
  scopeId: String(channelId),
  actor: { userId },
  reason: "channel_deleted",
});
```

imported from `./resources/verseResourceService.js`. The removed-link count is
recorded into the channel-archived audit event metadata
(`resource_links_removed`).

**Fatal or non-fatal.** **Non-fatal.** The call is wrapped in try/catch; a
cleanup failure is logged (`logError`) and the channel delete still returns 200.
This mirrors the recipe side-effect convention. The helper is also internally
idempotent and returns `{ ok: true, removed: 0, tablesAbsent: true }` when the
resource tables are absent — so it never 500s a delete.

**Resource rows preserved.** `removeResourceLinksForScope` hard-deletes only the
matching `verse_resource_links` rows; it never touches `verse_resources`.

**Test proof.** `backend-logic/tests/verseChannelResourceCleanup.contract.mjs`
(12/12) proves, against the same in-memory fake-supabase seam used by the R1
contract:

- the deleted channel's links are removed and the resource rows remain `active`;
- other channel scopes and the verse scope are untouched;
- cleanup is idempotent (re-archive removes 0);
- multiple resources pinned to the channel are all unlinked, both rows preserved;
- cross-verse safety: a colliding `scope_id` in another verse is not removed;
- non-fatal/no-op when the resource tables are absent;
- **wiring**: `archiveVerseChannelHandler` source actually imports + calls
  `removeResourceLinksForScope` with `scopeType: "channel"`,
  `scopeId: String(channelId)`, `reason: "channel_deleted"`, inside try/catch.
  (The static wiring assertion guards against the no-DB-contract gap noted in
  project memory: a pure behaviour test alone cannot catch the call being
  removed.)

## 9. Permissions / Access

- **Backend is the source of truth.** The frontend hides manager controls by
  role, but every attach/detach/create hits the R1 endpoints, which re-check
  (`canAttachResource`/`canDetachResource`/`canCreateResource`).
- **Managers** (owner/cohost/host/steward/mod/admin): view, attach, detach,
  create-and-attach, open library/Command Panel handoff.
- **Members**: view permitted channel resources; no attach/detach/create.
- **Visitors**: only public resources where channel/verse access allows; the
  read route runs the R1 evaluator per row.
- **Effective access** respects verse privacy, resource visibility, link
  `access_restriction`, channel access policy, resource `status`, and
  `moderation_status` — all enforced by `listScopeResources` → `canViewResource`.
  No `channel_policy` is used as resource visibility anywhere in R3.

## 10. Public File Warning

Dedicated, honest, no private-byte claim.

- File/image/pdf cards show a `public file` chip.
- When any shelf item is file-backed, a runtime warning renders:
  *"Files use public storage — anyone with the raw file URL can open it. Don't
  upload private files yet."* This preserves the three R2 truths (public storage;
  raw URL is not private; don't upload private files). The full R2 copy
  (`PUBLIC_FILE_WARNING`) is carried as the element's `title` for completeness.
- No signed/private URL is referenced or implied; the shelf only ever opens the
  resource's `storage.publicUrl`.

## 11. Tests Run

```bash
node backend-logic/tests/verseResourcesContract.mjs
# Verse Resources R1 core-backend contract — 91/91 passed

node backend-logic/tests/verseChannelResourceCleanup.contract.mjs
# Verse Resources R3 channel-delete cleanup contract — 12/12 passed

node rora-frontend/src/commands/__tests__/channelResources.contract.mjs
# Channel Resources R3 frontend contract passed (15 passed)

node rora-frontend/src/commands/__tests__/verseResources.contract.mjs
# Verse Resources frontend contract passed (18 passed)

node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs
# Command provider architecture contract: 150 passed, 0 failed

npx eslint src/blocks/features/channelResourceShelf.jsx src/blocks/features/channelStageBlock.jsx \
  src/api/channelResourceShelf.js src/api/verseResourcesCore.js \
  src/commands/__tests__/channelResources.contract.mjs
# clean

npm --prefix rora-frontend run build
# passed (pre-existing Vite chunk-size warning remains)

npx playwright test tests/visual/verse-resources-channel-hub.spec.ts
# 5 passed
```

The R1 contract emits a by-design non-fatal audit warning; it still passes
91/91. No production write probe was run; browser proof used mocked API routes.

## 12. Screenshots / Visual Proof

Generated under `docs/reports/platform-reconstruction/`:

- `verse-resources-channel-hub-shelf.png` — owner shelf, 3 cards, badges, detach.
- `verse-resources-channel-hub-file-warning.png` — public-safe file warning visible.
- `verse-resources-channel-hub-attach-picker.png` — attach-from-library picker.
- `verse-resources-channel-hub-empty-manager.png` — manager empty-channel affordance.
- `verse-resources-channel-hub-member-readonly.png` — member read-only (no manage controls).
- `verse-resources-channel-hub-mobile.png` — mobile layout, chat not crushed.

## 13. Deferred / Not Implemented

Explicitly out of R3 scope and not built:

- Hearth resource pins
- Open Hours ritual materials
- boards integration
- saved/share support
- resource moderation report flow
- signed/private files
- resource analytics dashboard
- semantic/global resource search
- deduplication / versioning
- chat attachment promotion
- Verse Studio resource manager

## 14. Risks / Caveats

- **Storage/public URL caveat (highest).** File bytes remain world-readable by
  URL; visibility gates listing/discovery, not the raw file. The runtime states
  this and never claims private bytes. Unchanged from R0/R1/R2.
- **Live DB / prod verification.** Not run. Backend cleanup proof is against the
  in-memory fake-supabase seam; the full `archiveVerseChannelHandler` is not
  exercised end-to-end (it needs `requireVerseOwner` + the whole `verseModel` +
  req/res). Per brief §8.5 the helper is tested directly with the handler's exact
  args, plus a static wiring assertion. The project verification-gap memory still
  applies: a live multi-member E2E gate (owner attaches → member views/denied →
  channel delete clears links in the real DB) is recommended at R5.
- **Channel policy assumption.** R3 treats channel access as scope access, never
  as resource visibility; effective access is delegated entirely to the R1
  evaluator.
- **Orphan cleanup.** Channel **archive** (the only delete path today) now cleans
  channel links. If a future hard-delete or bulk room-delete path is added, it
  must also call `removeResourceLinksForScope`. Verse-scope and resource-row
  lifecycle remain owned by the broader verse lifecycle (not R3).
- **Empty-channel UX.** Managers get a persistent thin header (Attach/Manage) on
  every active channel; the heavier empty body stays collapsed to avoid spam.
- **R4 dependency.** R4 (moderation/reporting) must add the `resource` target to
  the edge enum + `verseModerationService` resolver + report sheet together, as
  R0 §11.4 documents.

## 15. R4 Readiness

**R4 can begin.** R4 (Resource Moderation + Reporting) can build against:

- the runtime shelf + card surface (a "Report" affordance can hang off the card
  / open action), and the R2 Command Panel detail view;
- the R1 `moderation_status` column + read filtering (`removed` already hidden by
  `listResourcesForVerse`/`listScopeResources`);
- `verse_resource_links` as the placement record, so a report can carry the
  link/scope as **context metadata** while targeting the resource id;
- the `recordOwnerAuditEvent` audit pattern already wired for resource events.

Required R4 work (per R0): add `resource` to
`backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js`, the
`verseModerationService` `target_type` resolver, and the frontend report sheet —
as one coordinated change, or reports fail at the edge.

## 16. Final Recommendation

**R4 CAN BEGIN**
