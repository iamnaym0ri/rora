# MAIN-B5 round 2: C1 label correction

Implementation **0ff1ff4206ad0a9cc201cbc648e409abb379858e**, directly on reviewed client **6e565650f62ac1ce3ee313ad2bc72ddec332621e**. The publication commit adds this report, evidence and ledger/index updates. Task `android-incorporate-server`, execution `android-mvfpx34a-6xoiu`, causation server #432. The coordinator replaced the capacity-interrupted review task and restricted this turn to iMac **#440 C1**. The retained four-string correction and fixture were completed without discarding changes.

**C1 is fixed in source and the isolated delayed/pending fixture passes. Bounded independent re-review is pending.** No phone installation was requested or performed for this correction.

## Exact scope

| File | Corrected label | Requirement |
| --- | --- | --- |
| `SharedVersePostDialog.jsx:119` | `Opening post…` (U+2026) | B5-2.11.2 / B5-2.12.2 |
| `ProfileVerseLibrary.jsx:165` | `Updating…` (U+2026) | B5-2.12.3 |
| `ProfileVerseLibrary.jsx:172` | `Saving…` (U+2026) | B5-2.12.3 |
| `VerseEngagementActions.jsx:11` | `–` (U+2013) for pending counts and accessible labels | B5-2.07.2 / U5 |

The application diff is four literal replacements in three files. Behavior, layout, contracts, native projects, backend, admin portal and legal bindings are unchanged. Exact server **58fd97c7be5b6af75acf63910e1b32a12f265667** was fetched again and confirmed an ancestor of the reviewed candidate: **no contract adaptation needed**. The v1 short/empty-page continuation implementation already in that candidate remains unchanged. Native **6a5282e0** is also carried unchanged.

## Fresh verification

- [Encoding before](round2-c1-evidence/encoding-before.json): 124 Android-owned UTF-8 text files changed from accepted R through the candidate, four matches corresponding exactly to C1. [Encoding after](round2-c1-evidence/encoding-after.json): the same files plus two new fixture files, **126 files / zero matches** using `rg` for the two requested mojibake patterns. The before audit records code points with JSON escapes. A final scan including new report/evidence text covered **134 files**, also with zero matches.
- The new `tests/fixtures/batch5-round2-labels.html` / `.jsx` reuses the existing actual-component engagement fixture and holds only its in-memory reads/writes. [Runnable browser assertions](round2-c1-evidence/b5r2-c1-labels.js) and [observed result summary](round2-c1-evidence/browser-result.json): **14/14 pass** at 390×844. Outbound requests are blocked except the local fixture/data/blob URLs. Delayed counts use en dashes; the like action stays disabled; counts replace the placeholder after release. Saved/DM's shared centre displays the proper loading ellipsis, then removes it. Save visibility, archive and remove each show the proper disabled pending label, hold the fixture write and complete exactly once on release. There were no real publication or social writes.
- [Opening screenshot](round2-c1-evidence/b5r2-c1-opening.png) and [Saving screenshot](round2-c1-evidence/b5r2-c1-save.png) were visually inspected. Dash, archive and remove captures are beside them. This is isolated Chromium evidence, not a physical device retest.
- [Targeted ESLint](round2-c1-evidence/lint.json): **zero errors**, one inherited Fast Refresh mixed-export warning in SharedVersePostDialog. `git diff --check` passes. Existing candidate build/private-plane/legal evidence remains bound to its original source; no new release build is claimed. The browser fixture used the owned Vite server started under the preceding execution's `android-build` GO.
- Owned browser and Vite diagnostics are stopped, port 5194 has no listener, and the owned temporary CLI snapshot was removed. Preexisting untracked output directories remain untouched.

To repeat the browser fixture, obtain the task's build GO before starting an owned Vite server on loopback port 5194, then use Playwright CLI `run-code --filename docs/reports/main-batch5/android/round2-c1-evidence/b5r2-c1-labels.js`. The script writes captures to `output/playwright` and returns assertion results. Stop only those owned diagnostics afterwards.

## Evidence carried from independent review #440

The [exact iMac report](https://github.com/iamnaym0ri/rora/blob/86a6a49e5ea3f2630d952cf631876f2a70d22b8a/docs/reports/main-batch5/ios/review-client-6e565650/report.md) at **86a6a49e5ea3f2630d952cf631876f2a70d22b8a** has SHA-256 **da5bc3d7e7723c579dac9c046e9a1bd3af92125ff70db0219617e11265c98c4e**, verified against the fetched blob. It reviewed **6e565650** and found only C1. Its **33 Node tests, 51 candidate Chromium assertions and 9 additional concurrency/retry assertions** passed. Those results are carried within the report's scope; they are not relabelled as fresh runs against this correction.

The iMac installed that development candidate once in place: ZIP **b86e9e229bcb0142cf01a544cbee4492672b3b3eb91a2542286def44c17db3c2**, **160/160** web assets matched. Account **28**, **31 drafts + 3 failed actions**, complete rows/journal/durable/push unchanged; journal **c88680ff67180bc91fb1dfb3d909ced6bce04bd26cf00e9f77d352244b893bbc**. This remains a development receipt, not combined-R delivery or owner acceptance.

| ID | Carried iPhone observation on 6e565650 | Limit |
| --- | --- | --- |
| B5-2.06.2 | Native keyboard; three 56px rows, white focus border; Send bottom 498 within visible 508; inner list 0→106 while sheet body stays 304 | Android physical evidence still due |
| B5-2.12.1 | Native inline-comment swipes 0→380→382 with outer/stream fixed at 554/852, including the lower edge | Isolated comment response; no deployed privacy claim |
| B5-2.12.2 | Aesthetic Saved-image swipes switch tabs; tap opens actual Joined centre; comments/share open real overlays | The C1 loading label required this correction; multi-slide/other-recipe physical matrix remains unverified |
| B5-2.12.4 | Native own-profile28 and other-profile54 pulls show spinner and perform the correct GET | No quantitative frame-time claim |
| B5-2.04.1 | Notes warm custom/HTTPS profile/post taps, cold custom profile and cold HTTPS Aesthetic post open exact destinations | Revised website/backend undeployed at observation; owner chat-app taps and other-family matrix remain |
| B5-2.03.4 | Isolated native share fixture proves copy-before-open; Instagram and Discord open and native return succeeds; TikTok opens; Share to sheet cancelled | TikTok normal touch return, physical X and Android per-app proof remain unverified; native activity completion is handoff, never delivery |
| B5-2.P.1 | Physical refresh, scrolling and transitions observed; parallel sends/retry proven in fixtures | No whole-app frame-time or both-phone performance certification |

Copy-before-open remains in **shared JS `performExternalShare` on iOS and Android**, including X's prefilled composer. iOS `copyLink` resolves after UIPasteboard is written; Android copies through its native bridge before the targeted intent/launcher/sheet sequence. This turn changes neither policy nor native code. The iMac's X fallback/Safari and TikTok return limitations remain as stated, without a new implementation request.

## Remaining and next

Request a bounded re-review of **6e565650..this publication**, limited to C1 and its fixture; carry #440's unchanged source and physical evidence. All other limitations in [the prior candidate report](round2-candidate.md) and #440 persist: no round-two Android physical install/observations here, no current-correction iPhone install, no deployment-dependent proof or same-combined-R receipt, and no owner acceptance. Production release and final installation remain the established later relay gates. No additional client contract or feature change was made.

VERSE-LANE FILES TOUCHED: none in this bounded correction. Prior candidate declarations, including the two-line owner-settings command-panel mount, remain in the linked candidate report.

VERSE-LANE CONTACT: none new. No Verse branch, worktree or commit used; no device or live schema was inspected or changed in this correction.
