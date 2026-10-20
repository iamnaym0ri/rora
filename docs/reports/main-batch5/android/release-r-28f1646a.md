# MAIN-B5 Android release — R 28f1646a

**Installed once in place, successfully**, on 2026-10-18 at approximately 19:29:51Z. Source is exactly combined R **`28f1646a64f980bfbb9711d3cdc1727168102e94`**, published on `server/main-batch5-r`. Task `android-release`, execution `android-mve7sm0x-5q917`. [Machine receipt](release-r-28f1646a/receipt.json), [build evidence](release-r-28f1646a/build-evidence.txt), [App Links state](release-r-28f1646a/app-links.txt).

## Authorization and exact source

- Combined-source #388 (`41bc678a-2a41-4fe9-a9ef-81c4d0cf21b2`), owner Backend live #389, deploy-verified #391 (`2e98c441-51d7-4d9c-8e96-86dc18a93429`) all bind to R. Standing phones-available #318 (`de43d9c3-0344-48cc-9c92-6fc6704bbfab`) authorizes this in-place upgrade after fresh readiness.
- Fetched origin and verified R is a commit containing the current client. Fast-forwarded the managed `android/main-batch5` worktree to R, preserving both unrelated untracked directories. HEAD was exactly R for the entire build; no application source changed. Subsequent receipt/ledger edits are documentation only.
- Frontend source tree `985f658f4c55384f293a57a5fbf69e1b59533869`; Android tree `690e2a2a1e8696e8edd51f2bc06128e89c44ae4f`. Server9eea9318 and nativeec19d603 are the combined-source inputs. iMac #385 independently passed exact client3a2c4c53 with nativeec19d603, closing C1/C2. This is the same frontend source tree.
- `check_go(android-build)` and `check_go(android-install)` both returned GO. Fresh state was supplied with both gates. Device lock covered the install and all native navigation, 19:25:54–19:34:46Z. The phone was connected, unlocked, foreground, idle, with no keyboard or owner composition before installation.

## Build and installation

The mobile release profile and existing Android toolchain were used. Commands: `node scripts/mobile/build.mjs`, Capacitor `sync android`, and Gradle `assembleDebug`. The mobile command's required command-panel operations18/18 and freeze9526/9526 checks passed. Vite and private-data-plane guard passed:67 text assets,8,037,817 bytes,0 forbidden findings. Gradle passed,277 tasks,24 executed/253 up-to-date. Existing bundle-size/Gradle/Node deprecation notices remain; no new build failure.

APK SHA256 **`d206008942179a344d98d15c71a821e2110a432ab312650d03ef8b211f695f09`**. All159 `assets/public/` files match the freshly synced assets, with no mismatch. Packaged appId is `com.rorasocial.app`; top-level `zoomEnabled=false`. Signer SHA256 **`2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`** matches the installed predecessor. The hash equals the prior corrected-candidate artifact because the Android application inputs are unchanged; this turn nevertheless built from exact R.

One `adb install -r` returned `Success`. No uninstall, downgrade, data clearing, logout, account switch or retry installation occurred. Pulled the installed `base.apk`: its full hash equals the built APK, so its signer and all packaged assets are the verified artifact. Version remains1.0.0/code2; Android `lastUpdateTime` changed from2026-10-17 21:07:11 to2026-10-18 14:29:51 (device local time). Rora launched normally and authenticated as account30, initially showing its own Profile. It was returned to Feed after observation; this launcher check is not external-link frame proof.

## Preservation

Before:19:29:14Z; immediately after install:19:30:05Z; intermediate:19:32:35Z; final:19:34:45Z. Private snapshots retain per-row hashes; no draft text or cookie values are published.

| Check | Before | Final |
|---|---|---|
| Installed APK | `acff4c346e0ba85f5244d5109b8978be132ec1e67c3f550f98ad886f0d51dd3e` (expected B5 dev66999753e) | `d206008942179a344d98d15c71a821e2110a432ab312650d03ef8b211f695f09` (R) |
| Signing certificate | `2883ac87…` | Identical |
| Authenticated account, inspected in Auth provider |30|30|
| Draft rows |16 (15 original plus the pre-existing empty test draft)|16, every row hash identical|
| Pending actions / mutations |0 /0|0 /0|
| Working and durable journal SHA256 |`5078843572e45e98fe2534268ca9f19d20d5d121e68f21a397bb19edd3de8dbd`|Both identical|
| API session cookie and push-install cookie value hashes |Recorded privately|Identical|
| All four push storage hashes |Recorded privately|Identical|
| CSRF cookie hash |Recorded privately|Rotated at normal application startup; session retained|

No rows were created, removed, rewritten or temporarily used for fixtures. No files were picked, text entered, messages opened, social controls submitted, or persona changed. No temporary on-device fixtures were installed. An initial share selector selected a hidden responsive duplicate and the phone tool refused the tap; its own stranded9222 forward was removed immediately. Subsequent selectors used visible elements. Final status has no forward and no device lock, keyboard hidden, Rora foreground on `/main/feed`.

## App Links

`pm get-app-links com.rorasocial.app` shows **both `rorasocial.com` and `app.rorasocial.com` verified**, with signature28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56. This was true immediately after installation and again at the end. No re-verification command was needed.

This proves the installed package's domain association, **not** cold/warm destination frames. Per the coordinator, the owner performs external link taps. No VIEW intent, native share sheet or social-app handoff was attempted in this release turn. Server #391 already verifies live W1 association files and public crawler/browser routing on exact R.

## Installed-R observations

Native taps/swipe used the Android phone tool under the exclusive lock. JavaScript was read-only inspection for element location, geometry and state; it was not used to click, edit or navigate. Screenshots containing member content stay private under `C:/rw/main-b4/output/main-b5-release-*.png`; their hashes are in the receipt. Initial transition/loading captures are retained separately from settled observations. No frame-rate certification is inferred from screenshots.

| IDs | Observation and limit |
|---|---|
| B5-01.1,01.6;02.1–02.3;03.1 | Reader discussion opened and closed. No old checking banner, coverage metadata, manual Refresh or reply-count disclaimer. Existing comments showed6d/3w and small grey inline “edited”; collapsed reply controls retained. No edits, replies, live changes or retry outcomes manufactured. Other families and ticking-age boundaries were not retested. |
| B5-04.1 | Page scale1 and outer scroll0 in inspected screens; artifact zoom disabled. No release pinch performed. #385's physical iPhone C1 paused/playing/control-area pinch, Play/Pause, scrub and fullscreen pass is carried with dev assembly4f843634, not represented as an R observation. |
| B5-05.1,05.2;06.1–06.3,06.6;08.1 | Reader cards show vertical ellipsis and native serif bundle title. Menu contains Report/Save. Report opened and dismissed responsively, pure black,83.2px top/bottom margins and665.6px height in832px viewport. Ten reasons present; selecting Other makes information required and Report disabled with its in-place explanation. No Save/report submission; no all-family claim. |
| B5-09.1–09.4,09.6,09.11 | Reader share displays its native card; “Share with friends” comes before external sharing, two unselected friends, centered disabled Send island. Six external options are present. Closed via handle. No recipient selected, no share completed; success, denial and membership flows remain fixture/review evidence. |
| B5-10.1–10.4 | Own-profile share has banner background, external six-button row first, then “Share profile within Rora” and username search. Open/close works. No typing, selecting or sending. Rich previews and links are separate evidence. |
| B5-11 cluster | Messages list loads four existing conversations. No thread opened, picker admission/reorder/group send repeated, or draft touched. Prior five-item physical evidence carries with its original development source. |
| B5-12.1–12.4 | Library loads without a Refresh control. Predefined shows Anime/Car/Tech, followed by Public including Aesthetics. Read-only DOM confirms first shelf order and labels; not every shelf/card was scrolled or independently sorted during this smoke. |
| B5-13.1,13.2 | Actual Create opens with native keyboard, no text entered. Assemble button RGB(92,24,34). Native edge swipe(22,950→700,950) closes creator and returns to the selected Library tab; keyboard dismisses. |
| B5-14.2/14.3 | Overview and non-owner Aesthetic subaccount menu open; Deactivate is listed. Menu cancelled. Dormancy/reactivation and owner filtering were not mutated/tested on live personas. |
| B5-15 cluster | Own Profile loads (zero Verse posts shown), but no Profile post/comment/keyboard scenario was created. Prior labelled Profile physical evidence carries unchanged. |
| B5-16.1,16.2,16.4–16.6 | Own Profile's three tabs open. Single-line titles plus Connections icon; Verse timeline/last-seen fit, no redundant title/count footer. Connections/Friends panels retain padded outer glass and inner content scroller, without old titles or Refresh. Live active-dot transition/background update was not manufactured. |
| B5-17.1/P.1 | No stuck overlay/navigation in the bounded smoke. No fresh frame-time, all-family media, optimistic send or toast animation proof. C1/C2 independent pass #385 recorded separately. |

## Remaining and handoff

Android installation/preservation for B5-R.4 is complete on exact R. iPhone's exact-R receipt and the owner's external cold/warm post/Profile link observations remain separate. No owner acceptance or whole-batch verification is claimed.

Native Reader/Showcase discussion edit receipt support (B5-01.2/01.4) remains partial as previously reported. Real sends, report/bug-report delivery, joins, saves, dormancy, failed/retried uploads, installed-social-app delivery and all-family physical motion/performance were intentionally not manufactured. The previously pending backend/W1 deployment is now verified by #391; live successful Verse-post content landing was not exercised in this smoke. Server should reconcile the exact two-phone receipts and these limits in the final report.

VERSE-LANE FILES TOUCHED: none this turn; report/ledger/index only. Cumulative source entry-point declarations remain in client-candidate.md and the assembled reports.

VERSE-LANE CONTACT: none. Expected prior B5 APK was present. No Verse branch, commit, worktree, service or interactive session was used.
