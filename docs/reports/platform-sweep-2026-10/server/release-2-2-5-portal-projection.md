# Release 2.2.5 — portal hold labels and author post projection

PLATFORM-SWEEP r3, server-fix-continue, execution `server-mw1lvxpm-s8dyn.a1`.
Base `28ab80dba2165baaa575c8943b4333fc96c62f19`, delivered server-work #1940,
message `d3578e39-b30e-4024-89af-17ca67f8800c`. Source is the commit containing
this report on `server/platform-sweep-22-r`; the handoff records the pushed SHA.

## Outcome and scope

PS-FUNC-ADMIN-069 and PS-SEC-API-067 move from open to **fixed-unverified**.
Source, isolated regression checks and the embedded portal build are complete.
Independent review, the combined owner-granted release and live/installed
verification remain. No owner acceptance or live resolution is claimed.

Start check: context, directives and AGENTS read; clean exact base fetched;
SSH push dry-run passed; all 14 validated input artifacts match. No new group
input, client merge or intermediate binding fold. The #1940 count/privacy
checkpoint and the accepted W09 restoration/W26 work carry unchanged.

## 069: audit mismatch, then the reproduced presentation defects

The older description suggested two missing server projections. Current source
and isolated calls show that both already preserve the needed data:

- `moderation/repository.js:listByDecisionState` selects the complete state row
  for pending/flagged queues, including `metadata.publicationGate`.
- `privilege/reviewedPostService.js:getPostReviewSnapshot` preserves the atomic
  RPC's `modState` and `reviewVersion` for post detail. The privilege router
  passes those fields to the portal. The route authorization is unchanged.

The queue already mapped `awaiting_attached_file` to an attached-file label.
The detail screen displayed only the generic stage. This is an **audit mismatch**
in the old wording, not evidence of a new missing database column or endpoint.
No server queue, review RPC, authority or migration change was needed.

The shared portal stage helper also reproduced four failing cases on the base:
retained files-hold metadata and retained message-admission metadata after
release/removal; a human keep-held decision still labelled automated; and a
failed admission falling back to its old automated gate. Current state now
takes precedence: released/removed rows have no pending-stage label, a human
decision stays human, and a failed admission cannot resurrect an old checking
label. Pure files holds remain automated; quarantine, reason codes and required
check failures retain their human classification.

`holdReasonOf` now lives in `rora-admin-portal/src/lib/mediaSafety.js`, used by
both QueueScreen and ContentDetailScreen. The detail text explicitly says each
attached file must clear its own media review before the work can be released.
It does not promise that approving the work alone clears its files. Existing
restricted-case guards, reveal scope, decision controls and server release
enforcement are unchanged.

## 067: the persisted gate stays out of browser post metadata

`projectVersePostForResponse` previously projected media while copying the raw
`metadata.moderationGate`. The actual create and Reader recovery fixtures
reproduced this on the exact base, including a synthetic restricted reason in
the stored gate. The existing safe `review` projection already withheld that
reason; the second copy in raw metadata bypassed that projection.

The shared response boundary now removes only `metadata.moderationGate` from a
copy of the row/metadata. It never mutates the stored row, its gate, or the model
argument. Ordinary metadata (Reader identity, author preferences, aesthetics,
content warning and unrelated fields), IDs, caption, visibility and media stay
intact. Legacy null/false/string gate values are omitted too. Rows without that
key keep their existing shape.

This boundary covers the Aesthetic/legacy Reader create, Reader recovered
create, generic post edit, Verse profile create and the existing post list,
focus, board/saved and related-item callers. Using one boundary prevents later
reads or a replay from restoring the raw gate. Existing authorization and held
post filtering run before this projection and are not changed.

Consumer check (source, not live): no `moderationGate` or `publicationGate`
reference exists in the integrated `rora-frontend/src` at this source. Main's
`toMainContentRow`, typed Reader's `projectReaderWork` and typed Showcase's
`projectShowcaseWork` already enumerate public fields instead of copying raw
metadata. They require no repair here. This is not a review of Android's final
unmerged candidate.

The intentional response change is the absence of that private metadata key.
The established owner-safe `review`/`_moderation` admission and recovery fields
remain, including replay/unknown/removed outcomes. Clients still render an
author's held post as an ordinary posted item, never a scanning notice, and
must not resend a committed operation. No endpoint or new client capability is
introduced. Walkthrough contract `.12` and all 67 desired examples are unchanged.

## Verification

Proof labels below are **fixture** or **source/local build**, never live.

- Before implementation: 12 failures and 110 passes in three files, with only
  test changes over the exact base. Four failing portal lifecycle cases, five
  raw-gate projection cases, one restricted create case, and two Reader replay
  cases establish the failures. Ordinary metadata and existing file-stage
  controls pass. `baseline.txt` retains the full result.
- Final focused Vitest run: **200/200**, seven files. 23 new cases (15 portal,
  eight response projection), plus stronger assertions in the existing create
  and replay cases. No tests retired. The prior source assertion for the
  attached-file label now points to its shared helper after the mechanical move.
- The real create/gate, replay handler, repository read, atomic detail adapter
  and post read filters run with isolated database/provider IO. Tests cover
  persisted-gate retention, immutability, held/released recovery, owner held
  content, other-viewer exclusion, removed shells and reveal-scope regression.
- Both JSX consumers have source wiring checks. This is not a DOM, browser,
  live operator-session, production SQL/RLS or phone observation. No moderation
  decision is submitted. The sanitized runner blocks dotenv and uses inert
  test configuration; no backend `.env` or production credentials are read.

Command (from repo root):

```sh
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs \
  backend-logic/tests/portalAdmissionProjection.test.mjs \
  backend-logic/tests/resourceDeletionCompletes.test.mjs \
  backend-logic/tests/portalRevealScope.test.mjs \
  backend-logic/tests/publicationGateEdits.test.mjs \
  backend-logic/tests/verseB6ReaderCreateReplay.test.mjs \
  backend-logic/tests/profileMainPostsReviewStage.test.mjs \
  backend-logic/tests/heldPostReads.test.mjs
```

## Portal build and release-proposal entry

The current `check_go(admin-portal-build)` returned **GO=true**, reason
“not paused, batch active, action allowed for this task”, immediately before
the build. The historical expectation of a denied portal build did not apply
to this execution. No gate was bypassed and no build refusal is outstanding.

`npm run build` in `rora-admin-portal` passed with the existing lockfile, using a
minimal local child environment. It writes the normal embedded
`backend-logic/priv-portal-dist`; the new JS asset and index replace the old JS
reference, while the CSS remains identical. Vite reports its normal large-chunk
advisory. No dependency or configuration change was made. The build log, gate
receipt and manifest record source hashes, lockfile hash and output hashes.

**Combined release entry:** include the reviewed source, embedded index/JS and
mechanical binding refresh together. This chunk changes backend bytes and
portal assets; it has no SQL, variable, install or email step. After the combined
owner grant, verify the served index references the reviewed JS hash; use an
authorized read-only portal session to compare queue and detail on available
owner test content. A pure files hold should say attached-file check/automated;
a human decision should stay human; terminal rows must not retain a waiting
label. Test-fixture availability is UNKNOWN until that check. Do not create a
restricted report or release held media for this proof. If no suitable live row
exists, carry the fixture result and mark live coverage unavailable honestly.

Verify an authorized author's benign post/recovery response keeps ordinary
content and the established receipt fields without raw `moderationGate`.
Retain the final combined phone parity and C-PRIV live matrix from #1940.
Rollback is the previous reviewed combined release, source and embedded assets
together, under the operator grant. No schema rollback or data rewrite applies.

## Remaining work and controls

Remaining server order: board/Verse total projections and 061 route-less logs,
then call UI server needs and the next E2EE groundwork step, **OFF**. No claim
of new call encryption behavior. 081/080b and mixed Hub media remain deferred
P3s; W09 scope is not expanded. C-PRIV live verification stays pending.

One own binding is refreshed (`backend-logic/verseArch/verseService.js`);
357 bindings validate. Android's final cumulative request remains for its
candidate. `activationAllowed=false`, all three Vercel guards remain false,
and the same four legal-readiness issues carry. No shared client/native edits.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0, no reversal needed.
Skills used: none applicable. No production read/write, deploy, environment
change, phone action or user email. Preservation records are unchanged.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this
source commit. Evidence: `evidence/release-2-2-5-portal-projection/`.
