# Feed Batch 3 — native persona media resolution

Status: source-fixed, independent review/deployment/device rendering pending. This publication is a dependency input, not a complete Batch3 server release or phone build handoff. Android owns the requirement ledger at `docs/reports/feed-batch3/ledger.md` in publication `24c22cb161bca641d3825d1fb6ee53a4a9a5fee9`.

## Exact accepted base

Both independent R11 delivery receipts have been reconciled in server publication `38fbe7711e4997905ace917f77b5fd1c17a9062e`; see `../service-error-r11-delivery.md`. Batch3 starts from R11 `718d27d625d889d4d29ff77396d7c0a43f892605`, frontend `38442242462792024c7bb8e670c8ff9c7df1c4f0`, deployed S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`, backend `9c70636bf7c0d085f64228a4f7fd88644d1546a1`. No phone operation or rollout was performed for this investigation. Existing website/Aesthetic remains separate and unchanged.

## Provenance and actual bytes

The two exact source-URL SHA256 values in Android's carried `avatar-trace.json` were matched against native persona data under a bounded read-only transaction on 2026-10-14. No account-profile fallback was used, no session was created, and no historical row was rewritten.

| Native Aesthetic persona | Owner account | Existing registered owned object | Current storage and byte result |
| --- | --- | --- | --- |
| 1, Verse1 / aesthetics | 28 | `74189980-71a6-4375-8137-4714d0379132` | JPEG60474bytes,736×736; gateway GET200 and full decode passed |
| 12, Verse1 / aesthetics | 30 | `1ce434a2-ed4a-4e29-8331-52a88b184cf9` | JPEG25315bytes,514×483; gateway GET200 and full decode passed |

Both objects already have `historical-server-path-and-authored-row:2026-09-07` registration, matching active `verse_sub_accounts` references and current `storage.objects` rows. The permitted parser resolves their original trusted Supabase public-object references to the current bucket/object identities. Existing authorization allows anonymous, account28 and account30 access for these two current objects; actual public gateway requests returned image bytes, not service-role-only metadata. The unchanged gateway applied its own authority and cache policy. The exact per-object hashes, response headers, provenance and native comment/work coordinates are in `evidence/avatar-*.json`. Source URLs and signed references are omitted from reports.

This is separate from the later VPS/payment outage. The originals are available; no owner asset replacement is necessary. Successful native rendering remains a platform observation, not claimed from these server reads.

## Existing versus corrected contract

Existing S3 author projection correctly selects native persona records and suppresses missing, purged, deactivated, blocked, foreign or ineligible personas without borrowing Main identity. Generic read/create/recovered acknowledgement shares `projectVerseComments`; Reader/Showcase use their native persona projections. All use `toRosterMediaDescriptor` for avatar presentation. Resource Core descriptors already produce the authorized `/verses/:verseId/resources/:resourceId/renditions/avatar.sq` path.

The defect is the historical-string branch of `profileMedia.js`: it returned the raw legacy URL although `mediaReference.js` already recognizes the historical Rora storage origin and `projectMediaUrl` already serves the current canonical media reference. The correction calls that existing projection after URL policy validation. It keeps original `mediaRef` identity stable, carries permitted version query state, leaves external origins and existing relative media paths unchanged, and keeps withheld/absent/resource-descriptor behavior intact. There is no hostname substitution, storage copy, credential exposure, new media endpoint or broadened authorization.

Client consumption stays compatible: generic `pfp` and `author.avatar.src`, native `author.avatar.src`, descriptor identity/rendition and optional focal point retain their existing shapes. Android must use the existing protected-image renderer and distinguish a present reference that fails to load from a deliberately absent/withheld avatar. Never replace it with Main-profile media. No client host rewrite is needed.

## Focused evidence and next action

The new desired-invariant regression failed2/8 on the unchanged projection, then passed8/8 with the fix. Existing Channel Hub profile projection52 and pure media gateway57 checks also passed. The48-check combined persona run is preliminary working-tree evidence: it includes concurrently prepared native moderation-projection tests that are not part of this first avatar-only publication; the final server publication must pin that source before carrying the run as exact-source evidence. Existing visibility, membership and block tests carry. No broad suite, live comment/message/share, SQL mutation or environment change occurred.

Android/iMac: for a bounded read-only image check with the existing authorized viewer, the stable owned-object paths are `/media/owned/74189980-71a6-4375-8137-4714d0379132` and `/media/owned/1ce434a2-ed4a-4e29-8331-52a88b184cf9` on the configured API. Do not insert these IDs into product code. Record actual image load/natural dimensions using the corrected projection after the reviewed dependency rollout. Do not install this partial dependency publication.

This source changes API presentation and needs a new exact-source reviewed rollout authorization. It needs no media migration, row rewrite or media configuration change. The separate share search/ranking and commit-authority work may add a narrowly scoped database prerequisite; its final proposal and review will be published before any authorization request. Existing S3 remains deployed.
