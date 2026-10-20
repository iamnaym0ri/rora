# MAIN-B5 round 2 — client review of 6e565650

Review source: **6e565650f62ac1ce3ee313ad2bc72ddec332621e**, `android/main-batch5`; delta from accepted R **28f1646a64f980bfbb9711d3cdc1727168102e94**. Task `imac-review-client`, execution `imac-mvfrv7nj-gvrkz`, response to #438. Reviewed server `58fd97c7` and native `6a5282e0` are ancestors; their code was not re-reviewed or altered. Candidate artifacts matched the three supplied hashes. Development install only, not the combined release or owner acceptance.

**Verdict: CHANGES REQUIRED** for C1 below. Independent code/fixture checks otherwise pass within the reviewed scope. Physical observations and remaining limitations are recorded separately.

## Source finding C1 — broken progress-label encoding (P2 polish)

The round-two delta corrupts four strings that were readable at R. On the installed candidate, tapping the Saved Aesthetic tile visibly shows **Opening postâ€¦** while its GET is pending ([native capture](evidence/saved-centre.png)). This is also the DM centre loading state.

- `rora-frontend/src/main/components/SharedVersePostDialog.jsx:119`: `Opening postâ€¦` instead of `Opening post…`.
- `rora-frontend/src/main/profileLibrary/ProfileVerseLibrary.jsx:165` and `:172`: `UpdatingÃ¢â‚¬Â¦` / `SavingÃ¢â‚¬Â¦` on the existing publication-settings writes. Source evidence only: no real setting was changed on the phone.
- `rora-frontend/src/main/engagement/VerseEngagementActions.jsx:11`: `â€“` in the loading count used for accessible names, instead of `–`.

Restore the intended Unicode strings and check the delayed-loading/pending states in an isolated fixture. This concerns B5-2.11.2, 12.2, 12.3 and U5. No backend or native change is needed.

## Independent source and fixture checks

- Exact source fetched from GitHub; clean own B5 branch retained. Separate `.b5-builds/client-6e565650` archive used for review/build. No Verse branch or worktree used.
- **33/33 Node tests**: engagement batching/uncertainty/account boundary, comment access, receipt matching, simultaneous sharing, recipient retry, all-four-app copy-before-open, bounded content paths and Library shelf placement. [Output](evidence/node.txt).
- **51/51 Chromium assertions**, independently rerun with outbound requests blocked: the candidate's engagement, 390/900/1440 layouts, six-family centre renderers, Saved Reader, pending-picture exclusion, anonymous inbox, counts-only/read-only comments and empty-page continuation. [Runner](evidence/browser.mjs), [results](evidence/browser.json). Browser evidence is not physical phone proof.
- **9 additional independent browser assertions**: Aesthetic feed media renderer, only two static preview stats, four-row friend scroller, both sends enter flight before either resolves, successful row retained, only failed recipient retried with the same operation ID/body and status GET first. [Probe](evidence/multi.mjs), [results](evidence/multi.json). All mutations stayed in fixture memory.
- Feed, share preview, static DM content, initial centre and expanded centre route through `JoinedFeedPost`. Saved Verse posts open that same host. Recipe internals were not copied into the centre. The extracted media component is shared by the feed and these placements.
- Counts-only access renders no comment content/composer; anonymous authors have no profile action; pending anonymous pictures produce status text, never an image source. Backend U10 proof remains server58/#434, not these client checks.
- External Verse counting starts once per tap; native fallback creates no second count. Internal delivery uses one reliable receipt per recipient. Copy-before-open lives in shared JS `performExternalShare` on both phone platforms; native iOS `copyLink` writes UIPasteboard before resolving. Native activity completion is handoff, not message delivery.
- Command-panel territory diff is exactly one import and one owner-only mount (two added lines). No other recipe-block, commands or designStudio delta. Report uses the common Main chrome and destructive styling, with native capability availability still server-authoritative.

## Development build and preservation

Both relay gates returned GO. Build: mobile/Vite and Xcode succeeded, private-plane guard **67 text assets / 8,082,149 bytes / 0 findings**. Same signing certificate **f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4**, same bundle/keychain/Associated Domains.

- Exact candidate app ZIP: **b86e9e229bcb0142cf01a544cbee4492672b3b3eb91a2542286def44c17db3c2**; retained in `.b5-builds/client-6e565650-evidence/App.zip`.
- One in-place install. Previous R container C7F56E01; candidate container **AF546E68-1AC2-44C3-9E41-17CF4084F7BD**. Installed entry **index-x6LqBt-Z.js**.
- **160/160 installed web asset hashes match**, zero mismatches; [read-back](evidence/assets-and-centre-reads.json), [manifest/signing](evidence/build-artifact.json), [install receipt](evidence/install.json).
- Fresh before and immediately after: account **28**, **31 drafts + 3 failed actions**, zero mutations. Every full row, working/durable journal and push-state hash unchanged. Journal **c88680ff67180bc91fb1dfb3d909ced6bce04bd26cf00e9f77d352244b893bbc**. This is the corrected #415 baseline, not the older 32-draft receipt. [Before](evidence/preinstall.json), [after](evidence/postinstall.json).

## Physical iPhone results

Native WDA touch/keyboard/frame capture on iPhone 11, iOS 27.0, 414×896 points. Inspector measurements are labelled separately. No real send/share/count/comment/like/join/report or publication-setting write.

| ID | Installed candidate observation |
| --- | --- |
| B5-2.06.2 | Native Share → search focus → type temporary `a`. Exactly three 56px rows in the 168px inner viewport; white focus border; Send ends at y498 within visible viewport y508. Native list swipe moves inner scroll 0→106 while sheet body stays 304. Temporary text cleared with native delete; keyboard dismissed. [Keyboard](evidence/keyboard-results.png), [geometry](evidence/keyboard-a.json), [scroll](evidence/keyboard-scroll.json). |
| B5-2.12.1 | Six-comment isolated response on the real profile publication component. Native swipe moves list 0→380→382 while outer 554 and stream 852 stay fixed, including repeated swipes at the lower edge. Three rows fit; no outer movement. [Before](evidence/comments-before.json), [after](evidence/comments-after.json), [edge](evidence/comments-edge.json). |
| B5-2.12.4 | Native downward pull from the top shows the small spinner and performs GET `/rora/main/profile/28`; observer records refreshing state and 48 visible samples. Native frame recording retained locally. [Own-profile trace](evidence/refresh-own.json). On `/profile/rora`, the same native pull performs GET `/rora/main/profile/54`; 32 visible samples and refreshing state observed. [Other-profile trace](evidence/refresh-other.json). |
| B5-2.12.2 | Native sideways swipe directly on an Aesthetic saved image switches to Verses, then back to Saved. No centre opens during either swipe. A tap opens `main-media-tile is-mobile-feed-card` through the actual Joined renderer. Native comments and Share taps open their real overlays. [Centre](evidence/saved-centre-loaded.png), [comments](evidence/centre-comments.png), [share](evidence/centre-share.png). |

Production is still R1. New engagement routes return unavailable, and missing commentAccess fails closed to counts-only. The inline-scroll fixture replaces only the read response for the owner's already-existing Verse 303 with synthetic rows; it was removed after the gesture check. It proves gesture handling, not deployed privacy contracts.

## Native app handoff (B5-2.03.4)

A temporary isolated button fixture executed the candidate's `performExternalShare` function and the installed native bridge. Native taps drove it; no production share/count route was invoked. It proves the copy/launch boundary, not a real delivery. Each successful trace is copy-start → native copy resolves `copied:true` → copied callback → paint → app open. This is the shared JS copy-before-open path on iOS and Android; Android physical proof belongs to Android.

- **Instagram:** opened the installed app; native Back to Rora returned to the same Feed. No chat selected. [Trace](evidence/instagram-trace.json), [native screen](evidence/instagram-settled.png).
- **TikTok:** opened the installed app, confirmed with DVT native screenshot. XCTest app-state/screenshot/back commands then timed out on TikTok. CoreDevice foregrounded the existing Rora process; Feed and the completed copy/open trace returned, with no black Rora scene. Normal touch return from TikTok remains unverified. No daemon restarted and no recipient selected. [Trace after resume](evidence/tiktok-resume.json), [native screen](evidence/tiktok-dvt.png).
- **Discord:** opened the installed app; native Back to Rora worked. No chat entered. [Trace](evidence/discord-trace.json).
- **Share to:** opened the real URL activity sheet, then outside tap cancelled it: `cancelled:true`, `completed:false`. [Native sheet](evidence/share-sheet.png), [result](evidence/share-cancel.json). Prior #415 recipient-picker observations carry; this turn did not select recipients or claim a chat send.
- **X:** shared-function fixture tests prove copy-before-open, but no new physical X attempt. The passed native source retains its X composer website fallback; the known X-vs-Share-to fallback clarification and Safari private-browser prerequisite remain carried. It is not a new client finding. IG/TikTok/Discord absent/open-failure fallback is covered by the passed native source; no app was removed to force that branch.

## Notes content links (B5-2.04.1)

Created one explicitly labelled temporary Notes fixture, using native typing and taps. No real chat was used. Warm custom handoffs opened `/profile/rora` and `/main/feed?sharedPost=3441`, with the actual shared Aesthetic post visible. Warm canonical HTTPS taps reached the same destinations. After terminating only the Rora app process (WDA and other apps untouched), the custom profile handoff also cold-launched to the right profile. [Warm profile](evidence/link-profile-warm.json), [warm post](evidence/link-post-warm.json), [HTTPS profile](evidence/link-https-profile-warm.json), [HTTPS post](evidence/link-https-post-warm.json), [cold profile](evidence/link-profile-cold.json). A separate cold canonical HTTPS post tap also opened post 3441 after startup: [settled destination](evidence/link-https-post-cold-settled.json), [native post](evidence/link-post-cold.png). Both cold checks confirmed app state 1 (not running) before the native link tap.

These physical taps validate the native forwarding and client destination path. The website/server are still the accepted round-one deployment: revised crawler routing, sign-up continuity, and chat-app browser fallback are not deployed-device claims. The owner's cold/warm chat-app taps remain due. Other post families and Verse links have source/isolated coverage, not a new physical cold/warm matrix in this turn.

## Scope of verification and remaining work

- Restore the four C1 strings, publish a bounded new client candidate, and re-review that delta. No additional implementation request came out of the source/fixture checks.
- Physical Saved evidence covers an Aesthetic image, centre, comments and share overlay. Multi-slide physical interaction and other recipe centres remain unverified on this candidate; six-family renderer behavior was checked in isolated browser fixtures.
- Parallel-send logic and animations have fixture evidence. Physical refresh, scrolling and transitions were observed; no quantitative whole-app frame-time certification is claimed (B5-2.P.1).
- Final combined-R delivery (B5-2.R.4), deployment-dependent checks, owner acceptance, normal TikTok return and X/Safari-specific behavior remain separate.

## Final preservation and cleanup

Fresh final snapshot: account 28, me status 200, 31 drafts + 3 failed actions, zero mutations; every full row, journal/durable and push-state hash exactly matches pre-install. Final route `/main/feed`, zero dialogs, BODY focus, viewport 414×896, scale 1, offset 0. [Comparison](evidence/preservation-result.json), [snapshot](evidence/final-preservation.json), [native Feed](evidence/final-feed.png).

Temporary search text was cleared; read-response and native-share fixtures removed; cold launches cleared inspector globals. The single temporary Notes link note was deleted, returning Notes to the preexisting note without editing it. Native sheet cancelled. Review browsers closed and only the owned Vite process (archive cwd, port 5194) stopped. No production SQL, deploy, environment changes or real social writes. Candidate `6e565650` remains installed once in place; no further install is required merely to finish this report.

VERSE-LANE FILES TOUCHED: none by iMac (reports only). Reviewed client contact: `rora-frontend/src/blocks/features/commandPanelBlock.jsx` (B5-2.08.4, two-line owner settings mount); Main recipe rendering and Verse-entry adapters remain as declared in the candidate report.
VERSE-LANE CONTACT: Candidate's declared command-panel mount and Main/Verse entry-point changes; no Verse branch/worktree/commit used. Installed build matched accepted R before the authorized candidate upgrade; no unexpected Verse-lane build.
