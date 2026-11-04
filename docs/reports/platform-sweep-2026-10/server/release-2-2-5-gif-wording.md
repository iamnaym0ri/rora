# Release 2.2.5 — W-10 wording and scope checkpoint

PLATFORM-SWEEP r3, `server-fix-continue`, execution `server-mw1ez103-c02ub`.
Base/input: `ea4014ff76c9ecaac2fbab02505f22626470573a`, delivered server-work
#1900 (`7d2fadf9-4851-45b5-87aa-44085151f8d5`). Source is the commit containing
this report on `server/platform-sweep-22-r`. This is server-work; the package is
not complete and no release/assembly gate advances.

## Result and revised scope

The coordinator's review of migration35/provider-only Hub delivery at the base
is PASS, carried by identity. The newer scope decision replaces that handoff's
old next steps: do not build the five comment GIF routes, and defer mixed Hub
provider isolation as P3. Android #1878 reported that only Messages and Hub
mount GIF pickers; comments have none. No comment endpoint or picker is added.

PS-FUNC-API-073 / W-10 is proposed **fixed-unverified for the server scope**:
the nullable-dimension correction, verified provider import, Main/Look Into
delivery and provider-only Hub delivery are implemented in the preceding
checkpoints. This delta completes server-owned wording. The actual owner's
failed request was not correlated live. Client summary-copy adoption,
independent review, combined release and installed/live proofs remain required.
No owner acceptance or new independent verdict is claimed.

New PS-FUNC-API-075 is **deferred P3**: a Hub message combining a picker GIF
with an ordinary attachment retains ordinary assessment for all its media.
The prior mixed/ordinary negative controls are carried; no worker or authority
logic changes here. A future isolation change would need canonical private
object identity throughout the worker and database writers. It is explicitly
outside 2.2.5 under the latest decision.

## Public wording and client handoff

`shared/legal/catalog.json` adds two correction notices using the existing
`interimNotices` mechanism. Both state the actual scope:

- Verified built-in GIPHY picker GIFs still require Arachnid Shield known-material
  clearance before storage. In Main DM and Look Into, this is their only automated
  image-content check; no routine nudity or human media review is added.
- Hub gets that exception only when every attachment is a verified picker GIF.
  Mixed Hub messages keep ordinary screening for all their media.
- User-uploaded GIFs and other media retain ordinary checks. Accompanying text,
  prohibited-content rules, reporting and restriction/removal processes remain.

`provider-gifs-privacy` applies to current and upcoming privacy. Its paragraph
hash is `99748377b4dd74c0f971f2c79e133c1b0bdb77bad743eaed79a02bd02ee493a3`.
`provider-gifs-terms` applies to the upcoming terms (current terms have no
matching broad scanning promise). Its paragraph hash is
`4489965aba535a2444f76e9c2e654ee3f132e8c40c97b0465cdb67ccecbaa8c7`.
Hashes cover UTF-8 paragraphs joined by a blank line.

The current and upcoming policy readers already support these notices. Actual
reader fixtures prove placement, scope and persistence when the listed v2
documents become current. The content-addressed policy documents, IDs, hashes,
acceptance metadata, previous notices and 2 December effective date remain
identical to the base. `release.json` is unchanged; activation remains false.
This follows the existing backups-interim correction mechanism, without
altering the published owner-reviewed r9 documents or their notice clock.

The shared client's `UpcomingPolicy.jsx` summary separately contains a broad
claim that all images are nudity-screened. Android owns that file. The exact
old/replacement paragraph is in `contracts/provider-gif-copy-request.json`.
Apply it in the existing paragraph/section and include its hash in the final
cumulative binding request. **That client edit is pending**, not claimed fixed
by these renderer checks. No shared-client or native file is edited here.
Search of the current public legal/help pages found no matching broad promise
in Community Guidelines; conduct rules stay unchanged. Historical archived
versions are preserved as historical records.

`walkthrough-2026-11-04.2` changes only GIF scope: `newCommentRoutes=[]`, a
withdrawn-route list to prevent accidental calls, explicit provider-only Hub
applicability and the deferred mixed-Hub example. Remaining contract shapes
are unchanged. The overall contract remains implementation-pending because
later package sections still need work. No deployed API shape changes here.

## Verification and provenance

Start check: exact remote input fetched, ten artifact hashes matched, clean
tracked tree, push dry-run succeeded. Inbox read once through #1901; #1900 was
delivered. No prior task is replayed.

Fresh isolated evidence in `evidence/release-2-2-5-gif-wording/`:

| Evidence | Result | Meaning |
|---|---|---|
| `readers.txt`, `verify.mjs` | 9/9 | Actual CurrentPolicy/UpcomingPolicy in-memory render, immutable base comparison, scope and wrong-document controls, v2 transition, pending copy request matches once |
| `vitest.txt` | 5/5, one file | Existing notice hashes/kinds/applicability and earlier correction behavior |
| `reader-regressions.txt` | 6/6 | Existing actual-reader tests, escaping/order/retirement and no acceptance |
| `contracts.txt` | 12/12, 44 synthetic examples | Current schema and contract/example checks, including withdrawn comments and carried mixed Hub; not implementation proof for later sections |
| `checks.txt` | PASS | Exact input hashes, JSON, changed-path scan, legal bindings and deploy guards |

Commands use the existing sanitized `release-2-2-5-media/run-tests.mjs` runner:
`--script evidence/.../verify.mjs`, Vitest `backend-logic/tests/legalInterimNotices.test.mjs`,
`--node rora-frontend/src/pages/legal/{CurrentPolicy,UpcomingPolicy}.test.mjs`,
and `--script .../release-2-2-5-contracts/check.mjs`. Full paths are in the
evidence and this report's final section. JSX is transformed in memory for
tests; no application build/install or check_go side effect is performed.

Carried source/disposable evidence at #1900: 18 PostgreSQL, 26 Vitest,
14 reliable-service and 6 worker checks. Earlier migrations31–34 and their
tests carry unchanged. These remain separate from installed/live claims.
No new production query, database migration, backend or worker change here.
357 source bindings remain valid; none refreshed. No intermediate Android
binding request is folded.

Grouped android #1896 (`53d49f457d1f556aa2a915886e7625e5b7861e4e`) and #1898
(`1bfa75ae61974b3263f84d2ef45cc170e07b8e3f`) were read together. The latter exact
commit was fetched and its `android/release225-links.md` read. Its W-06 www
origin/native aliases and certificate attestations are carried inputs for the
scheduled W-06 chunk, not newly verified installed links. No client merge.
Its dev/upload SHA-256 identities are recorded in context; Play signing remains
UNKNOWN until the owner registers it. FeedSection's intermediate binding and
the requested summary edit wait for Android's final cumulative request.

## Release proposal entry and limits

Include these notices and Android's summary correction in the **reviewed
combined 2.2.5 release**, with the GIF behavior they describe. Do not publish a
separate web change now. At the owner's grant, apply previously reviewed
migrations31→32→33→34→35 and the corresponding worker/API/client change in the
documented order; the removed mixed-Hub/comment requirements add no migration.
The final proposal must reconcile this order with the remaining package work.
Keep new-route gates disabled on old R. No new variable, acceptance event,
legal activation or user email is needed for this correction.

Verify the combined artifact serves both notices and the corrected summary,
retains all policy identities and the existing date, and honestly distinguishes
mixed Hub uploads. Installed/live GIF proof belongs to the combined release.
If the behavior is rolled back, roll its correction and summary back with it
to avoid a false description; document/acceptance records are preserved.

Next server chunk: **W-04 counts**, then W-05, W-06 (both www association files
200 JSON, dev+upload certificates), W-09, W-22, W-24, W-26; C-PRIV + P3s;
call needs and E2EE groundwork OFF last. No comment-route or mixed-Hub isolation
work in this release. W-15 source correction carries; phone rendering pending.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0 actions, no reversal owed.
Phones, sessions and protected recovery evidence unchanged. Skills used: none
(no available skill fits this repository wording/contract task). No production
read/write, deploy, environment change, build, install, user email or new SQL.
Live and installed state remains R2.2.4; new delta is source/fixture only.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at the
commit containing this report; the structured handoff supplies the exact SHA.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-gif-wording.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/provider-gif-copy-request.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-gif-wording/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
