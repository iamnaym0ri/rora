# VERSE-B6 Stage 1 — Android release receipt

22 October 2026, execution `android-mvjtb2h0-oaua8`, task `android-release`.

**Installed:** exact combined R `9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc` on the Galaxy A16, in place. **Smoke:** Main signed in, Reader and Showcase entry/exit, and one Command Panel task page passed. **Unverified:** a live Channel Hub entry/exit because account 30 has no joined Channel Hub. No membership or account change was manufactured. This is the Android receipt, not pair delivery or owner acceptance.

## Source, authorization and artifact [C]

- Inputs: combined-source #744, deploy-verified #747 (`31ca4c70-a4e6-4cb8-95f2-b6da071c70bc`), standing phones-available #565. Owner Backend live #745 is recorded by the server. No production action was taken here.
- Fetched R from origin. Fast-forwarded the managed `android/verse-b6` worktree from `1557ccdd41e4cea68de20f2ae39e7ece0485ebfe` to R before building. The nine unrelated untracked groups were retained and excluded from the commit. There were no tracked product edits before or after the build.
- R trees: frontend src `cff5e2ae128a0dcec3bb1538960071d335292a50`; Android `406850ec8e4d3f0f1789c454b279e5499e0f20ea`; iOS `3c19c1672ae73f92c270ef583e5d9100c39490c8`; backend `0078060d6e9d9c2e7702bfad66586ba0228c7228`. Client and Android equal the independently reviewed #740 source; native/backend match the assembly inputs.
- `check_go(android-build)` and `check_go(android-install)` both returned `go:true`, immediately before their respective steps. Exclusive phone lock held throughout the device sequence.
- Ordinary release profile: release channel, `com.rorasocial.app`, Rora 1.0.0/code 2, link host `rorasocial.com`, API `https://api.rorasocial.com`, Android site origin `https://app.rorasocial.com`, JDK 21, established `assembleDebug` signing. No fixture config or native project edits.
- APK: `C:/rw/main-b4/output/b6-release-9a2ca7cc.apk`, 25,116,494 bytes. SHA256 **`dc6337f865a6aa3d1a4ed89ddd64cdf5b5891dc678f03a703421375177fdc68e`**. Pulled installed APK is byte-identical. The fresh R build also matches the prior reviewed Android APK, consistent with source-tree equality; this is not reuse of an unbuilt artifact.
- Signer SHA256 **`2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`**, unchanged. All **152** packaged public assets match the generated Android assets, and all mobile dist files match the APK. Ordinary localhost WebView hostname, with the approved external site/API origins. Explicit fixture markers absent.

`build.ps1`, `build.log`, `artifact.py` and `artifact.json` in the evidence folder retain the exact commands and hashes. Build passed its mandatory isolation17/operations18/freeze9603 checks; Vite and Gradle passed, and the private-data-plane guard found zero forbidden references. Existing font/chunk-size/flatDir/SDK/deprecation warnings remain. No historical test matrix was rerun separately. Legal bindings and `activationAllowed=false` were unchanged.

## Fresh preservation and install [Android component of P2, C]

Device: Samsung SM-A166U / R5GL54K932P, Android 16, 1080×2340 physical pixels. At 17:26Z it was unlocked at the launcher, no keyboard, no lock and no ADB forward; no active owner interaction observed. Launched the installed app only for inspection. Fresh preinstall inspection at 17:31Z again showed the same idle Main surface, account 30, six drafts and zero action rows.

Before-install APK hash was `dc6337f8…`; its signer matched the new artifact. `adb install -r` succeeded once at 17:31Z. Package lastUpdateTime became 12:31:37 Central; version and app ID remained unchanged. No uninstall, storage clear, logout, account switch or phone network change.

The initial record, immediate preinstall, postinstall and post-smoke records all retain account 30, **6 drafts / 0 actions** and exact whole-journal SHA256 **`2b90d9826c3e69fa5d9bee674c02623c65f74b517f752f8dd77e40c639587740`**. All six row values and every existing local-storage entry, including push state, are unchanged. Sign-in cookie hashes are unchanged. The API XSRF cookie changed and a Pexels `_cfuvid` cookie disappeared; those facts are recorded, without attributing a cause. No session loss occurred. The prior 12→6 expiry proof remains in the candidate report; this turn began with six and lost none. It does not close carried H1.

After smoke, Main was at `/main/verses`; the phone was returned to its initial launcher surface. Keyboard off, device lock released, no ADB forwards. `receipt.py` recomputes **28** integrity/preservation/return/screenshot assertions from the evidence; all passed.

## Bounded release smoke [Android component of P2]

These are native taps/key events with fresh target inspection, screenshots and read-only geometry. They are not a new layout, keyboard or accessibility review. Screenshot originals are committed only to this private repository's evidence folder.

| Surface / IDs | Observed result | Evidence |
| --- | --- | --- |
| Main / B6-1.22, .26 | Fresh launch resumed Main Profile `/profile/mr.jj`, signed in as account 30. Opened Verse Hub. | 01-main, 02-hub, preservation-after-install |
| Showcase / .04, .05, .15, .26 | Entered joined Artwork, Verse306, `/verse/artwork/feed`; configured light gallery and truthful empty-work state rendered. | 03-showcase |
| Command Panel / .16, .26 | Menu → Your resources task page rendered. No field focused or changed. Native hardware Back returned to Menu; worded Exit Verse returned to `/main/verses`, original scroll0. | 04-command-index through 07-showcase-exit |
| Reader / .04, .05, .26 | Entered joined MY LIBLARY, Verse303, Reading Room. Identity and rooms/topics rendered. Hardware Back returned to `/main/verses` and exactly518.755554px list offset. | 08-reader-card through 10-reader-exit |
| Channel Hub / .13, .26 | **Not observed on this release.** Current account's joined catalog contains only Aesthetic1, Showcase306, Reader303 and legacy140. No Channel Hub membership exists in the loaded catalog. Earlier P2 fixture coverage carries by exact reviewed source equality; it is not substituted for a fresh live smoke claim. | joined-catalog.json |

While identifying the fourth joined Verse, entered `Rora verse`140; it is the old legacy composition (recipe null), not Channel Hub. Returned immediately with hardware Back to the same Main origin and offset. Its incidental search-history failure is outside the requested release smoke and was not investigated or repaired. This entry is recorded in 11-third-verse, third-verse-runtime and 12-legacy-return; it does not count as a third recipe pass.

Entry handlers were inspected: Main emits its normal enter analytics and navigation. The Channel Hub select-channel path marks a channel read, so no channel selection was attempted without an authorized Hub. No send/share/like/favourite/join/report/call action was performed; no text was entered. One incorrectly quoted locator was refused as a JavaScript syntax error before any native tap; the corrected selector used the current accessible label. No target was activated by that refusal.

## Disposition and handoff

Implemented/reviewed source: combined R and #740 client, #737 server, #736 native reviews carry. Android R installed and observed as above. iPhone receipt and server reconciliation are separate. Owner accepted: **not claimed**. The final ledger marks Android delivery separately and keeps the live Channel Hub smoke limit explicit.

UNRESOLVED `A6-RELEASE-HUB-01`: no joined Channel Hub for account30. Consequence: two of the three requested live recipe smoke journeys are observed on Android. Server/coordinator should reconcile this bounded release limit with the source-equal reviewed P2 fixture coverage; do not request fabricated social activity. L13 stored-image position-only/reselection, carried legal/store issues and other previously scoped limits remain unchanged. No new product repair or system was added.

MAIN UI TOUCHED: none this turn; R carries only owner Q5/Q10/Q12 21 Oct approvals. VERSE DIRECTION: D1/D2 configured arrival and D3 exit observed for Reader/Showcase; D6 command navigation observed; D10 source equality. Remaining direction evidence carries #740; no repeated all-layout or D5 comparison. V18 exception: existing mandated worded Exit Verse only. Skill: rora-android-phone local SKILL.md, device preservation/native input; no design skill decision this turn.

Fresh sessions read the Android index and `docs/batch6/agent-context/android.md`. The handoff source stays R; the pushed documentation commit above R contains this receipt.

C:/rw/main-b4/docs/reports/verse-batch6/android/release-stage1-2026-10-22.md
C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/release-stage1/
C:/rw/main-b4/docs/batch6/agent-context/android.md
