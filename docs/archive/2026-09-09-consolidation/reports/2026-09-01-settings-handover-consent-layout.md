# Settings fixed viewport and consent-gated Verse handover

Date: 2026-09-01

## Fixed

- Main Settings and Verse Settings now own exactly one viewport and hide route/document overflow. The header and navigation rail stay still; only the dedicated content scroller moves.
- Phone Main Settings follows the same rule: its index rail or selected content pane scrolls internally without moving the page shell.
- Shared setting cards and rows have larger padding, explicit content-sized grid rows, minimum row heights, and protected copy/control columns. This removes the row collapse/overlap shown in the supplied screenshot across every schema-driven section.
- The account lifecycle handover is one expanded action box with Verse scope and recipient dropdowns side by side plus the handover action. Both dropdowns start unselected and both are required.
- The recipient dropdown lists the owner's friends, regardless of whether they already belong to any selected Verse. The old common-member intersection has been removed.
- Selecting All exposes the counted `Include all N non-populated Verses` checkbox below the controls.
- A confirmation dialog names the Verse scope and recipient and explains that the action sends an inbox offer; it does not transfer immediately.
- The Sessions action box is capped at 680px and right aligned, eliminating the unused trailing width. Connected-account metadata is aligned beneath its controls at the far-right edge.
- Passive settings rows and cards no longer lift or highlight on hover. Hover feedback is limited to controls that can actually be used: buttons, links, inputs, selects, checkboxes/toggles, and removable badges.

## Ownership workflow

- A handover creates one durable pending batch in `verse_ownership_transfer_requests` and one actionable `verse_ownership_transfer_requested` inbox event, whether the batch contains one Verse or many.
- The recipient accepts or rejects from the existing inbox action endpoint.
- Both the service and database RPC require the proposed recipient to be a friend of the current owner; existing Verse membership is not required.
- Acceptance runs in one database transaction. It locks the request and every Verse, revalidates ownership, creates a real Verse identity wherever the recipient is not already an active member, removes old profile publications, changes every `verses.owner_user_id`, promotes the recipient to active owner, demotes the prior owner membership, finalizes the request, and notifies the prior owner.
- Rejection finalizes the request without changing any Verse or membership and notifies the prior owner that they may choose another friend or force delete.
- Existing member rows and content are unchanged. My Verses already derives ownership from `verses.owner_user_id`, so accepted Verses appear under the recipient's owner list without a separate copy or rebuild.
- The transfer table is closed to public/authenticated roles and all mutation RPCs are service-role-only.

## Verification

- Targeted frontend ESLint: passed.
- Frontend production build and private-data-plane bundle assertion: passed.
- Backend syntax checks for the controller, schema, inbox service, ownership service and transfer model: passed.
- Inbox vocabulary/backend/frontend parity contract: 31/31 passed.
- Account lifecycle contract: passed.
- Local PostgreSQL proof applied the migration to the local Supabase container, selected a real populated + empty Verse pair, and ran offer, accept and reject inside a rollback-only transaction. It proved:
  - exactly one actionable inbox event for a multi-Verse offer;
  - no owner mutation before accept;
  - atomic owner mutation for both Verses on accept;
  - active owner membership for the recipient in both Verses, despite the selected friend starting as a non-member;
  - the expected one-member increase when the non-member recipient joins the populated Verse, with its existing members otherwise unchanged;
  - accepted/rejected request state and original-owner outcome inbox events;
  - no ownership mutation on rejection.
- Headless Chromium at 1920×945 proved document `scrollHeight === clientHeight === 945`, shell height 945, body overflow hidden, content overflow auto, zero row overlaps, and 900px copy columns across sampled rows. A viewport screenshot was also inspected.
- A focused 1600×1000 Chromium regression proves the Sessions action box is no wider than 680px and flush-right, connected metadata is flush-right beneath the provider controls, a friend-only candidate with no membership role remains selectable for an All transfer, passive row computed styles do not change on hover, and the dropdown border does. Three resulting viewport screenshots were inspected.
- The complete Settings/VC Chromium regression file passes 6/6, and the frontend production build plus private-data-plane bundle assertion pass after the final hover changes.
- The settings contract's new friend-based handover assertions pass, including the absence of both former membership checks and the presence of automatic identity creation on acceptance.

## Deployment requirement

`backend-logic/scripts/sql/2026-09-01_verse_ownership_transfer_offers.sql` is a critical durable migration. It was applied only to the local Supabase stack for verification. It must be applied before deploying the backend/frontend code; otherwise the API intentionally returns `ownership_transfer_schema_pending` instead of attempting an unsafe partial transfer.

## Existing audit mismatches

The broader settings contract still reports two pre-existing, unrelated assertions: the missing declared consumer for `privacy.linkedAccountsVisibility`, and the direct-message policy scope assertion. The new ownership-transfer assertion and all transfer/inbox contracts pass.
