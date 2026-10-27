# Server delta review: d3a9cf4a

26 October 2026 UTC. VERSE-B6S2 revision 2, `imac-review-server`, execution `imac-mvoujsk3-g9zxt`; input #845 (`e6fd000a-d976-4763-847b-1f69b9e04293`).

**Verdict: changes required.** SR-EE2-01 and SR-EE2-04 are reviewed. SR-C8F-01's inventory correction and added proofs are reviewed within their stated layers. CP03-FREEZE-02 is reviewed, 9603/9603 on the exact named client. SR-EE2-02's original overlapping-transition cases now pass, but compensation and replay still fail when a history insert fails. SR-EE2-03's exact read fixes capped-list recovery in normal operation, but schema-read failures incorrectly answer `none`.

Reviewed source: **`d3a9cf4afc92ea7391dbd2df062e7f040c65a0d8`**, `server/verse-b6-s2`. Base: **`c8f43b1b551bdd80c6b09b3517fc4e2d2031f33b`**. Both the server source and freeze client `0973c1d855dd249f2f4f7393b2f94fee5dd71f02` were fetched from origin. All five supplied artifact hashes match ([inputs](server-review-d3a9cf4a-evidence/inputs.json)). Only this delta and its changed consumers were reviewed; previous passes carry. No iPhone build, installation, device interaction, production access, product edit or migration change.

## Remaining findings

### SR-EE2-02 — P1, partially fixed: history failure breaks compensation and replay

CP-04/CP-09; `LG-C-mod-03/05`, `LG-ALL-mod-08`, CP04-REPORT-REPLAY-01. Retain **reproduced** for the unresolved finding; mark its original paused-read transition cases **reviewed**, rather than discarding their pass.

The new status compare-and-set correctly protects the original delayed `resolved` and `dismissed` requests after another actor commits `resolved`. Both now return `409 REVISION_CONFLICT`, carry the projected winning report, and preserve its row and single action. The resolve-only boundary and same-person successful duplicate also pass.

The changed compensation at `backend-logic/verseArch/services/verseModerationService.js:539` matches only `status` and, if non-null, `resolved_by`. Those fields do not identify a note mutation. The new replay path at `:1289`–`:1303` treats the report row as a committed decision before the separate history insert has completed. Two deterministic interleavings still violate the new S2-11 promises:

| Real handler sequence over synthetic rows | Expected | Observed |
|---|---|---|
| A resolved report has note `original`. Moderator edits to `first edit`; pause its history insert. Owner edits to `committed second edit` and receives 200. Fail the paused insert and let its compensation run. | The successful owner's note survives. | Failed request returns 500; row note becomes **`original`**, although history retains the owner's successful `note_added` entry. |
| Moderator resolves an open report; pause its history insert. The same actor repeats the identical PATCH. Fail the first history insert and let compensation run. | No confirmed replay of a decision that can still be undone. | Duplicate returns **200, `replayed:true`, report resolved**. First returns 500; row ends **open, zero history rows**. |

I: real HTTP handlers/services with isolated database doubles, two failing assertions. **I-PG: both reproduced on disposable PostgreSQL 18.4**, with two independent database connections, the real `patchReport`, the real SQL adapter, the repository's report schema and moderation-hardening migration. The injected failure is raised by the disposable database at the paused first history-insert boundary. A fresh SQL read establishes the final row and history. No live schema or real report is involved.

The same two SQL probes also fail on **c8f43b1b**. These are **inherited defects remaining in the claimed repair**, not two new regressions. The source delta explicitly adds a compensation guarantee, but its supplied compensation test only checks failure without an overlapping successful request.

**Required:** make a report mutation and its required action history commit or fail as one operation, or supply an equally strong protocol that cannot acknowledge a still-reversible decision. Any remaining compensation must identify the exact write/version it owns, including note-only mutations. A failed operation must not erase a later committed note. Refresh S2-11 and retain both interleavings alongside the already passing transition races. The server owns the implementation and any disposable migration proof; no production application is requested here.

Evidence: [HTTP additions](server-review-d3a9cf4a-evidence/delta-boundaries-addition.mjs), [measurements](server-review-d3a9cf4a-evidence/delta-measurements.json), [SQL reproduction](server-review-d3a9cf4a-evidence/history-race-pg.probe.mjs), [current SQL results](server-review-d3a9cf4a-evidence/history-race-pg.json), [base SQL results](server-review-d3a9cf4a-evidence/history-race-base-pg.json). Raw `.txt` failures are retained.

### SR-EE2-03 — P1, partially fixed: an unavailable grant read becomes `none`

CP-04/CP-09; `LG-C-members-12/13`, `LG-C-mod-04`. Retain **reproduced** for this remaining recovery boundary; the new exact-target normal reads and owner gate are reviewed.

At `backend-logic/verseArch/channelHub/access/channelGrants.js:123`, the new exact recovery read converts `isMissingChannelGrantSchema(error)` into `{state:"none", grant:null}`. The helper includes PostgreSQL `42P01` and PostgREST `PGRST205` (schema-cache lookup failure), among other codes. The new bounded list similarly returns `{grants:[], complete:true}` at `:102`.

The real `readVerseChannelGrantHandler` mounted over the real model was exercised with an owner and synthetic grant data:

| Model read outcome | Expected HTTP result | Actual |
|---|---|---|
| Exact row active / revoked / genuinely absent | 200 active / revoked / none | Pass; moderator and member both get 403; no writes |
| Ordinary read failure `08006` | 503 `CHANNEL_GRANT_READ_FAILED` | Pass |
| Schema-cache failure `PGRST205` | 503; recovery remains unknown | **200, grant status `none`** |
| Missing-relation failure `42P01` | 503; recovery remains unknown | **200, grant status `none`** |

A failed read is not proof that a grant never existed or that withdrawal succeeded. In particular, a schema cache cannot establish absence from storage. This contradicts S2-11's explicit “503 when the read fails” rule. The old authority reads' pre-migration fallback is separate; it does not justify giving an exact recovery read a definitive result after failure.

**Required:** propagate failed exact-status reads into the existing typed 503 response, including missing-schema/cache errors. Do not mark an unavailable bounded list complete. Preserve the existing authority checks and distinguish a successful empty read from an unavailable read. If pre-migration compatibility needs a distinct state, name it as unavailable rather than `none` and document it.

Evidence: `grant-error-*` in [HTTP measurements](server-review-d3a9cf4a-evidence/delta-measurements.json), [test addition](server-review-d3a9cf4a-evidence/delta-boundaries-addition.mjs), raw `delta-boundaries.txt`. I: four normal/error controls pass, two schema-error assertions fail. No production schema outage is claimed or induced.

## Reviewed portions

| Finding or area | Disposition and evidence |
|---|---|
| **SR-EE2-01** | **Reviewed, C/I.** Real owner PUT saves a resolve-only role; exact report GET and PATCH both return 403, zero report/action writes. Original iMac regression now passes. Supplied suite also covers review-only refusal, both capabilities and unchanged built-in moderators. No authority widening found in this delta. |
| **SR-EE2-02 original races** | **Reviewed subset, C/I.** Original delayed resolved/dismissed probes preserve winner/history; supplied tests check 409/code/projected report and identical successful duplicate. Server-provided D8/D9 PG17 receipt is consistent with the conditional SQL. Remaining history-failure cases above prevent full closure. |
| **SR-EE2-03 normal recovery** | **Reviewed subset, C/I.** 501 active grants produce a 500-row incomplete list; exact omitted target reads active. Active/revoked/none, owner-only access, ordinary 503 and the new fixtures pass. Missing-schema cases remain open. |
| **SR-EE2-04** | **Reviewed, C/I.** Original repeat of resolve + remove held resource returns `replayed:true` and target `changed:false`, with zero new writes. Target-only action remains separate. Managed assets and byte-access guards retain unchanged prior proof; no held bytes released. |
| **SR-C8F-01: creation** | **Inventory corrected/reviewed, C.** Reader and Showcase new-work creation is now explicitly I-only; database edit/feature proofs no longer count as creation. Database creation remains an honest gap. |
| **SR-C8F-01: add-ons** | **Reviewed at function/SQL level, C/I-PG.** New successful pause and resume each read the binding state back and assert one audit entry. Independently reran outlet proof **17/17**. The route remains an explicitly named gap. |
| **SR-C8F-01: search image** | **Corrected and partially proven, C/I-PG.** Unrelated hero/background position credit removed. New V1–V3 prove only the released-search-image-to-config path, unverified URL refusal, and changed-slot protection. Upload/admission chain remains open. |
| **LG-ALL-design-05/06; LG-R-recipe-02** | **Server handler/SQL subset reviewed, C/I-PG.** Independently reran admin-config proof **13/13** on local embedded PG18.4: canonicalize, customize, reset/default accent, keyed resend without a new revision, non-owner no-write, search release cases, Reader archive identity with official Verse name retained. This invokes the route's real handler with a synthetic request; it is not a full HTTP middleware or phone proof. |
| **CP03-FREEZE-02** | **Reviewed, C/I.** Exactly one JSON path changed: `embedded.controlSurface.http.viaImportedHelper` adds `useCommandOperation`. Freeze **9603/9603** using exact backend d3a9cf4a plus exact client 0973c1d8. No regeneration/bypass. Helper is an account-scoped journal, contains no network call or automatic replay. This is not a physical or complete client-round review. |
| **Ops assertion change** | Reviewed: obsolete count-of-four assertion becomes a check that every returned `report:` field uses the queue projection. Conflict response adds a fifth use. Ops **23/23** independently rerun; historical assertion failure is not relabelled as a product fix. |
| **Release and legal** | Pre-5-April invite-expiry uncertainty restored. Four changed legal bindings match exact file SHA256; `activationAllowed=false`. No SQL/migration files changed; migrations 1–3 and their release/sensitivity gates carry unchanged. No live `/health` query repeated; server's flag receipt is attributed to server. |

No Main, shared client, iOS native, backend or admin product files were authored by this review. Reports/context/index only. No new claim for physical P2, installed behavior, design acceptance or owner acceptance.

## Verification accounting

| Run | Actual result | Scope / classification |
|---|---|---|
| Governance + grants | **168/168** (114 + 54) | Independently rerun supplied focused suites. |
| Initial combined focused command | Two suites pass; ops suite failed before collection | Snapshot initially omitted frontend files read by ops. Raw `focused-suites.txt` retained. Fixture/environment setup failure, not product. Exact d3a9cf4a frontend was extracted before the ops-only rerun. |
| Ops rerun | **23/23** | No product changes between runs. |
| Original four iMac report negatives | **4/4**, 119 unrelated tests skipped | Resolve-only HTTP, both paused-read transition races, held-resource replay. Old failed receipts remain in the ee289ddc report. |
| Additional recovery/history boundaries | **4/8**, four failures | Two history cases + PGRST205/42P01 recovery failures. Raw failures retained, not called passes. |
| History failure SQL probes, current | **0/2** | Disposable PG18.4, two connections, fresh SQL state/history; confirms HTTP failures. |
| Same two SQL probes, base c8f43b1b | **0/2** | Focused negative control only; establishes inheritance, not a repeat review of c8f43b1b. |
| Admin config handler/SQL | **13/13** | Disposable local PG18.4, exact new supplied proof. |
| Add-on outlet SQL | **17/17** | Disposable local PG18.4, exact supplied proof with new pause/resume case. |
| Freeze on client 0973c1d8 | **9603/9603** | Exact named combination, no regeneration. |

All disposable PostgreSQL engines were stopped. No build/install/deploy command was run. One preliminary `vitest --version` command used the repository root instead of the snapshot backend and failed module resolution before testing; it has no product result. Reported whole-backend **2757/2763**, the same six inherited failures (base 2743/2749), plus server PG17 panel 62/62 and resources 53/53 are **server-provided** evidence, not independently rerun here. Prior freeze/authority/managed-asset passes carry where unchanged; no baseline failure renamed PASS.

## Register and next action

- SR-EE2-01 and SR-EE2-04: source-fixed → **reviewed**, server/source/fixture scope only.
- SR-EE2-02 and SR-EE2-03: **partially fixed, unresolved/reproduced** as specified above; retain the reviewed subsets. CP04-REPORT-REPLAY-01 cannot yet claim committed replay/compensation safety.
- SR-C8F-01: **reviewed correction**, with database creation, add-on route and search upload/admission gaps preserved. LG-ALL-design-05/06 and Reader identity advance only their server handler/SQL proof links; no whole UI row closes.
- CP03-FREEZE-02: **reviewed** on exact 0973c1d8. Android may consume the accepted freeze and completed contracts, while treating the two outstanding recovery findings as open.
- Server: batch the two remaining repairs and corrected contracts/proofs into one successor source; re-review only those changes. No owner action is required for these server findings. The successor client-round's physical check is a separate dispatch with fresh device prerequisites.

**Skills-used:** pinned Impeccable `08d5b470`, text only; SHA256SUMS **123/123** reverified. Read SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native per role. *harden* concurrent operations, permission/error states changed the check from sequential success to paused failing history writes and explicit schema failures. Artifact: HTTP and two-connection SQL probes above; validation: preserved failing measurements and normal-path controls. Native guidance carries to the separate physical review; no craft-floor/native edit was needed, no launcher or hooks run.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.** C = exact source/hash/contract review; I = isolated handler/HTTP fixtures; I-PG = disposable SQL as explicitly attributed. P2/D/O = none this turn. Fresh context: `docs/batch6/agent-context/imac.md` at this report's publication commit; complete iMac index: `docs/reports/verse-batch6/index.md` §iMac. Five inherited untracked groups preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-d3a9cf4a.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-d3a9cf4a-evidence/

/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
