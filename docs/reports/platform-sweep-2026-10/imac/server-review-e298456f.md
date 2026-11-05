# Release 2.2.1 server delta review

**REVIEW-PASS** for `e298456f4e6fdee3d46066e6f6bc922e0e666d42`,
`server/platform-sweep-22-r`. No blocking defect found in the authorized delta.
Earlier 2.2 accepted facets carry, including server pass #1666; no broader
re-review or new live verification is claimed.

PLATFORM-SWEEP r3, task `imac-review-server`, execution
`imac-mvybk6z7-e7np9`, input #1682,
causation `20c3a2b7-1ea0-4b0b-9141-c91a6cc1abae`.
Base: `1a3d4bd4c4ca8a4c861b725ea3de61cbe27c542a`.
The coordinator and #1682 report this code live under the owner's authorization
(receipt `d2132d35`). This is a post-hoc source review; the iMac made no production
request and does not independently certify that deployment.

## Scope and identity (C)

Fetched the named remote branch; it now ends at receipt commit `d2132d35`.
Reviewed the exact input commit, not that newer branch head. The two commits are:

- `302903ad7f58a1e3f715aa835e9790548515a771`: Hub receipt caller persona.
- `e298456f4e6fdee3d46066e6f6bc922e0e666d42`: prescreen bookkeeping.

Five changed files: two runtime files, their two test/proof files, and the worker
binding in `shared/legal/release.json`. No migration, dependency, client/native,
route, policy or credential change. Migrations, sensitivity, rollback and
runtime-role proofs accepted for 2.2 carry unchanged; none was applied here.

Criteria: OWASP ASVS 5.0.0 Level 2 (pinned 28 October 2026), PLATFORM-SWEEP r3
CS-6, private Verse authority and reliable-operation requirements.

## Hub receipt lookup (C/I)

Accepted: the read authority supplies `membership.subaccount_id`; its
`senderSubaccount` is intentionally null for read. The fallback is server-derived,
not supplied by the caller. Source trace at the reviewed commit:

- `verseModel.js:3975` queries the requested user and Verse with `status=active`.
- `services/channelHubChatAuthority.js:414` binds that membership to the actor
  and Verse; hierarchy, private-room membership, role and channel read policy
  remain enforced before the receipt lookup.
- The same resolver's write branch at `:497` loads the subaccount named by this
  membership and verifies its ID, user and Verse. `reliableSendService.js:171`
  binds that validated sender ID into the write intent.
- `sendReceiptLookup.js:119`, `:168`, `:228` use that identity for both the
  ordinary receipt and deletion tombstone. No persona or a different persona
  yields 409; no automatic replay is authorized. Actor/Verse/action query filters,
  room/channel matching and the unknown-on-unproved-absence behavior remain.

Candidate suite: **13/13**. Reviewer composition of the real authority plus the
real lookup (in-memory storage): **7/7**. It proves matching read/write identity,
deleted receipt behavior, null/empty/changed persona refusal on both receipt
types, and refusal before receipt-table access after lost membership or channel
access. The write-shaped compatibility fallback is also covered by the candidate.

Negative control: the new candidate test on the old `1a3d4bd4` lookup fails with
`CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH`/409 for the valid read-shaped authority.
Candidate source was restored exactly after the isolated control.

PS-FUNC-API-726's accepted no-replay correction carries with this persona fix;
its register status remains **fixed-unverified** pending separate live closure.

## Prescreen bookkeeping (C/I)

Accepted: `rora_embed_worker.py:1175` now considers only `record.required`.
The real `media_assessment.py:74-78` supplies that list from the active policy;
`:113-118` also records specialists that are not required. Their
`unavailable_not_required` status previously made successful prescreens appear
failed. A missing required result produces a non-completed status; an empty
required list cannot become `done/completed`. The existing `provider_pending`
outcome continues to describe in-flight work, not publication clearance.

This function only warms screening results and updates its prescreen job.
`finish_media_prescreen_v1` updates that job's bookkeeping row only. The actual
subject decision (`media_assessment.decide_subject`) and L1 admission remain
unchanged. The proof makes decision/finalization paths forbidden dependencies;
an accidental call fails it. No scanner requirement or release gate is removed.

Worker CI proof runner: **6/6 files**, including **10/10 prescreen tests**.
Cases include the real optional-specialist shape, pending required video,
missing/failed required capability, empty required list, assessment errors,
unavailable store/policy and queue isolation.

Negative control: the new prescreen test with the old worker fails with
`('failed', 'incomplete') != ('done', 'completed')`. Candidate worker restored.
PS-SAFE-API-912 / CS6-PRESEND-1 moves through this independent source-review gate;
whole-item live/phone verification stays separate.

## CI and legal integrity (C)

Fresh read-only GitHub evidence binds all three runs to the exact reviewed SHA:

| Run | Result |
| --- | --- |
| [Backend Suites 41343625383](https://github.com/iamnaym0ri/rora/actions/runs/41343625383) | All four jobs succeed: whole Vitest, security/PG proofs, worker proofs, legal integrity. |
| [Baseline 41343625400](https://github.com/iamnaym0ri/rora/actions/runs/41343625400) | Frontend lint/build, backend syntax, codec and portal jobs succeed. Public Schema Exposure Gate has its existing PR/main/master conditional skip. |
| [Secret Scan 41343625571](https://github.com/iamnaym0ri/rora/actions/runs/41343625571) | Tracked-source and history scans succeed. |

Ten executed jobs succeed, one conditional skip; none failed or pending. The
earlier server-only #283 exception is unnecessary here. No CI run was triggered.

All **349/349** source-binding hashes match the reviewed Git blobs. Exactly the
worker binding changed, to
`bbe3ca5a59664116dce37269f7b2b3a901942745c98d5a0c0e0a9869b64d9fc4`.
All other release fields are identical; `activationAllowed=false`. All three
Vercel deployment guards remain false on reviewed and managed heads.

Local JS tests reused cached Vitest 4.1.11 / zod 4.3.6 / Vite 8.3.0, while the
candidate lock names 4.1.12 / 4.6.7 / 8.3.5. Those local results are fixture
evidence, not an exact-lock installation claim. The exact-commit CI dependency
install and whole-suite pass provide separate evidence. Python CI proofs require
only the standard library. No dependency install or build occurred here.

## Outcome and limits

Implemented by server; independently reviewed here. No new defect or urgent
correction requested. P2: no new physical proof. I: the fixtures and negative
controls above. C: source, hashes and CI. D: unchanged 2.2 proofs carried only.
O: deployment authorization/receipt supplied by the coordinator, no owner
acceptance inferred. PS-3.01, PS-3.11 and PS-3.26 remain **in_progress**.

The coordinator resolved #1679's draft-preservation stop: old 722 is test
residue. Its one post/recovery attempt moves to the authorized 2.2 iOS release;
the previously completed install, DM, notices and accessibility facets carry.
No phone work belongs to this review. See context.md for the retained artifact
and exact next-step fence. No 722 closure is claimed.

No product edit, build/install, phone interaction, production access, deploy,
environment change, migration, user email or social action. Five inherited
untracked entries preserved. MAIN UI TOUCHED: none.
Skills used: none; GitHub connector used read-only.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-e298456f.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-e298456f/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
