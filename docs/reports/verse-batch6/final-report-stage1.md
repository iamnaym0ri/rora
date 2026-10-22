# VERSE-B6 Stage 1: final report

Task `server-verify`, execution `server-mvju01rf-l41g7`, 2026-10-22. The server's final reconciliation of the Stage 1 release. It is read-only: HTTP checks and committed receipts only. No SQL (#86), no writes, and no re-testing of what is already confirmed (delta-checks directive).

**Evidence codes:**
- **C**: source.
- **I**: isolated (tests, disposable PostgreSQL, browser fixtures).
- **P2**: physical, on both phones.
- **R-installed**: the exact release R installed and observed on a phone.
- **O**: owner. No row here claims owner acceptance; that is the one remaining gate (B6-1.26).

## 1. The release, end to end

| Gate | Evidence | Result |
|---|---|---|
| Source R | `9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc` on `server/verse-b6-r` (combined-source #744) = base `dec33f21` + client `1557ccdd` (#740) + server `0381fde8` (#726, review #737) + iOS `79221d41` (#736, ios-complete #742). Trees equal their reviewed inputs; legal 349/349 bindings; `activationAllowed=false` | PASS (C) |
| Release application | receipt `server/evidence/release-application-stage1.md` (`90bd67bd`), under the owner's one-time grant: grants migration (17/17 verified), the API deploy (Railway `5a09f517`; attempt 1 refused by Railway's incident pause, attempt 2 PASS), report index (7/7 verified); variables fingerprint unchanged; rollback target `9df352ba` | applied |
| Deploy verification | #747: Railway `5a09f517` SUCCESS on R (independent read-only CLI read); `/health` = R; the public wall `share.wallUrl` probe; the owner-runtime `keyedCreateReplay` probe (receipt) | PASS |
| **Live now** (this check, 2026-10-22) | `/health` `deployedSha` `9a2ca7cc…`, status ok, **14/14 workers ok**. The `drift` worker, absent at 17:24Z, is listed again, which closes the #747 watch item | PASS |
| iPhone install | #750, receipt `imac/release-9a2ca7cc.md` (`86284074`; the three cited hashes verified). Built from exactly R (client `1557ccdd`, native `1a00`, composition = R); ZIP `2217501f…`; certificate `f71de1df` unchanged; 152/152 assets; one in-place install | **R-installed** |
| iPhone preservation | account 28: 19 drafts + 3 failed actions, 0 mutation records, all 22 row hashes, the whole journal (`7cf019f5…`), the durable mirror and push all identical before and after | PASS |
| iPhone smoke | Reader Reading Room, Channel Hub Switchboard ("Food Medicine") and Showcase Promenade enter/exit; exact Main origin and scroll restored; Command index, page, nested Back and Exit | PASS (P2 component) |
| Android install | #751, receipt `android/release-stage1-2026-10-22.md` (`bbb76c20`; the three cited hashes verified). `source` = R; APK `dc6337f8…` = pulled; 152 assets match the build; signer `2883ac87` unchanged | **R-installed** |
| Android preservation | account 30: all six draft rows and the whole journal (`2b90d982`), local storage and sign-in exact; XSRF changed and a Pexels cookie removed are recorded | PASS |
| Android smoke | Main signed in; Reader and Showcase enter/exit with exact Main scroll; Resources task, native Back and Exit; 28 receipt checks, 12 screenshots | PASS (P2 component) |

**Reconciled limit A6-RELEASE-HUB-01:** Android's account 30 has joined no Channel Hub, and no join was manufactured, so Android has no live Hub smoke test on R. The **iPhone receipt covers the live Hub** (a Switchboard enter/exit on R). Android's Hub coverage is the reviewed exact-source P2 fixture evidence (#718/#740), carried by source equality. This is a coverage limit, not a defect.

## 2. Every Stage 1 row

"Reviewed" = an independent review of the exact source. "Carried" = an earlier pass on unchanged code, carried by source equality.

| ID | Requirement | Lead | Implemented (C) | Independently reviewed | Isolated (I) | Physical (P2) | Installed and observed on R | Remaining limit |
|---|---|---|---|---|---|---|---|---|
| B6-1.01 | Baseline and investigation import | server | yes: base `dec33f21`, imports with provenance | C provenance | — | — | not applicable | historical import only |
| B6-1.02 | Foundational phone gaps, design kit | imac | yes (bounded reconciliation) | #740 final; earlier units carried | — | #660/#702/#718 | both phones | broader configurations bounded |
| B6-1.03 | Recipe and integration contracts | server | yes: `contracts.md` revision 21 (C6 ids) | #737 (server); client consumption #740 | gate 17/18/9603 | — | backend live #747 | — |
| B6-1.04 | Phone Verse frame | android | yes | #740 | browser fixtures | carried #718; corrections #728 | both phones (frame, exit) | — |
| B6-1.05 | Navigation and reading/list position | android | yes | #740 | entry/restore tests | prior returns | **both phones: exact Main origin/scroll restore** | — |
| B6-1.06 | Keyboard, sheets, focus isolation | android | yes | #740 (Aesthetic delta), #728 (legacy) | browser deltas | carried | carried | — |
| B6-1.07 | Reader work view and Focus | android | yes | #740 | — | #660/#702/#718 | iPhone Reader smoke | no owner acceptance |
| B6-1.08 | Ink Archive | android | yes | #740 | — | #660 | carried | no owner acceptance |
| B6-1.09 | Reading Room | android | yes | #740 | — | #689/#702 | **iPhone: Reading Room on R** | no owner acceptance |
| B6-1.10 | Broadsheet | android | yes | #740 | — | #689/#702 | carried | no owner acceptance |
| B6-1.11 | Reader secondary journeys, operation truthfulness | android/server | yes: SR6-01..09, keyed create (C6-OP.1), E-CREATE-RECOVERY-01 | #737, #740 | Reader replay 25, upload refusals 12, signal tests | — | backend live; runtime `keyedCreateReplay` probe | no fabricated writes on real accounts |
| B6-1.12 | Channel Hub inventory and design | imac | yes | peer evidence | — | #702/#718 | — | — |
| B6-1.13 | Channel Hub phone experiences | android | yes: three layouts, C6-CH-GRANT UI | #740 | browser fixtures | #718 | **iPhone: live Switchboard on R** | A6-RELEASE-HUB-01 (Android has no joined Hub) |
| B6-1.14 | Showcase inventory and design | imac | yes | peer evidence | — | #718 | — | — |
| B6-1.15 | Showcase phone experiences | android | yes: three layouts, public share | #740 | browser fixtures | #718/#728 | **both phones: Showcase on R** | — |
| B6-1.16 | Command Panel as pages | android | yes: role-filtered Menu pages | #740 | browser fixtures | #718/#728 | **both phones: Command index/page/nested Back/Exit** | — |
| B6-1.17 | Command Panel wiring | server | yes: freeze reconciliations 1–9; reports by id; grants | #737 | freeze 9603/9603; recovery 9 | — | backend live | **L13** (below) |
| B6-1.18 | Creator and Design Studio combinations | android | yes: legacy/V1/V2 | #740 | 9 Showcase combinations (#718) | carried | carried | **L13**: stored-image position-only API missing |
| B6-1.19 | Identity, fonts and media | server | yes: Verse persona names (S-GRANT-NAME), typed media, Q4 anonymous artist | #737, #740 | access members 7, Showcase owner decisions 24 | carried | backend live | — |
| B6-1.20 | Overview integration | server | yes (projections; no new UI needed) | #737, #740 | integration map | — | backend live | — |
| B6-1.21 | Look Into integration | android | yes | #740 | integration tests | carried | carried | — |
| B6-1.22 | Main entry and projection paths | android | yes: approved Main changes Q5/Q10/Q12 only | #740 | 77 integration + 34 seam tests | — | both phones: Main signed in, exact returns | — |
| B6-1.23 | Loading, updates, failures | android/server | yes: typed outcomes, by-id report read, queue 503 | #737, #740 | 28 operation tests; report recovery 9 | — | backend live | create resend gated on `keyedCreateReplay` (live: true) |
| B6-1.24 | Readability, interaction, responsiveness | imac | yes: contrast/targets/containment | #740 | 12 scoped browser checks | #718/#740 | carried | no exhaustive OS-font/screen-reader/performance certification |
| B6-1.25 | Review and assemble the exact source | server | yes: R `9a2ca7cc` | #740/#737/#736/#742 | build check, backend vitest | — | deployed #747; both phones built exactly R | — |
| B6-1.26 | Deliver Stage 1 on both phones | android/imac | **both phones installed R in place** (#750, #751) | — | — | both release smokes | **both phones** | **owner natural recheck/acceptance (O): the one remaining gate** |

## 3. Main integration results

- **Main UI:** only the approved changes ship:
  - **Q5:** the Verse mute on Main's comment path for that Verse's posts;
  - **Q10:** a definite "this file can't be used" for a refused upload (server typing plus client copy);
  - **Q12:** the Creator placeholder contrast.

  Every other Main surface is unchanged (client review #740; Main equality in the release smokes).
- **Seams, verified on R:** Main → Verse → Main entry and exit restore the exact origin and scroll on both phones.
- **Projections:** Overview, Feed, Saved, Profile, Library, Look Into, Share and activity are reconciled with the Verse changes (C6-MAIN; contracts revision 21). Server-side, the Q5 mute and the Q10 typed refusal are live.

## 4. Limits and named follow-ups (not defects of this release)

1. **L13 (android, serious limitation):** there is no stored-image position-only API. Repositioning needs the upload draft, and an interrupted binary may need the image reselected.
2. **A6-RELEASE-HUB-01:** no live Hub smoke on Android (no joined Hub; joins are never manufactured). The live Hub is covered on iPhone.
3. **The wider deletion census:** about 60 actor-style columns outside the deletion manifest (`server/evidence/set12-wider-census.txt`), for their own audit track.
4. **Main post create and the legacy Feed post** answer 500 for a byte-inspector refusal. Q10 did not cover them (a Main change for the owner).
5. **B6-1.24:** no exhaustive OS font-size, screen-reader or performance certification.
6. **Railway security incident (21 Oct):** the owner rotates credentials after this release, then re-reads the rollback target (`9df352ba` carries the pre-rotation variables).

## 5. Inputs carried to the store-policy stage

- **Legal:** `activationAllowed=false`; `checkLegalRelease` still reports `release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch` and `release_evidence_incomplete`.
- **Signing and distribution:**
  - the iPhone build is the existing signed development profile (`aps-environment: development`, `get-task-allow`);
  - Android uses the existing signer `2883ac87`.

  Store distribution signing and production push entitlements are store-stage work.
- **Follow-ups 1–6 above**, and the Stage 2 outline (`docs/batch6/stage2-outline.md`).

## 6. Rollback position (unchanged, recorded)

1. **API:** Railway `9df352ba` (`1805fe28`). **Never `446995f5`, `79b56524` or `4d2327da`.**
2. **Then the report-index rollback:** `0d275188…`.
3. **Then the grants rollback:** `370c1675…`, after the API rollback.
4. **Q11 deletions:** ids already cleared stay cleared.

## 7. For the owner: what to look at (natural recheck, B6-1.26)

On each phone, open three Verses from Main:
- a Reader (Ink Archive, Reading Room or Broadsheet);
- a Channel Hub;
- a Showcase.

For each one:
- See that it looks like its own place, not Main.
- Open a work or a channel.
- Use the Menu: its pages, nested Back, and the worded Exit Verse at the end.
- Leave with Back from the Verse's home.
- See Main restored exactly where you were.

On a Showcase you own, the statement editor is in the Menu. Your acceptance is the only remaining gate.
