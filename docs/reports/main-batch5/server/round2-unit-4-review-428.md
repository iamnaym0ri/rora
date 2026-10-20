# MAIN-B5 round 2, server unit 4: iMac review #428 of `00f5ff39` (R1 follow-up, R6, R7, D8 rollback hash)

**Branch:** `server/main-batch5`, on top of `1bc2cd7f` (server-source `00f5ff39` plus the docs-only iOS review). It is a delta on R `28f1646a`. **Production:** read only, unchanged; one read-only catalog read of the `inbox_events` columns. **Review:** [the iMac's report at `b55aeafd`](https://github.com/iamnaym0ri/rora/blob/b55aeafd9424991d69031aa2c8dbe27f07fa06dd/docs/reports/main-batch5/ios/review-server-00f5ff39/report.md) (sha256 `f5bfbfe2…3394ae`). Contracts: [contracts.md](../contracts.md), "iMac review #428 of `00f5ff39`: corrections".

## 1. Results

| Finding | Result | Evidence |
|---|---|---|
| **R1 follow-up** (P1, B5-2.09.2/U10): stored rows still carried `idempotency_key` (`verse_reply_30_305_1001`), naming the hidden owner on v1 and v2 | **Fixed.** One response projection (`presentableInboxEvent`, `roraArch/contracts/inboxV2.js`) removes the server-only key from every event in both responses (v1 `getInbox`, v2 `presentRows`), for new and legacy rows and for every event type. The stored key is unchanged, so a retried emission still dedupes. No client reads the key (the shared client, iOS and Android sources were searched). | `mainBatch5R2InboxStoredRows` (9: the iMac's four stored-row cases, the retry dedupe, a non-Verse event); the iMac's probe unchanged |
| **R6** (P1, B5-2.11.3/U10): the Showcase cover and the shared-post packet were served to a closed seat | **Fixed.** New `findMessageForOpenParticipant` (`messagingModel.js`) adds `closed_at IS NULL`, matching D9's seat rule, in database and file mode. `sharedMessagePosition` (packet and cover) reads only through it, on every request. `findMessageForParticipant` is unchanged for its other callers (forward, reply). Release, moderation, sender block, post tier, resource authority and cross-Verse checks are unchanged. | `mainBatch5R2SharedPostSeat` (11: the iMac's nine; read then close then refuse for packet, GET and HEAD; reopen restores; the old lookup's contract) and `mainBatch5ShareAccess` (read, close, refuse) |
| **R7** (P2): v1 filtered after slicing (`limit=1` gave `events:[]`, `hasMore:true`, `nextCursor:null`) | **Fixed.** v1 runs the Verse-post projection during the scan, with the post-reference filter, so pages fill from events the reader may see. The scan is bounded at 5 pages of 100 rows. When it stops short, `hasMore:true` comes with the last scanned cursor, so `hasMore` never comes without a cursor and the cursor always advances. | same suite: the iMac's case, plus a 620-event withheld run that reaches the next permitted event in 2 requests |
| **Audit**: release draft D8 row listed rollback `f05a8922…` | **Fixed.** The row now lists `67c22fce…990ec`. The D9 and D10 rows were split from the table by blank lines and now render as rows. Unit 1's report notes the superseded hash. | [release-steps-draft-round2.md](release-steps-draft-round2.md) |

## 2. Design notes

- **Why strip for every event, not only Verse events.** `idempotency_key` is dedupe metadata. It embeds actor and target ids for many event types (`mention_<mentioner>_…`, `verse_reply_<commenter>_…`), and its value to a client is nil. A single projection on both response paths is the smallest rule that cannot miss a future emitter.
- **Why a bounded scan.** Before this, v1 scanned until the page filled, without a bound. With the projection inside the loop, a long run of withheld events could have meant many reads. Five pages keeps one request bounded, and the cursor makes the stop harmless. v2 filters the whole snapshot before paging, so it never had R7.
- **Closed seats.** Closing a conversation hides it from the reader's rail; a new message reopens the seat (`reopenAllSeats`). The share's grant follows the seat, exactly as D9's media grant does, so the shared post and its cover return when the conversation does.

## 3. Database

No SQL changed. Hashes: D8 `3f0a503c…69f03ff` and rollback `67c22fce…990ec`; D9 `903772d8…e15ad4` and rollback `e1e809be…a30`; D10 `b60a1606…85ba` and rollback `70268f60…412c`. No production SQL.

## 4. Verification

- [The iMac's #428 probes, unchanged: 21/21](evidence/imac-probes-428-against-unit4.txt). At `00f5ff39`: 15 passed, 6 failed. Breakdown: inbox 6/6, cover 9/9, multipart 6/6. Also the iMac's D10 late-drift proof: 11/11 (only its disposable-Postgres import pointed at this server's Docker helper).
- [The iMac's earlier probes, unchanged: #417 and #423, 27/27; #423 pending-DM D9: 10/10](evidence/imac-prior-probes-against-unit4.txt).
- [Targeted suites: 22 files, 373 tests pass](evidence/vitest-r2-unit4.txt). This covers every round-2 suite, the share and inbox suites, plus `messageCursor` and `pushNotificationsV2` under `node --test` (45/45).
- [Whole backend suite against R: 0 newly failing](evidence/vitest-full-vs-base-r2-unit4.txt). Base and head share 6 inherited failures; 2,246 pass at head.
- Legal bindings: none of the changed files is bound. `checkLegalRelease` reports only the four inherited readiness issues, and `activationAllowed` stays false.
- Read only: `inbox_events` columns, read in a read-only transaction. `idempotency_key` is the only dedupe column; `group_key` and `action_payload` are client-used and kept.

## 5. Coexistence

- **Verse-lane files touched:** none this unit.
- **Contact:** none new. The Verse owner settings still need the members-only toggle (unit 1 contact).

## 6. Server round-2 scope

All round-2 server items are implemented in source and the iMac's findings through #428 are addressed. Next: the iMac's bounded re-review of this source, then `server-complete`, then assembly when the client is ready.
