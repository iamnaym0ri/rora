# BRIEF — Hardening Pass: Security, Authenticated E2E, and In-Panel Confirmation

**Executor:** fresh session, Opus. This crosses a security boundary and touches a live production database.
**Output report:** `doc_key='hardening_pass_report'`
**Grounding, in the repository:** `doc_key='command_panel_phase_8_report'`, `doc_key='health_probes_report'` (7.2), `doc_key='health_extension_report'` (7.1), `doc_key='command_panel_phase_6_report'`, `doc_key='command_panel_phase_0_report'`.
**Read 7.1 §A in full before planning.** It repaired one table of this class and its consumer recon is the pattern for all of them.

**Three workstreams. §3 is the dominant one and carries a gate.**

---

## 0. Context

### 0.1 The product

Rora is a platform where people create self-contained social spaces called Verses, each instantiating a Recipe. The Command Panel is the operational surface inside a Verse. Ten phases rebuilt it — a typed execution seam, one authorization model with capabilities and custom roles, a recipe-agnostic operations contract, telemetry, two attached services, tiered access, a health surface with probes, and a terminal.

**Nothing has been deployed.** `origin/main` is still at the commit the program started from and every service directory is untracked. That is deliberate — the owner is shipping the panel whole — and this pass is what precedes it.

### 0.2 What this pass is

The program's closing ledger holds nineteen items. Three block a release and this pass addresses them:

- **L1** — 35 public tables a browser can write to.
- **L2** — 68 tables with RLS policies nobody has audited.
- **L16** — nobody has driven the panel against a real authenticated account.

Plus one product change the owner asked for: **destructive actions should confirm inside the panel**, not through a browser dialog.

### 0.3 How the exposure arose, and why a grant is not evidence

7.1 §A4 established this and it governs the whole of §3:

> This project sits at Supabase's blanket default — `GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated` — so effectively **every** table carries `anon=arwdDxtm`. A grant is therefore not evidence of intent and its absence is not evidence of safety. **RLS is the only real gate.**

Three classes came out of the survey:

| Class | Count | Meaning |
|---|---:|---|
| `EXPOSED` | **35** | RLS off + `anon` DML. A browser holding only the public key can write these |
| `POLICY_GATED` | **68** | RLS on **with** policies. Reachable; correctness lives in the policy bodies — **never audited** |
| `SERVICE_ONLY` | **39** | RLS on, zero policies. Refused to every non-`BYPASSRLS` role |

`scripts/auditPublicSchemaExposure.mjs` is re-runnable with `--json` and `--fail-on-exposed`.

### 0.4 The pattern 7.1 established, which §3 follows

For `system_settings`, 7.1 did this and it is the template:

1. **Found every consumer** — backend services, frontend, admin portal, migrations, scripts, database functions, views, triggers, realtime publications. Each checked live rather than inferred.
2. **Reported what would break.** In that case: nothing, because `service_role` is `rolbypassrls = true`.
3. **Chose the posture**: RLS enabled, **zero policies**, narrow `service_role` grants, `anon`/`authenticated` holding nothing. Zero policies is the load-bearing half — with RLS on and no policy, every non-`BYPASSRLS` role is refused every row, so the grant becomes belt without suspenders rather than the gate itself.
4. **Revoked before granting.** The first apply granted without revoking, so `service_role` kept the `arwdDxtm` it inherited from the blanket default. The catalog said `arwdDxtm` while the migration's prose said "narrow grants", and the read-back is what noticed.
5. **Proved it from outside**, holding only the public browser key: `401 / 42501` on SELECT, INSERT, UPDATE and DELETE. A grants-table read is not evidence.
6. Also revoked `TRUNCATE` — **RLS does not filter TRUNCATE.**

---

## 1. Rules

1. **Repository truth beats this brief.** Every prior phase found errors in its own: 7.1 found the composer repair as specified would have shipped as a live no-op, 7.2 found the database already refused a value the brief said it accepted, Phase 8 found the brief's row arithmetic was stale. Contradicting this document is a valuable finding.
2. **Gather your own context before planning.** Read 7.1 §A, the survey script, and Phase 0's `commandConfirmation.js`.
3. **A security change that breaks the product is not a security change.** §3.2's gate exists for this.
4. **Do not regress Phases 0–8.** Run their suites and report. The freeze must stay green or produce a justified diff.
5. **Migrations are authorized under §3.4**, following the standard sequence: design and write it down; interrogate it; apply idempotently; verify by reading the schema back; **exercise the real client, not the design's claim about it**; record any difference between the design and what landed.
6. Another agent may be active. If a file appears mid-edit, note it rather than treating it as truth.

---

## 2. Order

**§5 (confirmation) is independent and can go first or in parallel.** It touches no database.

**§3 (security) is the dominant workstream** and has a gate in the middle.

**§4 (L16) can run** — credentials are in `backend-logic/.env`. It requires one production write (§4.2) and its cleanup.

---

## 3. The security pass

### 3.1 — Consumer recon, per table

**35 tables, and each needs 7.1 §A1's treatment before its posture is chosen.** Per table:

- Every backend service, script, migration and route that touches it.
- Every database function, view and trigger whose body mentions it.
- Whether it appears in the `supabase_realtime` publication — a browser subscription drops silently when RLS closes.
- Whether any browser client names it. Note 7.1's finding: `rora-frontend` has exactly one Supabase client; `rora-landing`, `rora-waitlist` and `embed-worker` have none; **the admin portal has no `supabase-js` dependency at all** and speaks to the backend over HTTP.
- Which role each consumer connects as.

**Most will have zero anonymous consumers**, and those are the straightforward majority. Report the recon compactly — a table per table — rather than at 7.1's depth for all 35.

**The ones that matter are the exceptions**, and they need naming loudly: any table where an `anon` or `authenticated` consumer looks load-bearing, and any table in the realtime publication.

Three that 7.2 named as deserving attention regardless: **`verse_prompt_responses`** holds member-authored content and is anonymously deletable; the **Hearth and Open Hours runtime tables** hold recipe state a browser could rewrite; **`session`** is a session store that happens to be empty.

### 3.2 — GATE

**Apply the clear ones. Stop on the ambiguous ones.**

- A table with **zero non-`service_role` consumers** gets 7.1's posture and is applied under §3.4. That is the expected majority and it does not need to wait.
- A table where **anonymous or authenticated access looks legitimate** — a public read, a realtime subscription, an unauthenticated write path — **stops and is reported**, with what the consumer is and what closing it would cost. Do not guess a policy for it.

**Report the split before applying anything**, so the owner sees which tables are about to close and which are being held. Then proceed with the clear set.

### 3.3 — The policy-gated 68

**A policy that exists but is wrong is more dangerous than no policy, because it reads as safe.**

Auditing all 68 is its own project. **Audit the ones holding real data**, and say plainly which you did not: `verses`, `verse_memberships`, `verse_chat_messages`, `rora_posts`, `dm_messages`, `user_profiles`, and any other table whose rows are member content or identity.

Per audited table, read the policy bodies and answer: what does an anonymous client get, what does an arbitrary authenticated client get, and is a row's owner or Verse scope actually enforced or merely referenced? **Report findings; do not rewrite a policy in this pass** unless one is outright open, in which case stop and report before touching it.

The 68 that are not audited stay explicitly unaudited in the ledger. Counting them as safe because they have policies would be the same mistake in a different place.

### 3.4 — Application

One artifact, or a small number grouped by posture, under the standard sequence. **Prove every repair from outside** with the public browser key — a grants-table read is not evidence.

**Measure witness row counts before and after.** Every migration in this program has done it and it is how nothing has been lost.

**Re-run `auditPublicSchemaExposure.mjs` after**, and report the before/after counts. `--fail-on-exposed` should be wired into CI if it is not already, so the regression is catchable rather than rediscovered.

### 3.5 — Anything else

While in there: report any other exposure of the same class. Publicly-readable functions, `SECURITY DEFINER` functions with `EXECUTE` granted to `anon`, storage bucket policies, or a table whose RLS is on but whose `FORCE` posture lets its owner bypass it. **Report; do not fix outside §3.4's scope.**

---

## 4. L16 — the authenticated end-to-end run

**Nobody has driven the Command Panel against a real authenticated account.** Every phase has proven its work against contracts, real database reads, and a fixture-only browser harness. None has logged in.

**Credentials are available.** The owner has placed a real account's credentials in `backend-logic/.env`. Read them from there; **never print them, never echo them into a report, never commit them**, and if the run script needs them, it reads the env rather than taking them as arguments.

### 4.1 — What to build and run

An end-to-end run against a real Verse with a real session, exercising the panel as four actors: **owner, custom-role member, ordinary member, outsider.**

Per actor: the launcher appears (or does not) and carries the right label, the correct tier renders, the rail shows the right sections, rows render in the right three states, a typed command executes and reports, a destructive action confirms and reports without the panel closing, and the terminal's suggestions match the rows exactly.

**This is the first time the certification matrix meets a real session**, and it is the most likely place in the whole program to find something every prior phase's fixtures agreed about and production does not.

### 4.2 — The custom-role actor requires a production write

**No live Verse has a custom role.** Phase 6 measured it: zero memberships carry `metadata.custom_role` and zero Verses carry `governance.roles`. So the fourth actor does not exist and cannot be tested without creating it.

**Create it, and clean up after**, following the pattern every live smoke in this program has used — 5b bound a service to a real Verse and removed every row it wrote, verified count by count; 7.2 did the same for probes. Measure witness counts before, restore them after, and assert the restoration rather than assuming it.

**Report what was written and what was removed**, per row. A production write that is not accounted for is worse than an untested actor.

If creating it would touch a Verse with real members, **choose one that does not** or report why none is suitable.

### 4.3 — Note the environment

7.1 §H7 and 7.2 §H1: Node's `fetch` cannot reach Supabase from a WSL2 environment at all — undici's non-configurable 10s connect timeout against ~15s DNS. Use `node:https` or an IPv4-pinned agent as 5c, 5d, 7.1 and 7.2 did.

And 7.2's probe recorded a **false outage written to production** when run from that environment. Anything here that writes should know where it is running, and a failure that is the network's should be reported as a skip by name rather than as a product defect.

### 4.4 — Leave a script behind

Whatever runs here, the owner should be able to re-run in one command. `npm run e2e:panel` or equivalent, reading the env, with the four actors as named cases so a single failing actor is legible.

---

## 5. In-panel confirmation

### 5.1 — What exists

Phase 0 built one boundary — `commandConfirmation.js` — with a catalogue of destructive actions, each carrying copy that states the consequence. An unregistered destructive action is **refused**, not waved through. A manifest row may raise confirmation and can never lower it. A declined confirmation leaves the panel open and reports `cancelled`, because the operator was mid-task and did not ask to leave.

The catalogue has grown since: Phase 6 added `ROLE_DELETE`, `MEMBER_SET_ROLE`, `SERVICE_PAUSE` and `SERVICE_DETACH`.

**And Phase 0 chose `window.confirm` deliberately**, with its reasoning recorded:

> The panel is already `role="dialog" aria-modal="true"`, and a nested modal dialog is a recorded trap in this codebase. `window.confirm` is synchronous, focus-safe, screen-reader-native and already the repository's idiom. **What Phase 0 fixes is the boundary, not the widget** — a later phase can replace it behind `confirmDestructive` without touching a single call site. That substitutability is the point of centralising it.

**This is that later phase.**

### 5.2 — What to build

A panel-native confirmation, behind the existing `confirmDestructive` interface. **Call sites do not change.**

The hard part is what Phase 0 named: **the panel is already a modal dialog.** A nested modal needs focus containment inside a container that already contains focus, correct restoration to the exact trigger on both accept and decline, an escape path that resolves as `cancelled` rather than closing the panel, and a screen reader announcement that does not fight the panel's own.

**Find the recorded trap before building.** Phase 0 called nested modals "a recorded trap in this codebase" — locate what it was referring to and design against it rather than rediscovering it.

### 5.3 — What must not change

- **The boundary.** One function, one catalogue, unregistered actions refused.
- **Raise-only from manifests.**
- **A declined confirmation leaves the panel open and reports `cancelled`.**
- **The copy states the consequence.** Phase 6's detach copy says *everything it produced here is removed*, because that is what the authority does.
- **Synchronous safety.** `window.confirm` blocks; a React modal does not. Determine what happens if a second command is issued while a confirmation is open, and make it impossible rather than unlikely.

### 5.4 — The three outside the panel

Phase 0 §K-8: `channelResourceShelf.jsx` and `RecipeResourceMaterials.jsx` (×2) confirm resource detach with bare `window.confirm` calls. They are recipe runtime surfaces rather than panel destinations, so they were out of scope then and the catalogue already has `RESOURCE_DETACH`.

**Bring them onto the boundary.** They are the last three destructive actions in the product that confirm outside it.

---

## 6. What must not regress

- **Typed results**, **the parser never constructing an intent**, **suggestion/row parity**.
- **The shared authority** — `verseAuthorityParity.mjs` (61,440 paired assertions plus Phase 6's custom-role sweep) and `verseAuthorityMatrix.mjs`.
- **Recipe-identifier and service-key isolation.**
- **Phase 6's zero access change.**
- **The three-state rule** and Phase 4's rendering discipline.
- **The health projection boundary** — `health.version` 3; no recomputation, no invented score, no paraphrased claim text, no averaged percentile.
- **7.1's `system_settings` repair** — it must still be closed from outside when this pass finishes.
- **The freeze** — green, or a justified diff.

---

## 7. Verification

- **Every closed table proven from outside** with the public browser key. Not a grants read.
- **The backend still works** for every table closed — the consumer path exercised, not assumed.
- **Witness row counts before and after**, per table.
- **The survey re-run**, with before/after counts.
- **The confirmation modal proven in a browser**: focus contained, restored to the exact trigger on accept and on decline, escape resolves `cancelled`, the panel stays open, and a second command cannot be issued while one is open.
- **The L16 run completes for all four actors**, and every production row it wrote is removed and verified.
- **No credential appears in any report, log, script argument or committed file.**
- **Freeze diffs**, justified.
- Prior-phase suites run and reported. Pre-existing red: `showcaseCommandsContract` 46/49, `designStudioProductionIsolation` 10/12, `designStudioR4AuthorityApply` 11/12, `showcaseCatalogCompilerContract` 62/63, frontend lint **23 errors / 85 warnings across 45 files**.

**Cautions, and this program's record of how defects actually arrive:**

1. **A test that reports the wrong thing is worse than one that fails.** 7.1's own survey printed `EXPOSED: 0` against 35 exposed tables, because a Postgres array of a domain type arrives as a string and `new Set(thatString)` is a set of characters. **The script you are about to trust has been wrong once already.**
2. **An approximated fixture does not throw here — it quietly produces a smaller, wrong answer.** 5d passed 35 of 35 tests against a timestamp format production does not use.
3. **A repair that moves a decision to a better-informed function is only complete if that function's inputs are loaded.** 7.1's composer fix would have shipped as a live no-op.
4. **Before deleting or closing something, count what depends on it.** 7.2 §H6 — a branch called dead code was certified by 1,512 frozen cases.
5. **Exercise the real client.** Phase 3's migration was structurally perfect and functionally unusable.
6. **`fetch` cannot reach Supabase from a WSL2 environment**, and a monitor run from there recorded a false outage in production.
7. **The hardest defects in this program were never what the brief worried about.** None was found by reading a design.

---

## 8. Report

`doc_key='hardening_pass_report'`:

- **A — The 35.** Consumer recon per table, compactly. The split from §3.2 — closed versus held — with the reason for every held one.
- **B — Application.** The artifact, its read-back, the outside-in proof per table, witness counts, and the survey before and after.
- **C — The policy-gated audit.** What was audited, what each policy actually permits, what was found, and **explicitly which of the 68 were not examined**.
- **D — Anything else.** §3.5's findings.
- **E — L16.** What was built and what it found, per actor. **What was written to production for the custom-role actor and proof it was removed, count by count.** The re-runnable script.
- **F — Confirmation.** The nested-modal trap, how it was handled, the browser proof, and the three outside surfaces.
- **G — Verification.** Everything from §7, and what remains unproven.
- **H — Findings.** Anything the grounding documents got wrong. Anything the deployment needs.
- **I — The ledger.** Phase 8's nineteen items, updated. This is what the owner takes into deployment.

---

## 9. Exit test

> No anonymous client can write to any table it should not; the panel has been driven by a real authenticated account as all four actors, with every production row it wrote removed; and a destructive action confirms inside the panel, restores focus to what launched it, and reports whether it ran.

The first clause is the one that has been open since 7.1 found it while looking for somewhere to put a heartbeat. **It is the last thing between this program and a stranger's browser.**