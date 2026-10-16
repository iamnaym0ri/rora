# B4-S15 — catalog, ordering, Overview media and reporting

Consumable **partial server-source**, continuing exact fetched input `a9202026424f585874a97ea07d51698753977237` (#183). All five input artifact hashes match. Implementation commit: `058486aa83fa76514a607b1cc311f31e8ed95f47`. The published documentation child has the same runtime trees. This is neither server-complete nor a deploy/install/owner-acceptance receipt.

The requested critical-path unit covers sections 10, 11, 13, 15 and Caser media in section 9. [Contracts C-10.1/C-11.1/C-13.1/C-9.1/C-15.1](../contracts.md) specify exact routes, fields, errors and adoption requirements. Section 8 remains at #178/C-8.2b, with the internal #183 proof preserved and no native receipt-store work performed this turn.

## Implemented in source

- **Ordering:** one full-collection comparator for Joined, Owned and their Main projections: default (Joined only), favourites by ascending known server time, then alphabetical. Missing legacy times remain null and sort in a trailing alphabetical group. Case-insensitive English collation and numeric IDs resolve ties. Duplicate rows and shared-template identity collisions are covered. Owned enrichment reads batches of 200 instead of a potentially truncated single request. No pin/activity/recommendation rank overrides these lists.
- **Favourite timestamp proposal:** same locked DB favourite operation, same existing membership/owner checks and grants, with a server-owned timestamp map. No timestamp is invented on a legacy true→true retry. Unfavourite removes it; refavourite gets a new time. Existing preference arrays/order remain compatible. The proposal has been applied only on disposable PostgreSQL; production retains its old function.
- **Catalog:** public and invite-only entries, exact recipe and section filters, full-catalog search, alphabetical pagination with `total`/`nextOffset`, no 5,000-row source cap and no joined exclusion. Narrow compiled-field projection avoids loading full route trees. Positive legacy ID/slug mapping distinguishes first-generation Verses from unknown metadata. Invite-only metrics are withheld; truncated public metrics are null rather than an invented total. Existing content permissions remain intact.
- **Draft/containment preservation:** catalog exclusion runs before filtering/pagination. Since including invite-only removes the old public-only barrier, a complete persisted draft-coordinate read now runs even when draft creation is disabled. Failures close the catalog. Existing other draft consumers keep their current behavior.
- **Overview:** canonical builder-surface authority and projected `heroUi` reach the membership media reader. New `identity.carouselBackground` is configured banner → own hero → black. Existing fields remain; no template or account banner is borrowed. Final response media projection remains in place.
- **Caser:** Showcase's legacy image descriptor now uses the established media projection. It preserves object identity and existing authorization; protected legacy work media remains unavailable. No stored URL or work was changed.
- **Reporting:** resolve positive bigint post IDs against persisted posts; derive origin, refuse own/missing/invalid targets, and discard another person's supplied reporter persona. A report successfully inserted into `content_reports` remains acknowledged when subsequent automation fails, with `reviewAutomationPending:true` and an error log. The moderation queue reads that same durable table. Confirmed concurrent duplicate violations map to 409; cross-process prevention depends on the proposed unique index.

## Read-only inventory and discrepancy findings

[Inventory](evidence/catalog-overview-report-inventory.json) is a repeatable-read admin metadata capture, not an authenticated phone response. The initial probe assumed `moderation_reports`; the source identified the correct table, `content_reports`, and the corrected read completed. No writes occurred. [Candidate runtime read and media receipt](evidence/catalog-runtime-and-caser-media.json) uses the backend's service credentials for catalog SELECTs; it does not deploy the candidate.

| Inventory | Result and implication |
| --- | --- |
| Verse rows | 84 persisted; 63 active; 20 discarded and one archived remain out of discovery. |
| Active eligible catalog | 14 public + 43 invite-only = 57. Candidate runtime read returns all 57, `nextOffset:null`, including the mandatory draft exclusion read. |
| Recipe/generation grouping | 18 Channel Hub, 12 Reader, 8 Showcase, 4 Open Hours, 1 each Collector/Discover/Hearth, 12 first-generation. No membership-based omissions. |
| First-generation mapping | 13 verified legacy IDs/slugs with predefined or old self-Verse manifest metadata and no recipe instance; unlisted 139 is mapped but excluded by visibility. Unknown rows do not become legacy merely because a field is missing. |
| Policy conflict | Six active unlisted IDs: 139, 153, 219, 228, 231, 234. Existing source explicitly promises link-only discovery. Both reported Quiet Machines Readers (219 and 228) are among them. They stay excluded pending the owner's explicit policy choice. “Every existing Verse” therefore remains **partial**. |
| Overview configured GIF | Verse145/Spiders is the only active row with configured browse animation in this capture. Its unchanged external asset returned HTTP 200, GIF, 1,493,162 bytes, 500×210, 58 frames; first frame decoded. SHA256 `6543a064cfdc5717030165c682c20357328d4f6cc1bc5645a9bd3c781021fe14`. No installed rendering claim. |
| Caser 195/work1943 | Public work tier; legacy PNG, no coverResourceId. Projection changes location but not bucket/object identity. Object `a784a959-ed74-4883-b82c-4573a6c9786f`: account28 permitted, anonymous/account30 denied by the current authorization function. No anonymous fetch or manufactured session; authorized gateway decode remains for account28's device. |
| Reports | Production currently has one open user-profile report, no post reports. Existing indexes lack reporter+subject uniqueness. No real report, notification or moderation mutation was created. |

The old discovery model was public-only while its response claimed invite-only inclusion; it also capped scans and returned only a limit with no continuation. Those are verified source defects. Overview's projected-field omission and Showcase's raw legacy URL are source defects, but this receipt does not claim they explain every observed phone rendering failure. The GIF source is currently healthy.

## Focused verification

[Summary](evidence/catalog-ordering-verification.json) records commands/results, syntax, legal checks and preserved trees. No build, install or deploy was needed, so no side-effect gate was requested.

| Check | Result |
| --- | --- |
| `vitest …mainBatch4CatalogMedia.test.mjs --maxWorkers=1` | 13 pass: 5,102-entry catalog, 1,005-row membership collection, filters before paging, ID ties, known/unknown times, predefined numeric/key forms, forged timestamp rejection, registry/legacy distinctions, invite restrictions, draft flag-off/failure, projected GIF/hero/black and protected legacy media. [Latest log](evidence/catalog-media-tests-final.txt). |
| `vitest …mainBatch4Reports.test.mjs --maxWorkers=1` | 8 pass: real router/schema/service/repository/admin-list code with isolated storage, injected auth/rate dependencies; canonical target and origin, reporter persona, self/missing/malformed, read/insert failure, sequential/concurrent duplicate mapping and post-persistence automation failure. [Before](evidence/report-prechange-tests.txt), [after](evidence/report-final-tests.txt). No real session or production writes. |
| Native/avatar affected consumers | 73 pass across existing native-avatar and preview-avatar suites, run with the catalog/report tests; [combined log](evidence/catalog-media-report-final-tests.txt). Later changes were confined to the added catalogue/reporter fixtures and the separately rechecked comparator. |
| Existing moderation automation race/absent-state cases | 3 pass; target resolution is stubbed only in these pre-existing escalation-unit fixtures. [Log](evidence/report-automation-tests.txt). |
| `node …mainBatch4Favourite.pgproof.mjs` | 8 pass on disposable PostgreSQL 17.6: chronology/idempotence/concurrency/authorization, backend runtime-role execution, and report uniqueness under concurrent insert. Both proposed DDL changes applied there; owned container/network removed. [Log](evidence/favourite-timestamps-pgproof.txt). This is not a production schema receipt. |
| Legacy membership suite | 53 pass, one unchanged CSS-literal assertion fails because R12 uses a CSS variable where that test expects a hex literal. Frontend tree is unchanged. [Log](evidence/overview-membership-tests.txt). |
| Legacy Showcase canonical suite | 35 pass, one pre-existing direct-RPC source assertion still expects `create_showcase_comment_v1` inside a module that already delegated discussion writes before this turn. The two-line media delta does not affect that RPC list. [Log](evidence/showcase-runtime-tests.txt). |
| Syntax / legal | 22 changed/new JS modules parse; all 325 source bindings pass `assertLegalArtifactIntegrity`; activation false. `checkLegalRelease.mjs` still refuses activation on the same four prerequisites/selection issues as input. No activation-readiness claim. Backend tree `d375f413f63a83f09a6f67216e416673a27973f8`; shared tree `8e1b236b5deb49c47301e2bcc0010f8cdbeb07af`; frontend remains R12 `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`. |

The first media fixture failed because its trusted-origin environment variable was misspelled and no signing key was configured. Corrected fixture setup uses the real resolver and key reset; [initial failure](evidence/catalog-media-tests.txt) is retained. Reporting's three failures were verified **before** editing moderation logic. The final tests prove server behavior and isolated persistence/queue arrival; they do not prove physical phone actions.

## Schema dependencies for the single combined release proposal

These exports are prepared source, **not applied production migrations**, and have no executable production CLI. Include them with the remaining Batch 4 dependencies in the final `server/main-batch4-r` release proposal; do not run historical `repairVerseHub.mjs --apply` (that includes unrelated historical work and an already-applied ledger ID).

1. `backend-logic/scripts/batch4VerseFavouriteProposal.mjs` / `batch4FavouriteSql`: replace `set_verse_favourite_v1(bigint,text,bigint,boolean)`. Same row-lock, authorization and service-role-only signature/grants; adds a JSON timestamp map only on genuine new favourite transitions. No existing-row backfill. Sensitive because it replaces an authorized preference function; operator applies only the reviewed exact export. Preflight compare live function against the captured baseline definition; verify catalog/signature/grants and runtime role after application. Rollback restores the captured old function; existing JSON timestamps can safely remain unused.
2. `backend-logic/scripts/batch4ReportDuplicateProposal.mjs` / `batch4ReportDuplicateSql`: unique partial index `content_reports_reporter_subject_uidx` on `(reporter_user_id,subject_type,subject_id)` where reporter is non-null. Preflight exact duplicate groups; fail without deleting any rows if conflicts exist. This touches an existing moderation table's constraints, so it requires the operator's scoped release decision. Verify `pg_index` definition/validity and unchanged RLS/grants. Rollback removes only this new index, restoring prior best-effort duplicate behavior; report rows remain.

Apply reviewed schema dependencies before the backend source, then verify exact combined R backend tree, `/health` deployedSha, read-only catalog/permission probes and the schema receipts. No environment change, backfill, worker change, production report test or automatic deploy is part of this unit. Live mutation verification remains isolated. Proposed file hashes are in the verification record. The final rollback deployment remains the recorded pre-batch deployment; the complete plan is deferred to combined assembly as required.

## Pinboard reconciliation and remaining work

| Items advanced | Evidence/state |
| --- | --- |
| B4-10.1 through .6 | Source ordering implemented, timestamp writer locally proven but operator schema/deployment and client consumption pending. |
| B4-11.1 through .8 | Catalog contracts/source/inventory published. .1/.2/.8 remain partial on unlisted policy; section UI, pagination consumer and device checks belong to Android. |
| B4-13.1 through .4 | Projection source and actual configured GIF evidence; client reduced-motion/cache/error behavior and installed carousel remain unverified. |
| B4-15.1/.2/.4 | Backend failures reproduced and repaired; isolated persistence/admin-reader verification. Original phone entry failure, client feedback and live release dependencies remain open. |
| B4-09.3/.4 | Caser descriptor repaired and current permissions traced; account28 image decode/compact native preview awaits devices. |
| B4-R.1/.2/.8 | Legal/source lineage preserved; two scoped schema dependencies prepared; no protected or real social action. |

**UNRESOLVED:** native section 8 UUID receipt store/atomic held commit/status integration, Hub integration and 50 MB capacity verification are parked. Sections 4/5 retain their published source contracts and await deploy/device coverage. Owner must decide whether the six unlisted Verses' catalog metadata may become discoverable; no restriction has been widened silently. Android consumes this source's contracts and verifies the report entry/modal paths and all associated UI. iMac independently reviews this exact publication. Independent review, combined assembly, owner Backend live, deployment verification, both device receipts and owner acceptance remain separate and pending.
