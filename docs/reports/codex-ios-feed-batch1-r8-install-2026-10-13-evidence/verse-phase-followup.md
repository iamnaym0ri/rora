# Verse activity ownership and deferred hardening

Owner/coordinator clarification received during R8 delivery. This supersedes the earlier suggestion that native Verse comments should achieve generic Main inbox event parity. It is a product ownership clarification, not a source change or a notification delivery result.

- Comments on Verse-owned posts/works remain activity of their originating Verse, including when submitted through Main's Joined Verse feed or its comments sheet. Absence of a generic Rora Main inbox event is expected.
- Native Verse notifications are the intended destination. Overview should aggregate joined-Verse notification events with clear originating-Verse attribution. Where a Verse lacks the native system, record the missing integration for the Verse phase; do not substitute Main inbox routing.
- Actual native notification delivery and Overview aggregation remain unverified. Authorization, current visibility and notification preferences must be preserved independently at both the native and aggregate surfaces.

Existing R8 limitations remain: native reply reads are capped at100 without continuation and generic comment reads lack a cursor/stable tie-break. Positive live Showcase comment API coverage is missing; this phone run observed Showcase Feed cards but did not exercise Showcase comment operations. No live comment write/recovery or notification delivery was exercised by the server rollout receipt or this installation. R8's already-published request/response/recovery contracts are unchanged by this installation.

Coordinator-recommended defaults for the subsequent Verse work:

1. Cursor pagination ordered by stable timestamp plus ID. Default30 root comments per page; load replies separately in batches of20 with continuation.
2. Preserve the visible reading anchor and reconcile duplicate IDs across pages.
3. For uncertain comment recovery/retry, retain the same operation ID and exact original payload. Check committed status first, use bounded recovery, preserve draft/pending state, then offer explicit retry. Access loss, expiry or uncertainty never permits a new-ID resend or generic/unkeyed fallback.
4. Emit one logical Verse notification event per committed action, deduplicate retries and suppress self-notifications. Overview references that same event and originating Verse while enforcing current access, visibility and preferences.

These are follow-up defaults, not changes introduced into R8 and not completed verification. Native notification/aggregation implementation belongs to the upcoming Verse phase. Website design and deployment remain separately preserved.
