# Server delta review: 000327ca

**Verdict: REVIEW-PASS on `000327ca7723fc848729078531b5e8db14fc0867`.** The cumulative delta from `8952c651ebfa1cb74326304c8f929cf4f1ac2646` resolves CP03-FREEZE-WIN-02 and SR-MIG2-LEDGER-01. The new CP-05 contracts, pack restrictions, add-on offer, lifecycle code and CP-04 database proof links pass this independent desk review. This is a server-source verdict, not completion of a client family or permission to release.

Task `imac-review-server`, execution `imac-mvpo7c8o-cdi7m`, input #905 / `ef853bc4-8c56-4fba-8f5a-c5332998ebab`. The coordinator authorized review of turn 23 (#900) plus turn 25 (#905) together. Report parent `4df1acd1214b5df635f97ed0c5900d5db6554391`; report publication is on `ios/verse-b6-s2`, named in the relay handoff.

Evidence: **C** source/contract/tree checks; **I** isolated fixtures and actual disposable PostgreSQL, labelled separately below. **P2/D/O: none newly claimed**: no phone, production migration/API release, or owner-acceptance evidence. The source's “D links” mean links in the per-setting table marked **disposable DB**; they are not deployed evidence.

## Reviewed delta and results

| Area / IDs | Independent result | Scope |
|---|---|---|
| CP03-FREEZE-WIN-02 | **24/24** scanner checks from `.b6-builds/server review 000327ca` | Real POSIX path containing spaces; W7 explicitly exercises Windows drive, Windows drive + space, POSIX + space and the old form as a negative control. W6 checks its own source plus both declaration checks. No Windows-host execution claimed. |
| SR-MIG2-LEDGER-01 | **Reviewed** | Ledger now names the draft four-argument function DROP. SQL, rollback, hashes and sensitivity are unchanged. |
| C6-S2-PACKS, SR-PACK-GENERIC-01, LG-ALL-res-10 | **59/59** pack contract | Only compatible packs listed, `withheldIncompatible` returned; incompatible preview cannot import, import refused in default and library-only modes; generic kit restricted to Channel Hub, including an instance without archetype. Each registered supported recipe retains at least one compatible pack. |
| C6-S2-SVC-OFFER, LG-ALL-SVC-01 | **94/94** readiness suite, including the fixture classification below | Real compiled manifests and Express route; outlet is a recorded double. Showcase offers moderation and withholds analytics; an analytics attach returns **409 SERVICE_NOT_OFFERED without calling the outlet**. Reader and Hub offer both. |
| C6-S2-RS | **83 wire fixtures** checked within that 94-test suite | 81 whole-response classifications plus two explicit field-level cases. The pendingMine-unavailable and held-work-image cases do not falsely reclassify their whole 200 response. Two non-wire files excluded. |
| C6-S2-RES-LIFE, LG-ALL-res-06/-07 | **55/55** resource proof; **15/15** wire fixture suite | Real resource service/model over disposable DB: member restore denied without a write; owner restore clears `archived_at`, reads active and returns to the member list. Real-router fixture capture checks archive, restore and includeArchived list. |
| C6-S2-LIFE, SR-LIFE-CODE-01, LG-ALL-LIFE-01 / LG-ALL-AUD-04 | **83/83** panel route/DB proof, including all eight lifecycle fixtures | Owner Leave refused, member Leave persists and rejoin keeps the persona, archive/restore/read-back and repeat boundaries retained. Leave again now adds only **VERSE_ALREADY_LEFT**, with no write. |
| SR-CP04-PG-ACCESS-01 | **X0–X11 pass** within 83/83 | Request, duplicate pending, owner approve, grant/request/audit read-back, repeat approve, exact read, withdrawal, repeated withdrawal, re-request/decline/repeat and refusal to approve a declined request. Moderator denied at decision/read/withdrawal. |
| SR-CP04-PG-VREPORT-01 | **V1–V3 pass for Reader and Showcase** within 83/83 | Member Verse-target report persists and reads back, duplicate stays one report, non-member denied without a write. Does not claim all queue UI or target types. |
| Independent repeat/denied-actor supplement | **5/5 additional checks**, augmented proof **88/88** | Full rows **and xmin** in requests, grants, audit, reports and report actions are unchanged after duplicate request, repeated approval and duplicate reports in both recipes. Moderator decline also returns 403 with no write and unchanged rows/xmin. |
| C6-S2-DESIGN-VISUALS | **31/31** design upload/admission proof | Six fixtures equal the handler answers on the real Config Core database. Checking/live/refused/permission/paused states retain their distinctions. |
| Touched consumers on client `3c2f9194` + this backend | declarations **17/17**, isolation **17 clean**, operations **18/18**, freeze **9813/9813**, Phase 6 **39/39** | Source/fixture gates only. Frozen files were not regenerated and are byte-identical to 8952. |

The first two fixture suites were run together: **109/109 = 94 readiness + 15 contract fixtures**. Test logs and original negative failures are preserved in the evidence directory.

## Negative controls

Current tests and wire fixtures were also executed against the **8952c651** implementation in a separate snapshot. These failures are expected evidence of the delta, not passing suites:

| Control | Result | Reproduced difference |
|---|---|---|
| Exact old standalone scanner in the same space-containing current snapshot | **exit 1, ENOENT** | W6 reads `space%20...` as a filesystem path. Current scanner is 24/24. |
| Current pack contract against old implementation | **54/59** | Generic kit compatibility and recipe-less import; filtered list/count; incompatible library-only preview/import. Current is 59/59. |
| Current readiness suite against old implementation | **87/94** | Missing section-aware offer metadata/filter and missing pre-outlet refusal. Current is 94/94. |
| Current panel proof/fixtures against old implementation | **81/83** | Only L5 and LF fail: absent Leave-again code and its refreshed fixture. Current is 83/83. |

The independent repeat supplement leaves all original assertions intact and adds five assertions in an untracked scratch test. The generator is committed as review evidence; no backend test or product change is authored on the iOS branch.

## Contract and authority assessment

**C/I:** The production delta is confined to the resource-pack registry/service, service-outlet routes and the additive Leave response. Pack management still uses the existing resource-management authority. The incompatibility return precedes import-run/resource/link writes; `library_only` continues to serve compatible packs without recipe placements. Restricting the generic kit changes future offers/imports, not prior imported rows or pack version/items.

The add-on route still resolves membership and custom roles and checks SERVICES_VIEW / SERVICES_MANAGE before entering the new section filter. The filter is a recipe-hosting rule, not a grant of authority. Existing pause/resume/detach behavior is unchanged. An unknown service reaches the existing outlet refusal. The documented unreadable-manifest fallback remains **unfiltered**; it is not certified as a known valid host. Existing Showcase manifests without the new Moderation section withhold both add-ons until the previously contracted release refresh. These cases must remain truthful in the client.

The resource implementation, managed-image guard and byte-access protection are unchanged by this source; prior independent passes carry by source equality. The current resource proof also exercises those boundaries while reaching the new restore check. Archive remains reversible; deletion removes stored bytes and placements and is not restore. includeArchived is the manager recovery path, an explicit exception to the normal shelf/list exclusion.

The CP-05 map agrees with the published routes, request fields, refusal codes and fixture bodies. Use **000327ca for the complete published documentation**: **471d20c6 is the implementation/wire-fixture pin**. Its backend and shared-contract trees equal 000327ca; the S2-21 human-readable generic-kit and Leave-code text was added in the publication commit. This provenance distinction is not a code/contract blocker.

Missing captured fixtures remain explicitly listed in the map: POS, RFAV/RNOTES, PACKS and the links half of RES-SCOPES. Their existing contracts and focused proof are carried, not promoted into newly captured wire fixtures. CP05-PACKS-COPY-01 remains Android work: remove the incompatible library-only escape hint and use the withheld count truthfully. The CP-05 client-round must still supply its per-setting proof table and phone evidence.

## Database, migration and legal limits

**I / disposable DB:** Server evidence runs the panel proof twice on **postgres:17**, 83/83, and retains its 81/83 negative control. I reviewed the exact test and supplied receipt and independently executed it using existing local **embedded PostgreSQL 18.4**. Docker is absent on this host. Only the disposable launcher import is redirected; SQL, product handlers/models and original assertions are unchanged. The design proof already uses the repository's embedded Config Core launcher. All review engines stopped on completion.

The X proof takes the grant table and approval function from sections 1–3 of the actual Stage 1 migration. Authority is exercised in the real handlers; the route proofs inject fixture identities, skip auth/rate middleware and use a REST-shaped adapter to a disposable database. They do **not** certify production authentication, PostgREST/RLS behavior or real storage. The fixture schema intentionally lacks some event/notification/profile tables; their recorded warnings remain fixture limits, not additional production success claims. The design proof uses storage and screening doubles and does not certify multipart parsing, classifier behavior, real storage or legacy Verse visuals.

**C:** No migration SQL changed. Migration #2 and rollback remain `f0b74f2b882cdaa1be906809c990f0021630a457d856c9d1b9dc53f2d3c82fc1` / `efa74cbafbca9c59178f544b5923bc28ae16a98eba00bc31fa63a0c399df0306`. The ledger now correctly names the unpublished draft overload DROP and preserves the auth-sensitivity and no-row-rewrite statements. Its “never in production” statement is the supplied release record, not a new production-catalog observation. Migrations #1–#4 remain unapplied pending the owner's release grant. Prior SQL/rollback/concurrency passes carry unchanged.

The recursive legal-manifest comparison finds exactly one changed value: the `verseHubService.js` source binding, now `690bdafd0ba9b7a407318f0373eecc23a668d58c6e2929b2c013e13bb61f0b64`, matching the file. Its only behavior change is adding the Leave-again code. `activationAllowed=false` remains. The whole legal gate was not rerun against an incomplete client snapshot; the server's four inherited findings remain attributed to its receipt.

Supplied broader results, not independently rerun: whole backend **2870/2876**, the same six inherited failures; file-backed packs **29/32**, Discovery **24/29**, Atlas **20/24**, with the server reporting identical inherited failures and the retargeted owner-only case passing. **SR-TEST-INH-01 stays open**. No inherited failure is renamed PASS.

## Proposed register states and remaining work

| IDs | Proposed scoped state |
|---|---|
| CP03-FREEZE-WIN-02, SR-MIG2-LEDGER-01 | **reviewed**; resolves both findings from #897 |
| CP03-FREEZE-WIN-01, SR-ROLES-CAS-01, SR-FREEZE04-MIX-01 | Earlier server passes carry; no new broad review claim |
| SR-PACK-GENERIC-01, SR-LIFE-CODE-01 | **reviewed server changes** |
| LG-ALL-res-10, LG-ALL-SVC-01 | **reviewed server subsets**; client presentation/hosting remains open |
| LG-ALL-res-06/-07, LG-ALL-LIFE-01, LG-ALL-AUD-04 | Server contract/fixture/disposable-DB links **reviewed**; no whole-setting or phone closure |
| SR-CP04-PG-ACCESS-01; LG-C-members-12; CP04-GRANTS-UNAVAILABLE-01 | Added successful/denied/repeat **disposable-DB proof links reviewed**; unknown-read evidence carries separately |
| SR-CP04-PG-VREPORT-01; LG-ALL-mod-01, LG-R-mod-06, LG-S-mod-07 | Verse-target intake **disposable-DB links reviewed**; queue/Back/UI proof remains distinct |
| LG-ALL-design-01/-02/-03 | New six wire fixtures reviewed; earlier design and position scope carries |

No new blocking finding. **SR-ORPHAN-VIS-01** and **SR-TEST-INH-01** remain open. **CP04-IOS-01/02** remain the independently reproduced client findings; they will be rechecked with the CP-05 client-round, as directed. **CP04-IOS-PROOF-01** retains its other composed-intake, host-Back, pagination, assignment/custom-tier and phone coverage gaps. The new X/V DB links narrow those gaps without certifying the entire family. No milestone/done state or canonical register row was edited by the iMac.

**Skills used:** pinned Impeccable `08d5b470`, text only; all **123/123** kit hashes verified, manifest `d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6`. `harden` → checked full rows/xmin and denied actors, beyond duplicate counts; validated in `repeat-proof.txt`. `clarify` → separated confirmed/refused/pending/field-only states and archive/delete consequences; validated by the 83-fixture classification, wire captures and source. Required native/operate/layout/typeset/audit references were read; no new native/UI decision or proof is claimed. No launcher, installer or hooks ran.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.** No application/native/shared-client changes, phone interaction, build, install, production database access, deploy or environment change. Five inherited untracked groups remain intact. The iPhone remains as last receipted by #907; it was not freshly inspected this turn.

Next: server carries this exact-source pass and retains the named limits for release. Android consumes 000327ca for CP-05, including its proof table and the CP-04 iPhone corrections. The validated client-round triggers physical adaptation; no owner action is needed for this desk review.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the report publication commit named in the relay handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-000327ca.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-000327ca-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
