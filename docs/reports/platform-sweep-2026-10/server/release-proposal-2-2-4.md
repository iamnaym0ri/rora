# PLATFORM-SWEEP release 2.2.4 proposal

**Nothing is deployed or applied by this assembly.** This proposal bundles one
owner-granted direct session: migration 30, API, web, read-only verification,
benign fixture smoke and reversal. No production variable change, worker deploy,
portal rebuild, user email, legal activation or store submission is proposed.

## Exact source and reviewed inputs

R2.2.4 is the commit containing this proposal on `server/platform-sweep-22-r`.
Its full SHA is the `release-source` handoff's `source.commit`. It is one docs-only
commit over product merge **`e7f4c266779585a44557a2c56f874f68eb0bd382`**:

- Live base: `758c6998ea84b949c58b2170a53b20fbe8b2620d` (R2.2.3).
- Server: `f6b4e0fb6f0203abf59449f00b6d90758b623fa8`, accepted by iMac #1824 and
  #1830 and the coordinator's lean review.
- Client: `d90d4f0196a3e44322a6c674221ba878b47995a3` (product `938dbc1c`), FINAL
  client-source #1833, coordinator review PASS, iPhone parity #1837 including the
  native picker and discard cleanup. Its historical report's CI scheduling stop
  was resolved by #1833; no skipped job is claimed as a pass.
- iOS native: unchanged, equal to `35b27392b4df3f7147fbccf2111988492968991c`.

The product merge's tree is **`141089e68d6f393a78ea080a7d8e08d1f03c7293`**,
identical to the final client source's complete tree, because that source already
contains the reviewed server. Both sources are merge parents. No product byte is
invented, dropped or edited at assembly; the R commit changes only server reports.
The branch fast-forwards from R2.2.3 and from the previous remote `f6b4e0fb`.
`release-2-2-4/assembly-inputs.json` records every full tree and lock digest.

| Component | Compared with live R2.2.3 | Deployment |
|---|---|---|
| backend-logic | 8 files: migration 30 pair, 070 scrub, unused comment handlers removed, tests | API + migration 30 |
| shared | release.json only: six client bindings; 357 total | Packaged with API/web; activationAllowed=false |
| rora-frontend | 39 files, reviewed 740 transport/recovery and discard plus tests | Web and later both phone builds |
| iOS and Android native | Identical | Rebuilt only as required for the combined phone artifact |
| rora-admin-portal and committed portal dist | Identical | Existing dist stays in API |
| embed-worker | Identical | **No deploy** |
| infra, scripts, landing and waitlist | Identical | No change |
| .github | One line adds migration 30's proof | CI only |

All dependency lockfiles equal live R2.2.3. No dependency or configuration update.
All three Vercel `git.deploymentEnabled` guards remain false. No push to main or
prod-pin occurs in the relay.

**Worker disposition (070):** `resourceCleanupPatch.js` is imported by
`verseResourceService.completeResourceMediaRemoval`, called by
`mediaInvalidation.runMediaRemovalTask` and `runMediaCleanupSweep`.
`server.js:541` starts `startMediaCleanupScheduler` in the API process.
The Python embed worker imports none of this path. Its selected legal catalog is
unchanged; `embed-worker/legal_release.py` attests catalog/database documents,
not `release.json.sourceBindings`. The six binding changes do not require a
worker redeploy. Expected unchanged worker deployment from the last receipt:
`8cba9d56-433e-4431-b69b-ceab29cd781c` (re-read at P0).

## Assembly evidence and limits

Source, local checks, CI, deployed behavior and owner acceptance are separate.
Local checks run in an isolated source export inside the managed worktree with
Node 22.23.4 and exact-lock `npm ci`; no local backend .env is copied or read.
`check_go(client-build-check)` returned GO before each build attempt.

The initial limited export omitted bound historical reports and published test
contracts/workflow files. The unchanged guards/tests caught those missing inputs;
exact Git blobs were restored. Both initial logs and final results are retained.
This was an assembly-export correction, with no source/guard/fixture change.

Final build, lint, legal and backend results are in `release-2-2-4/`:
ordinary client build PASS (operations 18/18, freeze 9813/9813, 2993 modules,
94 text assets and zero forbidden bundle findings); frontend lint zero errors /
114 inherited warnings; whole backend Vitest **3958/3958 across 273 files**;
ciGate **11/11**. The temporary build export was removed; no generated output
is committed.
Legal Artifact Integrity passes **357** bindings, `activationAllowed=false`.
`checkLegalRelease` intentionally retains exactly the four pre-activation issues:
`release_prerequisites_unresolved`, `terms_selection_mismatch`,
`privacy_selection_mismatch`, `release_evidence_incomplete`. This is not legal
activation approval. No requirement, document hash or effective date changed.

The final R is pushed once its local checks pass. **Every required job on that
exact SHA must then be green**, including Legal Artifact Integrity and Frontend
Lint And Build; the server-only binding exception no longer applies. Run/job IDs
and outcomes are in the release-source handoff. The conditional Public Schema
Exposure job is outside `ciGate.REQUIRED`; a skip is not relabelled a pass.
`rel.mjs ci R` repeats this gate at P0; no override or skipped required job.

Independent source/disposable proofs carry from #1824/#1830: migration 30 has
10/10 cases, including 294 unchanged channel/legacy authorization answers,
negative controls, a backend-identity read and rollback/reapply; 070 has 9/9
cases against the actual NOT NULL/default catalog shape. Exact-head CI repeats
the workflow's migration/security proofs. The iPhone candidate's native-picker
success/reversal is #1837, not an installation receipt for R2.2.4. No new device
or live mutation proof is claimed here.

Assembly read-only baseline: `/health` is 200/ok on exact R2.2.3, all 19 workers
ok; remote prod-pin is exact R2.2.3. Railway rejects the stored CLI credential
(`Not Authorized`), so current active deployment/canRollback metadata could not
be independently re-read. `live-baseline.json` and `rollback-api.json` record
this limit. Refresh the operator's Railway login if required at P0, then re-read
before any write. Never substitute a receipt's expected ID for that check.

## P0 — owner-granted direct session, before any write

1. Pin R to this handoff's full SHA. Confirm R's parent is `e7f4c266…`; its diff
   from that parent is only `docs/reports/platform-sweep-2026-10/server/**`.
   Verify all component trees/lock digests against `assembly-inputs.json`, 357
   legal bindings and activationAllowed=false. `rel.mjs` and `ciGate.mjs` are
   unchanged from the reviewed sources.
2. Run `node infra/release/rel.mjs ci R`: all 10 required jobs successful on the
   exact R's push workflows. Record run/job IDs. Stop if missing, red or skipped.
3. Read `/health` and Railway active deployments using the operator's authorized
   login. Expected live SHA = R2.2.3; expected active API deployment (and rollback
   target) = **`51080854-0fe6-44ec-a706-c3ebb9664274`**. Require canRollback=true.
   The verified active deployment is the deploy's prior and rollback target.
   If either source or active deployment differs, stop and reconcile first.
4. Confirm the single guarded trigger uses protected `prod-pin`, and that branch
   still equals R2.2.3. Record the current variables fingerprint and names only,
   never values. This release changes no variables. Never use dashboard Deploy.
5. Record the active worker (expected `8cba9d56-433e-4431-b69b-ceab29cd781c`) and
   confirm it stays unchanged. Record production Vercel deployment for all three
   app hosts; expected web rollback target from the receipt is
   **`dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z`**. Re-read it rather than guessing.
6. Record the latest verified backup/restore-point receipt, local and off-site.
   The migration is non-destructive and row-preserving; no backup purge or restore
   is part of this release.
7. Run prerequisite SQL using `rora_audit_ro`, `BEGIN TRANSACTION READ ONLY`,
   bounded statement timeout; record each query and only catalog facts/counts:
   v4 definition md5 = `24efe4ded642666129bc61c2e184ef2d`; migration-30 marker absent;
   `authorize_owned_media` still calls v4; `media_resolve_verse_v1` exists; capture
   v4 owner, SECURITY DEFINER, search_path and EXECUTE grantees. Confirm the wrapper
   and existing table columns/constraints/RLS/grants are unchanged.
   Count the four known open 070 resource-removal steps, their terminal/open
   states and error-code counts. Full step IDs must come from the pinned 070
   evidence, not guessed UUID suffixes. Separately count their remaining objects.
8. Confirm account 50's test persona/room and authority without changing any real
   membership. Test only the benign generated fixture under this specific grant;
   no account creation, phone account switch, user email or child-safety reason.

## Migration 30 — before API deploy

| File | SHA-256 |
|---|---|
| `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-02_30_room_only_media_binding.sql` | `9f7b486542e9c9c1021358b2afbf89007b2ff269805266762fe028d570c20cce` |
| `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-02_30_room_only_media_binding.rollback.sql` | `732ec10d32ea52d20517754e79aa667d6cb5064ed5efd76e45964dc9d684e19d` |

**Sensitivity:** existing byte-authorization function; owner-preapproved sensitive
class. Listed separately for review even though no rows, RLS or grants change.
The only affected function is `public.authorize_owned_media_v4(uuid,bigint)`.
Four guarded text replacements bind a room-only message through its own room
and sender Verse, retaining all account, block, lifecycle, moderation, containment
and storage gates. A message naming a channel still needs that active channel;
no channel or legacy audience changes. Room-only public rooms admit the Verse owner or an eligible active
Verse member; private rooms additionally require room membership or ownership.

**Locks/data/compatibility:** one transaction, `lock_timeout='5s'`, CREATE OR
REPLACE FUNCTION only. PostgreSQL takes normal function/catalog locks; no explicit
table lock, table rewrite, backfill, data deletion or new retention. Owner,
SECURITY DEFINER, search_path and ACL are preserved. Same signature/result shape;
old R2.2.3 clients and API remain compatible. The 740 client adds no wire version
or endpoint; web/phone version floors are unchanged.

Sha-check both files from R. Apply the forward file once with the existing release
migration identity. It refuses an unexpected preimage or missing/duplicate text
anchor; its marker makes an already-applied run a no-op. On drift, stop; never
edit SQL or loosen the guard in the grant session.

Immediately verify live catalog in READ ONLY: patched definition md5 =
**`0f1a1d8cc0bf1190472b7b4988d2e0ab`**, marker count 4, migration-28 markers retained,
owner/definer/search_path/ACL unchanged; EXECUTE remains postgres/service_role,
not anon/authenticated/PUBLIC. Verify unchanged wrapper and table schema/RLS/grants.
No new table exists, but still record a **D-066 runtime read**: call the actual
backend gateway/RPC under the backend's runtime identity against the benign test
object and demonstrate an authorized answer and denied answer. An admin catalog
query alone does not satisfy this proof. Complete the HTTP byte checks below.

If migration verification fails before API deploy, run the sha-checked rollback
only if its guard accepts, verify the original md5/ACL, and stop the release.

## Deploy and smoke, in order

1. **API:** the guarded GitHub SHA method, from reviewed R:
   `node infra/release/rel.mjs deploy R <verified-active-prior-id> <verified-live-sha>`.
   Expected prior is `51080854…` / `758c6998…`; use the full verified values.
   Require SUCCESS and `/health.deployedSha=R`; fingerprint and unrelated
   deployments unchanged. No worker or separate portal deploy.
2. **Web:** deliberate owner-granted Vercel production deployment from exact R,
   following the prior release's GitHub-sourced path, after the API. The grant
   artifact builds normally with all guards; the local CI-placeholder build is
   validation only and is not deployed. Record deployment ID and source SHA;
   verify rorasocial.com, app.rorasocial.com and www.rorasocial.com point to it.
   Preserve existing legal/interim notices and dates; no legal publication/email.
3. **Smoke and reversal:** use account 50 plus unauthenticated HTTP. Record each
   test ID and reverse only this grant's `[sweep-test]` content.

| Check | Required evidence |
|---|---|
| Health | HTTP 200, deployedSha=R, normal worker/readiness state |
| Room-only image, 732 | Create one generated benign room image in the approved existing test room; confirm persisted room_id set and channel_id NULL. The sender account 50 reads and renders the **server media URL**, not only a blob preview. An active room/Verse member is permitted by the backend runtime authority; anonymous and a confirmed nonmember are refused. Private-room membership still applies. |
| Runtime audience matrix / D-066 | Use only owner-controlled test identities already available. Compare sender/member/nonmember/anonymous authority using the backend runtime identity; record IDs and booleans, no private content. Do not create accounts or change real memberships. If both member/nonmember fixtures are unavailable, stop this smoke item and record the missing proof; never claim a full pass. Both-phone member byte rendering follows at install. |
| Channel/legacy unchanged | Existing benign test channel image retains its authorized/denied answers. No new scope or membership changes. The 294-case disposable comparison is supporting evidence, not a substituted live proof. |
| 070 scheduler | Let the API's normal scheduler claim the **four known open steps**. Read counts until all four are complete and total open resource steps is explained; all four object keys must be absent. No manual row scrub, forced claim or delete. If not complete, record IDs/error-code counts and stop closure. |
| G-0 | Through Cloudflare allowed path works; direct Railway edge protected request returns 403; only the established healthcheck exemption remains |
| Version | Current ios/android floors and updateRequired match P0; no accidental enforcement change |
| Web/legal | Source SHA=R; served privacy/interim notices unchanged; v2 remains noticed, not active |
| Reverse | Delete only the new benign test message through its normal handler; prove content absence and removal outcome. Record inert stage/receipt residue honestly. Do not replay or recreate the iMac's removed post 3508 / stage a3a4f6b7. |

The 070 completion is expected after deploying the API fix, not after redeploying
Python. No API that manually overrides the cleanup checkpoint is proposed.

4. Write the grant receipt, then the owner confirms Backend live bound to R.
   Relay deploy verification is read-only. After deploy-verified, **the owner
   moves protected prod-pin to R**. Both phone roles build/install this same R in
   place under fresh phones-available terms and publish independent receipts.
   They prove the room-only server URL for sender and other member, preserve
   drafts/session and reverse their own test content. Candidate parity #1837
   carries but is not either combined-release install receipt.

## Data-preserving rollback

Record the exact active API and web targets at P0. If the full release must be
reverted after deployment, use this order:

1. Restore the recorded R2.2.3 web deployment (`dpl_Gn6ydk…` expected).
2. Use the guarded Railway rollback path to the P0-verified active prior API
   deployment (`51080854-0fe6-44ec-a706-c3ebb9664274` expected), verify `/health`
   returns R2.2.3 and unrelated deployments/variables stay unchanged.
3. If reverting the authority patch too, apply migration 30's sha-checked rollback
   and verify v4 md5=`24efe4ded642666129bc61c2e184ef2d`, marker absent, ACL unchanged.
   It refuses drift and never changes rows. Its function shape is compatible
   independently of API rollback; migrations 28/29 remain applied.

Rollback30 reintroduces fail-closed room-only image refusal. Rolling back the API
reintroduces the 070 scrub retry for later removals; completed removals/data are
not reconstructed or lost. No SQL replay/backfill, storage restore, credential
change or user email. No worker rollback. Owner reconciles prod-pin to what is
live; never dashboard Deploy, main push, or forbidden targets 446995f5/79b56524/
4d2327da. Any phone rollback is separately planned by the owner without uninstall,
storage clearing or session loss.

## Outcomes still separate

Implemented/reviewed: 732, 070 and 740 source fixes; 740 scoped iPhone candidate
parity passed. Installed/live on combined R: pending this grant and both phone
receipts. Owner accepted/sealed: not claimed. Carried legal, store, deletion and
other register items are not expanded into this grant. P3 portal label 069 stays
outside this assembly. No unreviewed fix is included.

MAIN UI TOUCHED: only the already reviewed owner-approved 740 Main/Look Into
attachment recovery and Main composer failure/retry; Aesthetic discard cleanup
is the reviewed client delta. No UI authored at assembly. Skills used: none.
