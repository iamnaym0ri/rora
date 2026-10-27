# CP-09 A16 per-setting sweep: CP-04 and CP-05

27 October 2026. Task `android-continue`, execution `android-mvqdgkbt-uv6uu`, input #990. **Client-progress, not candidate.**

The requested device column now covers all 93 CP-04/CP-05 rows: **69 P, 23 P½, 1 —**. Each row links its own native capture set, request/state evidence, canonical register IDs and remaining path. These are scoped installed-fixture observations, not a declaration that every setting works in production. [Numbered table](cp09-settings-a16-table.md), [machine-readable rows/counts](cp09-settings-evidence/row-map.json), [Android receipt](cp09-settings-evidence/android-install-receipt.json).

One product defect was repaired: the pending channel-access receipt no longer promises a notification or incorrectly tells the requester that an invite or visibility change is required. Its native request path remains unverified. Design Studio's panel-origin hardware Back returned to the recipe root; that is a proposed follow-up, not a pass.

## Exact sources and scope

- Fetched base: `3e5fa665f8418f34dca802e6d0e4810d6217572c` on `android/verse-b6-s2`.
- Product repair: `b2ebe9bcfaef7941a818a50f403628941c6f1ea1`; shared source tree `f47487de1ae0fb0f85f5cf2846293c42a1518195`.
- All native fixture builds retain product `741bef2a72ad8a29aad5e3dfd4817e2173afebf7`, source tree `f67be442c2bbbe75b96de02bd1011fbd56f51e57`. The restored ordinary build includes the new receipt copy. Native evidence for other paths carries by source equality.
- Corrected FINAL server `5f938b1e404fe4aa74aef1602b747cb0bb70eb19`: backend and shared-contract trees remain equal. No server, contract, freeze, Main, native Android or iOS source changes. `activationAllowed=false` remains.
- Fixture/test changes: native launchers for missing tasks; cloned response snapshots; history/report pagination; real two-item starter-pack metadata, both import modes and deduplication; detached add-on removal; public-resource narrowing fixture; correct access-request endpoint and member policy fixture; CP-04 wrapper Back registration.
- **MAIN UI TOUCHED: none.** No recipe/layout redesign. No production access, deploy, migration or environment change. No contract-request. Candidate still waits for FINAL `ios-source`.

## Counts and interpretation

The server-owned table is unchanged. This supplement carries its authorization, persistence, iPhone and release-prerequisite cells. FT and UP use the server definitions: rendered client fixture evidence can meet those gates without complete native evidence. I-only server gaps remain I; phone observations do not become disposable-database evidence. DB `both` requires P on both platforms. No whole-family presentation or owner-comprehension acceptance is inferred.

| Population | A16 P / P½ / — | FT met / part / — | UP met / part / — | DB both / ½ / — |
|---|---|---|---|---|
| CP-04, 40 rows | 33 / 6 / 1 | 35 / 5 / 0 | 36 / 4 / 0 | 21 / 18 / 1 |
| CP-05, 53 rows | 36 / 17 / 0 | 40 / 9 / 4 | 43 / 10 / 0 | 24 / 29 / 0 |
| All 93, reconciled | **69 / 23 / 1** | **75 / 14 / 4** | **79 / 14 / 0** | **45 / 47 / 1** |
| Prior combined-table counts | — | 64 / 20 / 9 | 68 / 20 / 5 | 15 / 62 / 16 |

Counts include carried later A16 observations from #966–#990; they are not 93 new repeated tasks. The 214 new PNGs are evidence artifacts, not 214 passes. Every row has a capture set; failed/superseded attempts stay named. Rows 94–142, including E1/E2 at 104–105, are outside this chunk. Migrations #2/#4/#5 and release item 14 remain pending even when the client half is P. Numbered setting row 14 (Ban) is distinct from release item 14.

New chains include role creation/grouped permissions and refusal/recovery, member changes and history paging, report filtering/decisions, declined access history, resource paging/search/filter/edit/refusal, both pack-import modes, Reader reference creation, add-on detach, image position and pending replacement, and uncertain resource/lifecycle recovery. Previous R4/R5 moderator/H2/H3 passes and unchanged native family observations are linked rather than repeated. Fresh reads mean new requests to isolated memory state, not a restarted database or deployed persistence.

## Product repair and register proposals

| Finding | Proposed state | Evidence and consequence |
|---|---|---|
| **LG-C-members-13**, P1 truth, row 23 | **source-fixed**, native flow still unverified | `actionSheetBlock.jsx:862` now says the owner can approve or decline, and posting follows approval. Actual `RequestAccessSheet` component tests exercise created, `409 REQUEST_PENDING`, `403` refusal and absent channel. One POST and the 240-character note bound remain. Negative control 2 pass / 2 fail; repaired 4/4. No notification/grant is asserted. Ordinary APK contains this copy. |
| **CP09-A16-STUDIO-BACK-01**, proposed P2 under **LG-ALL-design-04 / UX-ALL-design-02**, row 67 | **reproduced; proposed deferral for coordinator placement** | Panel → Design → Studio bootstrap/real preview → hardware Back returns to the Reader root (`row67-studio-open`, `row67-back`). `verseNav.jsx:3344` replaces the overlay; `designStudioRuntimeHost.jsx:16` closes it and restores launcher focus; `Verse.jsx:457` uses the shared dismissal path. A complete return repair must cover Studio close, native dismissal and dirty/apply convergence. That cross-overlay change is not introduced in this fixture sweep; freeze impact has not been assumed or bypassed. |
| Canonical IDs in rows 1–93 | Add the table's **installed fixture** evidence links only; retain independent source/review states | Includes LG-ALL-members, LG-C-members/mod, LG-R-mod, LG-ALL-res/design/lifecycle and their UX rows. No automatic dependency-live or owner-accepted promotion. Register remains coordinator-owned. |

**VERSE DIRECTION:** scoped D3 nested Back and D7 truthful-outcome evidence advanced, with Studio Back explicitly failing its return expectation. Accepted shell, schemes, nine layouts and Main remain unchanged. This is not an all-D pass.

## Pending paths and fixture limitations

- **Row 23 —:** Hub member fixture has inconsistent active-channel projection despite the rooms policy. No request was sent through that native destination. Correct endpoint tests and the copy repair do not certify the phone flow.
- **Rows 8/39:** stale-revision and lost-reply behavior observed; concurrent second-device conflict remains UNVERIFIED. Lost report auto-reconciles by GET with one PATCH; explicit retry is not claimed.
- **Rows 18/59:** submit, receipt, new queue GET and Back observed; newly created mock reports omit `target_summary`, so target reread rendering remains partial. Row 19 still lacks the Hub Verse-target chain.
- **Rows 20/22:** Reader/Hub invite paths observed or carried. The CP-04 wrapper uses native fallback confirmation, not the fullhost Rora sheet; Showcase/fullhost confirmation remains pending. List row 21 is a scoped shared-list pass.
- **Rows 46/47:** local bundled SVG navigation/Back is observed, not a different-origin browser handoff. Stored-file access GET returned a fixture data URL without a viewer/storage projection; signed-byte viewing remains unverified.
- **Rows 50/51/78:** native DocumentsUI selected only synthetic PNG/PDF/TXT. POST, pending receipt, Back/list GET were captured. The canned created-resource response is image/Moodboard across those types and `pendingMine` lacks admission projection, so exact type/admission readback is partial. Automatic checking correctly reads “Being checked”; no human-review release or clean approval was exercised.
- **Rows 54/64/65/83:** managed exclusion and image upload/pending/current-slot recovery are observed within their named scopes. Owning-feature approval/bytes are not tested; current images remain until approval. No held media was released.
- **Rows 67/68:** Studio open/back and bound-Reader withdrawal of legacy Customize observed. Complete legacy/V1/V2 save/reset/fresh round-trips remain unverified here. These are separate from the new Back finding.
- **Row 76:** PATCH curator + PUT favourite IDs, truthful receipt, editor reopen and Back were captured. The later request was `recipeState`, **not** `reader/runtime`. Final receipt validation caught that distinction; row is P½, with independent runtime reread pending. No real favourite changed.
- **Rows 77/81/85/88/89/91/93:** the table names retained Note2 refusal, old unkeyed pending action, uncertain Leave/Main readback, review variants, static settlement-ID mismatch and resumed-draft gaps. Unknown outcomes do not become success. Row 91's missing detail is a fixture mismatch, not an attributed product defect.
- TalkBack, real-account/deployed writes, second-device cases and uncoached human comprehension remain UNVERIFIED with those reasons. Component-host geometry/typography does not certify fullhost keyboard/safe-area behavior. Existing independent findings remain.

## Verification and retained failures

| Evidence | Result |
|---|---|
| I: `node --test tests/contracts/verseCommandPanel.cp09-settings.test.mjs tests/contracts/verseCommandPanel.cp09-journeys.test.mjs` | **16/16**, final fixture handlers; earlier iteration logs retained. |
| I: `node --test tests/contracts/verseCommandPanel.accessReceipt.test.mjs` | **4/4**; `CP_TEST_SOURCE_REF=3e5fa665` negative control **2 pass / 2 fail** retained in `access-receipt-before.txt`. |
| C: isolation / operations / freeze | **17/17, 18/18, 9813/9813**, after copy repair. Freeze not regenerated. |
| C: scoped ESLint | **0 errors, 1 existing react-refresh export warning**, shifted one line by copy edit. |
| C: fixture and ordinary builds | Completed; gated through `check_go` before build/install. Final ordinary build log retained. |
| P2: native inputs, request/state snapshots, PNGs | **214 new captures**, row-specific grades; at least three explicitly excluded attempt captures. Device input was native, with a fresh target lookup before each tap. |
| C/P2: `node .../cp09-settings-evidence/receipt.mjs` | PASS: source equality boundaries, APK contents/hashes, preservation, scoped request/fresh-read assertions, restoration and smoke. |
| D / O | Existing server disposable proofs and owner scope/design-gate decisions carried; no new database run or owner acceptance. |

Raw attempts are not renamed PASS: `attempt-row21-no-back` lacked the wrapper binding; `row70-detached-fresh` retained a mock detached item and is superseded by `row70-final-fresh`; `row76-back` only dismissed the keyboard and is superseded by `row76-final-back`. Early pack preview metadata/counts were corrected before final captures. Refused/offscreen taps, incorrect harness selectors, transient forward conflicts and one output-buffer limit are retained in action logs. No refused tap was forced. `row39-unknown` already shows automatic reconciliation; the final table uses `row39-auto-checked`.

Receipt-validation failures are also retained: an initial over-broad all-cookie equality assertion included the transient XSRF cookie, which was absent at the final read; account session and push cookies stayed equal. The separate failed runtime-reread assertion caused row 76 to be downgraded to partial, not an invented pass. `receipt-validation.txt` retains that failure before final validation. Existing baseline legal four failures and historical command/resource/moderation suite failures are carried, not rerun or relabeled. No affected frontend legal binding exists for this copy-only file; shared/legal is unchanged.

Source, scripts and reports pass `git diff --check`. Raw `.txt` process output retains its original blank lines/trailing whitespace; the unfiltered check reports those formatting warnings. Raw failure text was not rewritten to make that check green.

## Builds, restoration and preservation

All installs were in place under the Android agent's own lock and authorized checks. Synthetic host `b6-reader-fixture.local` has isolated storage and deny-default fixture transport; ordinary host is `localhost`. No real social, report, role, upload or membership action was performed.

| Build/source | APK SHA256 prefix | Disposition |
|---|---|---|
| Fixture `350eb9ce1` | `0668a56e6420d94c` | Installed; original installed hash retained. Its named APK path was later reused; no retained-binary claim. |
| Fixture `fe3dcc710` | `4ab4b310bdba5402` | Built, **not installed**. |
| Fixture `a409bbaed` | `92f407e8cc464c04` | Installed, superseded. |
| Fixture `192ba1a64` | `b50d2fe60031dec3` | Installed, superseded. |
| Fixture `98ca424fa` | `08ab210a6df11983` | Installed, superseded. |
| Fixture `01f4cd266` | `4672b2d32eb928c2` | Installed, replaced by ordinary build. |
| Ordinary `b2ebe9bcf` | `cdafef8a0429de67` | **Installed and restored**, installed-device hash equals local APK. |

Final APK: `C:/rw/verse-s2-out/s2-cp09-settings-ordinary.apk`, SHA256 **`cdafef8a0429de6784b45499ad87f50cee0856538508be0dbc1a4ed9ba18e016`**. Installed 27 Oct 04:07:33 local. APK scan proves fixture globals/launcher absent and corrected pending-access copy present. Signing certificate remains `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`.

Ordinary-boundary preservation: account **30**, route `/profile/mr.jj`, **0 durable drafts/actions**, journal SHA `64cd6a43e576e320d421847e0418c7072e8a8dd9d3bce55115e7ea76739b1b23`, local-storage hashes, session and push cookies equal. XSRF cookie absent at final read, explicitly separate from session preservation. Menu → hardware Back smoke passes; no dialog/overflow, keyboard hidden. Font scale **1.0**, never changed this turn. Three named synthetic picker files were removed after their hashes were recorded; owner media untouched. Final lock and ADB forwards **null**. Ordinary private screenshots remain outside Git under `C:/rw/verse-s2-out/`.

## Skills and handoff

- Impeccable `08d5b470`, clarify/harden: distinguish a pending request from approval or notification; changed the row23 receipt and negative/positive component assertions. Craft-floor reread immediately before that copy edit; no layout change. Adapt native/Android informed native Back and outcome captures, without treating inspector state as touch proof.
- Vercel command `063bee94`, rules `434b7f91`: keep the mutation contract and use focused behavior verification; one source file changed, freeze unchanged.
- `C:/Users/Joshua/.codex/skills/rora-android-phone/SKILL.md`: exclusive lock, fresh native targeting, isolated synthetic mutations, boundary preservation and ordinary restoration; final receipt validates those boundaries.

Coordinator: record scoped installed-fixture links and LG-C-members-13 source-fixed; place Studio Back and remaining row gaps. iMac/server: carry unchanged passes; include the one-file receipt delta and numbered evidence in the next authorized final-source/candidate check. No separate family round or contract request. No owner blocker is raised by this checkpoint. Candidate remains after FINAL iOS source; batch stays open for owner review.

CONTEXT FILE: `docs/batch6/agent-context/android.md` at this report's publication commit (exact SHA in relay).

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-settings.md

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-settings-a16-table.md

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-settings-evidence/android-install-receipt.json
