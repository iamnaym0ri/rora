# Release 2.2.9: install reconciliation and release findings

`server-verify-release` / `server-mw8zeinm-r0f0x`, on both install receipts (android #2343, iMac #2345), with the
coordinator's note (owner, 10 Nov).
- **Release commit R:** **`4b679c6d2d87ff67f0890fc0ebfed2393c2fe747`** (release-source #2334). It went live under the
  owner's grant (receipt `1292cdef`) and was deploy-verified read-only (#2337, `release-2-2-9-verification.md` at
  `a117c860`).

**Verdict: changes-required / release-findings, with ONE finding: PS-REL-2213.** The coordinator's note directs this.
The 2.2.9 check itself holds: both installs bind to R, preservation holds, and the owner's results pass. The next
release, 2.2.13, carries the owner-direct client fixes and the NCMEC reporter, and the finding is the instruction to
ship it.
- Read-only throughout: no device work, social action, build, deploy, variable or SQL.

## 1. Install receipts

| Phone | Binding to R | Artifact | Preservation |
|---|---|---|---|
| A16 (android #2343) | `release` = R; frontend tree `dcfc48bc…` = client `2537407b` (R2.2.8's client) | debug APK sha256 `8a939842…cdb7`, 25,116,760 bytes; installed APK = built APK; 1 in-place `adb install -r`; same development certificate `2883ac87…1556`; 154 web assets match. Receipt `install-receipt.json` at `bba29c3a`, sha256 **`9039defc…f128`**: matches the message's artifact hash (checked here) | Account 30. 0 mutations; actions 1 → 1; every retained row byte-equal. **Drafts 8 → 6:** two drafts expired automatically at startup under the unchanged seven-day TTL (their prior full-row hashes are recorded). This is existing app behaviour, not an agent action, and no storage was changed by hand |
| iPhone (iMac #2345) | Exact R exported after fetch; frontend tree = client `2537407b`, native tree `ba8ca5ca`; 3068/3068 tracked files | `com.rorasocial.app` 1.0.0 (1), ZIP sha256 `a36cce5f…9891`; 1 in-place `devicectl` install; codesign deep/strict passes; 5/5 entry assets match | Account 28 `/me` 200. 11 drafts, 5 actions, 0 mutations; all 16 rows and the push hashes unchanged at all four reads |

- **Both launches:** Main Feed loaded with no crash observed, and the Aesthetic feed showed its images with the Pexels
  credit. No social action or upload.
- **Live:** `/health` 200 ok, `deployedSha` = R. Only `essential.account_deletion` is non-ok (review-pending, as
  since 2.2.6), and known content is `ready`. `prod-pin` = R; `main` = `b4642c05`.

## 2. The owner's results (coordinator note, 10 Nov; owner-observed, not agent claims)

- **A2/A4:** liking and commenting on other people's posts PASS on both phones. **PS-FUNC-API-501** is fixed live and
  now has installed proof, so it stays **verified**.
- **Owner-direct client fixes** (2.2.10–2.2.12, installed outside the relay): the owner accepted the Aesthetic feed
  tiles, the Info overlay and the masonry layout. Calls start, video works both ways, and the A16 call volume is
  accepted after 2.2.12. These are not in R2.2.9; they ship in 2.2.13.

## 3. Finding PS-REL-2213 (release, the next step)

Ship **release 2.2.13** exactly as board **#2366**:
- **Candidate:** `origin/coord/release-2213` = **`ecc92a9bd3a5e446d25520d32b4e0d40cf2f9017`**, tree `8de96781` (checked
  here). It is a no-conflict merge of:
  - **A, client:** `coord/fix-2212-calls` `f5b4c195`, the 2.2.10–2.2.12 owner-direct fixes;
  - **B, server:** `coord/ncmec-api` `4eed3a5f`, the automated NCMEC CyberTipline reporter, PS-MON-API-780 and the
    Child Safety page wording.
- **Ancestry (checked here):** R `4b679c6d` and `a117c860` are ancestors. Over `a117c860` it changes 41
  `rora-frontend` paths, 3 `backend-logic` paths, 1 `shared` path and 1 docs path. It adds no SQL (no migration;
  44 is already live).
- **C, legal (server adds):** Privacy Policy r11, a factual correction like r10 (a changelog line and a `/privacy`
  notice; no new 30-day clock). Replace only the paragraph starting "What a report to NCMEC contains." with the
  owner-approved text in #2366.
- **Variables:** only the three NCMEC ones (`NCMEC_CYBERTIP_USERNAME`, `_PASSWORD`, `_ENVIRONMENT=production`). The
  owner sets them at the grant, before the guarded deploy.
- **Open in #2366:** the camera flip on the iPhone is still owed (#2365 is blocked on UI Automation). The Play Console
  FGS microphone declaration is an owner item outside the release.
- **Responsible:** server (release source, r11 and the proposal) and imac (review), per #2366.

## 4. Register

- PS-FUNC-API-501 stays **verified**, now with installed proof (the owner's A2/A4 PASS).
- PS-REL-2213 is **open**: the release instruction above.
- Nothing else changes state in this turn.

MAIN UI TOUCHED: none (verification). SWEEP-SOCIAL delta 0. Skills used: none.
