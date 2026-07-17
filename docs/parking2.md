# Rora Variant Layer — Phase 3 Independent Final Certification Audit

## 0. Assignment

You are the independent certification auditor for Rora Variant Layer Phase 3.

Phase 3 has already been implemented, migrated, deployed and live-certified by a different executor. That executor produced a final closure report recommending GREEN. Your job is not to repeat its implementation or assume its conclusions are correct.

Your job is to attempt to disprove the GREEN recommendation by comparing:

1. the binding architecture and decisions;
2. the current repository and Git state;
3. the actual deployed backend and frontend;
4. current production database truth;
5. the final closure report’s claims;
6. the available test and operational evidence.

This is an adversarial, evidence-based audit. Treat every important conclusion in the closure report as a claim requiring independent verification.

Do not make architectural decisions. Do not fix discovered problems. Classify and report them so the implementation captain and product owner can decide what happens next.

---

# 1. Execution Mode and Authority

## 1.1 Mode

Repository/runtime/deployment/production: **STRICTLY READ-ONLY**.

The only authorized repository write is exactly one audit report:

`docs/reports/self-verse-variant-layer/phase-03-independent-final-audit.md`

Do not create, modify, delete, rename, format, revert or commit any other file.

Temporary investigation output may be written under `/tmp` only and must not contain credentials, session cookies, private configuration, Supabase tokens or production payloads.

## 1.2 Explicitly forbidden

Do not:

- apply migrations;
- modify production data;
- call production mutation, creation, rollback, migration or fallback routes;
- run a “dry-run” production POST unless it is conclusively impossible to write and absolutely necessary—in preference, do not call it;
- toggle Railway, Vercel or Variant Layer flags;
- enable or disable maintenance;
- deploy backend or frontend code;
- push, pull, fetch, merge, rebase or commit;
- modify Git refs;
- archive, restore or delete any Verse;
- alter the test Verse;
- repair repository files;
- revert `docs/parkingLot.md`;
- create a new authenticated owner session;
- ask the user for a password;
- read, print or reproduce any credential, session cookie, token or secret;
- execute the temporary `rora_login.sh` helper;
- recreate `~/rora_pw.txt`;
- print `.env` contents;
- expose private Verse content or owner data in the report.

If a credential or token-bearing file is found, record only:

- its path;
- whether it is tracked, untracked or modified;
- the category of secret;
- whether it appears in Git history.

Never record the secret value.

## 1.3 Emergency rule

If read-only evidence reveals an active P0—ongoing data corruption, public unauthorized write access, exposed durable credentials or active mutation of protected Verses—stop normal auditing and report the finding immediately.

Do not change production yourself. Recommend restoring maintenance, but leave that decision/action to the product owner.

---

# 2. Binding Context — Read Before Investigating

Read these in order:

1. `docs/variant-layer-docs/variantContext.md`
2. `docs/blueprint.md`
3. `docs/variant-layer/DECISIONS.md`
4. `docs/parking3.md`
5. `docs/reports/self-verse-variant-layer/phase-03-post-cutover-confirmation-recon.md`
6. `docs/reports/self-verse-variant-layer/phase-03-checkpointB-PROGRESS.md`
7. `docs/reports/self-verse-variant-layer/phase-03-recovery-finalization-closure-report.md`
8. Phase 1 closure report.
9. Phase 2A, 2B and 2C reports.
10. Any Gate M/N security report, migration manifest or Phase 3 inventory referenced by the closure report.

If a nominated path differs from repository truth, locate the file with `rg --files`, record the discrepancy and continue.

Authority order:

1. Binding architecture/recorded decisions.
2. Current repository truth.
3. Current production/deployment truth.
4. Execution briefs.
5. Executor reports and handoffs.

Reports are evidence indexes, not unquestionable authority.

---

# 3. Phase 3 Closure Claims to Independently Test

The closure executor recommends GREEN and claims:

- all 16 eligible Self-Verses are canonical;
- all 16 have valid top-level runtime projections;
- all 16 are revision-matched;
- the original 16 canonical Verses were untouched during Gate P;
- all nine PINNED_LEGACY Verses remain isolated;
- all four predefined Verses remain isolated;
- W-1 structured owner mutation works;
- W-2 ID-first creation works and fails closed;
- W-3 recipe migration is atomic;
- D-024 rollback recomputes under current rules;
- D-023 prevents full-document and unknown-path injection;
- the canonical provider is the actual runtime reader;
- canonical rows never fall back to `builder_config`;
- realtime client invalidation works end-to-end;
- poller and drift systems operate correctly;
- two genuine scheduled drift runs occurred at least 30 minutes apart;
- the D-032 authority fallback preserves single-authority semantics;
- all seven service-role wrappers have exact privileges;
- private core/helper functions remain inaccessible;
- Config Core history is append-only;
- test Verse 208 was isolated and archived;
- production ended drift-clean;
- maintenance is OFF;
- Phase 4 is unblocked;
- no unresolved P0 or P1 remains.

Attempt to verify or falsify every material claim.

---

# 4. Known Areas Requiring Special Skepticism

Do not assume these are defects. Investigate them carefully.

## 4.1 Client invalidation subscription warm-up race

The closure report says the first two live invalidation broadcasts were missed because Supabase Realtime had not yet reached `SUBSCRIBED`. Later broadcasts succeeded.

Determine from actual frontend source and tests:

1. What is the exact sequence among:
   - capability/revision fetch;
   - channel creation;
   - subscription request;
   - `SUBSCRIBED`;
   - post-subscription reconciliation;
   - mutation broadcasts?
2. If a mutation occurs after the initial capability fetch but before `SUBSCRIBED`, can its broadcast be permanently missed?
3. Does the client re-fetch the authoritative revision immediately after the initial `SUBSCRIBED`, or only on reconnect/higher-revision events?
4. Could the owner remain on a stale Command Panel until navigation or reconnect?
5. Is the first `SUBSCRIBED` treated differently from a reconnect?
6. Do existing frontend contract tests cover this exact race?
7. Does the implementation coalesce and order revision updates correctly?
8. Does it ever apply broadcast payload data directly rather than refetching?

Produce a precise event timeline from source.

Verdict guidance:

- If the initial subscription performs authoritative revision reconciliation and closes the gap, record PASS.
- If an event can be lost during warm-up and leave the current page stale without an automatic reconciliation, classify it as at least P1 unless the binding architecture explicitly accepts that behavior.
- Do not dismiss it merely because ephemeral broadcast loss is normal. Audit the application-level recovery contract.

You may build a temporary `/tmp`-only harness using the existing pure controller to demonstrate the behavior. Do not edit repository tests.

## 4.2 Repository, remote and deployment divergence

The closure report states:

- deployed backend SHA:
  `1812c82af9b8a12c9da937916fa6f0264f59ffbc`
- local `main` HEAD at closure:
  `4c2a57a3`
- local `main` was eight commits ahead;
- commits include documentation and two operator-tool fixes:
  - `715d2956`
  - `e673f87d`

Independently determine:

1. Current local HEAD.
2. Current `origin/main` using non-mutating inspection only.
3. Current deployed backend SHA from `/health`.
4. Exact commits between deployed SHA, `origin/main` and local HEAD.
5. Exact files changed in those commits.
6. Whether any change affects:
   - server routes;
   - workers;
   - startup imports;
   - runtime provider;
   - Config Core writes;
   - operator-only tooling;
   - migrations or security.
7. Whether the two fixed functions are genuinely unreachable from deployed request/worker paths.
8. Whether beginning Phase 4 from the current remote/deployed state could lose or bypass the fixes.
9. Whether the final closure report itself exists only locally.

Do not push or fetch. If remote truth cannot be determined without changing refs, use a non-mutating remote query such as `git ls-remote` if available and record the limitation.

## 4.3 Sensitive working-tree evidence

The closure report states `docs/parkingLot.md` contains temporary Supabase Realtime tokens and must not be committed.

Independently determine, without printing values:

1. Whether the file is currently modified.
2. Whether token-shaped material remains.
3. Whether the file is tracked.
4. Whether any token-bearing version entered any commit or reachable Git history.
5. Whether `~/rora_pw.txt` still exists—check presence only; never read it.
6. Whether password files, session cookie jars or authentication outputs exist inside the repository.
7. Whether any `.env`, cookie or token material appears in Phase 3 commits.

Use content-safe reporting. Never include matching secret strings.

Treat:

- durable secret committed to Git as P0/P1 depending on exposure;
- ephemeral token only in an uncommitted working-tree file as cleanup-required;
- absence from history as an important containment proof.

Do not revert or delete anything.

## 4.4 Missing Gate L PostgreSQL regression path

The report says a production-column bug escaped because the Gate L PG proof did not exercise:

`configAuthorityFallbackService.verify()`

Determine:

1. Whether current tests now exercise the real service `verify()` path against PostgreSQL.
2. Whether `readLatestVerseEvent` uses the correct `occurred_at` column.
3. Whether the operator tool’s full:
   - plan;
   - apply;
   - verify legacy;
   - return to canonical;
   - verify canonical
   path is covered against real disposable PostgreSQL.
4. Whether the live proof alone is sufficient under the binding brief.
5. Whether the missing regression test should block Phase 3 closure.

Do not add the test. State the exact smallest test addition needed if coverage remains absent.

## 4.5 Test Verse 208 final classification

The report makes several potentially overlapping claims:

- Verse 208 was archived.
- It ended with legacy authority.
- its Config Core history remains preserved;
- canonical row count returned to 16;
- non-canonical config-row count is reported as zero.

Reconcile actual production truth:

1. Does Verse 208 exist?
2. Is its status exactly `archived`?
3. Is it enterable through runtime routes?
4. What is its current authority?
5. Does a current `verse_configs` row remain?
6. How many revision and event history rows remain?
7. Does it have an active or archived recipe instance?
8. Can it appear in discovery, owner lists or normal runtime entry?
9. Does it participate in canonical drift scans?
10. Is its residual state consistent with D-032 and the brief?
11. Do report §§11 and 37 agree with actual data?

Do not modify or remove it.

## 4.6 D-025 versus D-027 evidence semantics

The report uses “A” in two ways:

- current stored projection in its present A=B=C calculation;
- true historical pre-cutover served state, which it says is unrecoverable.

Determine:

1. What D-025 originally defined as A, B and C.
2. Whether current parity genuinely satisfies D-025 or only D-027 compensation.
3. Whether D-027 was recorded before/after the evidence loss.
4. Whether the product owner/captain explicitly accepted D-027 compensation.
5. Whether the final report clearly preserves the permanent limitation.
6. Whether any report wording incorrectly implies historical neutrality was proven.

Do not attempt backup restoration or PITR access.

## 4.7 Original protected-Verse isolation

Independently verify:

- the 16 original canonical Verses;
- all nine PINNED_LEGACY Verses;
- all four predefined Verses.

Determine whether Gate P altered any original Verse’s:

- `builder_config`;
- canonical config;
- config revision;
- compiled projection;
- authority;
- status;
- recipe instance;
- revision history;
- event history.

Use timestamps, revision/event ownership, IDs and available pre-window baselines. Report aggregate-safe