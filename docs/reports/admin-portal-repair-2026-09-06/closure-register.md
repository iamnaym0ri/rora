# Closure register

Every finding F-01…F-47 and control observation C-1…C-7 from
`docs/reports/admin-portal-recon-2026-09-06/rora-admin-recon-handoff.md`, with
the phase that owns it, the source change, the verification and the state.

**States:** `closed` · `open` (phase not reached) · `corrected` (the recon's
claim was wrong and the register says how) · `preserved` (correct behaviour,
deliberately left alone).

Evidence classes are kept distinct, as the recon did:
**fixture-browser** (rendered in Chromium against `harness/mock.mjs`) ·
**isolated-integration** (real routes, stubbed dependencies, no database or
provider) · **unit** · **source-traced**.

---

## R0 — broken views and consequential control behaviour

| ID | State | Source | Verification |
|---|---|---|---|
| **F-01** | closed | `lib/accountDirectory.js` rewritten around one directory shape + `describeOperator`; `getAccountLabel` **deleted** from `lib/format.js` so the wrong helper is unreachable; new `components/OperatorLabel.jsx`; `BugReportDetailScreen`, `FeedbackDetailScreen`, `AuditScreen` migrated; new `components/ErrorBoundary.jsx` wraps the routed outlet so a screen failure can no longer take the shell | fixture-browser: both detail screens render (`rootChildCount` 1, 924/570 chars, 0 page errors) with the assignee resolved to `admin_operator_0`; an unresolvable id renders `00000000…` + copy control + `"not resolvable with your current access"`, never an object |
| **F-02** | closed | New `privPortalRequestClass.js` — one classifier shared by production and the Vite dev proxy, replacing `path.extname()`; portal mount extracted to `privPortalMount.js`; `routes.js` and `vite.config.js` both derive from it | unit (15 assertions, all 33 dotted system ids); isolated-integration (10 tests over real Express + HTTP: document 200 with rewritten base href, API reaches the router, missing asset 404s and never gets the shell, raw traversal refused); live dev server `postgres.primary` **500 → 200** |
| **F-11 / C-5** | closed | `OperationsScreen` reads `errorPayload(err)` (new named accessor in `lib/api.js`) instead of the non-existent `err.body`; a 409 **with** a run renders the two-axis outcome, a 409 **without** one renders a distinct "recorded no run" notice | fixture-browser: 409-with-run shows `FAILED AFTER EFFECT`, `EFFECT POSSIBLE`, the explanation and the correlation id; 409-without-run shows the no-run notice and claims no outcome |
| **F-19** | closed | `ReportsScreen.handleReportAction` catches, reports, refuses a second submission while one is in flight, and refetches rather than assuming the write landed | fixture-browser: a 500 on resolve surfaces `role="alert"` with the server message; the row stays; actions re-enable |
| **F-20** | closed | New `apiDownload()` in `lib/api.js` validates status **and** content type before saving and releases the object URL on a later tick; `TransparencyScreen` uses it and no longer calls `fetch` directly | fixture-browser: a 403 on export shows an error and triggers **0 downloads** |
| **F-24** | closed | New `moderationArch/moderation/policyContract.js` (field spec + `validatePolicyConfig` + `validatePolicyVersionLabel` + `diffPolicyConfig`), enforced by `/policy/create` **before** the approval is consumed; the spec is served with `/policy/active` so the editor validates against the same authority; `lib/policyDraft.js` + a rebuilt editor with **Clone active version**, a live diff and an explicit draft-vs-activate split; `/policy/:id/activate` now requires a current `expectedActivePolicyId` | unit (15); isolated-integration (7 route tests: empty config 400 with no run started, unknown section + out-of-range reported, non-semver refused, valid draft still needs an intent then creates an INACTIVE version, activation without a basis 400, stale basis 409 with the current diff, current basis proceeds); fixture-browser (Create disabled on an empty editor, Clone loads 6 real sections, CHANGED + REMOVED entries with the reversion warning, field errors listed, Create enables only when valid and versioned) |
| **F-46** | closed | `IntelligenceScreen` gives the arming step-up a real title, a description naming the revision and the changed-route count, and drops the unsupported `busy` prop. The operator now **types** the `ACTIVATE ROUTING` acknowledgement the server has always demanded and the client used to supply on their behalf. Halting is left cheap on purpose | fixture-browser (renders with the heading and typed-ack field); source-traced against `requireStrongApproval` in `privilegeRouter.js:2021` |
| **C-1** | closed | `platform.fulfillment.reopen_blast` registered in the operation registry (the `platform.fulfillment.blast` capability already declared its action); new `previewReopenBlast` / `executeReopenBlast` / `verifyReopenBlast` / `inspectReopenBlast`; `adminOpsService.executeReservationReopenBlast` gains `explicitIds` so dispatch comes **from the approved cohort**; the route runs through `executeOperation` with a bound preview; the UI sends `previewPayload` + `intentScope` and invalidates a stale preview when limit or days change | isolated-integration with a **capturing mail stub** (10 tests): the preview carries ordered cohort ids + fingerprint + window; an unbound send throws `cohort_binding_required` pre-effect and mails nobody; a reservation created after approval is recorded and **not** mailed; an approved recipient who became ineligible is reported as skipped; a replay mails nobody twice; the bound 7-day window wins over a later `days: 365`; a cohort larger than the limit is refused; the dry run mints nothing |
| **C-7** | closed | `assertCan(actor, "restore_content_own", …)` hoisted to `/actions/restore` so it covers the seed-asset branch as well as the normal one; `restoreContentWithScope` keeps only the ownership delegation | isolated-integration: a sub-`mod` actor is refused 403 on **both** `post` and `seed_asset`, with no moderation state written |

### Corrections to the recon, with evidence

**F-24 was overstated.** The recon said an empty policy config "zeroes every
threshold". It does not: every accessor in `moderationArch/moderation/policyService.js`
reads `config.x || DEFAULT_POLICY_CONFIG.x`, so a missing section falls back to
the compile-time default. The corrected finding — and the one the contract,
the diff and the tests are built around — is that activating `{}` **silently
discards every tuned value and reverts to defaults**, with nothing on screen
distinguishing that from "no change". Quieter, still serious, and now impossible
to do by accident.

### Pre-existing failure, attributed and not fixed here

`privilegeRouteContracts.test.mjs > temporary restriction blocks the user at
the normal authenticated boundary` fails with **503 `account_status_unavailable`**
instead of 403. Cause: the **uncommitted** account-lifecycle work in
`backend-logic/middlewares/requireAuth.js`, which adds a `try` block whose
`catch` returns exactly that code, wrapping new `getAccountLifecycle` /
`getLegalStatusForUser` / birthday reads that throw against the harness's
mocked Supabase. It is outside this pass's scope and belongs to whoever owns
that change. 73 of 74 tests in that file pass.

---

## R1–R7 — not yet reached

| Phase | Findings |
|---|---|
| R1 | F-09, F-10, F-12, F-13, F-14, F-22, F-23, F-25, F-26, F-33, F-34, F-43, F-44, F-45, F-47; C-2, C-3, C-4, C-6 |
| R2 | F-03, F-04, F-05, F-06, F-07, F-08, F-28, F-35, F-36, F-42 |
| R3 | F-15, F-16, F-17, F-18, F-21, F-27, F-29, F-30, F-31, F-32 |
| R4 | F-37, F-38, F-39, F-40, F-41 |
| R5 | search and command access |
| R6 | privileged realtime |
| R7 | whole-portal verification and the completion report |

Partial credit already banked outside its phase, recorded so it is not done
twice: **F-26** (one account directory and one label helper, done as part of
F-01 — the remaining Queue/Accounts column work stays in R1) and **F-32** (the
duplicated policy JSON block removed as part of F-24).
