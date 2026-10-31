# iPhone parity — cc2bb412

**REVIEW-PASS for the requested client delta.** This replaces attempt a1's phone-lock stop. No shared-client or native product change was authored. The ordinary development composition was installed once and observed; this is not the final combined release, an App Store archive, a production proof or owner acceptance.

PLATFORM-SWEEP r3 · imac-parity-client · execution `imac-mvwahnry-6xq9g`, retry a2 · input #1540 · causation `1fdc756b-2841-4cff-a425-2caa4140cc54`.

| Identity | Exact source |
| --- | --- |
| Reviewed client | `cc2bb412aac9d47ced8d639497f15286aff5d0a2` |
| Delta base, prior verdict carried | `3eef61b3212a2a24bbebf739abd1d13b20a643ce` |
| Native composition, server pass #1442 carried | `2f5ea072a27f21cf2c1786af13b683bcd01112d2` |
| Binding-only server pass #1539 carried | `7bff04a5208d3b596a9767588555051c91cccf03` |
| Documentation base | `fa99c9581f7dec86e5507b3b1b003ec66017daa0` |

## Evidence and verdict

P2 means physical iPhone evidence; I means isolated fixture/runtime evidence; C means source or artifact inspection; D means disposable database; O means owner observation. There is no new D or O evidence. Criteria remain WCAG 2.2 AA/Apple HIG, MASVS v2.1 and the batch's Apple criteria pinned 28 October 2026. Unchanged accepted facets carry rather than being re-reviewed.

| IDs / scope | Result and evidence |
| --- | --- |
| PS-UX-IOS-719, 704/407 modal delta | **P2 ordinary app + C geometry:** default and largest standard text, real feedback-field focus and keyboard. Outer WebView remains at `scrollY=0`; modal changes to y48, height426, bottom474 for visual viewport508. Default textarea bottom465; largest bottom466. Both are above the keyboard. At largest text the heading ends x315 and Close begins x329; Close is48×48 and does not overlap the heading. `01`–`04` screenshots/JSON. |
| Modal dismissal and Back | **P2:** native Close dismisses the ordinary modal without submission. At largest text with keyboard, header/Close can scroll above the modal's inner scrollport; they are not fixed controls. Edge swipe leaves an open modal in place, as `swipeGestures.js` explicitly requires. With the modal closed, native edge Back returns Account Lifecycle to the Settings index, outer0. `edge-largest.json`, `edge-page.json`, `21`–`22`. No deletion, deactivation or logout was submitted. |
| PS-SAFE-API-912, CS-6 item2 | **P2/I:** actual Main components render the optimistic row before mocked server delivery, omit scan labels during checking, then show “Couldn't be sent” with48px Retry/Remove controls. Native-room failure shows Remove only; a real touch performs a mocked fresh status GET then DELETE and removes the row. `main-states-proof.json`, `room-proof.json`, `08`–`12`. No live recipient or upload was used. |
| PS-SAFE-API-906, CS-1 copy | **P2/I:** resource refusal says “This file is too large to check.” Title/description survive, selected file clears, a later upload tap requires a new file without another mocked POST. Channel attachment refusal says “this file can't be used”; Send remains disabled. `cs1-proof.json`, `hub-refusal.json`, `13`, `20`. Other mappings and screens carry Android's exact-source fixture evidence; these physical checks do not certify the server scanner. |
| PS-AGE-API-904, R3C-1 | **P2/I:** synthetic parent-data deletion only. Unknown result exposes Retry original deletion; fresh unavailable status prevents another POST. After status recovery, explicit native retry begins with GET and reuses the exact operation ID/body. Two mocked POST attempts total, one original operation. `parent-retry-proof.json`, `14`–`16`. No real parent link, minor or account deletion. |
| PS-SAFE-API-014, R3C-2 | **P2/I:** policy copy distinguishes existing Main conversations, minor mode/linked-parent exception and Verse send-time checks; wraps without horizontal overflow. `minor-dm-copy.json`, `17`. |
| Accessibility | **P2/I:** system VoiceOver enabled through its native confirmation; next-element gestures and direct exploration reach the changed policy description/selector. `18`–`19` and `voiceover-policy-*`. This records visible focus and accessibility labels, not recorded spoken audio. Ordinary modal AX tree exposes its controls and excludes underlying Log out (`accessibility-modal-tree.json`, `07-accessibility-modal.png`; VoiceOver was off for that earlier AX capture). Standard text size raised50%→100%→50%; Larger Accessibility Sizes remained off. VoiceOver restored off, with native switch value0. |

PS-UX-IOS-719 moves from open to **fixed-unverified for final release**: its affected source and development-phone geometry are accepted here. Final combined-R smoke remains necessary. The other rows gain this scoped parity evidence, not a new claim that their complete server/live obligations are verified. No actionable shared-client regression was found in the requested delta.

## Build and installation

C: five validated input artifact hashes matched. The review snapshot contains2,534 exact client frontend files (the sole byte normalization is Android `gradlew.bat` CRLF) and42 native files identical to2f5ea072. An initially incomplete snapshot omitted49 legal-bound paths; those were hydrated from the exact client Git blobs before the successful build. No source fix was needed. The ordinary legal artifact guard passes349/349; `activationAllowed=false`.

Every build/install step received `check_go` GO with retry state evidence. Exact-lock `npm ci`, ordinary `npm run build:mobile`, `cap sync ios`, and Xcode26.3/iOS26.2 signed Debug build passed. The development profile was refreshed with `-allowProvisioningUpdates` as directed. Code signature verification passed; family is iPhone only; both Apple sign-in and age-range entitlements are present. No Apple consent prompt was tapped, no store record created, and no archive/upload/distribution occurred.

- App executable SHA-256: `72e4cacf96a08285ba39478d75e83a984e7125fd49bc8c620cfc2cb317cabc44`.
- Debug dylib SHA-256: `6f941fcad37cd773c4a81f387994a766ae50d5f53dfea3203ed401e9f51f9ab2`.
- One in-place install:31Oct2026 14:46:18Z, com.rorasocial.app, normal site origin `https://rorasocial.com`.
- Installed index, JS and CSS hashes match the signed artifact; entry `assets/index-Br8HFEib.js`. `signed-build.json`, `install.txt`, `installed-assets.json` contain the receipts.
- Ordinary artifacts contain no fixture markers. Fixture scripts were loaded into a temporary in-memory iframe after installation; no second app was installed.

## Fixture limits and preservation incident

Failure/parent scenarios used exact client modules with mocked HTTP/native bridges and synthetic accounts997–999. File setup used harmless generated bytes. The iframe used simulated44/34px frame offsets: **its screenshots do not certify native safe areas or native bridges.** Those claims come only from the ordinary Settings checks. The resource fixture uses the browser's default light background; it is not a Verse theme review. An inherited native picker was dismissed during fixture transitions; no owner setting was changed.

**The fixture harness did not fully isolate the synchronous recovery working copy.** The final audit found an empty local working journal while the authoritative IndexedDB journal retained its exact pre-install hash and all five rows. Push-binding hashes and account28 stayed unchanged. The mechanism is not established; this is a reviewer-harness limitation, not attributed to the client as a product defect. Earlier fixture assertions about “memory-only” storage are therefore insufficient and must not be carried as a complete isolation proof.

A private hash-verified backup of the unchanged durable journal was taken read-only. At idle Feed, normal application reload invoked the product's existing durable-recovery startup; no storage was manually edited or cleared. The final read at15:22:18Z confirms account28/me200, all five original rows and their hashes, working/durable equality and unchanged push bindings. Journal SHA-256 before install, after install and after recovery:

`241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f`

The intermediate mismatch is preserved in `final-preservation.json`; successful recovery is in `final-restored-preservation.json`. The harness loader is retired and must not be reused on an owner phone until isolation is separately proved. Source/fixture render observations remain useful within these explicit limits. No live social action was dispatched; no draft or failed action was discarded. PS717's unresolved mutation and three failed share actions remain intact. No real account setting, phone networking, logout or account switch was used.

Final phone: ordinary signed composition remains installed, account28 on Main Feed, BODY focus, no dialog/keyboard, text size50%, Larger Accessibility Sizes off, VoiceOver off. WDA and both forwards stopped. Private Feed/profile captures and the recovery backup stay outside Git.

## Remaining gates

The accepted3eef61b3/native2f5ea072 results and binding review carry. Server client-contract review and combined release assembly remain separate. The final release must carry the reviewed native and client together, followed by normal release installation/smoke. Live age/consent/provider behavior, SIWA/deletion proof on O-16,717 cleanup, CS4/NCMEC, deferred CS6 items and store registration/archive validation are not completed by this parity turn. No production environment, migration, deploy, legal activation or owner acceptance occurred.

**MAIN UI TOUCHED: none authored by iMac.** Reviewed approved Main changes:719 lifecycle modal geometry, Main send failure states/controls, parent-data retry and minor-DM explanation. Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md). Social-ledger delta: zero live social mutations.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-cc2bb412.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-cc2bb412/retry-a2/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
