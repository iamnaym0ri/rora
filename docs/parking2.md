Rora Evolved Architecture Commit Program

Codex Execution Brief — Reconcile Working Tree, Archive Historical Docs, Commit All Evolved Work, STOP Before Push

Executor: Codex
Mode: Repository reconciliation + commit preparation.
Hard stop: DO NOT PUSH.

The operator has spent roughly the last week evolving Rora entirely in the local working tree while production continued to run an older deployed revision. The private data plane, VPS migration, Railway/Tailscale path, worker recon, Media Gateway, Cloudflare preparation, Recommendation V2, and related application/infrastructure work now need to be committed coherently so the operator can review and push the evolved state.

This pass should make the repository push-ready.

It should not attempt another architecture redesign. It should preserve all meaningful evolved work, including Recommendation V2.

0. Operator Intent — LOCKED

The operator explicitly wants:

ALL meaningful evolved architecture/code from the recent working-tree period
    ->
committed and ready to push

INCLUDING:
    Recommendation V2
    Media Gateway
    worker evolution
    builder evolution
    private-data-plane application changes
    Self-Verse / Discovery work
    current infrastructure code/runbooks
    Cloudflare configuration artifacts
    current tests/contracts
    current migrations/schema work

Do not exclude a real feature merely because it is not yet deployed or fully exercised in production.

Production defects will be resolved after deployment, once the evolved code is running against the still-managed production database.

The purpose of this pass is convergence of source control, not another week of local-only polishing.

1. Hard Safety Rules

Do NOT:

push
force-push
rewrite remote history
change Railway variables
redeploy Railway
touch Vercel
touch Cloudflare live configuration
touch Tailscale live policy
touch OVH live configuration
modify production database
run migrations against production
change managed Supabase
rotate credentials
delete live services

Repository mutations and local file moves/commits are allowed.

2. Read Current Authority Before Mutation

Read the recent authoritative reports and current git state before staging anything.

At minimum inspect:

docs/reports/infrastructure/vps-direct-tailnet-bind-certification.md
docs/reports/infrastructure/post-certification-cleanup-report.md
docs/reports/infrastructure/runtime-worker-data-access-recon.md
docs/reports/infrastructure/cloudflare-public-media-cdn-certification.md
docs/reports/infrastructure/railway-tsnet-throughput-recon.md

Also inspect:

git status --short
git status
git diff --stat
git diff
git ls-files --others --exclude-standard

Record the starting branch, HEAD, upstream, and worktree state in the final report.

Do not assume untracked means disposable.

3. Preserve The Evolved Architecture — Commit It

The following categories are expected to be real work and should be included unless direct evidence shows they are accidental/generated junk:

Media Gateway / media projection
backend containment changes
Recommendation V2
Self-Verse / Discovery evolution
Variant Layer / current backend architecture work
embedding worker evolution
builder evolution
scrapper evolution
worker/runtime support changes
database migrations / SQL
private-data-plane bridge/config code
VPS bootstrap/runbooks
Cloudflare configuration artifacts
tests / contract tests / performance harnesses that remain useful
health / observability / runtime safety work
current README/runbook/architecture docs

Recommendation V2 is explicitly IN SCOPE FOR COMMIT.

Do not park it merely because live production still uses V1 today.

Likewise, newer worker/builder code belongs in source control even though their live deployments are older and currently credential-broken.

4. What Must Stay OUT Of Commits

Exclude only things that are genuinely not repository source/history:

.env files
API keys
database passwords
JWT values
Tailscale auth keys
Cloudflare tokens
private SSH keys
credential-bearing URLs
temporary credential files
node_modules
build output
coverage output
test result blobs
cache directories
temporary benchmark payloads
raw DB dumps
raw Storage migration bundles
VPS transfer bundles
scratch files
editor backups
OS metadata
transient logs
one-off temp files

Do not remove useful reproducible test scripts just because they were created during benchmarking.

Distinguish:

test harness source          -> COMMIT if useful/reproducible
test output / generated data -> EXCLUDE

5. Secret Scan Before Staging

Before creating commits, scan the entire commit candidate set for secrets.

Use the repository's existing secret-scan tooling where available.

Also inspect newly added/untracked files for:

postgresql://
postgres://
SUPABASE_SERVICE_ROLE_KEY=
SERVICE_ROLE_KEY=
JWT_SECRET=
TS_AUTHKEY
CF_API
CLOUDFLARE_API
PRIVATE KEY
DATABASE_URL=
password=
apikey=
authorization:
bearer

Context matters: variable names and placeholders are fine; live values are not.

If a real secret is found:

do not stage it;

remove/redact it from the file if the file itself is legitimate source;

report the finding without printing the secret;

continue once the candidate set is clean.

Do not perform broad credential rotation in this pass.

6. Documentation Archive Policy — FOLLOW THIS EXACTLY

The operator's archive rule is:

Any reports or documents that do not deal with the infrastructure work and are not at the root of the docs/ folder should go to archive.

Interpretation:

KEEP at current location

docs/<root-level documents>

Root-level docs/ files remain where they are, regardless of topic.

Also KEEP the current infrastructure documentation/report structure needed for the active data-plane/CDN/cutover program, especially:

docs/reports/infrastructure/**
current infrastructure runbooks
current infrastructure architecture docs
current cutover/runtime connectivity authority

ARCHIVE

Nested reports/documents outside the root of docs/ that are not part of the active infrastructure program.

Examples conceptually:

old feature-phase reports
completed recipe reports
old Variant Layer phase reports
superseded product implementation reports
historical Self-Verse execution reports
old one-off audits/recons unrelated to current infrastructure

Do not delete them.

Move them into a coherent archive hierarchy under docs/archive/, preserving enough path/topic context to locate them later.

Suggested shape where useful:

docs/archive/variant-layer/
docs/archive/self-verse/
docs/archive/recipes/
docs/archive/product-phases/
docs/archive/legacy-reports/

Do not mechanically flatten hundreds of documents into one folder.

Preserve filenames unless collisions require a safe topic prefix.

7. Infrastructure Docs That Must Remain Easy To Find

Do not archive the current infrastructure authority needed for the next phases.

Keep current:

VPS direct-bind certification
post-certification cleanup
runtime worker/data-access recon
Cloudflare CDN current report/artifacts
Railway/Tailscale throughput recon
private administration runbook
runtime failover/cutover manifests
Tailnet policy authority
VPS bootstrap/config
Cloudflare README/rules/purge runbook

Older superseded infrastructure reports may remain in infrastructure if they form the evidence chain.

Do not over-archive the infrastructure history if current reports reference it.

The operator's archive request is aimed primarily at non-infrastructure nested documentation clutter.

8. Archive Pass Must Be Git-Safe

Use git mv where possible for tracked documents.

For untracked docs that are legitimate history:

create destination;

move them cleanly;

ensure final paths are intentional.

After the archive pass verify:

git status --short

and make sure no documents were accidentally deleted rather than moved.

If references to moved docs exist in active root/infrastructure docs, update those references only where necessary.

Do not spend the pass rewriting every historical link in archived material.

9. Reconcile Untracked Work

Every untracked source file must receive one of these dispositions:

COMMIT
ARCHIVE
IGNORE
DELETE AS ACCIDENTAL

The default for meaningful Rora source/code from the recent work period is:

COMMIT

Important known examples expected to be committed:

backend-logic/mediaArch/**
Recommendation V2 model/service files
new worker/runtime files
current Cloudflare infra artifacts
new tests/contracts
new SQL/migrations

Do not leave meaningful evolved architecture untracked at the end.

10. Current Known Production/Working-Tree Drift — Preserve The Newer Source

Do not revert local code merely to match production.

Known drift includes:

production rora revision is older than local
production embedding worker is older than local
production builder is older than local
Recommendation V2 exists locally but not live
Media Gateway exists locally but not live
Cloudflare config exists locally but not applied

This pass should converge Git toward the new evolved local authority, not toward old production.

Production catches up after the operator pushes.

11. Do Not “Fix” Current Production Credentials In Git

Known live issues include stale DATABASE_URL credentials for:

rora
adorable-analysis
builder

Those are deployment configuration problems.

Do not embed replacement connection strings or passwords into the repository.

The operator will perform credential repair immediately after the push.

Likewise, do not switch:

SUPABASE_URL
DATABASE_URL

to OVH in committed production env files.

Final endpoint cutover remains a later explicit phase.

12. Current Runtime Architecture To Preserve

The committed source should remain compatible with this final intended topology:

HTTP/Supabase consumers:
    rora
    scrapper
    verse rec worker
        ->
    Railway private gateway bridge
        ->
    OVH :8000


Direct PostgreSQL consumers:
    rora session store
    adorable-analysis
    builder
        ->
    Railway private PG bridge
        ->
    OVH Supavisor :6543


Redis:
    Railway-local

Do not introduce a third database transport.

Do not expose raw PostgreSQL :5432.

13. Preserve Verse Recommendation V1 + Commit V2

Current runtime recon proved:

Verse rec worker
    = ACTIVE_REQUIRED for deployed V1

Recommendation V2 is newer local work and should now be committed.

Therefore source control should contain both:

V1 compatibility/current path
V2 implementation

Do not delete or disable V1 as part of this commit pass.

Do not force V2 activation unless current local code already intentionally integrates it.

The goal is to commit the evolved code exactly as designed locally, not to invent a new runtime toggle during cleanup.

14. Preserve Builder / Embedding Worker Evolution

Commit the current evolved worker and builder source.

Do not revert them to the older Railway deployments.

Known live defects:

adorable-analysis -> PostgreSQL auth failure
builder            -> SQLSTATE 28P01

are credential/deployment issues.

Do not misclassify these as source reasons to exclude the evolved worker/builder.

15. Self-Verse / Discovery Work

Commit the current Self-Verse/Discovery code, schemas, tests, and contracts that are part of the recent working-tree evolution.

Current runtime recon found the live Self-Verse media processor incomplete operationally:

pending jobs exist
0 target features
0 clusters
no scheduled production processor found
Discovery ranking default-off/gated

This is a future operational/product defect, not a reason to discard source work.

Do not fabricate a scheduler in this commit pass.

Commit the current designed state.

16. Media Gateway Is Mandatory In The Commit

Cloudflare is currently blocked because production does not contain the Media Gateway.

Ensure the commit includes the complete intended Media Gateway implementation and server mount, including relevant:

backend-logic/mediaArch/**
server.js mountMediaGateway integration
media projection logic
signed opaque references
Range/HEAD/conditional support
provider-origin containment
tests/contracts
RORA_PUBLIC_MEDIA_ORIGIN support

Do not set the live Railway variable here.

The operator/next deployment phase will set:

RORA_PUBLIC_MEDIA_ORIGIN=https://api.rorasocial.com

in Railway.

17. Cloudflare Artifacts Must Be Committed

Include the prepared declarative/documentation artifacts:

infra/cloudflare/cache-rules.json
infra/cloudflare/README.md
infra/cloudflare/purge-runbook.md

plus any legitimate current tests/scripts generated for Cloudflare certification.

No Cloudflare token belongs in Git.

18. Infrastructure Authority Must Remain Reproducible

Commit durable infrastructure changes made during the VPS/data-plane program, including current:

Tailnet policy authority
bridge code
MTU default/guard
VPS bindings
VPS IPv6 config
VPS bootstrap
systemd/runbook changes
public SSH closure guard
private administration docs
runtime failover manifests
health tooling

Do not commit live-machine-generated state that belongs only on the VPS.

19. Test / Validation Pass Before Commit

Run the broadest practical local validation that does NOT require production mutation.

Prefer existing tests/contracts and syntax checks over inventing new work.

At minimum, where applicable:

backend test suites
private-data-plane contracts
Media Gateway tests
Recommendation V2 contracts
Self-Verse contracts
Discovery contracts
worker Python compile/syntax
builder syntax
scrapper syntax
Verse rec worker syntax
bridge Go tests/build
secret scan

Do not block the commit because:

production credentials are currently stale;

a test requires unavailable live secrets;

a runtime integration requires deployment.

Classify results:

PASS
EXPECTED ENV BLOCK
REAL SOURCE FAILURE

If a REAL SOURCE FAILURE clearly comes from the evolved work and has a safe local fix, fix it.

Do not turn this commit pass into a new multi-day feature cycle.

If a nontrivial defect remains, commit the evolved work only if the code is intentionally part of the current architecture and report the defect prominently for immediate post-deploy resolution.

20. Commit Strategy

Prefer a small number of coherent commits rather than one enormous undifferentiated dump.

Recommended structure:

Commit A:
    Evolved Rora architecture/application/runtime code
    Media Gateway
    Recommendation V2
    worker/builder evolution
    Self-Verse/Discovery
    migrations/tests

Commit B:
    Private data plane / VPS / Railway / Cloudflare infrastructure authority
    runbooks/manifests/config

Commit C:
    Documentation archive/reorganization

Adjust boundaries if the actual worktree makes another grouping cleaner.

Do not create dozens of tiny commits.

Do not squash existing history.

Use clear commit messages that explain architecture-level intent.

21. Before Each Commit

Inspect:

git diff --cached --stat
git diff --cached

Confirm:

no secrets;

no temp files;

no raw dumps;

no accidental deletions;

no unrelated machine-local state.

Then commit.

22. After All Commits — Worktree Reconciliation

At the end:

git status --short

Every remaining change must be explicitly explained.

Ideal result:

clean working tree

Acceptable result:

only deliberate local-only ignored/uncommitted artifacts

There must be no unexplained meaningful architecture work left untracked.

23. NO PUSH — HARD STOP

Do not run:

git push

Do not trigger deployment intentionally.

The operator wants to review the final commits and then push manually.

If repository hooks or automation would auto-push, do not invoke them.

24. Produce A Push-Readiness Report

Write:

docs/reports/infrastructure/evolved-architecture-commit-readiness.md

Keep this current infrastructure report out of archive.

Required sections:

Executive Summary
Starting Git State
Archive Policy Applied
Documents Archived
Documents Kept Current
Untracked File Dispositions
Secret Scan
Code Included
Recommendation V2
Media Gateway
Worker / Builder
Self-Verse / Discovery
Infrastructure Authority
Cloudflare Artifacts
Validation Results
Commits Created
Remaining Working Tree
Known Post-Deploy Defects
Immediate Operator Actions After Push
Push Readiness Verdict
Evidence Index

25. Immediate Operator Actions To Record For After Push

The report should remind the operator that once the commits are pushed/deployed, the intended immediate sequence is:

1. Repair managed-production DATABASE_URL credentials:
       rora
       adorable-analysis
       builder

2. Keep managed Supabase as production primary.

3. Set/verify:
       RORA_PUBLIC_MEDIA_ORIGIN=https://api.rorasocial.com

4. Remove old unused Vercel:
       VITE_SUPABASE_URL
       VITE_SUPABASE_ANON_KEY

5. Verify evolved production:
       /health GREEN
       sessions GREEN
       Media Gateway live
       provider-origin containment live
       scraper healthy
       embedding worker drains backlog
       builder authenticates
       verse rec worker remains healthy

6. Resume Claude Opus Cloudflare CDN certification.

7. Certify evolved embedding/builder behavior against the intended private PG/Supavisor path.

8. Once everything is GREEN:
       final managed Supabase -> OVH cutover

Do not perform these actions in this Codex pass.

26. GREEN Criteria

Return GREEN only if:

all meaningful evolved source work is committed;

Recommendation V2 is committed;

Media Gateway + server mount are committed;

evolved worker/builder code is committed;

Self-Verse/Discovery work is committed;

durable private-data-plane infrastructure is committed;

Cloudflare artifacts are committed;

nested non-infrastructure docs are archived according to operator policy;

root-level docs/ files remain in place;

current infrastructure docs/reports remain easy to find;

no real secret is committed;

raw migration/backup/temp artifacts are excluded;

validation has been run and classified;

no unexplained meaningful work remains untracked;

commits are coherent and reviewable;

no push occurred.

27. STOP

After commits + readiness report:

STOP.

Print:

READY_TO_PUSH

only if the repository is genuinely push-ready.

Do not push.