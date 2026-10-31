# Server findings delta cross-check

**Verdict: changes-required**, limited to the text-surface description in
PS-SAFE-API-011 and its report summaries. The P0 ranking itself is supported.

Reviewed source: `144e9fe3e376e7a6164297aee0cd55a27b37173a`,
`server/platform-sweep`, message #1131 /
`3ad44e05-04d7-4b5c-89e4-72f8b32b0514`.
Task `imac-crosscheck-server`, execution `imac-mvt0o35u-wwowd`.
This is the delta from `939c6f37bb9becf993fd24c44153d551ec653ddb`, reviewed in
#1127, not another whole-set audit or a review of the unchanged L1 implementation.

## Verified delta

Fetched the remote source. All four dispatched artifact hashes match. The
twelve changed files are server documentation/evidence; product trees did not
change. Seven register entries differ: 002, 010, 011, 015, 024, 027 and new 060.
No prior `supersedes` mapping was removed or changed; R-015 remains under 011.
Changed entries retain criterion pins. The register has 60 unique records:
5 P0 / 13 P1 / 26 P2 / 16 P3; 48 open, 8 fixed-unverified, 2 verified,
1 deferred and 1 accepted-risk; 30 owner-decision flags. These match §9.

The two new catalog receipts use the unchanged read-only wrapper, which checks
transaction mode and rolls back. Both say `readOnly: on`; all saved queries
succeeded. The scripts select aggregates, policy shape and system codes. No
credential or personal-content values were observed. They were inspected, never
executed by this reviewer. Recorded media jobs total 49 done / 36 skipped / 0
failed, with zero stranded holds; nine recorded gate blocks are enforce/held.
These counts do not establish the current environment value of
`RORA_PUBLICATION_GATE`; the report correctly retains UNKNOWN.

The server ledger and its reversal receipt are byte-identical to the accepted
#1127 inputs. That acceptance carries: the server restored its two targets,
resolved both reports and closed its sessions. It does not establish phone
unsend. The revised report now correctly says iMac DM 337 cleanup is open.

## Accepted revisions

| Prior request | Delta assessment |
|---|---|
| §3.1 ordinary API CSRF | Addressed. Mount order and exceptions are recorded. Independently re-executed the supplied 11 CSRF cases against the exact middleware blob: 11 pass. The additional CORS interaction is explicitly attached to 015. |
| §3.1 validation/dependencies | Addressed as a representative assessment, not universal route proof. Root and aestheticBuilder audit receipts support zero and one moderate respectively. 027 now records an actual denied installation gate and unpinned Python dependencies; it does not claim a completed Python audit. |
| §3.1 portal scope | Addressed. User actions are isolated-test evidence, unverified live. Appeals are explicitly unverified live; the existing snapshot/overturn fixture is cited, not claimed as rerun. Reviewed the cited test boundaries; did not repeat the attributed 73/73 or OAuth 88/88 suites. No new portal/phone action is needed for this revision. |
| §3.2 002 | Accepted P2 for stranded held content. Publication gating, admission-job triggers and the recovery distinction support the narrowed claim. The observe-mode lever remains disclosed and must not be inferred safe from aggregate counts. |
| §3.2 010 | Accepted P1 with the stated scope: moderator access to nudity holds differs from the brief's policy. Asynchrony is not itself treated as a filtering bypass; skip reasons are now accounted for. No new live classifier proof is claimed. |
| §3.2 011 | P0 supported for the unblocked text paths and the required D2-L2 filter. The Verse identity exception below needs correction. |
| §3.3 D8 / 060 | Addressed. §11.3 compares material collection, retention/deletion and sharing claims with source/live facts, records mismatches and names the phone-form drafts. OpenAI/Anthropic integrations and paused naming/discovery guards support the processor correction. 060 records operator-only export as the brief-directed accepted P2, not a new owner approval. Final provider classification and submitted forms remain at seal or UNKNOWN. |
| Incidental cleanup | Corrected totals, Stage 2 references, L6 disposition, stale next-chunk wording and the distinction between server reversal and phone unsend. |

The D8 acceptance is an evidence-consistency review, not an independent finding
that every state-law threshold is unmet. The brief says those thresholds are
unlikely to be met; 060's acceptance rests on the explicit D8 direction.

## One required correction: distinguish Verse identity from profile bios

**PS-SAFE-API-011; PLATFORM-SWEEP r1 Part 2 §6 D2-L2 / Apple 1.2, pinned
28 October 2026.** The new title, evidence and report §§2, 9 and 11.2 say a
baseline hit is published on Verse identity fields. They infer publication
directly from `decisionService.evaluate` returning `flagged` / `visible`.
The identity caller deliberately applies a stricter result:

- `backend-logic/moderationArch/moderationHooks.js:325–378` defines a
  **pre-persistence** identity check. At lines 369–374, `blocked` is true when
  either visibility is not visible **or the decision is not clean**. A flagged
  result is therefore blocked.
- `backend-logic/verseArch/verseService.js:5698–5718` returns the failing field
  when that hook blocks. The config route at lines 18836–18869 screens supplied
  name, tagline, description, slug, author description, Showcase identity and
  Reader display-name/description fields, then returns the moderation failure.
- `backend-logic/verseArch/recipes/readerRuntimeService.js:934–949` likewise
  refuses a changed Reader note before writing it when this hook blocks.
  `backend-logic/verseArch/translation/translationRoutes.js:487–501` refuses a
  flagged generated-setup name/address before generation proceeds.

All references above are at the exact reviewed commit. Main profile and Verse
persona bios are different: `identityService.js:553` and `verseModel.js:655`
call their profile hooks after persistence. This correction does not erase that
gap or lower 011's P0 severity.

Independent isolated proof uses the same baseline phrase as the submitted
fixture: the publication gate returns HELD; the ordinary decision function
returns flagged/visible; the identity hook returns **blocked: true** for that
same flagged/visible decision. Product modules are unmodified git blobs in a
VM. Policy, persistence, queue and other external boundaries are fixtures;
unexpected service access fails. This proves the return-contract distinction,
not a live route mutation or database persistence.

**Requested action:** correct 011 and the affected report text to separate
post-persistence bio/comment/DM/chat handling from the pre-persistence Verse
identity check. Keep P0 and its supporting unblocked paths. Do not change
product code or repeat social actions. A narrow docs/evidence commit is enough;
the next re-check carries every acceptance above. No additional audit row or
owner decision is required by this verdict.

## Evidence and preserved limits

Commands run locally:

```text
python3 docs/reports/platform-sweep-2026-10/imac/evidence/server-crosscheck-144e9fe3/verify.py
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-vm-modules --test docs/reports/platform-sweep-2026-10/imac/evidence/server-crosscheck-144e9fe3/boundaries.mjs
```

Offline receipt assertions pass. Boundary tests **15/15 pass**: the supplied
11 CSRF cases, three text-policy/gate/decision checks and the identity-hook
counterexample. [Verification receipt](evidence/server-crosscheck-144e9fe3/verification.json)
and [TAP output](evidence/server-crosscheck-144e9fe3/boundaries.tap) are retained.

Proof labels: **C** exact source/offline assertions, **fixture** isolated VM
execution, **D** attributed saved server read-only receipts, **O** existing owner
directives. No installed/two-phone proof, production mutation, SQL execution,
build or install occurred. The server uses I for isolated tests in §11; that
must not be read as installed-app proof in the relay's I vocabulary.

PS-1.15 remains in_progress: this review edge requires only the correction
above. Server→android #1124 carries; android→iMac and iMac cleanup remain
separate. The prior L1 source pass carries; go-live and benign phone proofs
remain with the final release. VoiceOver/TalkBack, granular CP rows,
authenticated web and store-registration/validation decisions are not defects.

Skills used: none (source/fixture review; no iPhone interaction). Five inherited
untracked entries preserved. Three Vercel guards retained, legal activation
false. No product or other-role report edited. **MAIN UI TOUCHED: none.**

Fresh-session entry: context.md at this report's publication commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/crosscheck-server-144e9fe3.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-crosscheck-144e9fe3/verification.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
