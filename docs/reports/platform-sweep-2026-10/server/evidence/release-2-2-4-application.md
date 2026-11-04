# PLATFORM-SWEEP release 2.2.4 application receipt

Release: **`77f4db665eb4de6f95fadad6780ce5315615ce01`**. Owner-granted direct operator session on rora-Server, 2 Nov 2026 local / 3 Nov UTC. No product code edits, production variable changes, worker deploy, portal rebuild, legal activation or phone/store actions.

The owner explicitly authorized reading `/home/iamnaym0ri/projects/rora/backend-logic/.env` and proceeding through the additional generated pre-migration channel fixture. That file is read directly; no credential is copied or printed, and its checkout is not modified. The operator clone is `/home/iamnaym0ri/rora-ps-release22/wt`; exact source archive and working evidence are `/home/iamnaym0ri/rora-ps-release224/`.

## Result

**The authorized release sequence is complete through the checked `prod-pin` move. All required checks passed; no rollback occurred. The receipt and evidence are published by the docs-only commit containing this file.**

| Unit | Result | Verified rollback target |
|---|---|---|
| API, deliberate SHA deployment | **`8876b7ef-3b43-4f0b-811d-3d58c1846bdd`**, SUCCESS at 00:28:30Z, exact R2.2.4; guarded deploy PASS 00:28:31Z | **`51080854-0fe6-44ec-a706-c3ebb9664274`**, R2.2.3 |
| Web | **`dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j`**, READY 00:31:02Z, exact R2.2.4, all three hosts and legal-notice checks pass | Promote **`dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z`** |
| Migration 30 | Applied once; live md5 **`0f1a1d8cc0bf1190472b7b4988d2e0ab`**, catalog 19/19 and D-066 pass | Guarded rollback `732ec10d…`, restoring `24efe4de…` |
| Embed worker | **Unchanged: `8cba9d56-433e-4431-b69b-ceab29cd781c`**; no deployment | — |
| 732 | Room-only runtime/HTTP audience pass; sender/member identical server bytes, outsider/anonymous refused; channel answers/bytes unchanged | — |
| 070 | **4 open → 0**, all four scheduler steps complete, all original storage keys absent | — |
| Reversal | Both new messages/objects removed; **13/13** temporary sessions dropped | — |
| `prod-pin` | **`77f4db665eb4de6f95fadad6780ce5315615ce01`**, checked fast-forward, no force | Owner decides any later pin reconciliation |

**Railway after the pin move:** automatic build **`b8551e41-676a-4938-beae-54f6155b63fd`**, same exact R2.2.4, initially reported BUILDING and then finished **SKIPPED**, verified at **00:41:46Z**. The deliberate API deployment **`8876b7ef…`** remains the only active deployment, SUCCESS. No cancellation, dashboard action or rollback was attempted.

## P0 and restore point

Exact-release push workflows: **Rora Baseline Checks `41517625171`**, **Secret Scan `41517625138`**, **Rora Backend Suites `41517625223`**. All **10 required jobs success**, including Legal Artifact Integrity and Frontend Lint And Build. Repeated before write at 00:20:53Z and within guarded API deploy at 00:23:51Z. Individual job IDs are in `p0/providers.json`. Public Schema Exposure Gate is conditionally skipped and outside the required gate, as the proposal specifies; it is not counted as passing.

Verified prior API and rollback target: **`51080854-0fe6-44ec-a706-c3ebb9664274`**, SUCCESS, `canRollback=true`, SHA `758c6998ea84b949c58b2170a53b20fbe8b2620d`. Exactly one API trigger, protected `prod-pin`; remote pin equalled that SHA at P0. API variable fingerprint **`9606481ce9f8bc4e`**, all 13 required names present. Values never printed.

Verified web rollback target: **`dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z`**, READY, exact R2.2.3, all three hosts. The Vercel CLI refreshed its existing login through `whoami` after its cached token expired; no other authentication method was used.

Worker: **`8cba9d56-433e-4431-b69b-ceab29cd781c`**, unchanged, zero triggers. No worker change; 070 runs in the API scheduler.

All component trees, changed-file counts and lock digests match the proposal's assembly inputs. Product tree equals the reviewed client; only server docs sit above the product merge. iOS equals `35b27392`; native Android, portal source/dist, worker and locks unchanged. All three Vercel Git deployment guards false. Legal integrity **357 bindings**, `activationAllowed=false`, effective date **2026-12-02**; exactly the four inherited pre-activation issues remain. G-0 baseline: three protected routes direct 403 / Cloudflare 200, health exemption 200; all 19 workers healthy. Both mobile version floors null / `updateRequired=false`.

Restore point: **`rora-recovery-20261102T041828Z.cms`**, local successful, **261,965,852 bytes / 513 objects**, 7 retained local points. Off-site **copied / verified by download**, same point and size confirmed by listing, 2 off-site points; no review required. Status freshly reread before the first production write. No backup configuration/object/service changed.

## Migration 30

Forward SHA-256 **`9f7b486542e9c9c1021358b2afbf89007b2ff269805266762fe028d570c20cce`**; rollback **`732ec10d32ea52d20517754e79aa667d6cb5064ed5efd76e45964dc9d684e19d`**. Applied the unedited exact-export SQL with `psql -X -v ON_ERROR_STOP=1 -f`, postgres:17 client, the file's own transaction and 5-second lock timeout. Output: `BEGIN, SET, DO, COMMIT`, exit 0.

Live v4 definition md5 changed **`24efe4ded642666129bc61c2e184ef2d` → `0f1a1d8cc0bf1190472b7b4988d2e0ab`**. Four migration-30 markers, all three migration-28 markers retained. Owner postgres, SECURITY DEFINER, `search_path=public`, ACL `{postgres, service_role}` unchanged. Wrapper/resolver unchanged. Before/after catalog fingerprints identical for **382 relations, 3,543 columns, 1,469 constraints, 919 indexes, 164 RLS policies and 208 noninternal triggers**, including ownership/ACL/RLS flags. All catalog reads were READ ONLY, rolled back, as `rora_audit_ro`.

D-066 uses the actual `authorize_owned_media` wrapper as `SET LOCAL ROLE service_role`, READ ONLY / rolled back, on the new benign fixture. Its boolean audience matrix is sender 50=true, active member 28=true, nonmember 30=false, anonymous=false. Real authenticated HTTP to `/media/owned/<id>` agrees: 200/200/404/404, and sender/member bytes have identical SHA-256 and decode as 96×96 images. No admin-only proof is substituted.

## Smoke fixtures and baseline

Only generated gradient PNGs. Existing accounts/surfaces, no membership/visibility changes. Fresh sessions are dropped after each command; no phone session is reused or changed. Detailed action/reversal ledger: `smoke/ledger.jsonl` and `server/social-ledger.md`.

- Channel baseline: account 50, Verse **293**, room **164**, channel **225**, message **`deeb8dc9-3055-4082-9a1a-8c049e8fcc86`**, media **`c731a186-056c-41b8-a0df-d9786de131d1`**. Runtime and HTTP permit only 50 among 50/28/30/anonymous. Author bytes **20,193**, SHA-256 **`e1b30ec08eea64cd0778ed167056b50422a7c3cc9885f1806eb480f5b63a243d`**. Both runtime and HTTP results are byte-identical before/after migration 30.
- Room-only: account 50, existing Verse **219**, room **73**, message **`b18edb38-073d-462b-9273-caee0a2d583c`**, media **`df724610-9fa6-48e5-ae27-f740cfa97ef1`**. Persisted `channel_id=NULL`, sender persona **294**. Member 28 has an existing active membership; 30 has none. Author/member bytes **19,537**, SHA-256 **`01420922ec34e568a646fb84454b27444ff7e3e0d574ef2b4089d2df7041c405`**. Both images passed normal admissions and became visible; no moderation override.

Operator harness correction: the stage endpoint correctly returned **201 / stored**. The initial harness expected only 200 and stopped before Send. The harness was corrected to accept the existing contract, confirmed that original stage through the status endpoint, and sent it once. **No file was uploaded again, no duplicate message was created, and no product code changed.** One transient syntax error during the harness refactor was caught before execution. This is a harness mismatch, not a product failure.

070 baseline: all four pinned resource steps open, `media_cleanup_failed`; all resources deleted, retained their storage pointer pending scrub, all four original storage objects absent and fences removed. Original key fingerprints recorded for independent absence verification after the API clears the row pointers. No forced scheduler claim, manual scrub or row update.

## API, web and final smoke

API used the exact-export `infra/release/rel.mjs deploy R <verified prior> <verified prior SHA>` guarded method. CI was repeated inside the tool; prior active/canRollback, healthy prior SHA and exact protected-branch trigger were checked again. One deliberate deployment triggered at 00:23:53Z and reached SUCCESS at 00:28:30Z. API variables fingerprint **`9606481ce9f8bc4e`** and unrelated service deployments stayed unchanged. No worker change; existing portal dist remained in the API, with no portal rebuild.

The one-POST, Git-sourced web tool was started immediately after API PASS; Vercel created **`dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j`** at 00:28:45Z, READY at 00:31:02Z. `gitSource.sha` is exact R2.2.4. `rorasocial.com`, `app.rorasocial.com`, `www.rorasocial.com` all map to it. Passive browser verification passed on **all three**: `/privacy` contains both interim sections with hashes `4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7` (backups) and `254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170` (safety checks); served HTML and rendered views agree. Upcoming-v2 privacy still carries the backup notice. Legal v2 remains noticed, not activated.

Post-deploy runtime and HTTP audience checks repeated at 00:31:38–00:31:41Z with the same results and byte hashes. The live channel's complete four-viewer matrix and byte evidence match the pre-migration baseline exactly. Both generated messages were deleted through the normal handler (HTTP 200) at 00:32:26/00:32:28Z. For each: message rows **0**, stored objects **0**, media URL **404**. Scoped final residue read: **2 published stages, 2 consumption rows, 2 done/completed prescreen jobs, 2 released admissions**, all inert receipts; no image bytes remain. **13 sessions minted / 13 dropped / 0 drop failures**. The internal consumption table refused direct service_role SELECT as designed; its residue count used the authorized privileged READ ONLY connection. No grant was changed and D-066 still used the real service_role authority.

The four pinned 070 steps completed automatically during API startup:

| Resource | Completed UTC | Final state |
|---|---|---|
| `c51ea882-0965-5ad6-a0ce-51f90633e169` | 00:28:22.904Z | Complete; no last error |
| `44838202-05a9-51d7-b465-a419df5ee0d2` | 00:28:23.168Z | Complete; no last error |
| `46b2756c-a178-5375-88db-97596f84b2bf` | 00:28:23.423Z | Complete; no last error |
| `86be813c-44de-5f2d-8c5f-9cfbd089d0ba` | 00:28:23.658Z | Complete; no last error |

All four rows have scrubbed title/pointers and retain `storage_access_mode=private`. **Total open resource-removal steps 0**; original key fingerprints independently find **0 storage objects** after pointers are gone, all four fences remain removed. No manual claim, scrub or row update occurred.

API logs from 00:28:21 to 00:33:11Z: **182 lines**, provider severity info, zero provider ERROR/WARN. There are **0** hits for `media_cleanup_failed`, `Media cleanup will retry`, `23502`, `23514`, or `authorize_owned_media`; 12 cleanup heartbeats. Eight generic `Media cleanup retry required` summaries are recorded rather than hidden; they do not contradict the verified zero open resource steps and completed four target steps. No per-step Reader cleanup failure was observed.

G-0 after deployment: all three protected paths direct **403 `origin_not_allowed`**, Cloudflare **200**; established health exemption remains. Latest health read at 00:41:33Z: **200 / ok**, exact R2.2.4, Supabase/sessionStore/Redis healthy, **18/18 reported workers ok** (initial startup 17, before poller; drift had not yet reported its first tick). ios/android minimum versions remain null, `updateRequired=false`. `smoke/completion-gate.json` at 00:35:15Z records all 13 completion checks passed before the pin move.

## `prod-pin` move and Railway result

Fetched `prod-pin` and `server/platform-sweep-22-r` using the owner's SSH agent. Checked remote pin exactly `758c6998ea84b949c58b2170a53b20fbe8b2620d` and ancestry to R2.2.4; the guard printed **`fast-forward ok`**. Pushed only `77f4db665eb4de6f95fadad6780ce5315615ce01:refs/heads/prod-pin`, without force. Push succeeded, and `git ls-remote` printed exact R2.2.4.

Railway created **`b8551e41-676a-4938-beae-54f6155b63fd`** at **00:35:25.548Z**, source exact R2.2.4 / branch prod-pin. It was **BUILDING** on the initial and 00:36:31Z reads, while manual deployment **`8876b7ef…`** remained SUCCESS. Per the grant's express exception it was left untouched. At **00:41:46Z** the deployment-specific read confirmed **SKIPPED**. The 00:41:33Z service read shows deliberate deployment **`8876b7ef…`** as the only active API deployment, SUCCESS. The worker, one API trigger and variable fingerprint remain unchanged. Detailed observations are in `deploy/rail-after-pin*.json` and `deploy/pin-trigger-final.json`; no cancellation, manual deploy or rollback occurred.

## Scope and disposition

- **Fixed and live:** 732 room-only image authority and 070 cleanup completion, proven above.
- **Reviewed client deployed:** 740 bounded uploads/recovery and #300 discard cleanup are in exact-R web/API release inputs; their iPhone candidate proof and CI carry. Combined-release phone installation and native proof are the owner's later gate/relay steps, outside this operator grant.
- **Deferred as specified:** 069 portal label; no portal rebuild, store build, phone action or gate confirmation by this session.
- **Audit mismatches recorded:** staged-upload HTTP 201 was an operator-harness expectation error and was corrected without resend; Railway initially started a build on the authorized pin push, which subsequently finished SKIPPED without intervention.
- No product code edit, production variable change, worker deploy, legal activation, re-check disablement, backup change, user email, push to main, forced push, relay-service action or shared-checkout modification. Only the owner-supplied credential file in the legal checkout was read.

Rollback order if required: promote the P0 web deployment, guarded API rollback to `51080854…`, then migration 30's guarded rollback only if authority must revert. That SQL restores the old function exactly and reintroduces room-only image refusal; API rollback restores the 070 retry bug for future removals, without reconstructing completed removals. No forbidden rollback targets.

Publication verification: all 357 legal bindings still match, `activationAllowed=false`, and the four expected pre-activation readiness issues are unchanged. A known-credential and token-pattern scan of the intended receipt, evidence and ledger found no secrets; JSON/JSONL evidence parsing, tool hashes and `git diff --check` passed. Only server documentation paths are committed.

Earlier authentication/path stops are preserved in `release-2-2-4-application/preflight-notes.md`. Published evidence and hash-checked/retargeted tools are in the sibling `release-2-2-4-application/` directory; the original exact source archive and working evidence remain at `/home/iamnaym0ri/rora-ps-release224/`. Receipt publication is docs-only on `server/platform-sweep-22-r`, never main or a second pin move. The grant overrides the proposal's older pin sequencing: this operator moved the pin after smoke and before publishing this receipt. Owner gate confirmation, relay verification and phone installs remain separate follow-up work, not unexecuted operator steps.
