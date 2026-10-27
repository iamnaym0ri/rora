# Server delta review: ee289ddc

26 October 2026 UTC. VERSE-B6S2 revision 2, `imac-review-server`, execution `imac-mvojhiu8-b5ns7`; input #821 (`12855497-8df1-4af9-8c60-541c8d20c7cb`).

**Verdict: changes required.** SR-CE9-01's logging repair is independently reviewed. R1's sequential replay and review-only refusal pass, but resolve-only roles gain HTTP decision authority, overlapping decisions can still overwrite a committed decision, and the new recovery contract makes two unsupported promises. Findings SR-EE2-01 through SR-EE2-04 below are for the server; no product files were edited.

Reviewed source: `ee289ddcd7b880909931f262bf6bf01fd7dfef6e`, `server/verse-b6-s2`. Base: `fb33769f644258913637b24703deca2ccea73210`. This is only the turn-8 delta and its affected consumers. Earlier scoped passes carry by unchanged source. The remote was fetched; a later remote documentation commit is not this review's source. All five supplied artifact hashes match ([inputs](server-review-ee289ddc-evidence/inputs.json)).

The preceding client-round task was attempted first and published #826: signed ordinary/fixture builds exist, but the actual XCTest passcode prompt prevented installation and touch review. That phone gate remains separate. No phone action or production access occurred during this server review.

## Findings

### SR-EE2-01 — P1: resolve-only roles gain decision authority

CP-04/CP-09; canonical families `LG-ALL-members-03`, `LG-C-mod-03`, with report exposure under `LG-ALL-mod-08`. Proposed finding state: **reproduced**. CP04-AUTH-RESOLVE-01 is only partially reviewed: its review-only denial is correct, its no-widening claim is false.

At `backend-logic/verseArch/moderationRoutes.js:266`, `canResolveReports` replaces the existing review gate instead of adding the resolve requirement. The role catalogue does not require review when saving a resolve grant.

The independent probe uses the **real owner PUT /roles** validation and real report HTTP routes, not a fabricated authority object. The owner saves a role with only `verse.moderation.resolve`, then its active holder reads and decides the same report:

| Exact source | Role save | Report GET | Report PATCH | Report/action writes |
|---|---:|---:|---:|---:|
| fb33769f | 200 | 403 | 403 | 0 |
| ee289ddc | 200 | 403 | 200 | 2 |

The current request resolves the report despite still being unable to read it. S2-9 and turn 8 say no one gains a capability; the HTTP operation has in fact become available to a previously denied role. A historical live census with no custom roles does not prove that this supported role configuration preserves authority.

**Required:** preserve the existing review boundary while requiring resolve, unless a separately recorded authority decision authorizes resolve-only decisions. Correct the contract/fixtures and retain both review-only and resolve-only negatives. Do not expand report reads to repair the inconsistency. Built-in moderators should remain unchanged.

Evidence: [base](server-review-ee289ddc-evidence/resolve-only-base.json), [current](server-review-ee289ddc-evidence/resolve-only-current.json), corresponding raw `.txt` results, and [reproduction](server-review-ee289ddc-evidence/resolve-only-addition.mjs). I: base 1/1 passes the no-widening assertion; current 0/1. This is a **new authority regression** relative to the reviewed base.

### SR-EE2-02 — P1: overlapping decisions defeat replay protection

CP-04/CP-09; `LG-C-mod-03/05`, `LG-ALL-mod-08`; CP04-REPORT-REPLAY-01 remains **partially fixed**, new subfinding **reproduced**.

`backend-logic/verseArch/services/verseModerationService.js:1198` reads the report, computes the transition, then updates at `:1289` with only an id predicate. Neither a row lock nor a condition on the observed status/version protects the transition and its history.

The fixture pauses the first real handler after its report SELECT has returned a snapshot. A competing owner request then commits `resolved`; the paused moderator request resumes. Both tests exercise real route/service/model code with deterministic database-double interleaving:

| Delayed request | Already committed | Result after delayed request |
|---|---|---|
| `resolved` | resolved by user 7, one action | 200, resolved by user 8, two actions, no replay flag |
| `dismissed` | resolved by user 7, one action | 200, **dismissed** by user 8, two actions |

The first case rewrites the deciding actor; the second changes a supposedly final result. This matters to the newly published advice that the same PATCH may be resent after an uncertain answer: the first request may still be in flight.

**Required:** make the transition/history conflict-safe, preserve the committed winner, and return an accurate replay/conflict result after a fresh read. A losing operation or its compensation must not overwrite another operation's committed fields. Client disabling alone cannot establish this guarantee.

Evidence: [measurements](server-review-ee289ddc-evidence/independent-measurements.json), [test addition](server-review-ee289ddc-evidence/governance-boundaries-addition.mjs), raw `independent-boundaries.txt` and `interleaving-base.txt`. **Both cases also fail on fb33769f**: this is an inherited product defect left open by the new replay guarantee, not a newly introduced race. These are isolated interleaving proofs, not multi-connection Postgres proofs. Sequential replay's passing evidence remains valid within its narrower scope.

### SR-EE2-03 — P1: capped grant absence cannot confirm withdrawal

CP-04/CP-09; `LG-C-members-12/13`, `LG-C-mod-04`. Proposed state: **reproduced**; R4 is only partly answered.

New S2-9 C6-S2-GOV-ACCESS says that after uncertain withdrawal, absence from `recipeState.channel_grants` means the withdrawal holds. Android #812 R4 explicitly requested that a capped-list absence not be treated as revocation.

The existing owner list in `backend-logic/verseArch/channelHub/access/channelGrants.js:70` takes only the latest **500** active rows. `verseService.js:21510` maps that list into `recipeState.channel_grants` without completion information. The new contract therefore uses a partial list as a definitive status read.

With 501 synthetic active grants, the real model list returns 500 and omits the oldest target; the real exact-target authority read still returns active. No writes occur. This is a **new contract error over an unchanged capped implementation**. The test calls the model reads; the recipe-state mapping is source-traced, not separately exercised over HTTP.

**Required:** provide an owner-authorized exact-target status read or a complete, availability-aware paged read before promising absence proves revocation. Until then, keep that result unknown; document caps and unavailable reads. The approve/decline/cancel replay passes do not close this withdrawal gap.

Evidence: [grant recovery](server-review-ee289ddc-evidence/grant-recovery.json), [reproduction](server-review-ee289ddc-evidence/grant-recovery-addition.mjs), `grant-recovery.txt` (0/1).

### SR-EE2-04 — P2: replayed report still writes the held resource

CP-04/CP-05/CP-09; `LG-C-mod-05`, `LG-ALL-mod-08`. Proposed state: **reproduced**; CP04-REPORT-REPLAY-01's whole-operation no-write promise is not established.

At `verseModerationService.js:1281`, a report with no changed fields still calls `applyResourceResolution()` and returns `replayed:true`. The existing held-resource branch in `backend-logic/verseArch/resources/verseResourceService.js:2039` rewrites its withdrawal marker on every remove, including an already withdrawn marker.

Repeat the exact `{status:"resolved", resolution_action:"remove_target"}` request on a held resource after the first succeeds. The response is 200 with `replayed:true` **and** `resourceModeration.changed:true`; a `verse_resources` update occurs. The report row and deciding actor remain unchanged, but S2-9's “nothing is written” promise does not describe the operation.

**Required:** distinguish a replayed report transition from a target effect that changed, failed or still needs completion. Avoid redundant held-marker writes after a successful removal, while preserving recovery of a genuinely failed target effect. Do not let `replayed:true` alone certify that both halves succeeded. No held bytes were released and no privacy bypass was observed in this test.

Evidence: `held-target-replay` in [measurements](server-review-ee289ddc-evidence/independent-measurements.json), the boundary reproduction and raw log (one failing assertion). The target implementation is unchanged; the replay flag and blanket no-write contract are new.

## Reviewed portions and limits

| Area | Result and evidence class |
|---|---|
| SR-CE9-01 | **Reviewed in source/fixture.** Original iMac real-handler/logger negative now 1/1; preview, accept and token revoke error paths plus shared sanitizer controls 5/5. Route templates replace `originalUrl`; credential path segments are removed at the shared boundary. No production-log inspection or exposure-remediation claim. |
| R1 | Review-only custom role gets 403 `MODERATION_RESOLVE_REQUIRED`; built-in moderator and sequential same-decision replay pass. Revoked/departed custom actors are denied reads and decisions without writes. Different note on a resolved report keeps original resolver/time, records only a note action; equal-note retry writes nothing. Four findings above bound overall acceptance. |
| R2 | Additive invite id/tail, typed contact refusal and trace shapes match the fixture/handler tests. Creation versus delivery and non-idempotent POST are explicit. No real invites created. |
| R3 | Owner-only history stays owner-only; filter is applied before paging, unavailable read is 503. An independent fixture finds the target's old event behind 140 unrelated events and correctly reaches `complete:true`. Labels/applicability are projection changes, not new grants; existing unknown capabilities are preserved. |
| R4 | Decline/cancel replay stays owner-gated and writes nothing; grant/approval suites pass. Withdrawal recovery still fails SR-EE2-03. No new member self-withdraw route. |
| Migration #2 wording | Both “works with or without” and “safe without it, only less capable” are explicitly withdrawn in contracts, ledger and proposal. All three migrations precede API; removal of a held role is unavailable without #2. SQL files unchanged; no migration written/applied here. |
| Protected domains | Resource/managed-asset implementation, channel grant implementation and shared authority source unchanged. Earlier scoped managed-asset/byte-access passes carry; this does not erase the new caller/contract findings. |
| Legal/release | Both changed bound-file hashes match; `activationAllowed=false`. API rollback still does not undo schema changes or erasure. W-2 remains gated on live receipt. No production action. |

One release-copy caveat remains: turn 8 explicitly leaves pre-5-April invite expiry untraced, but the release proposal drops that qualification when saying all tokens from the first logging window have expired. Carry the qualification into the proposal; do not convert unverified legacy expiry into a confirmed fact. No additional live census is requested by this review. CP04-AUTH-ANALYTICS-01 remains the separately named authority-policy issue; nothing here resolves it.

## Test accounting

| Run | Actual result | Classification |
|---|---|---|
| Supplied governance, grants/history, invite privacy suites | **153/153** | Independent rerun: 97 + 51 + 5. Governance's 12 fixture assertions are included, not an extra 12. |
| Original iMac invite-log negative | **1/1**, 97 skipped | Original failure now passes; real controller and logger with synthetic data. |
| Extra governance boundaries | **5/8**, 3 failures, 97 skipped | Two interleavings and held-resource replay fail. One passing probe describes resolve-only authority; it does not endorse that policy. |
| Real owner-created resolve-only regression | Base **1/1**; current **0/1** | New authority widening reproduced; 97 unrelated cases skipped in each run. |
| Interleavings on base | **0/2**, 103 skipped | Confirms inherited defect; same snapshot delay and current test harness. |
| Grant-list recovery | **0/1**, 97 skipped | New recovery claim contradicted by model result. |

All five failing current assertions remain failures in the raw evidence. No repeated whole-suite run. Server-provided evidence remains attributed to #821: Postgres 17 panel-writes 38/38 (base 33/38), whole backend 2737/2743 with the same six inherited failures, and the listed contract suites. Those database proofs cover their stated sequential cases; they do not prove the interleavings above. Earlier command execution 145/149 and other classified baseline results are unchanged, not relabelled passes.

## Handoff and register proposals

- SR-CE9-01 (`LG-ALL-members-11`, `LG-C-recipe-04`): source-fixed → **reviewed**, source/fixture only.
- SR-EE2-01..04: **reproduced** under the canonical families above. Server owns the repairs and corrected S2-9 recovery/authority fixtures. CP04-AUTH-RESOLVE-01 and CP04-REPORT-REPLAY-01 retain their scoped passes but are not fully reviewed.
- R2/R3 changed server shapes are independently reviewed within the stated fixture limits. Canonical page rows do not become installed or owner-accepted from this review. R1/R4 remain incomplete.
- CP-04, CP-05, CP-09 and CP-10 remain in progress. The coordinator owns register edits. No release, design-gate, phone-parity or owner-acceptance promotion.
- Next server handoff should batch these four findings and the release-copy qualification. Re-review only that delta and affected consumers. Android #827 is contract preparation, not a new client-round; it is not reviewed here.

**Skills-used:** Impeccable `08d5b470` (verified kit, text only), *harden* concurrent operations/permission states/error handling changed the review from sequential retries to a paused real-handler race, both one-sided custom-role grants, capped-list absence, and the two halves of resource resolution. Artifacts are the independent additions and measured JSON above. Validation uses real routes/services/models over synthetic database doubles. No launcher/hooks; no native UI edits needing craft-floor.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn; no new D-check/device claim.** C: source/hash/contracts; I: fixtures above; supplied disposable-DB evidence separately attributed; P2/D/O: none. Context: `docs/batch6/agent-context/imac.md` at this report's publication commit. Five inherited untracked groups are preserved; only iMac reports, context and index are committed.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-ee289ddc.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-ee289ddc-evidence/

/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
