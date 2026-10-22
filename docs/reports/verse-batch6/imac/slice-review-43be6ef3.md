# Final D/E slice review — 43be6ef3

**CHANGES REQUIRED — exact client43be6ef3.** Three acceptance findings remain: I6-D-PROFILE-01, I6-E-TEXT-01 and I6-E-COMMAND-01. All remaining physical review and ordinary-build restoration are complete. This file consolidates attempts a1–a4. The earlier device checkpoints are historical, not additional slice verdicts.

22 October 2026 UTC; review began21 October Central and concluded22 October Central. Task `imac-review-slice`, execution `imac-mviw1khe-uwqks`, input #711 / `0d69f66e-6893-43ae-8b7f-9f29a10b371f`. FRESH SESSION: no for a4. This is the last scheduled slice review; any corrections below belong in the final candidate and receive a scoped candidate re-check.

## Source and evidence boundary [C/I/P2]

| Identity | Exact value |
| --- | --- |
| Reviewed client | `43be6ef3c6d98ee10ac11123b3d631e0105ab8c1` |
| Executable product | `446e324bd4deb6f2bdfd99f6392bb4dfb05dcc49` |
| iOS contribution | `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8` |
| iPhone review composition | `bd27d66e8f6f12a5691c9d098e2985d226eff8a7` on `ios/review-43be6-combined` |
| Shared frontend tree | `6436d83fef6dea55903d69acfdfd4afa3b692d28` |
| Backend tree | `b461fb63e163939dc40b3198433ea65573ebd460` |
| Shared tree | `5511a59ea48b1902afaf71cabc6110ce87c023ae` |

The composition changes exactly three native files from the client. iMac changed no shared client, backend or production configuration. All four validated input hashes and all 2,614 manifest entries match; the publisher's 2,616 total additionally includes the two manifest/verification files. [Source receipt](evidence/slice-review-43be6ef3/source-verification.json).

The Android component of P2 is Android's recorded Galaxy A16 evidence, independently inspected/recalculated here: **804 passing assertions, 294 IME observations, 30 exact Main returns and six gallery returns**. The reviewer cannot drive that phone. [Independent recalculation](evidence/slice-review-43be6ef3/android-independent.json) binds the supplied captures and JSON to this client. Signing and pulled APK equality remain attributed to Android's receipt (`ca47fc0e…`), not an iMac APK inspection.

Android's ordinary final APK SHA256 is `ca47fc0e348ec0611e183ba8a380adbda176c4434683f654253a8ae425fb6967`, with152 assets. Its account30 receipt preserves12drafts/0actions, complete journal/row hashes and session/push-install cookies. The disk snapshot lacks the earlier XSRF cookie; Android explicitly records the difference without claiming its cause. This reviewer carries that limit rather than asserting every cookie byte is identical.

The iPhone component is direct native WebDriverAgent input on iPhone11/iOS27, 414×896 CSS, 828×1792 captures. Inspector reads establish source/geometry and configure isolated CSS text scaling; they never substitute for native taps or keyboard focus. CSS100/200 is **not** an OS Dynamic Type claim. The isolated fixture denies external transport and real mutations, isolates storage, stubs notifications, and uses the real current renderer/media resolver with synthetic authorized bytes. No real send, join, request, share-send, report, call, like or other social write was performed. Operation success/recovery and Studio Apply/reload are isolated tests (I), not live physical writes.

## Carried and independent verification [C/I]

Reader runtime/layouts, Creator JSX, approved Q12 CSS and Studio code equal #702. Its Reader Preview/I6-C-STUDIO-01 and Q12/I6-C-MAIN-01 closures carry. Unchanged Hub home/navigation/authority passes carry via the source map; the changed profile, utility forms, icons, input sizing and safe-area colors were re-observed.

**78/78 independent WebKit cases pass**, using the phone viewport414×896 on an isolated server. Coverage:14 Hub corrections,15 Showcase operations,15 Studio/legacy,8 secondary/role,21 primary/public/return/desktop-tablet,3 chooser and2 resource-input cases. All nine layout/generation Studio round-trips pass, including Apply and fresh reload. Exact recovery/partial failure, held media, access loss, public canonical share/null refusal and Main chooser defaults are covered. See [isolated receipt](evidence/slice-review-43be6ef3/isolated-verification.json). The earlier wrong-desktop-viewport harness attempt is retained and correctly classified. No passing suite was repeated for docs changes.

The prepared ordinary build passed command isolation17, operation contracts18/18, freeze9603/9603 and the private-data bundle scan. Legal bindings have no mismatch; the four inherited readiness failures remain and `activationAllowed=false`. This review is neither a server release grant nor a claim that backend production has changed.

## Showcase primary physical coverage [P2/C]

The [paired native review board](evidence/slice-review-43be6ef3/phone-final/review-board.html) shows all three layouts, two configured Verses, actual protected-media loading and the control/contrast findings. The Android selections are unmodified copies with hashes in `android-selection.json`.

All six iPhone layout/theme combinations complete home100/200 → work → discussion/reply100/200 → management → gallery return → compose/statement → V2 Studio → Exit Verse. Home Rail samples all eleven work-editor fields in both schemes; the other layouts sample the shared title/process inputs. No write is submitted. Android's paired matrix covers the same component classes and configurations.

| Layout | Composition and continuity |
| --- | --- |
| Home Rail | Featured work, collection rails and destination bar. White Cube/Moss Atelier gallery positions156/154 return exactly. |
| Promenade | Exhibition rail and “Now showing” destination. Both gallery vertical positions156/154 and horizontal255 return exactly. |
| Cabinet | Dense catalogue records with thumbnail/metadata pairs and top index/filter navigation; its work uses the inspection-desk context. Both schemes retain their own colors/fonts and gallery position. |

The six initial work-entry observations start at zero. The interrupted White Cube work later reopens at its own prior920 position, distinct from the gallery156. This matches `useShowcasePosition`'s per-mounted-account/Verse/layout/route map; it is not reported as another first-entry-zero assertion. [Event-derived receipt](evidence/slice-review-43be6ef3/phone-final/work-start-scroll.json). Completed gallery and Main returns are independently recomputed by `capture-audit.json`; the native screenshots and adjacent geometry retain each exact route and composition.

The completed iPhone audit records **477 captures with geometry, 479 top-level native PNGs, 292 keyboard checks (104 Hub/188 Showcase), 32 exact Main returns and six exact gallery returns**. No completed containment, dismissal, retained-value, outer-scroll or return assertion fails. These behavior assertions do not clear the visual findings below. The evidence audit excludes historical interrupted subfolders and classifies hidden action-menu descendants and scaled Studio specimens separately from real controls.

Owner/member/visitor task pages and all owner sections were exercised at100/200. Native portrait/landscape bytes and unavailable-media states retain the configured presentation. Both native file-choice popovers open and cancel without selecting a file; editor state and Main offsets remain unchanged. The public fixture returns401 for account lookup, renders the signed-out wall/work without private discussion or management, and copies the canonical wall link. A trusted native work-share click opens the iOS activity sheet with `https://rorasocial.com/s/verse-post/8101`; native outside dismissal produces the expected AbortError for cancellation. No recipient or send control is selected. Initial captures alone did not prove the share outcome; the bounded observe-only call/input logs and final cancellation receipt do. The observer is removed. System-sheet captures remain private and are represented by hashes because they contain system suggestions. See `E-public-share-complete.json` and picker receipts.

## Direction scorecard [P2/I/C; no O implementation acceptance]

| Check | Verdict and evidence boundary |
| --- | --- |
| D1 arrival | Pass in the paired matrix: official native-font identity, configured scheme and useful gallery/channel destination. |
| D2 whole Verse screen | Pass for reviewed native chrome, safe areas, work, Menu and sheets. Configured light and dark surfaces remain distinct from Main. |
| D3 navigation | Pass for the recorded work/gallery/Menu/Main journeys and nested dismissal; exact scroll receipts accompany each return. |
| D4 distinct layouts | Pass for all three Showcase compositions and source-equal Reader/Hub passes carried from #702. The nine-layout claim combines those scoped reviews, not nine new full runs. |
| D5 configured identity | Partial: paired homes, work, sheets and Menu retain scheme/font; Porcelain profile readability and light Showcase hints still fail. Original legacy test data had identical appearance, a fixture limit rather than product flattening. |
| D6 working role-filtered Menu | Supported authority/operation tests and owner/member/visitor navigation pass; Menu controls fail V18/44pt under I6-E-COMMAND-01. Named L13 remains. |
| D7 Studio | All nine layout/generation round-trips pass isolated Apply/reload tests. Native V1/V2 views and inputs pass; unbound/pending fixture correction and its platform limits are stated separately. |
| D8 Main-level quality | Changes required: the two readability findings and Menu utility controls below. Keyboard/scroll containment passes do not waive them. |
| D9 Aesthetic principles | Pass: distinct content-led layouts/identity/exit, no copied Aesthetic assets, labels or sparkles. Existing approved direction carries. |
| D10 Main freeze | Pass in inspected source and carried physical evidence: only approved Q5/Q10/Q12 UI differences. No iMac product edit. |

## Acceptance findings

The D correction checks close **I6-D-INPUT-01**, **I6-D-ICON-01** and **I6-D-UTILITY-01** within their specified surfaces. All three layouts and both schemes now contain the200% composer controls; the Porcelain GIF Close glyph has a visible configured stroke; the room/channel create/edit sheets and profile editor use named utility icons. **F6-D-STATUS-01** is also corrected: the safe-area bed follows the configured Verse. I6-D-PROFILE-01 is only partially closed, as detailed below. The104 completed Hub keyboard cases cover the changed profile inputs and four management forms, with source-equal #702 evidence for the other unchanged Hub paths.

### I6-D-PROFILE-01 — partial correction; Porcelain read view remains illegible

**B6-1.13/.24; D5/D8; iPhone native capture plus source/color evidence.** In Porcelain → People → member profile, the corrected page frame and keyboard behavior pass, but the ordinary profile read view uses dark theme-derived foreground over the fixed dark canvas scrim. Bio text is effectively indistinguishable from its background at100 and200 percent. Expected: the member's configured canvas and identity remain intact while the text over that actual canvas is readable.

Measured profile base `rgb(230,230,227)` plus `rgba(12,12,13,.72)` yields approximately `rgb(73,73,72.92)`. Bio `rgb(67,71,79)` is **1.036:1**, section heading1.298:1, name2.013:1 and music note1.543:1. [Color/contrast receipt](evidence/slice-review-43be6ef3/phone-final/I6-D-PROFILE-01-contrast.json); [native100](evidence/slice-review-43be6ef3/phone-final/I6-D-PROFILE-01-remaining-100.png), [native200](evidence/slice-review-43be6ef3/phone-final/I6-D-PROFILE-01-remaining-200.png). Source: `channel-hub/profile/profile.css`, especially `.chp-canvas-scrim` and profile foregrounds.

Android supplied the corrected **editor** captures, not the equivalent read-view contrast observation. Do not claim this exact read-view failure was physically reproduced on both phones. The iPhone failure and shared source are enough to require correction; verify the resulting read view on both phones in the final candidate. Preserve the server-validated paint/scrim contract; choose adequate foreground for the actual composited canvas or explicitly coordinate a contract change. Simply deleting the scrim would not establish preserved semantics.

### I6-E-TEXT-01 — light Showcase form placeholders fail readability

**B6-1.15/.24; D5/D8; iPhone native capture plus computed-color evidence.** White Cube → Add a new work has UA placeholder foreground `rgb(169,169,169)` against input `rgb(218,221,225)`: **1.725:1**. All eleven work fields share the failure. Expected: visible hints and examples readable in the Verse's own light scheme at100 and200 percent. [Initial measurement](evidence/slice-review-43be6ef3/phone-final/I6-E-TEXT-01-initial.json); [native enlarged title](evidence/slice-review-43be6ef3/phone-final/E-homeRail-whiteCube-sw-compose-title-200-keyboard.png). The completed color audit confirms fourteen affected field families: eleven work fields plus discussion, reply and comment edit. Search-command inputs use a different, readable foreground and are excluded.

Repair scheme-aware placeholder foregrounds at the phone Showcase scope. Include discussion/reply/edit and statement inputs if their measured styles share the problem. Preserve Main's shared discussion renderer defaults; no Main presentation change is authorized by this finding. Verify both configured schemes on both phones.

### I6-E-COMMAND-01 — Menu utility controls violate V18 and minimum target size

**B6-1.16/.24; D6/D8; P2/C.** Both phones show worded **Refresh** in Insights/Diagnostics and Members. At normal text size the iPhone Insights control is86.33×31pt; Android is84.23×31.07dp. Retry is44×37pt on iPhone; Members Refresh/Roles and Archive Verse are40pt high, and Setup Open is36pt high on both platforms. These are real interactive controls, unlike the deliberately scaled Studio preview specimen. [Paired measurements and exact-source carry](evidence/slice-review-43be6ef3/phone-final/I6-E-COMMAND-01.json); [iPhone Members](evidence/slice-review-43be6ef3/phone-final/E-tasks-whiteCube-members-100.png), [iPhone Setup](evidence/slice-review-43be6ef3/phone-final/E-tasks-whiteCube-setup-100.png).

Expected: at least44pt/dp targets and icon-only ordinary utility buttons with meaningful accessible names. Preserve text for navigation destinations and consequential actions such as Archive Verse; their target size still applies. Retain useful failed-read Retry. Remove routine manual Refresh where quiet lifecycle refresh already supplies its role, or reconcile that operation with U2; do not merely rename it while leaving the small hit area. Keep changes Verse-scoped and preserve desktop/tablet. The relevant shared files are byte-equal to the recorded Android source; its supplied native captures therefore carry to this client. The fixture's telemetry read-failed state is **not** declared a production/backend failure.

## Named follow-ups and limits

- **F6-D-TARGET-01:** profile remove-artist/genre/gradient-stop controls are42.20×44 on iPhone and41.61×44 in Android evidence. Enlarge the width to44 while addressing the profile. This is a small bounded follow-up, not a separate convergence blocker.
- **F6-E-META-01:** Cabinet's ancillary RECORD identifier uses steel185/194/203 on234/238/242, **1.547:1**, at9.5px. Fold it into the light-scheme foreground correction; it is a named follow-up, not a separate convergence blocker. [Receipt](evidence/slice-review-43be6ef3/phone-final/F6-E-META-01.json).
- **F6-E-FIXTURE-01:** Android's supplied unbound White Cube/Moss Atelier variants have identical default appearance despite different names, and their pending hero uses `status:in_review`. The current server/client contract expects `pending.hero.admission.state=awaiting_review`. Those original physical captures therefore prove neither two legacy palettes nor a waiting-review badge. The iPhone supplemental setup uses existing supported surface values without adding a Studio binding and corrects only those isolated GET responses, after the original transport/write guard. The supplemental iPhone captures show both palettes and WAITING FOR REVIEW at100/200; four GET responses were adapted and the original adapter restored (`legacy-pending-cleanup.json`). Repeat the corrected fixture on Android in the final candidate; do not manufacture a product failure from the old fixture. Telemetry read-failed fixtures likewise do not certify happy-state telemetry.
- **L13, legacy image positioning:** repositioning is available while an upload draft exists. The existing API cannot persist a position-only change to an already stored image. A selected binary is not serialized as a durable file; interrupted upload recovery checks status and may require intentional reselection. This is the named serious limitation carried from the contract/publication, not a silent dead Save or a new product expansion.
- **NR-1/C6-NATIVE-01:** tested D/E input classes use native1a00 and are checked for outer scroll, visual viewport offset, caret containment, dismissal and retained value. The final candidate still owns the broader Aesthetic/live-legacy/native-scope gate; this slice does not release native1a00 by itself.
- Successful live writes and production faults are deliberately absent. Isolated contracts/recovery tests provide that coverage. No permission was relaxed for media, roles or fixtures.
- Large text means the specified CSS scaling on these two devices, not all OS/font accessibility configurations. VoiceOver, exhaustive reduced-motion and performance tracing are not certified here. No device limitation is used to waive a reproduced primary-task defect.
- Owner design decisions Q1–Q12 carry as scoped. Design acceptance does not equal owner acceptance of this implementation or Stage1 delivery.

## Device receipt and cleanup

Artifacts were prepared once in a1 and checked on retries; the fixture was installed once in a2. a3 did not install, build or send native input. a4 resumed the already installed fixture after working XCTest automation and fresh foreground/data checks. Harness-only interruptions and their resumed boundaries are retained under `phone-final/a4-*`; no uncertain native tap was blindly replayed.

| Artifact | ZIP SHA256 |
| --- | --- |
| Isolated fixture | `bb127761b44a1f26d20c2e25d464108c031571cee6b0c3f5105f7c14132db025` |
| Ordinary development build | `9c3892278319b38f880e45f20fc67f82087ab7c9b821e5e1d85f65cc1dff57ef` |

Signer certificate SHA256 `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`; existing signing/site origin `https://rorasocial.com`. iOS bundle `com.rorasocial.app` version1.0.0/build1; ordinary152assets, fixture158. The ordinary artifact is a review composition, not combined R or B6-1.26 final delivery.

Fresh preservation baseline is account28, **26 drafts +3 failed actions, zero mutations**, all29 rows and durable copy; entire journal SHA256 `3031897531c6577c3d45c2253b73e0a45bd152952e2da408e3af55bb85be8fcb`. a4 start read-only WebKit copy matches the preinstall journal and push state. The historical30-draft number is not substituted for a fresh count. **After ordinary restoration: account28/me200,19 drafts +3 failed actions, zero mutations.** Seven drafts crossed their existing seven-day threshold during the review, at03:57:38–05:01:15UTC. The exact unchanged `createRecoveryStore.retainAccount(28)` implementation, run only on a private in-memory copy, reproduces the entire observed after-journal byte-for-byte. Every surviving row and all three failed actions are unchanged; no row outside those seven expired drafts was removed or modified. Working/durable storage agree, push state is unchanged. The after-journal SHA256 is `7cf019f54586aa314eee681546199a7d51d608694feee5e184e6dc95545cc73b`. This is **not** an unchanged draft count. [Per-row expiry proof](evidence/slice-review-43be6ef3/phone-final/expiry-receipt.json), [final preservation receipt](evidence/slice-review-43be6ef3/phone-final/preservation-receipt.json). Private before snapshots remain outside Git; no phone-storage restoration or manual pruning was performed.

Fresh `ios-build`/`ios-install` gates allowed reuse; the prepared ordinary artifact was installed once in a4 at05:04UTC. **152/152 installed asset hashes match**, fixture flags/temporary observers/text scaling are absent, and the authenticated phone is on `/main/feed`, outer0, viewport896, zoom1, no keyboard/dialog. Native Feed capture is private with a hash receipt. WDA and its two forwards were stopped. [Install](evidence/slice-review-43be6ef3/phone-final/ordinary-install-a4.json), [assets](evidence/slice-review-43be6ef3/phone-final/ordinary-installed-assets.json), [cleanup](evidence/slice-review-43be6ef3/phone-final/ordinary-cleanup-state.json), [automation stop](evidence/slice-review-43be6ef3/phone-final/wda-stop-a4.json).

## Main and handoff boundary

MAIN UI TOUCHED: none by iMac. Reviewed Main differences are limited to **owner Q5 21 Oct**, **owner Q10 21 Oct**, **owner Q12 21 Oct**. Since #702 the only `src/main` delta adds the exact Showcase V2 contract binding to the existing authority registry. The shared Showcase discussion export defaults `iconButtons=false`; the Verse wrapper explicitly opts in. The native chooser appearance helper requires the Verse phone host and preserves Main defaults. No new Main approval is requested.

NEW SYSTEM: none. No new design-kit decision was needed in this review; the pinned direction and owner's Q7/Q9 compositions remain the reference. V18 word exceptions reviewed here: Exit Verse (standing owner exception); labeled task/navigation rows and configuration values; consequential Archive Verse, Discard changes/Keep editing and image replacement/apply choices. Native file-selection labels distinguish choosing a candidate from applying a replacement. These exceptions do not clear ordinary Refresh/Open utilities, which are included in I6-E-COMMAND-01.

IDs advanced: B6-1.04/.05/.06/.13/.14/.15/.16/.24/.25. Showcase inventory/design is physically reconciled; implementation remains subject to the three acceptance findings. Installed/observed here means the ordinary development review composition, not final combined R. B6-1.26 remains open; owner implementation acceptance and production grants are not claimed.

Next: Android incorporates the three acceptance corrections and named follow-ups into the **final client candidate**, carries unchanged evidence and repeats only affected paired checks. Correct its legacy/pending fixtures, preserve Main, and retain the native/full-candidate and release gates. No additional slice review is requested.

VERSE DIRECTION: D1–D10 scored above with paired captures and C/I boundaries; D5/D6/D8 require corrections. The existing approved Q1–Q9 design direction is retained.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md`; the final handoff binds its publication commit.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/slice-review-43be6ef3.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-43be6ef3/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
