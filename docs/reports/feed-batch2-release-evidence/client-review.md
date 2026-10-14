# Run17 — Feed Batch2 C01 successor review

**PASS — exact complete client C `b0db2dc52b442981a767d97688109616a813fa5e`. IR-FB2-C01 is fixed on this source.** The original two desired outcomes and extended Cancel/recovery/lifecycle cases pass independently in desktop WebKit. Carry accepted unaffected Run15 evidence. This is matching client review for server assembly, not a phone installation or production rollout receipt.

## Exact sources and dispositions

| Item | Identity / disposition |
| --- | --- |
| Complete C | `b0db2dc52b442981a767d97688109616a813fa5e` — PASS |
| Frontend tree | `32c858bf4f11fb4092e96a252f2874f365a018aa` |
| Root tree | `ada8270d03f50a27561cfa519d0f78c5bf484148` |
| Android handoff publication | `a75d7c1377bc0533ca821f41c91f9f095f88f958`, branch `android/feed-repair-batch2` |
| Required corrected backend S3 | `d075861bf4a0d3281db2665fad7e68f73e6e1e84` — separate scoped PASS carried |
| Backend tree | `9c70636bf7c0d085f64228a4f7fd88644d1546a1` |
| Matching independent backend review | `82cd6e07a3cfe49e119de239a13a9dd19546cc76` (Run16) |
| Prior client review | `273eb62d3e6c6b76edad668d0063c35de0b7ec41` (Run15) |

Materialized and verified all13,493 tracked files, original commit bytes and root/frontend trees; tracked source remains clean. C contains the old deployed backend tree `c465ff15d117db7ffdea2b479044f6c2019c3a27`; it is not a combined delivery source. Relative to C1ac20913,24 paths change, but only MainCommentsSheet.jsx, commentDelivery.js and commentDelivery.test.mjs change client code/tests. Shared journal/hook, modal/focus/gesture infrastructure, NativePlatformBridge, fonts/persona/media, Overview, native projects and DM source remain unchanged. No iMac product edit.

## Correction reviewed

MainCommentsSheet now distinguishes active and locally stopped recovery batches. Cancel retains the same ID and original snapshot, forbids another POST, and permits at most two delayed status reads per batch/visit. Closing, unmount, session change and a changed pending ID retire stale UI work. No unkeyed fallback or new-ID automatic submission appears.

Unknown access-refused, expired or mismatched receipts keep the slot reserved. Only the existing exact resource/text/parent acknowledgment matcher resolves a committed receipt; the resulting canonical ID replaces the muted row and releases the slot. The existing failed-state/never-attempted policy proves noncommit and allows local release without status calls. Current capabilities still gate later Send. Cancel is not described as server recall.

The related composer fix treats text and parent as a pair. Acknowledgment of an older reply preserves newer text and its parent together. A distinct subsequent submission requires an explicit user action, uses its own paired operation ID, and cannot rewrite or resend the stopped operation.

## Independent focused execution

| Evidence | Result |
| --- | --- |
| Selected comment policy/journal/matcher/IME/thread Node checks |20/20 PASS |
| Original iMac uncertain-commit and definite-refusal desired outcomes |2/2 WebKit PASS |
| Extended roots/replies, access loss, expiry, wrong work/parent/text; later valid resolution and next legitimate submission |9/9 WebKit PASS |
| Delayed stopped response after close/resource change or session reset |2/2 WebKit PASS |
| Affected Reader reply retry/IME/newer draft-parent plus generic definite refusal |2/2 WebKit PASS |
| Automatic and explicit reconciled native recovery |2/2 WebKit PASS |
| Actual service-produced S2 recovery payload through current C acknowledgment matcher, automatic/explicit |2/2 WebKit PASS |

The extended scenarios prove original POST count stays one; uncertain evidence is identical while unresolved; definite refusal performs zero status reads; later valid receipt leaves one canonical row, no journal, retained newer draft/reply, enabled Send and a correctly keyed next explicit submission. Reload neither resurrects evidence nor resends. Lifecycle cases block late UI leakage and preserve the other resource/session. Historical regression output's final `journalRetained:false` describes successful resolution, not premature evidence deletion.

These are isolated real client executions with mocked HTTP/storage/identity fixtures; no live social traffic. The acknowledgment fixture was serialized by the actual S2 service in Run14; S3 changes only moderation ordering and retains that response contract. This run tests C against that retained payload, not a live S3 service. Typed persona refresh transport is mocked.

One supplied extended-probe attempt stopped because its text locator simultaneously matched the new comment paragraph and the still-clearing composer. Only that wait was narrowed to `.main-comments-threads`; all send, payload, row-count, journal, draft and reload assertions remain intact. The retained failed attempt also logged a blocked loopback presence-heartbeat request during failure teardown. The corrected nine-case run passes with no page errors. Its JSON and screenshot are retained. The original two-case probe needed waits adapted to the corrected immediate-release behavior; desired assertions are unchanged. A copied acknowledgment probe's descriptive client SHA was corrected to Cb0db after execution; runtime checkout and assertions were already exact Cb0db. No product source or successful test was changed to obtain PASS.

Run15's broader46 checks, Search/Friends/focus/detents/keyboard/layout/presentation/font/tap/nested overlay proof, two selected DM UI passes and full build carry. No shared journal/hook/DM change justifies repeating those UI tests. Android's successor changed-file lint and production build/prebuild/private-plane results are author evidence carried, not newly independent executions. This run's tracked-source and whitespace checks pass.

## Limits and delivery handoff

Desktop WebKit is not physical iPhone keyboard, touch, interactive edge-Back, VoiceOver or enlarged-text proof. Current viewer-authorized protected media bytes remain unproven. Prior nonfatal ResizeObserver and historical session-probe limits retain their recorded dispositions. No source review substitutes for fresh device preservation/preflight. Deferred Verse-native notification delivery, Overview aggregation and pagination remain; Verse activity never gains generic Main inbox routing. Website W/Aesthetic and its existing media/profile integration gap remain separate.

Server is next: consume this C PASS and Run16 S3 PASS, assemble the coherent candidate, independently verify both legal source-binding contributions, and retain deployed protections/settings/W/Aesthetic. The latest directly read server publication remains `c2ffff8bd8221ce95fdc37ff3132f82939c28c4d`. Its authorization names rejected S2 and explicitly leaves S3 unauthorized; its historical prepared tree is not a cleared R. Under the current owner direction, server owns one concrete exact-S3 API-only authorization request, subsequent bounded rollout/verification, and the exact combined R/platform handoff. Do not redeploy SQL/RPC or infer authority from a different SHA. iMac does not duplicate that request.

Missing delivery inputs are the reviewed combined R and successful authorized exact-S3 rollout receipt. Once published, both platforms build that same R, freshly inspect legitimate data/session/signing/pending operations, install in place at a current safe stopping point, and publish independent brief affected-device receipts. Server then reconciles both. Existing installation authority persists; a historical pause or zero-pending snapshot is not a fresh safe boundary.

Both installed phones remain exact R9 `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e`. Last published API is S `ad5159af8b7157ff8a38319a364ca6b833403191`; website W is `deddcfb937bbd2327cf7d319259a76a187b6f057`. No phone access/replacement, production/API mutation, migration, account switching or owner checklist occurred. Protected Photo312, Video323/event1928 and closed recovery proof remain untouched. Browser contexts and loopback server stopped; fixtures/logs and prior untracked artifacts preserved. No owner retry yet.

This report and evidence are copied to roraDev/rora-main refinement. The adjacent coordinator handoff is the direct repository input for server; no routine owner relay is required.
