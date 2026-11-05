# Release 2.2.5 canonical author binding and intent fold

Task `server-contract-request`, execution `server-mw3dtr0y-hnlrw`.
Input Android #2062 / `1ca08c9a-8ecb-4594-be57-f02c875c0c13`.
Base `f3f5a86179d1d9f9bfdb546a99e2d1d085192c27`; exact fetched Android
`e47ce6143a91a740a8b28a8b3afe03f43930e111`.

## Completed source change

The current cumulative request has one binding mismatch. The older three/four
file requests are already fulfilled and were not applied again. Updated only
`shared/legal/release.json`'s existing `rora-frontend/src/verseNav.jsx` hash:
`c6f7ec4f464b5d256a5c45ade58e19bb447346414172c6d4ec176cc0d92668fc` →
`fbda9a42ed577876a78d163b850afb8361b1f50e9eb7dd3bcfedaf80da7af488`.
All other 356 bindings and every release metadata value are unchanged;
`activationAllowed=false`.

Also applied the explicitly requested `OPEN_POST_MODAL` derived fields in
`backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json`:
`bodyHash` `0b7ec62c0a5074ea` → `b862daa62ba1a054`, and `bodyChars` 1537 → 1479.
The existing scanner independently derives both values from exact Android bytes.
Its emitted arm equals Android's supplied intent-after.json. Every other frozen
property remains byte-identical, including the stored line metadata (4861;
the generated source line is now 5091). No authority, destination, allowlist,
assertion, scanner, generator or runtime behavior is changed by this fold.
The client source diff for the bound handler replaces a presentation-type
fallback with the already available canonicalWriteVerseType.

The existing assembled R2.2.5 history remains an ancestor. No reset, merge of
unreviewed client bytes, or native/client file edit occurred. Non-document diff
is exactly three values in two server-owned files. No new finding is opened for
this mechanical dependency: Android PS-FUNC-WEB-468 / PS-FUNC-IOS-746 and
PS-UX-WEB-462 / PS-UX-IOS-742 own the underlying product corrections.

## Independent source/fixture verification

- Fetched the exact Android SHA from origin. All eight validated artifact hashes
  and all 25 cumulative requested Git-blob source hashes match (`inputs.json`).
- `node .../fold.mjs --apply`: unchanged generator derives the supplied arm;
  scope assertions enforce exactly the requested fields and binding. Both files
  were checked before either was written. `fold-proof.json` records file hashes.
- `node --import ./.../virtual-peer.mjs backend-logic/tests/commandPanelFreeze.contract.mjs`:
  unchanged full suite **9813/9813 PASS**, using pinned Git-backed client sources.
- The same command with `--negative` reads the old frozen baseline from the base
  commit: **9812/9813**, exit 1, exactly `OPEN_POST_MODAL bodyHash`. No assertion
  changed. Logs: `freeze.txt`, `freeze-negative.txt`.
- `node .../legal-proof.mjs`: unchanged actual artifact guard **357/357 PASS**
  with exact Android client blobs. Old-manifest negative fails on exactly
  verseNav.jsx. The current server-only working tree has that same single
  expected client mismatch; no server source mismatch. No guard bypass.
- Full legal readiness remains false for the four carried prerequisite,
  selection and evidence issues, listed in `legal-proof.json`; no activation.
- All three Vercel deployment guards remain false. Whitespace/JSON and the
  explicit changed-file secret scan are recorded in `scope.json`/`secrets.txt`.
- Node v24.14.1, pure source fixtures; no ordinary build, hosted CI, database
  proof or production read was needed or performed. No check_go build action
  was attempted. Prior unchanged backend/disposable proofs carry.

The fixture adapter reads exact Git blobs in memory. It never copies client
files, replaces an assertion, or claims an ordinary build. All guard sources
are unchanged. Android must incorporate this source once, run its intact
ordinary build, then publish a final client-source with all ten required hosted
jobs green. The corrected combined release must also have all required CI
green with no exception. This source is pushed with `[skip ci]` under the fold
instruction and goes to the iMac for a hash/delta review.

## Carried review and release state

Prior release source #2059 `f3f5a861` was all-green on its exact head (runs
41998594849,41998594868,41998594835; unchanged rel.mjs ci passed). That is evidence
for the old Android8c assembly only. No production deployment was granted or
performed. The next approved assembly must include the corrected final client;
this fold itself is not a replacement release-source or deployment grant.
Migrations31–40 and the full proposal remain unchanged and unapplied in production.

Android reports 115 Node and 37 real-component Chromium checks on e47ce614,
including canonical coordinates, scoped immediate author rows, success and
unknown/no-resend fences. These are carried peer evidence, not rerun here or
physical acceptance. Its full build and hosted CI are pending this fold.
PS-FUNC-WEB-467 / PS-FUNC-IOS-745 fixture acceptance carries; installed/live
acceptance remains outstanding. PS-3.11, PS-3.26 and PS-4.02 stay in_progress.
No item is marked done, installed, live-verified or owner accepted here.

## Preservation and unresolved work

Grouped #2058–2062 read together. iMac #2060 supersedes its automation blocker:
one in-place install of 8c + d2c298e7, 154/154 installed assets, but changes
required746/742. Peer final state 09:23:36.280Z on 5 Nov: account28 Main Feed,
12 durable rows, the original11 unchanged, hash
`61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6`.
This server turn makes no fresh phone preservation claim.

Preserve BOTH unknown attempts, separately:

- Historical account28 Aesthetic Verse1/persona1 create at
  2026-11-04T21:11:14.350054Z (#2009).
- Account28 intended Verse138 Private text create at
  2026-11-05T09:19:03.066777Z, operation
  `f7fa063d-9353-47aa-8acf-6a7507b1667e`, one POST400 then status404.
  The exact400 code was not retained and no postId is confirmed.

Both remain UNKNOWN pending separately scheduled read-only reconciliation at
release. No replay, resend, draft cleanup, deletion, absence inference or
reinstall of8c. C731 cold-link/deletion and internal post swipe remain unproved;
other owned-list timeouts/warm cross-Verse identity observations remain separate
follow-ups. PS466 tooling stays separate. A16 preview/drafts untouched.

MAIN UI TOUCHED: none authored. SWEEP-SOCIAL delta0. No production operation,
deploy, variable, migration, phone, call, user email, protected-record or parking
file access. Skills used: none applicable. No subagents.

Report: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-canonical-author-bindings.md
Evidence: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-author-bindings/
Context: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
