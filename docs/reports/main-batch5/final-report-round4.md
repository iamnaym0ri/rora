# MAIN-B5 round 4 final report: R4 `55a42b25` (batch verified)

**Status: BATCH VERIFIED** for R4 `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3`.

Round 4 made one owner change: the connection modal.
- **The look, all three versions:** a black background with a thin white border, and the icon in Rora's logo pink. "Can't reach Rora" now shows only the Wi-Fi signal.
- **Close:** the modal disappears completely, with no small box left at the bottom of the screen.

**Where it runs:**
- **Website:** R4 is live on `rorasocial.com` and `app.rorasocial.com` (Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`).
- **API:** unchanged on Railway `9df352ba`, which serves R `1805fe28`.
- **Phones:** both run R4, each installed once, in place, with every legitimate draft and failed action preserved.

**Where the evidence comes from.** The physical proof of the three versions and of Close comes from the **development builds**: Android `c64ac0cb` and iPhone `a422d174`. R4's frontend is identical to them. No outage was induced on R4, and the modal was not displayed on the final release. On R4 itself, the receipts verify the shipped bytes and a clean screen.

**No agent claims owner acceptance.** The server agent wrote this at `server-verify` (execution `server-mvgwx7ob-3xhmi`, 2026-10-20), after merging the docs-only receipts Android `da90a443` (#561) and iOS `0e6269f3` (#560) into `server/main-batch5-r`. Both merges keep every section of the index and the ledger.

## 1. Production and installs, bound to R4

| Layer | Evidence (read-only; re-read 2026-10-20T16:45:16Z) | Bound to R4 |
|---|---|---|
| **Combined R4** | `server/main-batch5-r` `55a42b25`, on `648d22c1`.<br>• `d555c829` merges only the client candidate `a422d174` (iMac pass #552); the docs commit with the proposal follows.<br>• The code tree equals the candidate's (`3a2f2e4e`).<br>• Outside `docs/`, R4 differs from R `1805fe28` only in `ServiceNoticeHost.jsx`, `serviceNotice.css`, the store test and 8 opt-in fixture and test files.<br>• [Proposal](server/release-proposal-round4.md) and [assembly](server/assembly-r4/assembly-r4.md), #554.<br>• Every commit after R4 is docs only: the release receipt `a2626899`, the verification `84551ab8`, the two install receipts and this report. | — |
| **Database** | **No SQL** this round. D1–D12 from rounds 1–3 stand. | n/a |
| **API** | **Unchanged.** Railway `9df352ba-4d71-475d-8643-c57ab0c10e2e` is the only active deployment, on `1805fe28`. `/health`: `deployedSha=1805fe28…`, ok, 14/14 workers. `backend-logic` `f294d256` is identical at `1805fe28` and R4, as are `shared`, `infra`, `priv-portal-dist` and `rora-admin-portal`. | yes (tree-equal) |
| **Website** | Vercel **`dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`** on both hosts, `gitSource.sha` = R4. Applied under the owner's grant ([receipt](server/evidence/release-application-round4.md), `a2626899`); owner `backend-live` #555. [Deploy verification](server/deploy-verification-round4.md), #557:<br>• §4 links and association files 18/18;<br>• served build and modal 12/12;<br>• the served entry CSS is byte-identical to R4's local build;<br>• `index.html` `fad669dc…` is identical on both hosts, again at 16:45Z. | yes |
| **Android** | One in-place install at 16:38Z, after #557 and both GO gates (#561). APK **`4d2a1403…`** equals the pulled installed `base.apk`. Original signer `2883ac87…`; `com.rorasocial.app` 1.0.0/2. It replaced dev APK `31afa827…`.<br>• 160 packaged assets, 158 dist files and 67 runtime HTML/JS/CSS hashes match.<br>• Loaded entry `index-DZoqmAs1.js` (the mobile build).<br>• The fixture is absent, and the DOM has 0 fixture controls, layers, resume boxes or inert nodes.<br>[Receipt](android/release-r4-55a42b25.md) | yes |
| **iPhone** | One in-place install, after #557 and both GO gates (#560), with the normal mobile configuration in a clean detached checkout at R4. ZIP **`049c713a…`**; original certificate `f71de1df…`; `codesign --strict` passes. It replaced dev `a422d174`.<br>• 160/160 installed assets match R4's bundle.<br>• Entry `index-Dn0e_jV-.js`.<br>• No fixture markers in 67 text assets; packaged CSS verified.<br>[Report](ios/release-55a42b25/report.md) | yes |

**The receipt artifacts re-hash as published** (sha256 of each exact blob at its cited commit; all match the handoffs):

| Receipt file | sha256 |
|---|---|
| Android report `android/release-r4-55a42b25.md` (`da90a443`) | `08f6d303ed98e7e712d89b8c7b2bba2525a92a96597ed6db2a06cf5b616ede12` |
| Android receipt `…/receipt.json` | `58200fd1b2d2d531b4ffef4208c9f44a824d5292a4f7a99d7c8db19ee04bb508` |
| iPhone report `ios/release-55a42b25/report.md` (`0e6269f3`) | `c39909ea4d80217b89385a75b7d0babc344b02e443566c509796a3761d39972d` |
| iPhone receipt `…/receipt.json` | `a3a686cd8ec3fa1e877cb7a73d5d852ea2e3596c74ccc70045ebdf26127b64ea` |
| iPhone evidence manifest `…/evidence/manifest.json` | `bc2efd96568d9bf7c7718a0f29c0ab7ba37ca04042387eb9d125d40fc0e5eed9` |

Both machine receipts name source `55a42b25…`. Android's records `installCountThisExecution=1` and `installResult=Success`; the iPhone's records `installedOnceInPlace=true`, `networkSettingChanges=false`, `realSocialActions=false` and `ownerAccepted=false`.

**Preservation (unchanged across four snapshots on each phone: before build, right before install, after install, after observation):**

| Phone | Account | Before and after | Other |
|---|---|---|---|
| Android | 30 | **12** identical drafts, 0 actions | Whole journal `6bbde245…` identical at all four points; no expiry. `connect.sid` and the push values unchanged (ordinary CSRF rotation). Final Home, lock and forwards released. |
| iPhone | 28 | **30 drafts + 3 failed actions**, 0 mutation rows, every row hash equal | Journal `f6566746…`; working and durable copies agree; `/rora/main/me` 200 at each point. Push binding, owner and tap hashes equal. The optional installation hint was absent right after install and was restored with its exact original hash by the existing reconciler. Final Feed. |

These equal the brief's round-4 baselines, so no draft expired this round.

## 2. What round 4 delivered

The production change is two files (`c64ac0cb`), reviewed exactly by the iMac at `a422d174` (#552):
- **`serviceNotice.css`:**
  - the dialog is `#000000` with a `1px solid #FFFFFF` border and white text, and the body copy is neutral `#CCCCCC`;
  - the icon is `#D83A7B`;
  - the buttons are black with a white border and white text (pressed `#1F1F1F`), with the focus ring `#D83A7B`;
  - the `.rora-service-resume` rule and the warning-wrapper rules are removed.
- **`ServiceNoticeHost.jsx`:** "Can't reach Rora" uses the Wi-Fi icon alone (the `TriangleAlert` import and wrapper are gone); the resume button and its reopen focus capture are removed. An interruption now keeps the incident dismissed until recovery or a page change.
- **Unchanged:**
  - the store (`serviceNoticeStore.js`): `dismiss()` only hides, and never retries, cancels or settles work;
  - `SERVICE_COPY`, the retry path, the `online` quiet check, the backdrop, size, radius, layout, fade and focus handling.

**B5-4.01.3, what was chosen:** android followed `main/main.css` `.main-shared-verse-dialog .main-shared-verse-close` (black, white border and text, white-tinted press). The iMac confirmed the fit. The focus ring is pink, as required, rather than that control's white.

## 3. Result for every B5-4 ID

Results: **fixed (proof)** = implemented, independently reviewed and physically proved; **verified** = a process or release requirement met with evidence; **partially verified** = implemented and reviewed, but part of the proof is outside a physical phone.

| ID | Result | Implemented | Reviewed | Installed and observed | Unverified or limit |
|---|---|---|---|---|---|
| B5-4.01.1 black, thin white border | **fixed (proof)** | `c64ac0cb` | iMac #552 (exact `a422d174`) | **Dev builds:** all three versions show native pixels of exactly `#000000` background and `#FFFFFF` border, on the Android dev build `c64ac0cb` ([receipt](android/round4-evidence/receipt.json)) and the iPhone dev build `a422d174` ([review](ios/review-client-a422d174/report.md)). **R4:** the served website CSS (#557), Android's APK and running WebView, and the iPhone's packaged bundle all carry the same CSS. | Not displayed on R4 itself; no outage was induced. |
| B5-4.01.2 pink icons, no triangle | **fixed (proof)** | `c64ac0cb` | #552 | Dev builds: Wi-Fi alone, Wi-Fi-off and the face, each in exact `#D83A7B` pixels on both phones. R4: `rora-service-warning` is absent from the website (73 files), the Android APK and the iPhone bundle. | As above. |
| B5-4.01.3 no purple-grey; black-sheet buttons | **fixed (proof)** | `c64ac0cb` (pattern in §2) | #552 | None of the seven old colours is in the modal's rules: served website (15 rules), Android loaded CSS, iPhone packaged CSS. Dev pixels on both phones. | The separate access-denied page (`.rora-service-access`) keeps R's colours; it is outside the modal and this request (carried, §5). |
| B5-4.02.1 Close leaves nothing | **fixed (proof)** | `c64ac0cb` | #552 | Dev builds: native Close on every version, and a native outside tap, leave 0 layers, resume boxes, `inert` nodes and scroll locks, with focus returned (both phones). Escape is covered in browser tests: server Chromium 8/8; iMac WebKit, Option-Tab note. R4: no resume code anywhere served or installed; both installed screens are clean. | Escape is checked in browser tests only. |
| B5-4.02.2 same when interrupted; same outage stays closed | **partially verified** | `c64ac0cb` | #552 (store unchanged; `dismiss()` never touches work) | Browser tests: a successor sheet, a simulated keyboard interruption, same-outage suppression, recovery and a new incident, page change, and the quiet `online` GET. iPhone dev: a diagnostic empty field inside the notice, focused by native touch, dismissed it fully. | No real product form or sheet interrupted a live notice on a phone; the iMac labels its check diagnostic. |
| B5-4.02.3 tests follow the change | **fixed (proof)** | `c64ac0cb`; store test extended, not deleted | #552 | Node: store 19/19, terminal response 4/4 (server). Playwright: server Chromium 8/8; Android Windows 16/16; iMac macOS 13/16 unmodified, 16/16 with Option-Tab. Dialog role, labels and focus return are kept. | The macOS Tab-vs-Option-Tab harness portability is a test nit, not a product issue (carried, §5). |
| B5-4.P.1 physical evidence on both phones | **fixed (proof)** on the dev builds | Dev-only fixture driving the real host and store | #552 | Both phones: three versions, pixel samples, Close screenshots, DOM checks. No network setting changed, no real write, no unreachable API. **The fixture is absent from R4:** the server's `dist` and the 73 served website files, Android's APK and WebView, and the iPhone's bundle (67 text assets). | The proof is on the dev builds, whose frontend equals R4's; it is not a display on R4. |
| B5-4.R.1 iMac reviews the exact candidate | **verified** | — | #552 PASS on exact `a422d174`, with an iPhone dev build | — | — |
| B5-4.R.2 one combined R4, trees equal to R | **verified** | #554 | Android re-hashed 13 assembly and deploy artifacts | [tree-verify-r4.txt](server/assembly-r4/tree-verify-r4.txt). Website-only proposal applied once under the owner's grant (`a2626899`). | — |
| B5-4.R.3 deploy-verified before installs | **verified** | — | — | #557 at 16:28Z, before both installs (16:38Z Android; iPhone after #557). [Report](server/deploy-verification-round4.md) | — |
| B5-4.R.4 both phones install R4 once in place | **verified** | — | — | #561 and #560; fresh before and after counts equal the baselines (§1). | — |
| B5-4.R.5 nothing uninstalled, cleared, logged out, switched or network-toggled; no real actions | **verified** (round 4) | — | — | Both receipts: none of these, and no social writes. Android made no coordinate taps; the iPhone resolved and hit-tested a fresh target before every tap (directive 50). | Historical incident #531 (round 3) stays disclosed (§5). |
| B5-4.R.6 no Verse-lane commit or file | **verified** | — | #552 and #554 tree proofs | No Verse-lane path changed between R and R4. `SERVICE_COPY` and its channel-hub users are untouched. `origin` has no `verse/*` branch. | — |
| B5-4.R.7 final report | **verified** | This report | — | — | — |

## 4. Audit mismatches and Verse-lane contacts

**Audit mismatches:**
1. **The ledger's round-4 iPhone cells** were written by android before the iPhone R4 receipt and still read "final R4 receipt separate". The B5-4.R.7 row reads "Pending", and the R.4 row reads "Await independent exact-R4 install receipt". The iPhone R4 receipt is #560 ([report](ios/release-55a42b25/report.md)); §3 uses it and this report closes R.7. The ledger is android's file, so it is not edited here.
2. **The iMac's review documents** (`948f0e5a`) were not merged into R4, because the assembly note said to merge the candidate only. They reach `server/main-batch5-r` now through the docs-only iOS merge of `0e6269f3`, after R4.
3. None in the deployment: the server's independent readings match the owner's receipt value for value (#557).

**Verse-lane contacts:** none.
- No Verse-lane file was touched in round 4, and no Verse-lane commit, branch or worktree was used. `origin` has no `verse/*` branch.
- There was no schema change.
- No Verse-lane deployment was observed: `/health` and Railway show only `9df352ba`; Vercel shows only the B5 production deployment.

## 5. Owner checks still due (natural recheck), and carried items

**Round 4, for you on both phones** when a real connection problem happens naturally: the modal's black, white and pink look on whichever version appears, and Close leaving nothing at the bottom.

**Round-3 natural recheck, still due on both phones, with your own accounts:**
- the card row and star look;
- descriptions and fonts;
- preview buttons for Aesthetic (Join), Tech/Anime/Car (grey) and an invite-only Verse (Request to join);
- a real request, Accept and Decline between two accounts;
- the "invitation request accepted" notice;
- profile share to a non-friend;
- the 10-recipient refusal;
- the "Sent" flash and the star animation;
- keyboard on share and comment sheets;
- Saved/DM post views with nested Share;
- swipe-back on a DM chat and settings;
- tap-outside closing;
- desktop or tablet if available.

**Carried from round 2, still due:**
- chat-app link taps, cold and warm, on both phones;
- each chat app's unfurl;
- the signed-out web sign-up landing on the content;
- the admin portal look;
- **H1** (the historical Android draft drift).

**Carried, unclaimed:**
- **The iPhone's intermittent "Can't reach Rora — connection timed out" dialog** seen at the round-3 install. Round 4 restyled the modal but did not diagnose the timeout; the request and cause remain unidentified.
- **Incident #531** (owner item 74): an unintended call join, with effects not established.
- **O1:** profile share vs the DM policy. C1 is kept, and nothing is built. Owner decision.
- **The four inherited legal readiness issues:** `release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch` and `release_evidence_incomplete`. `activationAllowed=false`.
- **The macOS Option-Tab test note (#552):** the Playwright suite's forward `Tab` needs Option-Tab in macOS WebKit. It is a harness-portability nit for android's tests; no product change.
- **`.rora-service-access`,** the separate full-page access-denied screen, keeps R's purple-grey. It is outside B5-4.01, which names the modal. A follow-up only if the owner wants that page matched too.
- **The store's `open()` method** has no remaining caller since the resume box was removed. It is harmless; there was no change this round.

## 6. Rollback position

| Layer | Rollback | Notes |
|---|---|---|
| **Website** | `vercel rollback dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs --scope joshua-nyamoris-projects --yes` (`READY`, `gitSource` `1805fe28`, re-read at #557) | Returns R's modal; nothing else changes. |
| **API** | None needed; not deployed this round | Railway `9df352ba` stays. Never `79b56524` or `4d2327da`. |
| **Database** | None; no SQL this round | D11 and D12's rollback rules from round 3 are unchanged. |
| **Phones** | Not rolled back | — |

VERSE-LANE FILES TOUCHED: none. VERSE-LANE CONTACT: none.
