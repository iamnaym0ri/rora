# Verse activity ownership — owner clarification and deferred work

2026-10-13. Applies to R8 observation classification and subsequent Verse work. Owner/coordinator instruction explicitly preserves R8's published contracts and installation scope. R8 is `aa0044689e4a893eb059b29e0f032c54745fc98a`, complete C `3e4fb601cef7b55cd6be137a24e5f5ecf870a325`, server S `ad5159af8b7157ff8a38319a364ca6b833403191`.

## Corrected observation

Comments on Verse-owned posts/works are Verse activity regardless of whether the composer is inside the Verse, Main Joined Verse feed or Main comments sheet. Their intended destination is the originating Verse's native notification system. **Absence of a generic Rora Main inbox event is expected, not a native-notification parity failure.** Where native Verse delivery is absent, record that missing integration for the Verse phase; never substitute Main inbox routing merely because entry occurred in Main.

Overview should aggregate the same originating events across joined Verses with clear Verse attribution. Native delivery and Overview aggregation remain **unverified**; this clarification does not establish implementation or success. Authorization, visibility, membership and notification preferences must hold at both the native and aggregate surfaces.

This classification supersedes the ambiguous “native notification parity/no generic Main event” wording in the earlier client proposal and archived R8 server receipts. Exact archived receipts remain unchanged as historical evidence. Source/installation checks do not certify delivery.

## Recorded gaps for the Verse phase

| Area | Current evidence and disposition |
| --- | --- |
| Reader/Showcase native notification delivery | Existing native routes have no explicit generic Main emission. That absence is expected. Native event creation, routing, preference enforcement, delivery and self-suppression are not established by the current checks; missing native integration remains deferred. |
| Overview aggregation | Same-event projection, originating Verse attribution, pagination, access-loss filtering and native/aggregate preference handling remain unverified. No notification or aggregation system was built during installation. |
| Generic comment resource ownership | R8 `backend-logic/roraArch/services/feedInteractionService.js` imports/calls Main `emitCommentCreated` for generic comment creates, with self suppression and keyed replay behavior. Audit every Verse-owned generic/Aesthetic consumer against this owner rule; existing Main emission for a Verse-owned resource is a routing mismatch to correct in the Verse phase. Do not infer compliance for all recipes from the native absence. No live synthetic comment/notification was generated to investigate it. |
| Native pagination | Current Reader/Showcase roots use newest timestamp-plus-ID cursor order, default 10/max 20; oldest-first replies have a maximum 100 across a root page and no reply continuation. Large-thread completeness is not certified. |
| Generic pagination | Current generic reads are flat ascending timestamp, without cursor/stable tie-break, subject to response caps. Client ID reconciliation does not make missing server pages complete. |
| Reading position | Existing native Load earlier/ID reconciliation is not a full proof of visible reading-anchor preservation under pagination, acknowledgments and layout changes. Keep this follow-up explicit. |
| Recovery | R8 retains the reviewed paired native operation ID/body/header and generic keyed recovery contracts. Live production write/recovery was not exercised by installation; later hardening must preserve exact original payload and ID. |

Evidence sources: exact S `docs/reports/feed-batch1-server-contracts.md`, exact R8 release/rollout receipts published at `3ff1abcfd606ea00a68d06f1a5bf60c52cfdc6cc`, and C `MainCommentsSheet.jsx`/`commentModel.js`. No runtime edits, migration, environment change or deployment accompanies this document.

## Coordinator defaults for subsequent hardening

- Cursor pagination with stable timestamp-plus-ID ordering; default 30 root comments per page, replies separately in batches of 20 with continuation.
- Preserve the visible reading anchor and deduplicate IDs across pages.
- For uncertainty, check committed status first. Reuse the same operation ID and exact original payload for bounded recovery/retry; retain draft/pending state and offer explicit retry afterwards.
- Access loss, expiry or uncertainty never authorizes a new-ID resend, generic fallback or unkeyed fallback.
- One logical Verse notification event per committed action, with retry deduplication and self-notification suppression. Overview references that event and its originating Verse.

These are follow-up defaults, **not changes to R8's published limits or response shapes**. Server owns native event/continuation contracts; Android owns assigned shared consumers; iMac reviews platform behavior through the coordinator. No competing shared-file work or additional installation blocker is introduced by this record.
