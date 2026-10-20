# MAIN-B5 round 2: bounded re-review of server 58fd97c7

**Verdict: REVIEW PASS on exact `58fd97c7be5b6af75acf63910e1b32a12f265667`.** The remaining R1 follow-up, R6 and R7 from #428 are closed, as is the D8 rollback-hash mismatch. No blocking finding remains in this bounded delta. This is a server-source review, not an assembly, deployment, installation or owner-acceptance receipt.

Reviewed `00f5ff391918e0412ad38d4e0c0e3170ee8f5dcd..58fd97c7be5b6af75acf63910e1b32a12f265667` for source message #432, execution `imac-mvfpwygq-69ycb`. The remote source was fetched and extracted into an ignored archive. Work remained on `ios/main-batch5`, initially `b55aeafd9424991d69031aa2c8dbe27f07fa06dd`; no implementation file was edited. All 2,078 archived backend/shared blobs match the reviewed commit. The supplied server report hash matches `b4a88fe82d52eb45646d43cb6600edbe1bb1744a4edf264c19bfc6d6bde496ef`. [Source audit](evidence/source-audit.json).

## Closed findings

### R1 follow-up: internal deduplication keys stay in storage

`backend-logic/roraArch/contracts/inboxV2.js:81` introduces `presentableInboxEvent`, stripping both `idempotency_key` and `idempotencyKey`. v1 applies it after access projection (`inboxService.js:1385`); v2 applies it before every event presentation branch (`inboxConversationService.js:52`). It therefore covers anonymous, normal, unavailable-identity and system events, independently of event type.

The four unchanged #428 regression cases pass: new and legacy stored rows through both versions. These still run the real comment route, emitter, durable inbox writer and read presenters over isolated rows. Direct actor masking remains correct, and the stored key remains unchanged. The adopted retry test calls the real durable writer with the same key and gets one event, preserving deduplication.

An additional independent fixture places **all 26 vocabulary types**, each with **both key spellings**, into the actual v1/v2 read paths. All kinds are returned without either key or its sentinel value, and serialized stored rows remain unchanged. [Probe](inbox-edge-probes.test.mjs), [output](evidence/inbox-edges.txt). The source's model writes no additional internal dedupe column: `group_key` is a presentation grouping key derived from the content target, not the actor-bearing retry key; its existing client contract is preserved. The server separately reports a live column-catalog read; this review makes no fresh live-schema claim.

### R6: shared-post reads require an open seat on every request

`backend-logic/roraArch/models/messagingModel.js:905` adds `findMessageForOpenParticipant`; the database path adds `closed_at IS NULL` at line 858, and file mode requires an unset `closedAt`. `contentDeliveryService.js:359` uses that dedicated lookup for the common shared-message authority helper. Both packet and cover requests go through it afresh.

The unchanged #428 cover probe now returns **404 with no stream** for a closed seat. The adopted transition test proves packet and cover 200 → close seat → packet, GET cover and HEAD cover 404, no stream → reopen seat → 200. Existing controls still deny a missing seat, blocked sender, held or pending-review message, moderated resource, foreign-Verse resource and removed resource. The actual messaging model, moderation/contact filters, post policy and resource resolver run over isolated fixtures; byte transport is recorded, not sent to storage.

The old `findMessageForParticipant` public signature and behavior are preserved. Its closed-seat regression test still finds the message. Static caller inspection confirms forward/reply, reliability recovery and other original callers retain that lookup; only shared-post packet/cover use the new open-seat lookup. File-mode predicate correctness was inspected in code; no runtime-store file was changed for this review. The original release, block, moderation, post-tier and resource-authority checks are unchanged.

### R7: access filtering happens during the bounded v1 scan

`backend-logic/roraArch/services/inboxService.js:1372` filters post references and current Verse access before filling a page, capped at five 100-row pages. When it stops with no overflow but more raw rows remain, it returns the last scanned cursor. When permitted rows overflow, it returns the last displayed row's cursor; exhausted scans return no cursor.

The unchanged counts-only-first-page reproduction passes, and the supplied 620-withheld-event case reaches the permitted event in two requests. Independent tests also cover:

| Fixture | Result |
| --- | --- |
| Empty inbox | One request, terminal empty page. |
| 620 withheld events, no permitted row | Two requests, no leaked body, maximum five event reads per request. |
| 245 permitted events, page limit 7 | All 245 returned once over 35 pages. |
| Three permitted rows, a long withheld gap, then 50 permitted rows | All 53 returned once over ten requests, maximum five reads per request. |
| Permitted rows around scan/page boundaries | All seven returned once; each continuation moves backwards in time. |

Every fixture checks `hasMore` implies a nonempty cursor, every subsequent cursor advances, no permitted ID is skipped or duplicated, and no withheld body or retry key appears. [Evidence](evidence/inbox-edges.txt). The tests retain the existing v1 timestamp-cursor contract with distinct fixture timestamps; this change does not redesign legacy timestamp-tie handling. v2's microsecond ordering, signed cursor/filter/account boundaries and action snapshots pass the adjacent existing suite.

### Release-document mismatch

The D8 rollback row in `docs/reports/main-batch5/server/release-steps-draft-round2.md:14` now matches the actual file's SHA-256: `67c22fcec5d03cdd20cad4d880005b795daf12cdc4bf81ccc6a77f37ad7990ec`. The table is contiguous again, and the old unit-1 report marks its earlier hash superseded. No SQL changed.

## Verification and carried evidence

- [Targeted run](evidence/targeted-tests.txt): **65/65 across six Vitest suites**. Includes our original inbox six and cover nine unchanged, their adopted/extended source suites, share-access and notification-privacy controls.
- [Additional inbox run](evidence/inbox-edges.txt): **33/33 across three suites**: six independent edge fixtures, existing inbox presentation/action/cursor controls and friend-request availability controls.
- [Push/inbox protocol run](evidence/push-inbox-v2.txt): **38/38 Node tests**, including privacy payloads, protocol compatibility, authenticated display contracts and failure boundaries.

Thus 98 Vitest test executions pass; fifteen original-probe cases are deliberately duplicated in the source's adopted suites, so this is not a claim of 98 distinct scenarios. The 38 Node checks pass separately. Tests use synthetic identities, in-memory database boundaries and dummy loopback Supabase settings; no real social action, account mutation or push delivery occurs.

The exact delta leaves **all SQL, `verseArch`, `shareArch`, shared/legal, frontend/native and admin-portal trees unchanged**. Prior R2–R5 closures, D9's 10-check proof, D10's 11-check late-drift/rollback proof, multipart moderation-boundary checks, member-rail checks and activity/preview evidence carry from [the prior review](../review-server-00f5ff39/report.md). They were not needlessly rerun here. The source audit records all six unchanged migration/rollback hashes. `activationAllowed` remains false. Code diff whitespace checks pass; one trailing space in the server's raw Vitest log is nonfunctional evidence formatting.

This turn does not re-run the whole backend or a production/private-recovery PostgreSQL proof. Server-wide results remain server evidence. D8/D9/D10 still require the owner's direct release session and fresh catalog/runtime-identity verification; rollback order remains D10 → D9 → D8, Railway rollback `8877da0d`. A source review does not authorize those actions.

## Reproduction and remaining delivery work

Copy [inbox-edge-probes.test.mjs](inbox-edge-probes.test.mjs) into the exact source's `backend-logic/tests` directory (the log calls it `reviewInboxEdges.test.mjs`), and run from that backend:

```sh
SUPABASE_URL=http://127.0.0.1:1 SUPABASE_SERVICE_ROLE_KEY=isolated-review-only node node_modules/vitest/vitest.mjs run tests/inbox-edge-probes.test.mjs tests/mainBatch5R2InboxStoredRows.test.mjs tests/mainBatch5R2SharedPostSeat.test.mjs tests/mainBatch5ShareAccess.test.mjs tests/mainBatch5R2NotificationPrivacy.test.mjs tests/inboxFriendRequestAvailability.test.mjs tests/feedBatch1Inbox.test.mjs --reporter=verbose
SUPABASE_URL=http://127.0.0.1:1 SUPABASE_SERVICE_ROLE_KEY=isolated-review-only node --test tests/pushNotificationsV2.test.mjs
```

Our unchanged #428 probes remain in the preceding review folder. No phone was used, and no build, install, production SQL, environment change or deployment occurred. Only iMac review documents/probes and the index are committed.

The server may declare `server-complete` on this exact source, then assemble once the client/native gates permit it. Client completion/review, physical retests, release approval/deploy verification and same-R phone delivery remain separate. Native source `6a5282e0` now has server review #427; its requested TikTok declined-prompt/fallback physical check remains pending. Android #430 is progress, not a complete candidate.

Copy-before-open is unchanged here: iOS evidence #415 and review #427 place it in shared JS `performExternalShare` before native app opening for Instagram/TikTok/Discord; no real send occurred. Android #430 reports shared-JS copy-before-open on both phones, including X, with targeted Android intent/fallback retained. That client update was not independently reviewed in this backend turn. X fallback guidance and the remaining Verse owner-settings client toggle are carried, not silently resolved.

VERSE-LANE FILES TOUCHED: none (iMac review documents/probes only; the reviewed server delta also changes no Verse-lane files).

VERSE-LANE CONTACT: none new. Earlier member-rail and Library server contacts remain declared; the Showcase resolver is reused without change. The Verse owner-settings members-only toggle remains client work. No Verse-lane branch/worktree was used or inspected.
