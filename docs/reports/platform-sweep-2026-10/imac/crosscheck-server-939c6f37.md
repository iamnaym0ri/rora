# Server Phase 1 findings cross-check

**Verdict: changes-required** on `939c6f37bb9becf993fd24c44153d551ec653ddb`,
`server/platform-sweep`, message #1118 / `d315ce4b-ffd5-47e5-a395-90b7e1a94bb1`.
Task `imac-crosscheck-server`, execution `imac-mvsyouj0-t5fhn`, 29 October 2026 UTC.
This is the first cross-check of the complete 59-record set. It is not a new
review of the unchanged L1 implementation and does not authorize fixes or release.

Three consolidated evidence/report revisions are needed before the findings can
be counted as cross-checked. No new product defect is inferred merely from missing
audit coverage. The server owns additions or corrections to its register.

## 1. Verified inputs and limits

Fetched `origin/server/platform-sweep`; read the exact dispatched commit, not its
newer branch tip. All five dispatched SHA-256 values match their git blobs:
findings, report, ledger, ledger-reversal results and context. The six-file delta
from `951401a7` is documentation/evidence only. There is no change from reviewed
`656d99b1` in `backend-logic`, `rora-admin-portal` or `shared/legal`; the prior
L1 source review therefore carries.

Independent offline assertions passed:

- 59 unique IDs and all required Part 2 §4 keys; 30 owner-decision flags.
- Severity: 4 P0, 15 P1, 24 P2, 16 P3. Status: 48 open, 8 fixed-unverified,
  2 verified, 1 deferred. These reproduce §9, not the stale 55-record introduction.
- All 18 saved catalog receipts say `readOnly: on`. Their scripts use the common
  client, which begins a read-only transaction, checks that mode, uses savepoints
  and rolls back. No audit script was executed against production in this review.
- The one recorded catalog query error is `42703` for the first policy-column
  query. The subsequent `a-anon-policies-results.json` successfully reads the
  active flags; the failed query is not treated as evidence of a disabled filter.
- The captured health receipt names live base
  `76f721a63c5261de555501afd6469f12a494b2bb`. Ten of fourteen legal prerequisites
  are false, activation remains false, and all three Vercel guards remain false.

Evidence: [verification.json](evidence/server-crosscheck-939c6f37/verification.json),
produced by [verify.py](evidence/server-crosscheck-939c6f37/verify.py). The checker
reads git blobs only. It verifies structure and receipts, not the behaviour of
every product path.

Proof labels: **C** source/git and offline assertions; **D** the server's saved
read-only database receipts, independently inspected but not re-executed here;
**O** supplied owner directives. No **I** installed-app or **P2** two-phone proof
was produced this turn. No source trace is promoted to a live WORKS claim.

## 2. Passes to carry

| Records / area | Cross-check result and boundary |
|---|---|
| 001, 003, 005, 006, 043, 044 | Prior L1 source/fixture/disposable-DB passes carry. `fixed-unverified` remains correct; no migration or deploy occurred. |
| 007, 028, 029 | Vendor-account unknown and bounded source limitations are disclosed; no actual match, provider limit or live disclosure is claimed. |
| 008–009 / D1 | Requests 3 and 4, their failed copy-review steps, zero reviews, zero completed purges and the next unverified gates support the deletion blocker. The health oscillation is distinguished from completion. |
| 012–014, 030–031 / D2–D3 | The stated missing/partial capabilities are identified as source/live-count facts or owner facts. The public standards and age-signal limits are retained; store registration remains at seal. See §3.2 for the separate classifier/text assessment. |
| 004, 015–024, 032–035, 039, 045–051, 054–059 / A | The register distinguishes catalog exposure, source observations, historical evidence and unknown reachability. P1 secret/dependency concerns are not described as proven account compromise. Historical unknowns are not falsely closed. See §3.1 for missing audit rows. |
| 025–027 / dependencies | Saved npm summaries support the backend/portal counts; SPA applicability remains qualified. 027 truthfully says Python auditing did not run, but that does not complete the requested audit. |
| 036–038 / D4–D7 | Restore, destination and operator facts are explicitly unproven; restore work is Phase 3. Runbook mismatch and missing tracked deployment tooling are recorded, with no operator change attempted. |
| 040 / moderation | The other user's untouched report is not a sweep target. Its age is supported; no authority to action it is inferred. |
| 041–042 / D8 | False release prerequisites and the served/intended document mismatch support these rows. They do not replace the broader consistency check in §3.3. |
| 052–053 | The saved heartbeat and worker receipts support only the stated live closures, R-025 and A02. They do not close deletion completion. |

Carried IDs: inspected the whole `supersedes` set and report §8.1. The named
server R/A/GAP/W-6/SR items are mapped. R-033 and R-035 are split by their affected
scope, rather than erasing their unchanged positives. R-030–032 remain closed
positives. Client/native items remain with their writers. The described Stage 2
Design/contract backlog exclusions are not turned into new sweep requirements.
The report's `stage2/final-report-stage2.md` reference is absent at this commit;
the relevant dispositions are present in the Stage 2 server reports, including
`cp-r2-turn29.md` and `server-complete-statement.md`. Correct that pointer when
refreshing the report; it is not an independent reason for this verdict.

The redacting history scanner excludes parking paths before reading contents.
Its saved results contain paths, classifications and counts, not secret values.
The catalog/portal scripts reviewed keep credentials in memory and serialize
selected statuses/counts. No secret values were observed in the inspected
receipts; this is not a fresh full-history secret scan. Parking contents, browser
profile contents and credential files were not opened by this reviewer.

### Server ledger: accepted

`social-ledger.md`, `portal-action-pass-output.json`, the preflight/postcheck and
`ledger-reversal-proof-results.json` agree:

- Two sweep portal sessions, zero open; login/logout counts two each.
- Only account 30's DM 336 and account 28's DM 337 were actioned. Both moderation
  states were restored to visible/clean; hide/restore counts two each.
- Reports `7b819c68-2ede-4e19-b566-132a852236f9` and
  `6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73` are `resolved_no_action`; resolution
  count two. No subject was left non-visible by the sweep operator.
- The unrelated open-report count remains one. Spam reason metadata and audit
  history are disclosed, intentional residual records.

This proves reversal of the **server's** actions. It does not prove message
unsend. Report §9.1's final sentence must not imply both phones have removed
their messages: iMac #1125 proves 337 remained and its own cleanup is open.
No repeat report, hide, restore or phone mutation is requested by this review.

## 3. Required revisions

### 3.1 Complete the compact §6 coverage/disposition record

**Affected: PS-1.01/PS-1.05; PS-SEC-DEP-027 and the audit coverage attached to
015/039/040/054. Criterion: PLATFORM-SWEEP r1 Part 2 §6 A/B, ASVS 5.0.0 L2.**

The report covers CORS and portal CSRF, but has no result for the ordinary
cookie-authenticated API's CSRF enforcement/exemptions. It also lacks the
requested input-validation assessment beyond the zod-site count. These are
distinct from the rate-limit and IDOR samples. For example, `server.js:500`
installs `csrfDoubleSubmit`; neither that boundary nor its exclusions are
assessed in the report. This is an omitted audit result, not proof that CSRF is
broken.

Dependency coverage also stops short: saved results cover backend, portal and
frontend; `pip-audit` was not run, and root and `aestheticBuilder` lockfiles have
no audit or explicit scope disposition. Do not expand into excluded landing,
waitlist or archived baseline applications. Identify which remaining executable
packages are in scope. For Python, complete the allowed audit or record an actual
tool/gate limitation; “installing needs check_go” is not a recorded denial.

Portal action evidence covers triage, soft-hide, restore, close and audit. The
report explicitly says an appeal was not exercised, while marking PS-1.05 done;
the separate user-action row has no dynamic outcome either. Preserve the honest
limits in a compact coverage row and carry them as unverified where appropriate.
Source or existing isolated proofs can establish the bounded result. Do not
recreate closed phone reports just to satisfy this review, and do not claim a
live appeal pass from an empty appeals list.

**Requested revision:** one short coverage table with evidence and pass/gap/
unverified/excluded dispositions for these rows, plus any resulting register
entries. Use representative security boundaries, not a menu-by-menu or
per-setting audit. No product implementation is requested before fix-plan.

### 3.2 Reconcile D2 filter evidence with the severity rules

**Affected: PS-SAFE-API-002, 010, 011 (R-015). Criterion: PLATFORM-SWEEP r1 Part 2
§6 D2-L1/L2 and severity definition; Apple 1.2 pinned 28 October 2026.**

002 cites the swallowed enqueue error and a comment/log message to classify
the path as fail-open at P1. That proves the queue error is swallowed. It does
not identify which current publication path becomes visible without clearance.
There are also explicit holds: `publicationGate.js:369–438` returns HELD when
media requires screening, including the pending-provider result. The report
itself describes database admission holds for DMs/slots. A queue failure can
mean an indefinitely held item on one path and a filtering bypass on another.

The brief explicitly ranks the required image and text filters as launch P0s.
If the confirmed result is publication without the required filter, explain why
it is not P0, or use P0. If a path remains held, describe the availability/retry
defect and its bounded severity instead. Async processing alone is not proof of
publication before screening. Separate 010's moderator-visibility policy issue
from its asynchronous implementation and its as-yet-unexplained skipped jobs.

011 supplies a policy-term count and a gate implementation but leaves coverage
of posts/comments/bios/Verse text/DMs “not yet verified” and “Next chunk.” That
does not establish whether the remaining scope is optional filter refinement
or a launch-blocking unfiltered surface. A compact entry-point-to-gate map and
one representative isolated boundary proof are sufficient; no harmful text or
media need be sent to production.

**Requested revision:** bound the 002/010 claims to the actual visibility gates;
dispose 011's coverage; reconcile P0 versus P1 from that evidence and update the
summary totals. Preserve the Part 3 instruction to record the enqueue weakness
and the prior known-content L1 review. This request neither closes that weakness
nor reopens the unchanged Arachnid implementation.

The official [Apple 1.2 guidance](https://developer.apple.com/app-store/review/guidelines/#user-generated-content)
supports a filtering obligation; the specific P0 ranking comes from this batch's
brief. The [OWASP ASVS index](https://cheatsheetseries.owasp.org/IndexASVS.html)
confirms the cited security topic mappings. Current public pages were consulted
as cross-references, not as replacements for the batch's pinned criteria.

### 3.3 Finish D8's code-fact comparison and register the export limitation

**Affected: PS-LEGAL-API-041/042 and a missing server export row. Criterion:
PLATFORM-SWEEP r1 Part 2 §6 D8; intended terms r5/privacy r6.**

Report §7 lists processors, current/intended legal document versions and ten
false prerequisites. Those are useful, but there is no comparison of what the
terms/privacy promise against collection, retention/deletion and sharing in
the code. The L1 disclosure draft is scoped to media safety and still explicitly
leaves per-surface coverage unresolved. It is not the full D8 comparison or an
explicit mapping to the available Android Data safety and iOS privacy drafts.

Also, report line 237 calls operator-only data export an owner-accepted P2, as
the brief directs, but none of the 59 JSON records contains that limitation.
It would disappear from the merged register and scorecard.

**Requested revision:** add a compact policy-clause/code-fact table for the
material collection, retention/deletion and sharing claims, with links to the
phone form drafts or explicitly named pending mappings. Keep provider/console
facts UNKNOWN or at seal as directed. Add the export P2 record with the brief's
acceptance attribution and self-service remedy; do not invent a new approval.
This is evidence reconciliation, not a request to draft or activate new policies.

## 4. Coverage boundary and next handoff

D1, D3 and D4–D7 have recorded dispositions. D2 and D8 need the revisions above.
The A and portal omissions are §3.1. Confirmed passes and the server ledger
carry. The owner exclusions remain exclusions: no granular CP/P-half table,
no VoiceOver/TalkBack requirement, no authenticated web requirement, no store
record creation/Validate App, and no interim L1 deployment or variables.

Clean up the stale 55-record opening, earlier “next chunk” statements and the
337 wording alongside those revisions. They do not require separate rounds.

Next: server publishes one revised `server-findings` commit addressing §3.1–3.3.
The re-check will be limited to that diff and affected evidence. PS-1.15 remains
in_progress; server→android has passed separately at #1124, while this edge
requires changes and android→imac remains separate. No owner action blocks the
server's report revision.

Implemented this turn: review report and offline verification receipt only.
Independently reviewed: the exact findings commit, with the verdict above.
Installed/observed: none this turn. Owner accepted: no new acceptance claimed.
Unverified: the named audit gaps, final-release L1 behaviour, and the iMac's own
previously reported phone cleanup. No register state was changed on behalf of
another role.

Skills used: none (git/source/JSON review; no iPhone interaction). All five
inherited untracked entries preserved. No product edit, SQL execution, build,
install, deploy, environment change or main push. **MAIN UI TOUCHED: none.**

Fresh-session entry: `context.md` at this report's publication commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/crosscheck-server-939c6f37.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-crosscheck-939c6f37/verification.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
