# Variant Layer Phase 3 — Fix Analysis Report

**doc_key:** `variant_layer_phase_03_fix_analysis_report`
**Author:** Claude (Opus 4.8)
**Date:** 2026-07-17
**Scope:** an engineering analysis of the fixes made in the Phase 3 correction pass (`docs/parking3.md`) that closed the independent audit's findings F-01, F-02, F-03 and the P2 documentation/state mismatches. This is a *technical analysis* — root cause, design rationale, alternatives, correctness argument, and residual risk — not the formal closure record (that is `phase-03-final-correction-release-report.md`).

**Companion documents:** `phase-03-independent-final-audit.md` (the findings), `phase-03-final-correction-release-report.md` (the release record), `phase-03-recovery-finalization-closure-report.md` (the corrected closure).

---

## 1. At a glance

| Finding | Class | Root cause (one line) | Fix commit | Regression |
|---|---|---|---|---|
| F-01 | Correctness (P1) | A failed reload resolves *falsy* instead of *throwing*, and the boundary adapter only treated a throw as failure | `58f5614a` | `configReloadInvalidation.contract` 9/9 |
| F-02 | Test topology (P1) | The escaped path had proofs at both ends (raw SQL, fake model) but none through the real service→model→DB middle | `fcf78f89` | `…ServicePgProof` 10/10 + `…ModelQueryContract` 6/6 |
| F-03 | Security hygiene (P1) | A real session cookie was committed to a docs file in reachable history | `752b29f0` | value-shaped evidence guard + self-test |
| F-04/05/06/08 | Documentation/state (P2) | Closure report zero-byte + three factual drifts | `da24b58c` | corrected in place |

**The unifying theme:** F-01 and F-02 are the *same shape of defect* — a **correct core wrapped by an untested boundary contract**. In F-01 the pure state machine (`configInvalidationController.js`) was correct and 12/12 green; the defect lived in the injected reload adapter. In F-02 the SQL wrappers (raw-PG proof, 13/13) and the service logic (fake-model contract, 27/27) were each correct in isolation; the defect lived in the real model's query construction, which sat *between* the two proven layers. Both findings are boundary/adapter defects that unit-level green tests structurally could not catch. That is the most useful lesson from this pass and it drives the fix design below.

---

## 2. F-01 — client-invalidation false-success

### 2.1 The defect

D-030 requires: **the client's retained config revision advances only after a successful authoritative refetch.** The pure controller enforces this correctly:

```js
// configInvalidationController.js:52
const res = await refetch({ reason });
if (res && res.ok) {
  if (Number.isFinite(Number(res.configRevision))) retainedRevision = Number(res.configRevision);
  ...
}
```

The break was in the *adapter that produces `res`*. Two links:

1. `verseNav.jsx::refetchVerse()` catches its own entry-fetch failure and **returns `null` — it does not throw**:
   ```js
   // verseNav.jsx:557-567
   const refetchVerse = useCallback(async () => {
     if (verseRouteUnauthorized || !resolvedVerseId) return null;
     try { const res = await axios.post(`/verses/enter/${resolvedVerseId}`, ...); setRawPayload(res.data); return res.data; }
     catch (err) { console.error(...); return null; }   // ← failure is a null RETURN, not a throw
   }, [...]);
   ```
2. The old reload callback **discarded** that return value, and the hook adapter only treated a *thrown* error as failure:
   ```js
   // OLD verseNav.jsx:5191
   reload: async () => { if (typeof refetchVerse === "function") await refetchVerse(); },   // return value dropped
   // OLD useVerseConfigInvalidation.js
   try { await reloadRef.current({ reason, verseId }); } catch { return { ok: false }; }     // only a THROW is failure
   // ... then unconditionally reads capability N+1 and returns { ok: true, configRevision: N+1 }
   ```

**Failure sequence:** rendered/retained N → a higher-revision signal (or reconnect) fires → the entry reload fails and returns `null` → no exception is thrown → the adapter reads capability revision N+1 and reports `{ ok: true, configRevision: N+1 }` → the controller advances retained to N+1 while the rendered Verse is still N → the duplicate N+1 broadcast is now ignored as "equal". The stale page is not retried until another reconnect, a still-higher revision, or a navigation. This is a silent, sticky staleness — the worst kind, because the client *believes* it converged.

### 2.2 Why it happened (design analysis)

The root cause is a **type/contract mismatch across a module boundary**. `refetchVerse` uses the classic React pattern "return `null` on failure" (so callers can branch without try/catch). The invalidation adapter uses the opposite convention "throwing is the only failure signal." Neither is wrong in isolation; the bug is that they were composed without an adapter translating one to the other. `null`/`undefined` is JavaScript's most common *ambiguous-success* footgun: it is a legitimate value, so "no exception" is not the same as "succeeded."

The pure controller was correct and thoroughly tested, which is exactly why the defect survived — the test surface stopped at the controller's `refetch` seam and used a scripted fake that returned `{ ok: false }` on demand. Nothing exercised the *real* production reload adapter, whose contract was the actual defect.

### 2.3 The fix and why it is minimal-correct

Two changes, one consumer (`useVerseConfigInvalidation` is imported only at `verseNav.jsx:5187`, so the contract change has a blast radius of exactly one call site):

1. **Propagate the result** — the reload callback now returns `refetchVerse()`'s value instead of discarding it:
   ```js
   reload: async () => (typeof refetchVerse === "function" ? refetchVerse() : null),
   ```
2. **Factor the adapter into a pure, tested unit** — `configReloadAdapter.js::makeConfigReloadRefetch`. Its contract is explicit: a truthy reload result means "applied"; a **falsy result *or* a throw** means failure:
   ```js
   let applied;
   try { applied = await reload({ reason, verseId }); } catch { return { ok: false, reason: "reload_threw" }; }
   if (!applied) return { ok: false, reason: "reload_not_applied" };
   // only on success: best-effort read the authoritative revision from the OWNER capability endpoint
   ```

**Why this is the right fix, not a bigger one:**

- **It fixes the contract, not a symptom.** The alternative "make `refetchVerse` throw on failure" would fix this path but silently change every *other* `refetchVerse` caller's error handling — a much larger, riskier blast radius. Translating at the invalidation boundary keeps the change local.
- **Factoring the adapter is what makes it testable against reality.** Before, the adapter logic was an inline closure inside a React `useEffect` that imports Supabase and React — untestable without a DOM/Supabase harness. As a pure factory it is exercised by the *real* controller in Node, closing the exact seam the audit exploited. This is the audit's recommendation ("factor the reload adapter into a testable unit if necessary").
- **All prior guarantees are preserved by construction** — the fix only changes the *failure* branch. On success the code path (best-effort capability revision read; `{ ok: true, configRevision }`) is byte-for-byte the old behavior, so coalescing, cleanup, reconnect, warm-up, and "broadcast is never applied as config" are untouched (and re-asserted by the regression).

### 2.4 Correctness argument

The controller's invariant is: *`retainedRevision` is a lower bound on the revision the UI has actually applied.* Pre-fix, the adapter could report success without the UI applying anything, violating the invariant and, worse, poisoning the dedup (the controller ignores `incoming ≤ retained`). Post-fix, `{ ok: true }` is emitted **only** after `reload()` resolved truthy, which for this host means `axios.post(/verses/enter/:id)` succeeded and `setRawPayload(res.data)` ran — i.e., the UI applied the new payload. Therefore the invariant holds, and a failed reload leaves `retained = N`, so the same `N+1` signal (which is still `> N`) is not deduped and *does* retry. Liveness is restored without weakening the safety of at-least-once dedup.

### 2.5 What the regression guarantees

`configReloadInvalidation.contract.mjs` wires the **real** `makeConfigReloadRefetch` into the **real** `createConfigInvalidationController`; only the two host transports (`reload`, `fetchCapability`) are faked, and `reload` deliberately mimics `refetchVerse` semantics (truthy payload on success, `null` on failure, *never throwing*). It asserts: failed reload keeps N and retries the same signal (A); a thrown reload is also non-advancing (B); a mutation before the first `SUBSCRIBED` is reconciled by the warm-up refetch (C); reconnect reconciles without a new broadcast (D); equal/lower dedup only after genuine convergence, payload never forwarded, coalescing, unmount cleanup (E1–E4); and the audit's exact false-success scenario as a fixture. I verified the fixture **fails against the pre-fix adapter** (retained wrongly advances to 6) and **passes** post-fix — so it is a genuine regression guard, not a tautology.

### 2.6 Residual risk

Low. The best-effort capability-revision read after a *successful* reload still returns `{ ok: true }` even if that secondary read fails — this is intentional (the reload already applied; retained simply stays put and re-syncs on the next signal) and preserves the original design. The only behavioral change visible to a user is the *desirable* one: a transient entry-fetch failure now retries instead of sticking. The production bundle (`index-EfIAPkkm.js`) carries the fix marker `reload_not_applied`.

---

## 3. F-02 — Gate L real service/model regression gap

### 3.1 The defect (a test-topology hole, not a code bug in the fix)

The escaped bug itself was already fixed in `e673f87d`: the operator `verify()` path read `verse_events.created_at`, but that column is `occurred_at`. What F-02 flags is that **no automated test could have caught it**, because of the *shape* of the existing coverage:

```
        proven                     THE GAP                    proven
   ┌──────────────┐         ┌───────────────────┐       ┌──────────────┐
   │ raw-SQL PG    │  ─X─►  │ makeConfigAuthority │ ─X─► │ offline       │
   │ proof (13/13) │        │ FallbackService     │      │ contract      │
   │ hits wrappers │        │ .verify() →         │      │ (27/27) uses  │
   │ directly      │        │ model.readLatest…() │      │ a FAKE model  │
   └──────────────┘         └───────────────────┘       └──────────────┘
```

- The raw-SQL PG proof exercises the SQL wrappers *directly* and never constructs the service or the model — so it never issues the `occurred_at`/`created_at` query.
- The offline contract constructs the *service* but injects a *fake* model whose `readLatestVerseEvent` returns a canned object — so the real PostgREST query string is never built.

The bug lived precisely in the untested middle: the **real model's query construction, executed against a real schema.** A fake model can't have a column bug; a raw-SQL proof has no model. Green at both ends, hole in the middle.

### 3.2 The fix — cover the middle from both sides

Because the production model uses the PostgREST query builder (`supabase.from(...).select(...)`), which cannot run against embedded PostgreSQL, the coverage is deliberately split into two complementary tests (the audit's exact prescription — "do not claim the escaped path covered unless both service behavior and production-model query construction are tested"):

1. **Service behavior** — `variantLayerGateLAuthorityFallbackServicePgProof.mjs` (10/10). A PostgreSQL-backed **model adapter** (raw `pg` over the same wrappers/tables/reads production uses) is injected into the **real** `makeConfigAuthorityFallbackService()`, then driven `plan → apply → verify(legacy) → returnToCanonical → verify(canonical)` with real revision-history counts, real audit-event reads, valid stored projection + one writable lane (VL018 freeze/lift/re-arm) at each transition, and preserved history. The adapter selects `occurred_at`; against this schema a `created_at` request throws `column does not exist`, so the regression is **column-sensitive by construction**.
2. **Production-model query construction** — `variantLayerConfigCoreModelQueryContract.mjs` (6/6). A recording Supabase-shaped client is injected into the *real* `makeConfigCoreModel`, and the built query is asserted directly: `readLatestVerseEvent` **selects `occurred_at` and never `created_at`**, orders by `id desc`, limit 1, exact audit projection; `countVerseConfigRevisions` uses an exact head count. This is the test that would have caught the original bug the day it was written.

### 3.3 The enabling refactor and its risk

Test (2) requires the production model to accept an injected client. I refactored `configCoreModel.js` to an injectable factory `makeConfigCoreModel(client = supabase)`, with a default instance bound to the real service-role client and **all 16 named exports + the `configCoreModel` object preserved verbatim**.

**Design decision — factory vs. optional parameter.** The narrower alternative was adding an optional trailing `client` argument to just `readLatestVerseEvent`. I chose the factory because (a) it is the audit's named option, (b) it makes the *whole* model injectable for any future query-contract, and (c) an optional trailing param is a subtle signature change that invites misuse. The trade-off is a larger diff — but the diff is dominated by **reindentation** (every read/RPC body moved one scope deeper); the only behavioral edit is `supabase` → the injected `client`.

**Risk mitigation.** `configCoreModel.js` is imported by 13 modules, including deployed request/worker paths, so an export regression here is high-consequence. Mitigations: (a) the named-export list is reproduced identically via `export const { … } = configCoreModel;`; (b) `check:syntax` passes; (c) the two suites that import these functions — `variantLayerCanonicalProviderContract` (29/29) and the Gate L offline contract (27/27) — pass unchanged; (d) a direct import smoke test confirms all 16 named exports resolve to functions plus `configCoreModel` (object) and `makeConfigCoreModel` (function). Behavior for the default client is provably unchanged.

### 3.4 Residual risk

Low. The refactor is mechanical and verified along every importer path that has a test. One honest limitation: the query-contract test pins the PostgREST *builder calls* (`.select("…occurred_at…")`, `.order("id",{ascending:false})`), not the wire SQL PostgREST ultimately emits — but since the escaped bug was a wrong *column name in the select string*, pinning the select string is exactly the right altitude to catch a recurrence.

---

## 4. F-03 — historical committed session cookie

### 4.1 The exposure

An Express `connect.sid` session cookie (with its `set-cookie` header) was committed to `docs/parkingLot.md` by `8d75d5e6` (2026-03-23), removed by `f72c5768` (2026-03-26), and is absent from HEAD and the working tree. It remains reachable in Git history.

### 4.2 Investigation methodology (content-safe)

The whole investigation was conducted **without reading, printing, copying, or replaying the cookie value.** Identification used only metadata: `git log -S'connect.sid'` (which commits changed occurrences), and `grep -c` (counts, never lines) to confirm 0 occurrences at HEAD and in the working tree. The store configuration came from `server.js`, not from any live probe.

### 4.3 The disposition — a sid-independent expiry proof

The elegant part of this finding is that **the exact session identifier is unnecessary.** The cookie's usability is bounded by two source facts:

- cookie `maxAge = 24h` (`server.js:146`) → the session's `expire` was set to ≈ login-time + 24h ≈ 2026-03-24;
- the store is `connect-pg-simple` with `pruneSessionInterval = 15 min` (`server.js:157`) → any row with `expire < now()` is deleted within 15 minutes.

Therefore the session row was expired within a day of the commit and auto-pruned ~115 days ago. `express-session` finding no row for a presented `sid` simply mints a fresh empty session, so the signed cookie is **inert** regardless of what its `sid` is. The proof is *sid-independent*: determining the server-side identifier would require parsing the raw value (which must not be surfaced) and would add nothing, because expiry does not depend on which session it was.

**Consequences of the proof:**
- There is **no live session to revoke** — exact revocation is moot, not skipped.
- Global `SESSION_SECRET` rotation is **unnecessary** (nothing to invalidate) and is **not authorized** without the owner (a captain decision); it was not performed.
- Git-history rewrite was deliberately deferred (the brief's sequence is "prove unusable + record first"); the credential is recorded revoked historical evidence.

This is a case where the *strongest* action (rotate the global secret, rewrite history) is also the most disruptive, and a rigorous read of the mechanics shows it is not needed. Choosing the proportionate action over the dramatic one is the correct security-engineering call here.

### 4.4 The guard and its one non-obvious design constraint

`backend-logic/scripts/checkCookieSessionEvidence.mjs` extends secret scanning (previously JWT/API-key shapes only) to cookie/session credential **values**: `connect.sid` signed value, `set-cookie` header value, url-encoded `s%3A` signed value, JWT, bearer token. It reports **path:line + category only, never a value**, and exits non-zero on any hit.

The non-obvious constraint is the **value-vs-name distinction**. A naive scanner keyed on the string `connect.sid` would flag every report that *discusses* the finding — including this file, the closure report, and the guard's own source. The detectors are therefore deliberately *value-shaped* (they require an assigned token of sufficient length after the label), so prose that merely names a category does not trip them. To keep even the guard's **own source** clean, its `--self-test` positive fixtures are **assembled at runtime from parts** — no single source line is itself a matchable credential — so the guard scans itself green while still proving it flags real assembled values and ignores category-name prose. This "the secret scanner must not itself look like a secret" reflexivity is easy to miss and was the subtlest part of the pass.

### 4.5 Residual risk

Low, with two honest caveats. (1) The disposition is a *deductive* proof from source + commit dates, not a positive database observation; a positive read of the `session` table for the specific `sid` (0 rows) would be belt-and-suspenders, but it needs production DB access and re-handling the raw value — not worth the exposure given the deductive proof is conclusive. (2) The guard covers the staged + evidence surface, not the entire repo history; it prevents *re-introduction*, it does not scrub the past (that is the deferred history-rewrite decision).

---

## 5. Documentation/state corrections (F-04, F-05, F-06, F-08)

These are lower-severity but worth analyzing because they were *truthfulness* defects, not code defects.

- **F-04 (zero-byte closure report):** the working-tree file was empty while the committed blob held the report. Provenance was verified before restoring from the `HEAD` blob — i.e., I confirmed the content source rather than regenerating a plausible-looking report. Restoring-then-editing (rather than rewriting) preserves the original incident narrative, which matters: the brief explicitly required *not* rewriting history "as if the audit findings never occurred."
- **F-05 (row count):** the report claimed "non-canonical Config Core rows = 0"; the truth is **17 rows = 16 canonical + 1 legacy** (Verse 208). The correct action was to fix the *count*, not the *database* — deleting the legacy row to make the claim true would destroy append-only D-032 evidence. This is a good example of "make the words match reality," not the reverse.
- **F-06 (Verse 208 residual state):** "archived" did not mean "fully retired" — one active + one archived recipe instance remain and the owner-list still returns it. Rather than silently clean it (the brief forbade mutating 208), this is recorded as **explicitly accepted P2 archival semantics** with a follow-up. Naming an accepted limitation is more honest than hiding or hastily "fixing" it.
- **F-08 (D-025 wording):** current A=B=C proves **present** coherence only; the original pre-cutover "A" is unrecoverable, and D-027 compensation — not "recovered history" — is the closure basis. This is a precision-of-claim fix: the tooling is *D-025-shaped*, but it must not be read as historical proof.

The meta-point: an audit's P2 findings are frequently about the *gap between what a report claims and what is true*. Correcting them faithfully (fix the claim, preserve the evidence, name the limitation) is as important to a trustworthy closure as the code fixes.

---

## 6. Cross-cutting analysis

### 6.1 Two P1s, one lesson: test the boundary, not just the core

F-01 and F-02 are independent bugs with the **same structural cause**: a correct, well-tested *core* (a pure state machine; a set of SQL wrappers) wrapped by an *adapter/boundary* whose contract was never exercised against reality. The unit tests were green and *irrelevant to the defect*, because the defect lived one layer out from where the tests stopped. Both fixes therefore do the same thing: they push a real integration test across the boundary — F-01 by factoring the reload adapter so the real controller can drive it; F-02 by driving the real service through a real model against a real database. **The durable takeaway: a green unit test on the core is not evidence the boundary is correct; every injected adapter needs a test that uses the real adapter.**

### 6.2 "No-throw failure" and "fake-model blindness" are recurring footguns

- F-01 is the **null-is-not-an-error** footgun: a function that reports failure by *return value* composed with a caller that only checks for *throws*.
- F-02 is the **fake-double blindness** footgun: a test double, by construction, cannot exhibit the class of bug that lives in the real dependency (a schema/column mismatch). Fakes prove *logic*; they cannot prove *integration*.

Both are worth watching for elsewhere in this codebase's adapter seams.

### 6.3 Proportionate security response

F-03 shows the value of deriving the *mechanics* before reaching for the biggest hammer. A deterministic TTL+prune argument dissolved the finding without a secret rotation, a history rewrite, or ever handling the raw value — the least-disruptive action that is also fully rigorous.

---

## 7. Risk assessment of the fixes themselves

| Fix | Blast radius | Behavioral change to deployed paths | Mitigation |
|---|---|---|---|
| F-01 (frontend) | 1 call site (`verseNav.jsx:5187`) | Only the failure branch changes (failed reload now retries); success path byte-identical | 9/9 regression + 12/12 controller + 9/9 mutation unchanged; ESLint clean; build carries the marker |
| F-02 model factory (backend) | 13 importers | **None** for the default client (mechanical reindent + injected `client`); `readLatestVerseEvent` has no deployed request/worker caller | 16-export smoke test; provider 29/29; offline 27/27; syntax OK |
| F-02 new tests | test-only | none | — |
| F-03 guard | new script (not wired into runtime) | none | self-test + clean evidence scan |
| Docs | reports only | none | guard-clean; provenance-verified restore |

**Net:** the deployed backend's request/worker behavior is unchanged by this pass (F-01 is frontend; F-02/F-03 touch operator-tool/test/script surfaces only). The frontend change is a strict improvement on the failure path. This is why production remained safe throughout (`/health`: ok, `1812c82a`, maintenance OFF, drift 16/0).

## 8. What these fixes do **not** address

These fixes close the audit's *code, test, investigation, and documentation* findings. They do **not** complete the release, which is a separate gate:

- **F-07 (remote/deploy reconciliation)** is still open — `git push` requires the operator's SSH key passphrase (the remote is SSH; `ls-remote` returns `Permission denied (publickey)`). Until the correction commits are pushed and Railway/Vercel redeploy, **F-01 is fixed but not deployed** and the source is not published.
- **Post-deploy verification** (new backend SHA, frontend bundle identity, read-only production invariant re-check) and an **independent re-certification** remain pending.

Consequently the overall Phase 3 verdict is **YELLOW** (correction complete + green locally + production currently safe), not GREEN, and Phase 4 stays blocked on the release + re-certification, not on any remaining code defect.

## 9. Evidence summary

**New tests added this pass (all green):**
- `configReloadInvalidation.contract.mjs` — 9/9 (F-01, real adapter + real controller)
- `variantLayerConfigCoreModelQueryContract.mjs` — 6/6 (F-02, production-model query)
- `variantLayerGateLAuthorityFallbackServicePgProof.mjs` — 10/10 (F-02, real service/model over ephemeral-PG)
- `checkCookieSessionEvidence.mjs --self-test` — pass; evidence scan clean (F-03)

**Regression-checked unchanged:** GateL offline 27, canonical provider 29, worker health 8, Gate M security matrix PG 19, Phase 3 operations 16, Gate L PG proof 13, `check:syntax`; frontend `configInvalidation` 12, `ownerConfigMutation` 9, ESLint on the 4 changed files clean, production `vite build` OK.

**Commits:** `58f5614a` (F-01), `fcf78f89` (F-02), `752b29f0` (F-03), `da24b58c` (docs), `32cebba9` (progress handoff) — all on `main`, local-only pending the authorized push.

---

*This analysis is advisory engineering commentary. The binding records are `phase-03-final-correction-release-report.md` (release) and `phase-03-recovery-finalization-closure-report.md` (corrected closure).*
