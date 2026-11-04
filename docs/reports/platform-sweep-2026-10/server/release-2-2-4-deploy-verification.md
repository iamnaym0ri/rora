# Release 2.2.4 deployment verification

Execution `server-mvzyzdx1-v03vc`, owner input #1840. Release under review:
`77f4db665eb4de6f95fadad6780ce5315615ce01`; application receipt:
`501558f6610e4b4af9cbb68da870d4a1c52a9d6d` on `server/platform-sweep-22-r`.

**Partially verified; deploy-verified is withheld for two missing operator reads.**
The observed API, web and database checks pass. No observed product mismatch,
production write, build, deployment, variable read/change, user email, account
session creation, social action or phone action occurred in this verification.
The exact-source CI and independent reviews carry from #1839; no historical
suite was rerun. Skills used: none. MAIN UI TOUCHED: none.

## Completed independent checks

All four release-source artifact hashes match. The fetched application receipt
is a docs-only child of the release. Its source and live-grant evidence are kept
separate from this turn's fresh reads. Evidence is in
`evidence/release-2-2-4-verification/`; each database query is recorded there.

| Surface | Fresh observation |
|---|---|
| API health | HTTP 200 / ok, exact release SHA, healthy Supabase/session store/Redis, **19/19 workers ok**, including drift and media recheck |
| Known content | ready; Arachnid enabled; PhotoDNA slot unconfigured; evidence key present, store ready, alert route present. No secret values read |
| G-0 | All three protected paths direct-edge 403 `origin_not_allowed`, Cloudflare 200; established health exemption 200 |
| Auth/version | Apple available=true; both mobile minimum versions null and updateRequired=false |
| Anonymous bytes | Both receipt fixture URLs return 404, including room-only media `df724610-9fa6-48e5-ae27-f740cfa97ef1`. These fixtures were removed during the grant; this is a fresh denial proof, not a fresh positive audience proof |
| Web metadata | `dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j` READY on exact R; rorasocial.com, app.rorasocial.com, www.rorasocial.com all point to it. Prior `dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z` remains READY on R2.2.3 |
| Branches | prod-pin exact R; main unchanged at `b4642c052118e47f296f9373b494e0deb673d1ae`. Neither branch was pushed |
| Legal artifacts | 357 source bindings valid, activationAllowed=false, effective date 2026-12-02; four expected pre-activation readiness issues unchanged |

The passive privacy/upcoming-policy check passed on all three hosts and records paragraph hashes in
`v-verify.json`; it reads ordinary public pages without signing in. Expected
interim paragraph hashes remain backups `4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7`
and safety `254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170`.

## Live catalog and aggregate counts

Every fresh SQL query used the dedicated `rora_audit_ro` identity with
`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`, bounded statement timeout and
ROLLBACK. No privileged fallback or backend .env was used.

Migration 30's v4 definition md5 is the reviewed
`0f1a1d8cc0bf1190472b7b4988d2e0ab`: four migration-30 markers, three retained
migration-28 markers, postgres owner, SECURITY DEFINER, search_path public,
EXECUTE only postgres/service_role. Wrapper delegates to v4 and is unchanged.
Ten catalog groups match the grant receipt exactly. This includes **382
relations, 3,543 columns, 1,469 constraints, 919 indexes, 164 policies and 208
triggers**, with their ownership, ACL and RLS metadata. Migration 29's constraint
and trigger fingerprints and earlier catalog objects therefore carry unchanged.

Aggregate helpers show **4 total removal steps, 4 completed, 0 open**, so no new
open failing step is present. All 17 essential-worker error codes are NULL.
The four pinned IDs and original-object absence are independently reconciled
against the live-grant receipt (all four completed, no last error, original
objects count zero). This turn does not repeat privileged per-ID or storage-key
reads. Active withholds **0** (total 0, released 0). One recheck-control row exists;
that count does not establish its mode. The next_attempt_at populated count is
not an error count and is not treated as one.

## D-066 and grant smoke evidence

`receipt-checks.json` validates 13 receipt checks and hashes each supporting
artifact. D-066 was executed in the granted session under **service_role**, READ
ONLY / rolled back, using the real `authorize_owned_media` wrapper. Room audience:
sender50=true, member28=true, nonmember30=false, anonymous=false. HTTP agreed
200/200/404/404; sender/member bytes and 96x96 dimensions matched. Channel runtime
and HTTP matrices and bytes match the pre-migration baseline. The fresh catalog
matches that same post-deploy body and ACL.

Both generated messages were reversed by the operator, their objects absent,
and 13/13 temporary sessions dropped. No replacement content or session was
created here. Positive runtime/audience proof is **carried live-grant evidence**;
fresh anonymous refusal is separately recorded. Combined-release phone proof
and installation remain pending.

## Missing reads — owner action, not a product verdict

1. **Railway CLI login: `Not Authorized`.** The metadata-only query read no
   variables and performed no mutation. Current unique active API deployment,
   unchanged worker and rollback availability could not be independently read.
   The receipt says API `8876b7ef-3b43-4f0b-811d-3d58c1846bdd`, worker unchanged
   `8cba9d56-433e-4431-b69b-ceab29cd781c`, pin-trigger build `b8551e41` SKIPPED.
   These are receipt observations, not successful fresh metadata reads. Required
   rollback chain remains `51080854 -> 3cd52db2 -> e5fde932 -> f2b5aab7`; availability
   must be read with restored Railway authentication.
2. **Current recheck mode is UNKNOWN.** The audit role has neither SELECT on
   `media_recheck_control`, EXECUTE on `media_recheck_status_v1()`, nor membership
   in service_role. The healthy scheduler alone does not prove ON. The grant
   receipt says no disablement, but supplies no explicit current mode result.
   Do not weaken grants or read the prohibited backend credentials to fill this.

Owner action: refresh the Railway CLI login for rora-Server, and provide a
recorded operator read-only result of
`SELECT mode FROM public.media_recheck_control WHERE singleton` (inside READ
ONLY, rolled back), or the existing runtime status RPC through an authorized
read-only path. Then **admin retry server server-mvzyzdx1-v03vc**. No environment
change, migration or deployment is requested.

On retry, read this checkpoint first. Carry these unchanged checks; re-read the
missing Railway metadata and recheck state, plus current health/currency before
publishing. Do not replay the grant, its smoke, removal or phone actions. Pinboard
PS-3.11 remains in_progress. This report does not close the release or authorize
phone installation by itself.
