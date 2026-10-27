# Server review: e0854ff5 — changes required

26 October 2026. VERSE-B6S2 revision 2, `imac-review-server`, execution `imac-mvpqcdwp-oay27`, input #913 / `e8a00d64-284a-478e-b6c1-ecddec3a88c6`.

Reviewed **e0854ff535a69717833ab50153142b5e11b187fe**, fetched from origin, against the exact previously passed **000327ca7723fc848729078531b5e8db14fc0867** (#910). Product commits: `188186c5`, `9587e45a`, `961b472f`. Client consumer for the freeze and Phase 6: fetched `6992502cb33135aa6688c98e70d382483ca026fe`. Own report parent: `8314ce635b7b3075a33852528036ad2fb8c8cd21`, branch `ios/verse-b6-s2`.

**Verdict: changes-required.** Migration #5, the normal idempotency cases, the freeze delta and the Phase 6 owner gate pass this desk review. Three new operation-recovery boundary failures prevent a pass. They are reproduced through the real resource router/controller/service with isolated rows. No product files were edited.

Evidence codes: **C** = source/contract trace; **I** = isolated executable proof, with **I-PG** identifying disposable Postgres. No new **P2** phone evidence, **D** deployment or **O** owner observation. A disposable-DB proof link is not a deployed receipt.

## Required corrections

### SR-RESOPS-03 — P1: a former member can read private content through the operation endpoint

- **IDs/package:** CP-05/09, CP05-RECOVERY-01 / C6-S2-RES-OPS; resource detail/read boundary (LG-ALL-res-02), plus the standing private-runtime authority rule.
- **Source:** `backend-logic/verseArch/resources/verseResourceService.js:1581`, particularly the direct `shapeResource` at line 1592. `loadContext` at line 400 loads the membership and computes authority; it does not itself refuse nonmembers. Ordinary `getResource` applies `canViewResource` at line 655. The new operation read does not.
- **Fixture state:** private Verse 61; active moderator 8 creates a members-only text resource under a UUID operation key. Their membership is then changed to `left`. These are synthetic rows, not accounts on a phone.
- **Expected:** current resource/Verse authority still controls disclosure. A recovery receipt must not reveal a private resource after access has been lost. Operation ownership alone is insufficient.
- **Observed:** ordinary `GET /verses/61/resources/<id>` returns **404 RESOURCE_NOT_FOUND**. `GET /verses/61/resources/operations/<key>` returns **200 committed**, including title, metadata body (`Private Verse content`), author ids and dates. `viewerCanManage:false` accompanies the disclosed resource; it does not prevent disclosure.
- **Required:** apply the existing current visibility/authority checks before projecting the resource. If a minimal creator receipt is intentionally retained, define it without private runtime content. Do not answer a lost-access committed operation as a fresh safe-to-resend `not_found`. Add revoked-membership and role/visibility narrowing cases through HTTP; preserve the other-user `not_found` protection.
- **Evidence:** `server-review-e0854ff5-evidence/independent-http.txt`, case `revoked`; `independent-http.test.mjs` test SR-RESOPS-03. **C/I; blocking.**

### SR-RESOPS-01 — P2: replay erases the failed part of a create-and-place command

- **IDs/package:** CP-05/09, CP05-RECOVERY-01; LG-ALL-res-03/08, LG-ALL-TERM-02, UX-ALL-RCPT-01.
- **Source:** `verseResourceService.js:1557`–1576. Replay always constructs `outcome:{state:"completed",applied:["resource_created"],notApplied:[]}`. The original create correctly returns a partial result at line 1706 when requested placement fails.
- **Fixture state:** owner creates a text resource with `scope_type:"channel", scope_id:"999"`, using one UUID key and an identical payload on retry. Channel 999 does not exist; this reuses the published `resources.create.partial` scenario.
- **Expected:** the settled result still explains that the resource exists but the requested placement did not complete. Replaying must not attach again or manufacture a successful placement receipt.
- **Observed:** first response is **200 partially_applied / CHANNEL_SCOPE_NOT_FOUND**, with `notApplied:["requested_placement_attached"]`. Identical retry returns **200 replayed / completed**, with an empty `notApplied`; both have zero links and the same resource id. The operation read also says `committed` without the placement result.
- **Required:** preserve or accurately reconstruct the original operation's dependent outcome. If a link read is unavailable, keep that uncertainty instead of substituting `[]` and success. Make the operation read sufficient for the client's settlement of the entire submitted command. Supply a partial-replay wire fixture.
- **Evidence:** `independent-http.txt`, case `partial`; test SR-RESOPS-01. **C/I; blocking for CP-05 completion.**

### SR-RESOPS-02 — P1 truth: a held upload can replay as confirmed after admission fails

- **IDs/package:** CP-05/09, CP05-RECOVERY-01; LG-ALL-res-04, LG-ALL-TERM-02, UX-ALL-RCPT-01. Related to, but not a closure of, the existing orphan/admission limits.
- **Source:** `verseResourceService.js:1547`–1576. Missing/failed admission lookup becomes `null`. Replay sets `pending:true` only when that lookup returns a view; otherwise it returns a completed outcome. `admitCreatedResource` at line 1473 leaves the stored row held when admission fails.
- **Fixture state:** keyed PNG upload; storage succeeds, then the injectable admission service throws a synthetic unavailable error. Resend has the same key, body and bytes.
- **Expected:** the committed held resource remains visibly unready, with truthful admission availability and a defined recovery/disposition. It must not be classified as confirmed or claim a review is queued without evidence. No second upload or media release is needed.
- **Observed:** first response **503 MEDIA_ADMISSION_UNAVAILABLE**; second response **200 replayed / completed**, no `pending` and no `_moderation`. The actual resource remains `moderationStatus:"pending"`. The published C6-S2-RS classifier returns **confirmed**. The operation read likewise returns `committed` without admission detail. There is **one upload and one admission attempt** across both requests; replay never repairs/queues admission.
- **Required:** distinguish committed storage from completed admission/placement, including when the admission record is missing or its read fails. Preserve a truthful held/unavailable state and supply the supported recovery path or explicit disposition; do not release held bytes or duplicate the upload. Add real-controller fixtures for this boundary and the admission-read-failure variant.
- **Evidence:** `independent-http.txt`, case `admission-failure`; test SR-RESOPS-02. **C/I; blocking.** The test proves a false receipt, not a byte-access leak; existing media gating is still present.

All three failures are new review findings on this exact source. They are not inherited test failures, and none is relabelled PASS. Server owns the correction; android remains the only shared-client writer.

## Passed portions

### Migration #5 and rollback — C/I-PG

Forward SQL SHA256 `b8214b3a74c2f8e24ecb88922e9745330a7a35aad16e8f8dfdd8703174c28287`; rollback `6193ade8a8e6008f76dd578b5fed8c7ff83af31bdda90e278dae5f13c39ca065`.

The forward migration touches only `verse_resources`: two nullable columns (`client_operation_id uuid`, `client_request_hash text`) with no defaults, and a partial unique index on `(verse_id, created_by_user_id, client_operation_id) WHERE client_operation_id IS NOT NULL`. No backfill, UPDATE, RLS, grants, FK, function or existing-constraint change. A bounded lock timeout is present. This is additive; the index still takes a write-blocking build lock as documented.

The original P11 suite passes **65/65** locally. Independent augmentation passes **70/70**, including five additional checks:

1. All **nine pre-existing resource rows**, their complete old-column values, `xmin` and `ctid` are identical after applying the migration twice.
2. Table ACL/RLS flags, policies, constraints/FKs and public functions are identical before/after.
3. A synthetic non-admin runtime role with a pre-existing table SELECT grant can read the new columns. This checks inheritance on the disposable database; it is not the production runtime receipt.
4. Two separate DB connections, held behind a storage barrier after both initial reads, commit **one** image resource. Both responses name it, one is replayed, and only the losing uploaded object is removed.
5. Rollback removes the operation columns/index and preserves every resource's old-column data, `xmin` and `ctid`.

Rollback necessarily loses operation identities/digests. Roll the API back first; keeping the additive schema is the data-preserving API rollback option. Release proposal lists both SQL hashes, sensitivity and owner-run runtime/catalog checks. #5 must precede the API because modern clients already add UUID keys to FormData. The statement “every upload” has the documented non-UUID fallback exception: that fallback is deliberately unkeyed. No production migration was applied or accessed.

### C6-S2-RES-OPS normal paths — C/I/I-PG

- UUID body/file fingerprint, keyed verifier digest, lookup before storage; same request replays without a new row/upload; changed body/file gets **409 idempotency_conflict** before storage.
- Committed then removed: operation read `committed_removed`, resend **409 operation_committed_unavailable**, `committed:true`.
- P11 race commits one row; the independent image race adds two real connections and confirms winner/loser object separation. Storage/admission remain doubles; cleanup-failure recovery is not certified.
- Another user's key returns `not_found`. Independent HTTP checks also pass actor isolation, no request-digest projection, unauthenticated **401**, malformed operation id **400**, and another Verse **404**. These positives do not cover the revoked-creator defect above.
- Non-UUID legacy key remains ignored; two sends upload twice as before. No unsupported new-key guarantee is claimed for those clients.
- Without #5 a keyed create returns typed **503 reliable_operation_unavailable** before a write.
- Repeated resource archive avoids the write; repeat delete does not rewrite `deleted_at` or emit a new delete event and retries unfinished cleanup. Managed-resource refusal still precedes those replay paths. Existing byte-narrowing negatives and managed guards pass within the resource suite.

Exact real-controller fixtures plus readiness: **123/123**, including **23/23** fixture tests. The independent HTTP file is **1 passed, 3 failed**; the passed test covers several guards, not three separate suite passes.

### CP03-FREEZE-05 — C/I

`boundary-checks.json` independently enumerates the **20 changed JSON paths**: 18 inside the single `showcase:add-material` entry and two destination inventory arrays. They correspond to the server's **13 comparisons** (11 grouped command fields plus panel HTTP and resource helpers). No line-key or capability/role-state change. The sole destination change opens Resources/create via `OPEN_COMMAND_PANEL`; no new server authority is implied.

Source traces: `showcaseCommands.js:113`–119; resource section imports at lines 42–44, its nested Back/operation lifecycle and calls; `CommandVerseLifecyclePage.jsx:16,47`; design position PATCH at `commandPanelDesignSection.jsx:304`. The added helpers and archived/Restore/position HTTP inventory match those callers. No freeze regeneration was run by iMac.

On exact client 6992502c plus exact server backend/shared: freeze **9813/9813**, operations **18/18**, isolation **17 clean**, scanner **24/24**, from a real path containing spaces. Windows-host execution is not claimed.

### CP05-PHASE6-01 — C/I, with one nonblocking proof note

Phase 6 is **39/39** on this composition. Source requires the canonical-owner guard before render, owner-only read, confirmation and archive POST. The earlier 3c2f9194 pass carries from #910 and the supplied source receipt; it was not redundantly rerun.

Independent predicate probes accept the real page and reject: missing guard, guard actually placed after render, and read open to everyone. **Proof note CP05-PHASE6-02 (P3):** the published second negative control removes the guard again; it does not move it after render as reported. Its resulting guard index is `-1`. My genuine after-render mutation has guard index 5091, render 3582, and is correctly refused. The product predicate is sound; fold the test mutation correction into the server's next substantive change. Evidence: `phase6-negative.mjs` / `phase6-negatives.json`.

### Legal and source binding — C

`shared/legal/release.json` changes exactly three source hashes: Resource Controller, Model and Service. Each matches its blob; `activationAllowed=false`. No legal policy, account-deletion, legal-gate, auth schema or legal-version binding changed. The endpoint visibility regression is separately recorded above; this hash check is not an authorization pass.

Seven supplied artifact hashes match exactly. Kit SHA256SUMS matches **123/123**. Archived source comparison covers **4,465 originals**: 4,464 byte-exact and `android/gradlew.bat` equal after the git-archive CRLF transformation. Review-only test/launcher files are additional files. No original product/test assertion changed.

## Proposed register states and remaining work

| Item | Proposal from this review |
|---|---|
| CP03-FREEZE-05; LG-S-res-12 freeze trace | reviewed, exact-source desk subset; coordinator may credit M51 |
| CP05-PHASE6-01 | reviewed owner-gate subset; nonblocking CP05-PHASE6-02 proof note reported |
| Migration #5 | independently reviewed/proven on disposable DB; not dependency-live |
| CP05-RECOVERY-01 / C6-S2-RES-OPS | remains partial/source-fixed for listed normal cases; not reviewed complete |
| SR-RESOPS-03 | reproduced; server correction required before approval |
| SR-RESOPS-01/02; associated LG-ALL-res-03/04/08 and receipt rows | reproduced recovery gaps; retain earlier reviewed links |
| CP05-RECOVERY-CLIENT-01 | android adoption remains required; no client review in this task |

The server should batch the three required corrections and the proof-note cleanup into one successor source with revised contracts/fixtures. Re-review should cover only those changes and affected recovery consumers. No owner action is needed.

Unchanged results carry from #910. The supplied broad backend result **2884/2890 (six inherited failures)**, execution **146/150**, Phase 4 **17/18**, interpretation **35/36**, and four inherited legal issues were not rerun or promoted. SR-ORPHAN-VIS-01 and SR-TEST-INH-01 remain open. Migrations #1–#5 remain unapplied in production under the release gate. CP04-IOS-01/02 and the CP-05 per-setting phone proof table are for the separately dispatched client-round adaptation.

**Implemented:** the reviewed server source contains the normal recovery mechanisms and migration. **Independently reviewed:** scoped passes and three concrete failures above. **Installed and observed:** none this turn. **Owner accepted:** no claim. **Unverified:** production runtime/catalog/storage, client adoption and physical recovery UX.

## Method, skills and preservation

Tests used the existing local embedded **Postgres 18.4** because Docker is absent, overriding only the disposable launcher; the server's supplied **postgres:17** 65/65 receipt remains separate evidence. Real SQL/schema/service, REST-builder adapter; storage, admission and identity in the focused HTTP fixture are doubles. No live environment or credentials were copied. The runner explicitly points at dummy endpoints and a nonexistent dotenv file.

Skills used (text only): Impeccable **08d5b470**, `operate`, `harden` error/concurrent/permission states, and `clarify` truthful outcomes. They changed the review from simple duplicate suppression to partial-command, failed-admission and revoked-access probes; artifacts are `independent-http.test.mjs` and `independent-pg.mjs`, with raw failing/passing outputs. Native references (`adapt.native`, `ios`, `layout`, `typeset`, `audit.native`) were read as required; no native claim or UI edit follows from this desk work. No launcher, installer or hooks ran.

The first archive preparation named a register path absent from the server branch; preparation stopped and the canonical register was then fetched from the specified android commit. The initial byte-equality audit exposed only git archive's CRLF conversion of gradlew.bat; it is explicitly accounted for above. These are harness/preparation issues, not product passes or hidden failures. The first two-failure HTTP output remains alongside the final three-failure output.

Owned Postgres instances and test processes exited. No build, install, phone input, production SQL, deploy, environment change or shared-daemon action. Five inherited untracked groups remain. Only iMac report/evidence/context and the iMac index section are authored.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.**

Fresh-session entry: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md`, at the report commit named in the relay handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-e0854ff5.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-e0854ff5-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
