# Android R2 installation and scoped smoke — 27 October 2026

**Installed:** exact combined R2 `f02d252d59dccdc2b92b4cc285495b340b8ee91f`, after deploy-verified #1015. Account 30 preserved. Six of the ten proposal smoke items passed at the scopes below; four are incomplete because the account lacks the necessary owner capability or the selected data is empty. These are explicitly FAIL against the requested checklist, **not four established product defects**. No batch-verified or owner-acceptance claim. Standby for owner review.

Task `android-release`, execution `android-mvr2a6fc-2aupf`, causation `0d727dfb-75d4-426d-b1c4-00fb5c168527`. Source remains `server/verse-b6-s2-r` at R2; this report's publication commit is docs/evidence only on `android/verse-b6-s2`.

## Source, build and installed artifact

- Fetched both server branches. Fast-forwarded the managed Android branch from reviewed candidate `c0d3fcfe87218dab71cf06289ac8adc9772bcf5c` to R2 without resetting or cleaning. All 12 inherited untracked paths preserved.
- `rora-frontend` tree `447840934228d160e0418928097ea390f44c2406` equals the reviewed candidate. Android native tree `406850ec8e4d3f0f1789c454b279e5499e0f20ea`. Zero non-docs changes between candidate and R2. No product file changed this turn.
- Four supplied proposal/assembly/deploy/application artifact hashes verified against fetched Git blobs; exact references in [artifact.json](release-r2-evidence/artifact.json).
- Both `check_go(android-build)` and `check_go(android-install)` returned go. Built with the existing `docs/batch6/stage2-android-tools/build.ps1 -Worktree C:/rw/main-b4 -Tag release-r2-f02d252d` while HEAD was **exactly R2**. Ordinary release-channel profile, existing `assembleDebug` signing; this is the authorized phone profile, not a store-release certificate.
- Build: isolation 17 clean, operations 18/18, freeze 9813/9813, Vite, private-data-plane assertion 67 text assets / zero forbidden findings, Capacitor sync and Gradle PASS. 148 seconds. Existing missing-font-runtime, chunk-size, Node shell deprecation and SDK XML-version warnings retained in `build.txt`; no failed assertion relabelled.
- APK: `C:/rw/verse-s2-out/s2-release-r2-f02d252d.apk`, 25,116,494 bytes.
- SHA256: `e15190a594e1db7cc99b8fade4a273b3b4069dde3e01268373f1a55aa0a50825`.
- Signer SHA256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` (existing Android Debug certificate). Preinstall APK and new R2 APK signatures verified. The R2 build is byte-identical to the already-installed candidate APK, as expected from product-tree equality; the requested R2 install was still performed and receipted.
- `adb install -r` succeeded; installed `base.apk` hash equals the above, package `com.rorasocial.app`, version 1.0.0 / code 2, last update **2026-10-27 14:17:08 local**. All 150 packaged public assets match `dist-mobile`; ordinary localhost origin; all tested fixture markers absent. `activationAllowed=false` unchanged.

## Preservation and safe operation

Fresh native status/captures before work and immediately before install showed Rora idle on `/profile/mr.jj`, awake/unlocked, no keyboard or forward. Own lock held throughout phone work. Account **30** before, immediately after install and after smoke; no switch. Drafts **0→0**, journal actions **0→0**, complete durable journal hash unchanged:

`64cd6a43e576e320d421847e0418c7072e8a8dd9d3bce55115e7ea76739b1b23`

Session and push-cookie hashes, every localStorage key/hash, account and journal rows equal at all boundaries. XSRF-cookie hash changed during normal app loading; it is recorded separately, not misreported as session loss or whole-cookie equality. No secret values emitted. Font scale **1.0→1.0**, with no setting change. Returned to the original profile; keyboard closed, lock released and forwards absent at 19:24:16Z.

Only navigation, disclosure and page-read controls used. No save, send, invite, report submission, upload, join, role change, data clearing, logout, networking change or production access. Entry paths were source-traced: Main Enter emits ordinary entry telemetry; the entry endpoint can create a persona for a new member, so only existing Joined entries or the Reader preview explicitly showing member **Enter** were used. No channel conversation was opened or marked read. The automatic entry/read traffic is not being described as zero HTTP requests or zero automatic telemetry.

## Proposal §8 — every requested item

`PASS` is limited to the stated actual account/recipe. `FAIL — incomplete` retains an unmet smoke clause without attributing an authorization boundary or empty dataset as a product bug. Screenshots and raw UI text stay private; the receipt supplies their hashes and paths.

| §8 | Result | Installed observation and remaining limit |
|---|---|---|
| 1 Main/account/Feed/Verses | **PASS** | Account 30 unchanged. Settled Feed contains native work cards; Joined and Owned Verses load. Initial loading capture retained; settled capture separately verified. |
| 2 Three recipes and return | **PASS** | Reader BroadR (owner), Showcase Artwork (member), Channel Hub HANGOUT (member) open. Native nested Back restores the panel index; explicit Exit returns Reader to `/main/broadr/preview`, then Back to Owned; Showcase/Hub to `/main/verses`. Root Back is not treated as the permitted Verse exit. |
| 3 Lit panel/Overview/Insights and recipe metrics | **FAIL — incomplete** | All three lit `>_` panels and Overview load. Reader Insights shows Topics/Works/Reports/People, no Posts/Rooms/Channel requests. Showcase/Hub member panels intentionally have no Insights or owner request metric. Those owner clauses are unverified: **CP10-A16-OWNER-SCOPE-01**. |
| 4 Monitoring freshness | **PASS (Reader owner)** | Health displays “Rora is checking this Verse.”, last check-in 14:15 local; that exact text maps to `summary.monitoring.current` in `operationalHealthDiagnostics.js:885`. Technical view: 12/287 check-ins, 275 missed historical check-ins, two working automatic checks. Verdict remains unknown because coverage has gaps. Current monitoring is not a claim that everything is healthy or the historical gaps disappeared. No Health capability for the other two member views. |
| 5 Resources and own uploads | **FAIL — incomplete** | All three resource lists render truthful empty states. Selected scopes contain no ordinary resources to open and no pending upload. Reader owner “Your uploads” is deliberately conditional on `pendingMine.length > 0` (`commandPanelResourcesSection.jsx:1200`), so no zero-state section is visible. **CP10-A16-RESOURCE-SMOKE-01**: fixture passes carry; no live file created just to satisfy the checklist. |
| 6 Owner Members/Roles/Reports | **PASS (Reader owner)** | Roster 1 member; Roles loads “No custom roles yet”; shared Reports queue loads “No reports with this status”. No create/decision action used. Other recipes have member authority; no cross-recipe owner claim. |
| 7 Hub Content/identity without keyboard | **FAIL — incomplete** | Signed-in account is member, the owner page is absent. Hub landing and member panel have keyboard closed, but that does not prove the requested form. **CP10-A16-OWNER-SCOPE-01**. |
| 8 Showcase identity links and current statement/disabled Save | **FAIL — incomplete** | Member panel has Overview/Resources/People/About/Report/Exit; no owner Wall identity, Works/series/featured or statement editor. Did not bypass authority or change account. The actual live current-value/no-op check is **unverified** on A16; corrected candidate source/fixture/iPhone review #1010 carries. **CP10-A16-OWNER-SCOPE-01 / CP09-IOS-STATEMENT-01**. |
| 9 Owner Setup count | **PASS (Reader owner)** | 3 of 6 complete / 3 remaining, matching three Complete and three To do rows. No setup action executed. |
| 10 Final Exit Verse | **PASS** | Last index action in all three schemes, native tap returns to recorded Main origin. |

## Register proposals and carried evidence

- **B6-2.13 / CP-10:** Android exact-R2 artifact **installed**, preservation verified; delivery remains in progress pending independent receipts/reconciliation and owner review. No M-item state edits.
- Installed read-only links advanced, **not whole-setting closure**: LG-ALL-HOME-01, LG-ALL-INS-01 (Reader), LG-ALL-DIAG-01/02 (Reader monitoring), LG-ALL-members-01/03 (list/role destination only), shared Reader Reports, LG-ALL-res-01 (empty-state load), Setup, and Exit/Back. Canonical register remains coordinator-owned; family proof tables are unchanged.
- **CP10-A16-OWNER-SCOPE-01 — reported coverage gap, no new product defect:** items 3/7/8 need an authorized owner context on A16 for the missing Hub/Showcase pages. Server/coordinator should reconcile the iPhone owner receipt separately and retain the A16 gap for owner review. No account switch or grant request made in this turn.
- **CP10-A16-RESOURCE-SMOKE-01 — reported checklist/data mismatch:** item 5 needs existing ordinary resource/pending-upload data for the requested populated-state observation. Zero pending uploads currently hide that section by source design. Owner/coordinator decides any future presentation work; do not manufacture live data.
- Carry #1010 candidate review, #996/#1001 native completion, #1000 native review, #982/#983 backend completion/review, and all earlier exact-source scoped passes. No repeat of historical suites. All **18 P-half reasons remain UNVERIFIED** exactly as retained in `client-candidate-proof.md`; no write, second-device, full-tier, auditory or owner-acceptance promotion.
- Deferred unchanged-code findings **CP09-IOS-SEARCH-FOCUS-01**, **CP09-IOS-LIGHT-ACTION-01** (P2 presentation), **SR-ADMINCONFIG-FROZEN-ECHO-01**, **SR-TEST-WALLCOUNT-01** (P3) carry. Operator notes **SR-PURGE-COPYREVIEW-01**, **SR-MODHIST-GRANT-01** remain server/owner matters. W-2 remains gated/off as proposed; no product change in release.
- Preserved harness failures: Technical details initially selected as button rather than summary (no tap), then corrected native summary tap; covered underlying Open Verse menu refused during bounded reveal while the panel remained open (no tap), then actual panel navigation used. Loading-state capture retained separately. These are not product failures or hidden passes.

## Evidence, skills and next action

**C:** fetched input hashes, exact source/tree equality, ordinary APK contents, signer, authority/entry/Health source trace. **I:** build gates and saved-evidence artifact/receipt assertions. **P2:** A16 native taps/Back/swipes and 31 screenshots, including prerequisite and retained harness captures; JS inspection is labelled separately. **D:** prior disposable DB evidence carried, no database action this turn. **O:** no new owner acceptance.

Skills used: `rora-android-phone` SKILL/README — exclusive lock, fresh native targets, preservation hashes and cleanup; validated by receipt. Impeccable **08d5b470** SKILL, operate, adapt.native/android, harden (text only; no launcher/hooks): chose actual physical navigation/keyboard evidence, separated current monitoring from its historical verdict and retained capability/empty-state gaps. No UI edit, so no craft-floor edit pass. No new design-kit or Vercel implementation decision.

**MAIN UI TOUCHED: none. VERSE DIRECTION:** D3/D7/D8 scoped installed navigation, truthful state and three independent schemes; D12 carried by byte equality. No redesign or owner-acceptance claim.

Next: server consume `android-installed` bound to R2, reconcile its scope with the independent iPhone receipt, and list incomplete checks for owner review. Keep the batch open on standby; **never batch-verified** under directive #135.

CONTEXT FILE: `docs/batch6/agent-context/android.md` at the docs publication commit named in the handoff.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/release-r2-installed.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/release-r2-evidence/android-install-receipt.json
C:/Users/Joshua/.local/state/rora-device/evidence/verse-b6s2-release-r2/
