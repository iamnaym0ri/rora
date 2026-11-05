# Server canonical-author fold review — 1d4f0f5a

PLATFORM-SWEEP r3 / imac-review-server / imac-mw3e6y0o-7a8jo.
**Verdict: review-pass**, satisfies server-review, for
**1d4f0f5a5901819772188768c8caf825f8f3a996** (#2064).
Last server pass **#2053**, **f780f221500516b4c7db4c17cddd54571fcb6f88**.
Fold parent **f3f5a86179d1d9f9bfdb546a99e2d1d085192c27** (#2059).
Android request **e47ce6143a91a740a8b28a8b3afe03f43930e111** (#2062).
Both remote refs were fetched and their exact objects verified. Review covers
only the new server-owned delta; earlier backend and binding passes carry.

## Accepted change

Exactly three values in two non-document files change from the assembly parent:

| File / field | Before | After |
| --- | --- | --- |
| shared/legal/release.json / verseNav.jsx binding | c6f7ec4f464b5d256a5c45ade58e19bb447346414172c6d4ec176cc0d92668fc | fbda9a42ed577876a78d163b850afb8361b1f50e9eb7dd3bcfedaf80da7af488 |
| commandPanelFreeze/frozen/intent-surface.json / OPEN_POST_MODAL bodyHash | 0b7ec62c0a5074ea | b862daa62ba1a054 |
| Same arm / bodyChars | 1537 | 1479 |

These exactly match Android's current `canonicalAuthor225` request. The bound
client diff uses `canonicalWriteVerseType` instead of the payload/layout fallback
chain in this handler. The scanner derives the recorded values from those pinned
bytes. All other frozen fields, including historical line metadata, are unchanged.
The other **356** bindings and all manifest metadata are unchanged;
`activationAllowed=false`. No guard or scanner was modified.

The server-owned delta since #2053 contains those same two paths only. Backend
runtime, authorization, migrations, infra and embed-worker are unchanged. Thus
the earlier W-05/W-06/W-09/W-10/W-22/W-24 verdicts carry without another audit.
No new migration needs disposable-DB, sensitivity, rollback or D-066 proof here.
The broader Git history includes the previous assembly: its client source tree
is exactly old **8c98051d**, and its iOS tree is exactly native **d2c298e7**. This
pass does not claim that the corrected Android client has already been assembled.

## Independent source and fixture verification

`python3 docs/reports/platform-sweep-2026-10/imac/evidence/server-review-1d4f0f5a/verify-hashes.py`
passes against immutable Git blobs:

- **7/7** supplied server artifacts and **8/8** Android artifacts recorded in
  the verified server input receipt match their SHA256 values.
- **25/25** requested client hashes and **357/357** combined source bindings
  match exact Android client bytes plus server non-client bytes.
- The old-manifest negative differs on exactly `verseNav.jsx`. The actual
  assembled server checkout also has only that client mismatch and **zero server
  mismatches**. Entry count, all other bindings and metadata remain exact.
- The fold has exactly the two requested product paths and three changed values.
  Scanner bytes are identical to the last server pass. All three deployment
  guards remain false, including in the local iMac worktree; whitespace passes.

The Node 22.23.3 `verify-scanner.mjs` executes the exact unmodified server scanner
through an in-memory Git input loader. No peer source file is copied or edited.
All **127** handler hashes and behavioral fields match the folded baseline.
Only `OPEN_POST_MODAL` changes between old 8c98051d and Android e47ce614. Its full
derived record, except line metadata, matches; the old baseline is rejected.

An initial local checker attempted strict equality of all historical `bodyChars`
metadata and found five pre-existing differences. The production contract at
`backend-logic/tests/commandPanelFreeze.contract.mjs:180` explicitly excludes
`line` and `bodyChars` from its comparisons. The final checker follows those
existing fields, separately asserts the changed arm's exact character count,
and records that all five unrelated metadata differences are identical before
and after. No baseline or product test was weakened or rewritten.

The full **9813/9813** freeze run, its **9812/9813** old-baseline negative, the
actual legal guard's **357/357**, and Android's 115 Node / 37 Chromium cases
remain attributed peer evidence. They were not rerun as full suites here.
Independent checks above establish this fold's exact hashes and scanner result;
they do not establish installed/live product behavior or full legal readiness.
The four carried legal-readiness issues remain unresolved.

## CI and remaining work

This is the requested mechanical hash/baseline fold, pushed `[skip ci]` under the
standing fold cadence. No hosted CI or build is claimed for this server head.
**Android's corrected combined final client-source and the corrected release-source
must each pass all ten required hosted jobs, without exceptions.** All-green
evidence for the old 8c98051d/f3f5a861 composition does not certify the correction.
Android incorporates this fold once and completes the intact ordinary build and
hosted CI. Source review and targeted iPhone parity then follow that final source.

PS-FUNC-IOS-746 and PS-UX-IOS-742 remain open for corrected-client verification;
Android PS-FUNC-WEB-468 supersedes 746 as its proposed source fix. PS-FUNC-IOS-745
has fixture acceptance but lacks the successful live legacy-200 proof. C-731 and
internal post swipe remain unproved. This hash review closes none of these IDs.
Other half-sheet, Save/zoom, island and real-call proofs remain post-release.
Migration39/40 production application, catalog/grants/runtime D-066 checks and
release actions remain under the owner's separate grant. PS466 stays separate.

## Preservation and handoff

No phone access this turn. Historical state from delivered iMac **#2060** carries:
one completed install of 8c98051d/native d2, all 154 assets matched, account28 at
Main Feed, twelve recovery records with working/durable SHA256
`61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6`.
The eleven original records remain byte-identical. Both unknowns remain untouched:
the #2009 unkeyed Aesthetic create/draft and operation
`f7fa063d-9353-47aa-8acf-6a7507b1667e` from the later GrungeV attempt. No resend,
discard, retry or assumed reversal. Server reconciles both read-only at the
scheduled release verification. No repeated build or install of old 8c98051d.

No new product finding. PS-3.11 and PS-3.26 remain in_progress. MAIN UI TOUCHED:
none by this review. Skills used: none applicable. No production read/write,
deploy, environment change, social action, user email or store action. Five
inherited untracked paths preserved. Only iMac reports/evidence changed.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing
documentation commit cited in the handoff. Evidence: `evidence/server-review-1d4f0f5a/`.
