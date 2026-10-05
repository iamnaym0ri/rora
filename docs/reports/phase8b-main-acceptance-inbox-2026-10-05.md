# Authenticated inbox conversation follow-up — 5 October 2026

Status: implementation and isolated current-schema proof complete. The parent
follow-up report records applied production SQL and deployed session checks at
S-next `6b88d0c3a341061a2e078bde50852f3663331330`. Both phones' shared UI acceptance
remains a separate checkpoint.
The exact additive contract is `docs/mobile/main-inbox-v2-contract-2026-10-05.md`.

The DM notification producer deliberately stores body-free generic carrier events
with actor IDs but no display names or pictures. The legacy authenticated inbox
returned those snapshots as individual rows. The new `/rora/main/inbox/v2` resolves
current authorized identities at the authenticated boundary and groups the full
authorized carrier set by recipient/conversation before filtering or pagination.
Existing producer, push payload, r5, preferences and event records are preserved.

Direct groups use the peer's current username and protected avatar reference.
Group conversations use the conversation title and an authorized sender summary;
they do not attribute all messages to the latest sender. Profile media uses the
existing owned-media and age authority. Private/unavailable avatars become null;
blocked conversations and closed seats are omitted. Unavailable historical actors
lose stale identity/copy, while actual Rora platform/moderation notices retain
their system attribution. DM bodies and peers' read marks are never added.

Stable `dm:<threadId>` and `event:<eventId>` identities, microsecond ordering,
recipient/filter-bound cursors and exact observed event sets prevent cross-page
duplicates and late-commit contamination. A database sequence is not commit order:
a lower event ID committed after the list must not be dismissed by that old list.
Signed, delta-encoded compressed snapshots cover the full observed set. With
3,107 events the cursor is 334 bytes and the action token is 264 bytes. Tokens
are authenticated before bounded decompression and expire after 15 minutes.
Current authorization and canonical unread counts are rechecked on every page.

The new service-role-only SQL functions compute exact unread counts and provide
the aggregate snapshot and bounded mutation. No table, existing table grant/RLS,
row backfill, old read writer or push payload changes. Canonical unread eligibility
stays incoming messages after the requester's read position in open seats; it can
include unavailable messages. Only visible authorized senders receive attribution.
Both the Messages rail and badge now use that exact aggregate instead of their
former capped scans, avoiding disagreement with v2 for large unread bursts.

Inbox acknowledgment writes only observed carrier acknowledgment. Loading the
inbox never acknowledges or marks conversations read. Explicit v2 read/read-all
uses the signed observed message watermark and monotonically advances only the
requester's canonical seat; later messages remain unread. A conservative cutoff
preserves unseen equal-time successors; a fresh complete snapshot clears the tie.
Mark all read covers unloaded rows and retains actionable requests. Dismiss acts
only on observed events and never reads messages. Later activity reuses the same
conversation ID. Legacy event-only read endpoints remain unchanged.

## Verification

`inboxConversations.pgproof.mjs`: 12/12 scenarios passed using real Main Express
routes, PostgREST v14.12, a configuration-only current-schema PostgreSQL clone,
real producers, current identity resolution and media authority. Only requireAuth
is doubled with synthetic cookie principals. Provider egress is refused. The
private-avatar fixture initially used a projected URL as stored data; it was
corrected to the canonical stored URL used by the actual writer, then passed.

Covered: forward twice/rollback/reapply and anonymous/authenticated role denial;
producer retry dedupe; 3,108 delivery events grouped before pagination; exact
rail/badge/count agreement; two conversations; two senders in a group; unavailable
and blocked identities; all six sections and 1/2/9+ text; read elsewhere/new
activity; acknowledgment versus read; read-all beyond a page; retry-safe dismiss;
equal-time read races; forged/expired/account-mismatched tokens; membership loss;
empty read-all; two-connection late lower-ID commit; historical identity fallback
and system notices; actual protected avatar authorization and private fallback.

A final focused deleted-actor test additionally covers a historical name that
survived only in message copy after every actor snapshot field was nulled.
Syntax and whitespace checks passed. The migration leaves
`mark_main_thread_read(bigint,bigint)` unchanged. The parent integration lead
performs the separate deployment rehearsal, live catalog/runtime verification,
legal implementation-fingerprint update and scoped rollout.

Evidence is in the adjacent `phase8b-main-acceptance-inbox-2026-10-05-evidence/`.
SQL: `TRACK_B_2026-10-05_inbox_conversations.sql`, paired rollback in the same
directory. Revert v2 API/count callers before dropping the additive routines.
No phone grouping, gesture, VoiceOver/TalkBack or sensory acceptance is claimed.
