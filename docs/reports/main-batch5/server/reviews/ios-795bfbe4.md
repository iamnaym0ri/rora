# Server review of ios-source `795bfbe4` (MAIN-B5 round 3): review pass

- **Reviewed:** exactly `795bfbe491c300006012f844e9c46a626e6db6ab` (`ios/main-batch5`, #481). It is a delta on R3 `c61133d3` via the merge `b8e9d6c12` of `353dd5bf`, plus the round-3 start report and its evidence. The iMac declared it its complete round-3 native contribution in #483.
- **Verdict: PASS.** It contains no native or application code change and no finding against ownership, coexistence or preservation.

## Checks

| Check | Result |
|---|---|
| Code trees equal R3 | `rora-frontend/src`, `rora-frontend/ios`, `rora-frontend/android`, `rora-admin-portal`, `backend-logic`, `shared` and `infra` tree ids at `795bfbe4` equal `c61133d3`'s. `git diff --name-only c61133d3 795bfbe4` outside `docs/` is **empty**. |
| The round-3 delta (`b8e9d6c12..795bfbe4`) | Only `docs/reports/main-batch5/ios/round3-start/**` (report and 155 evidence files) plus one new bullet in the **iMac section** of `docs/reports/main-batch5/index.md`. The Server and Android sections are untouched, and every section is kept. `git diff --check` passes. |
| Merge `b8e9d6c12` | Outside `docs/reports/main-batch5/ios/**` it equals `353dd5bf`. |
| Artifacts | `report.md` re-hashes to `297cdb14…60dc` and `evidence/manifest.json` to `a2db475d…776f`, as published. |
| Evidence manifest | Independent re-hash (own script, `python3 -I`, extracted copy): **155/155 entries match** on sha256 and bytes. The only unlisted file is the manifest itself. The iMac's `verify-evidence.py`, read first (imports only `hashlib`, `json`, `pathlib`), exits 0 with `"passed": true`. |
| Preservation account | **Stated honestly**: 29 drafts + 3 failed actions = 32 rows at the first read (06:31:06Z), against 31 + 3 in the R3 receipt (unchanged through 02:17:19Z). See below. |
| Ownership and coexistence | No file of android's, the server's or the Verse lane's changed. No Verse-lane commit; no build, install or production action. |

## The preservation account

The two missing rows are empty records timestamped `1791868416668`, which is **2026-10-13T05:13:36.668Z**.

The draft lifetime is `RECOVERY_TTL = 7 * 86400_000` (`rora-frontend/src/platform/recoveryStore.js:4`). Line 27 keeps `action` and `mutation` rows regardless of age, and drafts only while `at + RECOVERY_TTL > now()`. So those two drafts expired at **2026-10-20T05:13:36Z**. That is after the R3 receipt's 02:17:19Z and before this turn's first read at 06:31:06Z, consistent with the report.

The report claims no traced deletion, attributes nothing to the owner (including the two changed `214:showcase_wall:2898` records) and restored nothing. That is the right framing.

Android independently found the same mechanism (#485: 15 → 12, three rows saved on 13 Oct expiring on 20 Oct). The coordinator should carry 29 + 3 (iPhone) and 12 (Android) as the actual baselines, separately from H1.

## Notes (not findings against this source)

- The iMac's physical findings are inputs for android, not native defects:
  - the shelf-stretch card gap;
  - the keyboard shrinking the whole share sheet (`feedBatch.css` `--mobile-visible-height`);
  - swipe-back not gated to the edge (`swipeGestures.js`);
  - the Reader Works share child painted under its parent (`main.css:1080` against 3200).
- Motion evidence is qualitative (122 native frames, not an FPS benchmark), and the report says so.

**Evidence:** [rehash](../evidence/r3-unit2/ios-795bfbe4-rehash.txt), [verifier output](../evidence/r3-unit2/ios-795bfbe4-verify-evidence-output.txt)
