# MAIN-B4 final report: combined R3 `410590b8`

**Status:** R3 is live and installed on both phones, and both installs are independently reconciled. R2's two release findings are closed on the iPhone in R3: B4-R-IOS-01 (the iPhone root-scroll pan) and B4-08.5-iOS (exact 50 MB selection). **No blocking defect remains.** Nothing in this report claims owner acceptance.

R3 is R2 plus one native iOS file. Its backend is byte-identical to the deployed R2 backend, so R3 needed no deploy, SQL or environment change.

Written by the server on 2026-10-17 in a direct operator session (Claude Opus 5.5) under the owner's grant for finishing MAIN-B4. The server's relay turn budget was used up (blocker #33). Everything was read-only apart from this documentation commit, which comes after R3; the phones were built from R3 itself. It supersedes the R2 report (`de0d9f56`).

## Owner summary (natural recheck)

**Implemented:**
- **R2 (from R):** comment editing in the normal composer; "View N replies"; the avatars; the Share header and Search control; DM and Look Into swipe order and history; previews, multi-select and 50 MB uploads; video first frames; the DM placeholder; Joined and Owned ordering; the 63-Verse Library; Create's inner scrolling; Overview media; the Profile comment card; the Report dialog; account 30's My Library access; Reader 303/228 members-only.
- **R3:** one iPhone-only change keeps the app still when you tap into a Reader comment box or a Create field.

**Reviewed:** every input was independently reviewed before assembly. The client is iMac PASS #263, the server iMac PASS #270, and the iOS fix server PASS #307. R3 passed backend tests and the legal binding check, and its live backend was verified read-only (#310).

**Installed and observed on each phone:**
- **iPhone (#315):**
  - the page no longer moves when you tap the empty Reader comment box, in half or full sheet; it moved 388 pt on R2;
  - Create's address and description fields no longer move it either; they moved 214–285 pt;
  - Edit, Reply swipes, inner scrolling and closing the sheet still behave;
  - an exact 50,000,000-byte file is accepted and 50,000,001 bytes is refused, nothing sent;
  - a video shows its first frame before Play;
  - the DM placeholder is right.
- **Android (#314):** the same APK as R2, now installed for R3, with your data preserved. Reader 303, the keyboard edge, reply swipes, DMs and Look Into, the Library shelves, Create, Overview and the Report entry all checked.

**Unverified or limits:**
- **iPhone, untested:** VoiceOver, an external keyboard, landscape, and pinch zoom on Main. Pinch zoom now anchors at the top-left.
- **Not repeated on R3:** Profile comments and the Android 50 MB and video checks. Android's APK is byte-identical to R2's, so its R2 evidence carries.
- **By design:** no real sends, likes, reports or shares.
- **Worker memory:** watch the margin at 2/2 slots.
- **Owner acceptance:** outstanding.

## Sources, reviews and production

| Item | Exact reference | Review / verification |
| --- | --- | --- |
| **R3** | `410590b876cda4a004462c2a02d66b242d098b1c` on `server/main-batch4-r`, root `ee28bce2`. Parents: `de0d9f56` (R2 plus its final report) and I `42b1dd56`. Runtime delta from R2: `rora-frontend/ios/App/App/SceneDelegate.swift` only. | [Assembly record](server/assembly-r3/record.json) and [tests](server/assembly-r3/tests.txt). Backend Vitest 34 files / 743 tests and node:test 51/51 pass. Combined-source #308. |
| S, server | `564c78ca`; backend `d28820a9` | iMac PASS #270; server-complete #273 |
| C, client | `e18aadd4`; frontend `src` `907b6d8c` | iMac PASS #263, carried at #295 |
| I, iOS | `42b1dd56` (fix `1ba12d7d`: hold Main's outer web view at rest; WebKit's keyboard inset kept) | Device-tested #304; ios-complete #306; server ios-review PASS #307 |
| Legal | `release.json` identical to R2: 342 bindings, none in the R3 delta, `activationAllowed=false` | `checkLegalRelease.mjs` shows only the 4 inherited readiness items and no source mismatch; artifact integrity ok |
| **Production API** | Railway **`19ff295a-51cc-42d3-bd3e-dcb0db29c360`** at R2 `4bc50183`, the only active deployment. `backend-logic`, `shared`, `infra` and `embed-worker` are equal in R2 and R3. Rollback: `cf3a490d` (R `2ccb0ec0`), then B `14d2f11b`; never `79b56524`. | Owner Backend live #309 ("nothing server-side changed"); deploy-verified #310. `/health` ok, `deployedSha=4bc50183`, workers ok, 0 triggers, API variables unchanged. |
| **Worker (50 MB)** | `adorable-analysis` deployment `2cce0a2c` (worker code = R3). Scan cap and video inline 50,000,000; slots 2/2; limit 5 GB. | #310: variable fingerprint unchanged since P5. P2 provider PASS is in the operator receipt. |
| **Storage route** | Envoy `/storage/v1/` timeout 120 s on `rora-data-vps` | #310: file sha `d3db9708` and live config read directly at 17:53Z; no proxy restart since P4 |
| **Database** | Receipts table, functions, Hub checks, report index, the 13 first-generation Verses and the media function | `verify-readonly.sql` (sha `05ab03f0`), run at 18:43:25Z in one REPEATABLE READ READ ONLY transaction (`read_only=on`), rolled back. All post-release values hold ([table below](#production-database-1843z)). |
| Reader 303/228 (directive 16) | Works 3449–3452 and 2932–2934 members-only | Operator receipt `3eddb28a`; server READ ONLY checks at 06:05, 06:21 and 06:58Z (#279). Not re-read for R3, because SQL beyond `verify-readonly.sql` was not authorized. |

### Production database, 18:43Z

| Check | Result |
| --- | --- |
| `verse_dm_operation_receipts` | Present; RLS on; `anon` and `authenticated` cannot SELECT, `service_role` can. FK `user_id` → `rora`, ON DELETE CASCADE. |
| Compactor and staged-DM commit | `expire_verse_dm_operations_v1`: security definer, real body (`prelude_body=false`), service-only. `commit_staged_verse_dm_v1`: no `anon` or `authenticated` execute. |
| Reports | 0 duplicate reporter/subject groups; `content_reports_reporter_subject_uidx` valid and unique |
| Hub size checks | Both `CHECK (size_bytes >= 1 AND size_bytes <= 50000000)` |
| Favourite RPC | `set_verse_favourite_v1` present |
| First generation | 13/13 audited Verses `invite_only`, all active. Builder privacy is NULL for 1–4 and `invite_only` for the others. |
| Media authority | `authorize_owned_media_v4`: owner `postgres`, security definer, `search_path=public`, ACL `{postgres=X/postgres,service_role=X/postgres}`, 4 seat predicates |

## Install receipts for R3, reconciled independently

| Check | Android #314 (resolves #312) | iPhone #315 |
| --- | --- | --- |
| Bound to R3 | Source R3, root `ee28bce2` and frontend `ea6427d4`, matching the assembly. Built at #312 (17:55–17:59Z) from a clean detached checkout after #310 and build GO, then reused. Install GO with `state_verified`. | Clean detached R3 checkout with R2's recipe and environment. `artifact.json` source R3; runtime delta `SceneDelegate.swift` only. Gates #308, #309, #310. |
| Artifact | APK **`f73bda837b86864bab74016656e4059c4bd6f3d7276dea2cf5fff08d022ab486`** (25,107,770 bytes). It equals the relay artifact, and the pulled installed copy is identical. Byte-identical to R2's APK, as expected from identical Android and web inputs. Signer `2883ac87` unchanged. | Archive **`284457496b67aece721c403a4f2d2fa0946a569a5c532a6e5b25684555390110`**, equal to the relay artifact |
| Build identity | 159/159 assets, aggregate `41f257c8`. Running `index-D2i4N1GG.js` (`8d4d8b32…`). | 98/98 web files byte-equal to signed R2, and 98/98 verified on the device. Entry `index-B6SM81l3.js`. 6 `holdMainScrollOrigin` symbols (R2: 0). Info.plist, entitlements, Capacitor config and signing certificate equal R2. |
| Install | One `adb install -r`, in place, at 18:05:59Z. `firstInstallTime` unchanged; `lastUpdateTime` became 13:05:59 local. | In place at 18:18:22Z; container `AECE95E9` → `85A64914`. No uninstall or data clear. |
| Preservation | Account 30 HTTP 200; session equal across all three snapshots. Journal byte-identical across the install (15 drafts, 0 actions). After the smoke run, only the raw serialization changed: all 15 row hashes and the draft aggregate `3fd49a2f` are unchanged, with no rows added or removed. | Account 28, `/main/me` 200. Whole journal byte-equal across the install. Final: 25/25 draft rows equal in key, order and value hash. Session-cookie hash and 4 push hashes equal; 0 actions and 0 mutations; durable equals working. Only the timestamps of two empty rows the UI touched differ. |
| Cleanup | Launcher restored at 18:10:35Z; no editor or attachment left; device lock released; nothing sent. | Back on Main Feed, idle; no sheet, keyboard, dialog or inspector left. 50 MB fixtures deleted. Nothing sent. |

**Pins:**
- **Android:** all five receipt pins match raw Git bytes: report `24e204d5…` and receipt `e428b8c5…` at `7ce34a4e`; resume report `46090fd6…`, resume JSON `c3540b57…` and ledger `ed80025d…` at `92c6eaad`.
- **iPhone:** the evidence is in `ios/main-batch4` `46501459`, `release-410590b8/`. The measurement files are fresh R3 captures, not carried over from #304: Reader focus at 18:21:47 and 18:22:31Z, Create at 18:27Z, 50 MB at 18:31–18:32Z, all after the 18:18:22Z install. The action log has 129 entries.
- **Docs only:** neither phone branch changed source after its reviewed input.

## Outcomes by section

Owner acceptance is **not claimed for any section**.

Evidence sources:
- **A** = Android R3 #314;
- **i** = iPhone R3 #315;
- **A2 / i2** = R2 installs #283 / #285, which carry where nothing changed (Android's APK is byte-identical);
- **R** = earlier R installs (#239, #240);
- **P** = production verification.

| § | Installed and observed | Open or limited |
| --- | --- | --- |
| 1 Comment isolation and root | **i: B4-R-IOS-01 fixed.** Reader 303/3452 empty composer tapped in half and full: document 0 (R2 388), visual offset 0, header y 0, sheet 48–508, caret in field. Edit has no gap (508). Reply swipe 35,477 → 35,555 contained. Inner scroll 0 → 123 → 0 with the keyboard open. 33 inert. A scrim tap over Search closes the sheet without opening Search. **A:** Reader 303 root 0, keyboard boundary 474, reply-swipe containment, Close focus restoration. | VoiceOver, external keyboard, landscape and pinch zoom untested. Off-Main restoration is source-verified only. IME and selected-range not newly certified. |
| 2 Unified edit | **i:** Edit full and half; Cancel edit restores; nothing submitted. **A2/R:** labels, Cancel and close reset. | No real edit submitted; update semantics rest on source and isolated tests. |
| 3 Replies and caret | **i:** caret in the field on every focus (03.6). **A2, i2:** "View 1 reply" collapsed. | Error/"Try again" state not induced on a device. |
| 4 Reader access | **A:** Reader 303's four works, discussion and decoded avatars. **A2:** account 30 sees My Library's four works. **P:** 303 and 228 members-only (#279). | 228 not entered on a device. The 303/228 rows were not re-read for R3. |
| 5 Avatars | **A:** Reader avatars decode. **A2, i2, R:** Share friends and book author. | Denied-byte cases covered by isolated tests only. |
| 6 Share and Search | **A2, R(i):** opaque Share header, round X. **i:** Search stays closed behind the scrim. | Four-row capacity limited by having two friends. |
| 7 Messages | **A:** DMs → Look Into → DMs → Feed, correct DM placeholder. **i: IOS-03:** "start yapping" in Main Group. | Exhaustive arbitration not tested. |
| 8 Attachments, 50 MB | **i: B4-08.5-iOS closed.** A synthetic 50,000,000-byte JPEG is accepted through the native Files picker, with a 720×720 preview and draft size 50000000. 50,000,001 bytes is refused with "That file is over the 50 MB (50,000,000 bytes) limit.", no preview and Send disabled. Never sent. **i: IOS-02:** MOV first frame painted before Play (1440×1920, readyState 4). **A2:** exact 50,000,000-byte video selected, previewed and played locally. **P:** gate open; worker 50 MB values and 2/2 slots; Hub checks at 50,000,000 (18:43Z). | No real 50 MB send, by design. Provider acceptance comes from the operator's P2 PASS. |
| 9 Look Into | **A:** dropdown toggle; DMs ↔ Look Into navigation. **R(i):** work preview. | — |
| 10 Ordering | **A2:** Joined order correct. | Favourite-chronology fixture absent (unit tests). |
| 11 Library | **A:** six formerly unlisted IDs, access, First generation shelves. **P:** 13/13 first generation invite-only (18:43Z); catalog 63 / 14 / 49 and 139 catalog-only (#279). | 139's tagline search can't be separated from its name (regression test covers it). |
| 12 Create | **i: B4-R-IOS-01 fixed.** Address tap from a closed keyboard: document 0 (R2 214), header 48–112, field 444–493 above the keyboard at 508. Multiline: document 0 (R2 ~285), inner reveal 1346 → 1509, field bottom 500.27. Back leaves no dialog. **A:** inner-only reveal. | No Create or Assemble action taken. |
| 13 Overview | **A:** Overview checked. **A2:** media decodes; black when absent. | No configured-GIF fixture. |
| 14 Profile comments | **R:** compact card and expand on account 28's publication. | Not repeated in R2 or R3; three-row cap not shown. |
| 15 Report | **A:** Report entry opened without submission. **A2, R:** post and comment dialogs; Submit disabled without a reason. **P:** report index valid, 0 duplicate groups (18:43Z). | No real report, by design. |
| P Performance | **i:** exact 50 MB preview without a lockup. **A2:** exact 50 MB preview and navigation. | Not profiling. The worker's margin above the 2/2 requirement is about 0.1–0.3 GiB: watch it. |
| R Release | Three releases verified: R (#235), R2 (#279) and R3 (#310, no deploy). Installs bound to R3 with preservation on both phones. No prohibited action. | Owner acceptance outstanding. |

## R2 release findings, closed in R3

| ID | Priority | Resolution |
| --- | --- | --- |
| **B4-R-IOS-01** | P1 | Native, Main-scoped fix `1ba12d7d` (`SceneDelegate.swift`). While Main is shown, any move of the outer web view away from its rest origin is put back synchronously. WebKit's keyboard inset stays, so `visualViewport` and the sheets keep working. Device-tested before ios-source (#304); same-session R2 control 388 → fix 0. Server-reviewed (#307). **Installed on R3 and passing (#315).** |
| **B4-08.5-iOS** | P2 (verification) | Exact 50,000,000 bytes accepted and 50,000,001 refused on the iPhone: first on official R2 (#304), then **on R3 (#315)**. Nothing sent. |

**Non-blocking follow-ups:**
- **Pinch zoom on Main:** now anchors top-left. Panning the outer view was already off. Not device-tested.
- **Build reproducibility (#304):** `vite.config.js` assigns any module whose id contains `node_modules` to the vendor chunk. So builds made inside a `node_modules` path differ: iPhone 98 files and entry `index-B6SM81l3.js`, against Android 159 and `index-D2i4N1GG.js`, from the same source. The harness profile also uses `https://rorasocial.com` as the mobile site origin, where R2 and R3 use `https://app.rorasocial.com`.
- **Worker:** the one-line axis guard (pre-existing), and the memory watch at 2/2.

## Relay operations

- **Board outage, 10:20–13:40Z:** the server runner logged "fetch failed" throughout.
- **13:41Z fail-open:** when the board came back, the runner dispatched three server turns in 76 seconds. The first was `server-fix-release`, pending since #287 (07:50Z); the next two were triggered by handoffs posted in the same burst. **All three were lost; none advanced the batch:**
  1. `server-fix-release` (13:41:37Z) republished `564c78ca` unchanged (#293);
  2. `server-continue-after-source` (13:42:11Z) ended with no handoff (blocker #30);
  3. `server-assemble` (13:42:53Z) blocked (#299), because the reviewed native input did not exist yet.
- **Budgets:** these turns contributed to the server using its 45-turn budget (blocker #33, 17:05:33Z). The iMac's budget ran out too (blocker #34).
- **Completed in direct sessions under the owner's grants:**
  - **server:** ios-review #307, R3 assembly #308, deploy-verified #310, and this reconciliation;
  - **iMac:** the R3 iPhone install #315.
- **Android:** delivered through the relay (#312 blocked on a disconnected phone; #314 after the owner's retry).
- Every direct-session handoff was posted to the board with the normal fields, so the relay's dependency record stays complete.

## Disclosures

- **Production changes were made only by owner-granted interactive operator sessions, never the relay:**
  - grant 1: the R release;
  - grant 2: Reader 303/228 SQL;
  - grant 3: R2, the owner's worker memory raise to 5 GB, one real Google Video Intelligence request with a synthetic clip, and the Envoy `/storage/v1/` timeout change from 30 s to 120 s.

  **R3 changed nothing in production.**
- **This session's SQL:** the owner-authorized `verify-readonly.sql`, in one READ ONLY transaction at 18:43Z, rolled back. Nothing else.
- **Envoy file:** R2's report could not read it independently. #310 read it directly over the tailnet.
- **Test session (R round):** the operator minted one 5-minute session for test account 78 at 04:20:10Z. It expired and was pruned.
- **Not run by the server:**
  - the client production build;
  - for R3, client suites (`rora-frontend/src` equals the reviewed C) and any device action.
- **Carried limits:**
  - containment read errors fail open and are logged;
  - the middleware-order coverage mismatch;
  - the four inherited legal-readiness items (activation stays off);
  - images reaching the worker without the API decoder keep the pixel-only guard.
