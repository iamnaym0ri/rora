# Evolved Architecture Commit Readiness

Date: 2026-09-01

Baseline: `87aaf188eaa48bfa8f18e886a0f554dba5de7ad8` (`origin/main`)

Branch: `main`

Scope: local reconciliation, external documentation archive, validation, and commits only

## Executive Summary

The evolved local architecture has been reconciled into three coherent commits. The
application/runtime commit contains Recommendation V2, Media Gateway, Realtime Gateway,
control/observer/automation/incident planes, the evolved embedding worker and aesthetic
builder, Self-Verse and Discovery work, migrations, tests, frontend changes, and the Admin
surfaces. The infrastructure commit contains the private data-plane, VPS, Railway/Tailscale,
standby, Cloudflare, security, runbook, and current evidence authority. The documentation
commit removes historical nested documentation from Git after preserving it in the actual
external Rora archive.

No push, deployment, credential change, environment-variable change, database mutation,
Cloudflare mutation, Railway mutation, Vercel mutation, Tailscale mutation, or production
cutover was performed in this pass. Managed Supabase remains production primary.

Repository push readiness is **GREEN**. Production deployment readiness is deliberately
**NOT YET GREEN** because the known credential, Media Gateway deployment, Cloudflare, and
private-PG certification work belongs to the explicitly separate post-push sequence.

## Starting Git State

- Branch: `main`, tracking `origin/main`.
- Starting HEAD and upstream: `87aaf188eaa48bfa8f18e886a0f554dba5de7ad8`.
- Index: empty; no pre-existing staged changes.
- Worktree inventory at reconciliation: 298 tracked modifications, 3,575 tracked
  deletions from the incomplete archive pass, and 353 untracked candidates.
- Total status entries: 4,226.
- The worktree contained both the evolved architecture and a partially completed
  in-repository archive. Nothing was discarded as an unexplained deletion.

## Archive Policy Applied

The operator clarified that "archive" means the Rora archive outside the Rora repository.
The canonical archive created by this pass is:

`/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01`

The archive preserves original repository-relative paths under `payload/`. It has a human
index plus JSON and CSV manifests containing the original path, external archive path,
cohort, byte size, and SHA-256 digest. No `docs/archive/` directory remains in the repository.

The final archive verification was performed by re-reading and hashing every payload file:

- 3,612 payload files.
- 292,886,092 payload bytes.
- 3,612 unique original paths.
- 0 missing files.
- 0 size mismatches.
- 0 SHA-256 mismatches.
- All 3,568 tracked documentation deletions are represented in the manifest.

## Documents Archived

The archive cohorts are:

| Cohort | Files | Disposition |
|---|---:|---|
| Historical pass from 2026-08-31 | 1,123 | Reconciled from the incomplete in-repository archive |
| 2026-09-01 report snapshot | 2,477 | Historical non-infrastructure reports and evidence |
| Nested product documents | 11 | Self-Verse, Variant Layer, and product design authority |
| Nested generated document | 1 | `backend-logic/docs/reports/canonical-gap-proposals.md` |
| **Total** | **3,612** | External payload, original paths preserved |

Active references were corrected to the appropriate external Rora archive. A final reference
check found 144 absolute archive references and zero missing targets. Seven stale reference
families that had been pointed at the wrong sibling archive were corrected. The external
archive locator is `docs/EVOLVED_ARCHITECTURE_ARCHIVE.md`.

## Documents Kept Current

- All 16 root-level `docs/` files remain in the active tree.
- The 29 pre-existing current infrastructure reports remain under
  `docs/reports/infrastructure/`; this report becomes the thirtieth.
- `docs/reports/media/media-storage-vector-lifecycle-recon.md` remains current.
- Six active runbooks remain under `docs/runbooks/`.
- Current VPS direct-bind, cleanup, runtime worker/data-access, Railway throughput,
  Cloudflare, private-data-plane, standby, and private-administration authority remains easy
  to locate.
- The Rora Vault remains active; references to archived source documents were reconciled.

Two paths named by the April Admin audit—`docs/privilegePortalManifest.md` and
`docs/full-system-gap-check-2026-03-18.md`—exist in neither Git nor any known external Rora
archive. The audit now labels those references as an **AUDIT MISMATCH** instead of claiming
the files are available.

## Untracked File Dispositions

Every meaningful untracked candidate was assigned a disposition:

- **COMMIT:** evolved backend, frontend, Admin, worker, builder, migrations, tests,
  private-data-plane code, infrastructure, Cloudflare artifacts, runbooks, workflows, and
  current reports.
- **ARCHIVE:** historical nested documentation and the generated canonical-gap report.
- **IGNORE:** Playwright/test-result directories, Python bytecode and `__pycache__`, `.orig`
  files, local virtual environments, and existing package/runtime caches.
- **REMOVE FROM GIT:** the two previously tracked embedding-worker `.pyc` files.

No meaningful source, test, migration, infrastructure artifact, or current report remained
untracked after the three commits.

## Secret Scan

The repository now includes `scripts/security/scan-secrets.mjs`, its regression test, the CI
workflow, and a narrowly fingerprinted local allowlist. The scanner covers credential-bearing
PostgreSQL URLs, Supabase secret keys and service-role JWTs, Anthropic/OpenAI/GitHub/Google/
Stripe key shapes, and reports only redacted locations.

The initial candidate scan emitted eight redacted matches. Each was inspected without printing
the value and proved to be a fixed invalid test fixture, runtime-only connection-string
assembly, documented placeholder, or diagnostic redactor self-test. Each exception is bound to
the file, scanner rule, and SHA-256 of the exact match. No broad pattern or path suppression was
added.

Final results:

- Candidate scan: PASS after the narrow suppressions.
- Scanner regression: PASS, including redacted failure behavior and fake service-role JWT
  detection.
- Final tracked-tree scan: 2,814 text files checked, eight local suppressions applied, zero
  unsuppressed findings.
- No `.env`, raw key file, database dump, backup bundle, or credential-bearing URL was added.

## Code Included

The application commit includes the evolved control-plane and observer architecture,
automation and incident lifecycles, Verse support drawbridge and containment, media and
realtime gateways, internal connector bridge, moderation/privilege hardening, platform
readiness behavior, messaging and membership evolution, generated Admin bundle, frontend
service-error handling, browser realtime client, mobile/aesthetic work, and their supporting
contracts and SQL.

Two stale tests were aligned to implemented source evidence:

- The observer contract now expects all 41 declared observation sources, 15 collectors, and
  no remaining closure gaps.
- The outage-resilience contract now recognizes cache priming through the control-plane
  full-lockdown outcome as well as the two direct emergency-service results.

## Recommendation V2

Committed authority includes:

- `backend-logic/roraArch/contracts/recommendationCandidateV2.js`
- `backend-logic/roraArch/models/recommendationV2Model.js`
- `backend-logic/roraArch/services/recommendationV2Scoring.js`
- `backend-logic/roraArch/services/recommendationV2Service.js`
- the integration, scoring, longitudinal, and candidate contracts
- taste-history and referral/relationship SQL and PostgreSQL proofs
- frontend recommendation utilities and contracts

Recommendation V2 is committed but not deployed. The current Verse recommendation worker
remains necessary for V1 aggregates until V2 is deployed and the V1 consumer is deliberately
retired.

## Media Gateway

Committed authority includes the media contract, opaque reference format, projection layer,
streaming storage adapter, router, server mount, private/live proofs, mechanical migration
contracts, frontend bundle-containment assertion, and media lifecycle report.

The code is locally ready, but production currently still returns raw managed-Supabase Storage
URLs because the evolved deployment is not live. The Cloudflare CDN gate therefore remains
closed until Media Gateway is deployed and `RORA_PUBLIC_MEDIA_ORIGIN` is explicitly set.

## Worker / Builder

Committed worker/builder evolution includes:

- `embed-worker/rora_embed_worker.py`
- `embed-worker/proofs/db_runtime_proof.py`
- `aestheticBuilder/canonical_bundles_101.py`
- the evolved canonical expansion/discovery sources
- backfill, theme-building, research, synthesis, and reauthoring scripts
- worker, database, private-data-plane, and service-topology proofs

The live direct-PostgreSQL stages are still impaired by stale credentials. The prior recon
observed the embedding worker leaving 150 seed jobs pending and the builder crashing with
SQLSTATE `28P01`. This is a post-push configuration repair and private-PG certification item,
not evidence that the committed worker/builder architecture is obsolete.

## Self-Verse / Discovery

The commit preserves Self-Verse media-feature foundation/service logic, vector-safe summaries,
moderation and cross-Verse fail-closed behavior, Discovery Loop ranking, viewer isolation,
exploration behavior, Verse containment, settings declaration, Channel Hub/private attachment
work, resource lifecycle behavior, and frontend surfaces.

Local contracts passed for the media-feature foundation and service, Discovery ranking, Verse
containment, Verse settings, and the broader control-plane Verse-support boundary.

## Infrastructure Authority

Committed infrastructure includes:

- direct tailnet bindings and Tailscale policy history/current authority
- Railway bridge, DNS probe, and performance helpers
- private DNS and Supabase binding/IPv6 Compose overlays
- VPS bootstrap, restore, verification, and storage tooling
- standby manifests, SQL, scripts, tools, and runbooks
- systemd units and installer history
- safe diagnostics and secret scanning
- private-data-plane integration, topology, and performance proofs
- current infrastructure reports and operator actions

The latest certification remains authoritative: direct tailnet bind measured 765 Mbit/s versus
33 Mbit/s through Tailscale Serve, public data ports are blocked, Serve remains disabled, and
managed Supabase remains production primary.

**AUDIT MISMATCH:** `infra/systemd/rora-data-plane.service` and `infra/systemd/install.sh` are
the older repository/package templates, not a byte-for-byte export of the currently certified
VPS unit. They retain the WSL path and historical Serve-enablement behavior, while the latest
VPS report records a strengthened address dependency and disabled Serve. Do not install these
templates over the certified VPS unit without a separate live reconciliation. They are
committed as preserved infrastructure history, not asserted as the live VPS unit.

**PARTIALLY FIXED:** comments in the three Go-helper Dockerfiles falsely claimed immutable
digest pinning even though the `FROM` lines use version-scoped tags. The false claim was
corrected. Binding those bases to reviewed immutable digests remains deferred hardening.

## Cloudflare Artifacts

The following declarative artifacts are committed:

- `infra/cloudflare/cache-rules.json`
- `infra/cloudflare/README.md`
- `infra/cloudflare/purge-runbook.md`

No Cloudflare token is present in Git and no Cloudflare state changed. The CDN certification
remains stopped at its credential/deployment gates: first deploy Media Gateway, then set the
public media origin, create the two least-privilege tokens, apply the committed rules, and run
MISS/HIT/purge/HEAD/Range/query/error/cache-safety certification.

## Validation Results

### PASS

| Validation | Result |
|---|---|
| Changed/untracked JavaScript syntax | 338 `.js`/`.mjs`/`.cjs` files passed |
| Python syntax | 8 changed Python files passed; final infrastructure subset 4/4 passed |
| Shell syntax | 21 changed shell scripts passed |
| Backend syntax command | `npm run check:syntax` passed |
| Frontend production build | Passed; 2,421 modules transformed |
| Frontend private-data-plane bundle assertion | 65 text assets, 6,340,438 bytes, zero forbidden private-origin strings |
| Admin production build | Passed; generated portal distribution refreshed |
| Vitest security/readiness/control contracts | 13 files, 182 tests passed |
| Executable architecture contracts | 22 contract files, 499 checks passed |
| Recommendation V2 | Candidate, integration, longitudinal, and scoring contracts passed |
| Media / Realtime gateways | Gateway and mechanical contracts passed |
| Self-Verse / Discovery | Feature, ranking, containment, and settings contracts passed |
| Standby tools | 16 assertions passed |
| Infrastructure parsing | 6 YAML files, 4 staged JSON files, Node scripts, shell scripts, Python files, and systemd units passed local validation |
| Private DNS Compose | `docker compose config --quiet` passed |
| Secret safeguards | Scanner regression, database-config regression, and final tracked-tree scan passed |
| Archive integrity | 3,612 files fully rehashed; zero missing/size/hash mismatches |

The intelligence-tier verification passed 33 checks using the configured providers and
confirmed non-executable output, evidence references, and credential redaction. It made
provider requests but did not mutate Rora production state.

### EXPECTED ENV BLOCK

- Go is not installed in this environment, so direct `go test`/`go build` for the three helper
  modules could not run.
- Docker is installed but the current user cannot access `/var/run/docker.sock`; a containerized
  Go-build fallback was therefore unavailable.
- The two Supabase Compose files are override-only fragments and cannot validate standalone
  without the upstream self-hosted Supabase Compose file and `RORA_TAILNET_IP`. Their YAML
  syntax, including Compose `!override`, passed.
- The installed Tailscale CLI has no `policy` subcommand. Local policy CLI validation was
  unavailable; prior certification evidence records the applied policy validation.
- Live private-data-plane, PostgreSQL proof, Cloudflare cache, and deployment-dependent suites
  were not rerun because this pass forbids production mutation and accepts unavailable/stale
  live credentials as an environment block.

### AUDIT MISMATCH

`backend-logic npm test` reports 7 passed and 2 failed. Both failures expect a
`backend-logic/migrations/` mirror and files such as `016_rora_rls.sql`; that directory is absent
from both the starting baseline and the evolved tree. The actual evolved SQL lives under
`backend-logic/scripts/sql/`. This is a stale confidence-test inventory, not a new failure
introduced by reconciliation. It was not rewritten because security migration expectations
require a dedicated audit rather than a cosmetic test bypass.

### REAL SOURCE FAILURE

None remained in the locally executable evolved architecture. The two source-aligned contract
drifts found during validation were fixed and rerun green.

## Commits Created

| Commit | Purpose | Diff summary |
|---|---|---|
| `dfbf64d8de9fc3a8d4c07da8c69e9f6ab0577b3b` | Evolved application and runtime architecture | 465 files; +77,072 / -10,095 |
| `e78e1742641cd5acdb25f9c6f7c296b37eeb96b6` | Private data-plane and cutover authority | 136 files; +26,913 / -6 |
| `5b9d5b80a10ef4ea30008d37646ccf93cd29341a` | External historical documentation archive | 3,626 files; +5,855 / -615,752 |

The commit containing this readiness report is intentionally identified by `git log` rather
than embedded in its own contents, because a commit cannot contain its own final object ID.

No commit was pushed. Immediately before this report was written, `main` was three commits
ahead of `origin/main` and the working tree was clean.

## Remaining Working Tree

Before adding this required report:

- `git status --short`: empty.
- Untracked meaningful work: none.
- Staged work: none.
- Branch relation: `main...origin/main [ahead 3]`.

After the report commit, the expected state is again a clean working tree with `main` four
commits ahead. Ignored caches, virtual environments, and test-result directories remain local
and are not part of Git.

## Known Post-Deploy Defects

### Fixed in repository

- Evolved application, worker/builder, Recommendation V2, Media Gateway, Self-Verse/
  Discovery, infrastructure, and Cloudflare authority are committed.
- Observer closure and emergency-cache contracts match the implemented architecture.
- Compiled Python cache files are removed from Git and ignored.
- The external documentation archive is complete and verified.

### Partially fixed / requires deployment

- Media Gateway and provider-origin projection exist in source but are not live.
- Recommendation V2 exists in source but is not live; the V1 recommendation worker remains
  required.
- Cloudflare rules and runbooks exist, but tokens/rules/cache certification are not live.
- Docker helper bases use versioned tags, not immutable reviewed digests.

### Deferred operational defects

- Production `rora` session storage is unhealthy and `/health` returns 503 because the managed
  `DATABASE_URL` credential is stale.
- `adorable-analysis` and `builder` fail direct PostgreSQL authentication; the embedding queue
  and builder cannot recover until credentials are repaired.
- Embedding-worker and builder behavior against the intended private Supavisor transaction path
  still needs certification. Psycopg auto-prepare behavior is a documented compatibility item.
- Production still exposes raw managed-Storage URLs until Media Gateway deployment.
- Unused Vercel `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` constants remain in the
  deployed browser bundle.

### Audit mismatches

- The backend confidence test expects a nonexistent migration mirror.
- Two documents cited by the April Admin audit cannot be found in Git or known archives.
- The repository systemd templates are not the certified live VPS unit and must not overwrite
  it without reconciliation.

## Immediate Operator Actions After Push

1. Repair managed-production `DATABASE_URL` credentials for `rora`, `adorable-analysis`, and
   `builder`.
2. Keep managed Supabase as production primary.
3. Set or verify `RORA_PUBLIC_MEDIA_ORIGIN=https://api.rorasocial.com`.
4. Remove the old unused Vercel `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` variables.
5. Verify evolved production: `/health` green, sessions green, Media Gateway live,
   provider-origin containment live, scraper healthy, embedding worker draining the backlog,
   builder authenticating, and the Verse recommendation worker still healthy.
6. Resume the Claude Opus Cloudflare CDN certification.
7. Certify evolved embedding-worker and builder behavior against the intended private
   PostgreSQL/Supavisor path.
8. Only when every preceding check is green, perform the final managed-Supabase-to-OVH
   cutover under a separately authorized runbook.

Do not use the older repository systemd installer against the certified VPS during these steps
until the template/live-unit audit mismatch is reconciled.

## Push Readiness Verdict

**GREEN — READY_TO_PUSH.**

All meaningful evolved source and infrastructure work is committed; the external archive is
fully verified; root/current infrastructure documentation remains accessible; secret scans are
clean; validation is classified; no meaningful work remains untracked; the commits are
coherent; and no push or deployment occurred.

This verdict authorizes review and a manual Git push only. It is not a declaration that the
known production credential and deployment defects are already repaired.

## Evidence Index

- External archive locator: `docs/EVOLVED_ARCHITECTURE_ARCHIVE.md`
- Archive human index:
  `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/ARCHIVE_INDEX.md`
- Archive JSON manifest:
  `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/manifests/archive-manifest.json`
- Archive verification:
  `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/manifests/verification.json`
- Runtime/worker recon: `docs/reports/infrastructure/runtime-worker-data-access-recon.md`
- Direct-bind certification: `docs/reports/infrastructure/vps-direct-tailnet-bind-certification.md`
- Cleanup authority: `docs/reports/infrastructure/post-certification-cleanup-report.md`
- Railway throughput recon: `docs/reports/infrastructure/railway-tsnet-throughput-recon.md`
- Cloudflare gate: `docs/reports/infrastructure/cloudflare-public-media-cdn-certification.md`
- Media lifecycle recon: `docs/reports/media/media-storage-vector-lifecycle-recon.md`
- Cloudflare declarations: `infra/cloudflare/`
- Private-data-plane authority: `infra/`, `scripts/standby/`, and `tools/standby/`
- Secret scanner: `scripts/security/scan-secrets.mjs`
- Application commit: `dfbf64d8de9fc3a8d4c07da8c69e9f6ab0577b3b`
- Infrastructure commit: `e78e1742641cd5acdb25f9c6f7c296b37eeb96b6`
- Archive commit: `5b9d5b80a10ef4ea30008d37646ccf93cd29341a`
