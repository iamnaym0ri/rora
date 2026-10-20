# MAIN-B5 round 3 — independent client review of 3c540600

Review target: `3c540600df9104274fc46bc254f0ef66b1ff18dc` (`android/main-batch5`, relay #529), delta from accepted R3 `c61133d3176fd063ba97c455ebded0f5de874ad4`. Task `imac-review-client`, execution `imac-mvgh1d4m-ndxzy`. This is a client review and development-install receipt, not the final combined-R installation or owner acceptance.

## Result

**Changes required: C1 (P2), B5-3.03.1/.2 and U11.** The Aesthetic fallback still uses a different font from the shared native identity token. Other findings and physical coverage are recorded separately below. No application source was authored by this review.

### C1 — Aesthetic names retain the legacy Main font

`src/main/main.css:22` defines `--verse-font-aesthetics` as `"Edu AU VIC WA NT Pre", "Brush Script MT", "Segoe Script", cursive`. Both `.verse-font-aesthetics` and `.main-aesthetic-verse-label` use it. In contrast, `src/verses/identityFonts.css:7` defines the shared native Aesthetic identity as `"Playwrite IS", "Cormorant Garamond", "Cormorant", "Times New Roman", serif`; the actual Aesthetic phone runtime consumes that token through `--av-display` (`verse-aesthetic-phone.css:75`, title rule at 201).

The actual card component reproduces the mismatch in `evidence/font-check.json`. The supplied suites tested custom compiled fonts and sparkle placement, but did not compare this predefined fallback with the native identity token. Waiting for the new backend will not fix it: predefined Aesthetic identity has `nativeFontFamily: null` and `fontClass: "verse-font-aesthetics"` (`backend-logic/tests/mainBatch5R3ShareIdentity.test.mjs:108`). `useVersePresentation` retains `nativeDefaults.aesthetics`, but that map does not supply its returned title style.

**Requested correction:** make the shared Main Aesthetic fallback consume the existing native identity token across cards, comments, preview/info, notifications, share/DM and other class-based surfaces. Keep the preview-title-only sparkle exception. Add a predefined-Aesthetic fixture assertion alongside the existing custom-font checks. This can be fixed in Main without editing Verse runtime files.

## Independent verification

- Fetched the exact candidate from origin; verified both supplied report/receipt SHA256 values. The reviewed backend `703aa118` and complete iOS source `795bfbe4` are ancestors. The candidate iOS tree equals accepted R3's.
- 48 focused Node tests passed: inbox rows/API/action boundaries, share delivery, shared-content return, title cache and history back.
- 454 isolated browser assertions passed: 46 card, 74 overlay, 112 preview/inbox, 11 dirty/destructive overlay, 106 larger-layout, 93 catalog/gutter/keyboard and 12 motion assertions. External network requests were blocked. These are source/component checks, not physical-device certification.
- Initial runner results are retained. Local setup corrections were the card suite's port and the native-bundle environment for synthetic edge gestures. Entry/exit/star checks were rerun with settled-animation waits; an immediate hit-test had measured the share card below the viewport during its entrance. The settled hit-test passed. No product code was changed to make tests pass.
- Source review covered exact post-renderer reuse, child share callbacks/focus, request/cancel status-first recovery, inbox retry conflicts and actor-less acceptance, recipient policy/cap/Sent, typography/description projection, scarlet and activity colors, and outside-dismiss guards. Previously reviewed backend authority and D11/D12 proofs carry unchanged. New catalog/join behavior is not deployed and was judged through source/fixtures.

## Exact development build and preservation

Both relay GO gates passed. Built exact `3c540600` in the clean detached B5 checkout `.b5-builds/client-3c540600`; installed **once in place**. Native iOS source was unchanged. Existing Debug iPhoneOS configuration with release-channel web packaging, API `https://api.rorasocial.com`, site origin `https://rorasocial.com`.

- App ZIP SHA256: `b06142e1285e1e39b9b9b29ec87d5621d6ab1edad0ae9ff12cc1aed0516973bf`.
- Original certificate SHA256: `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`; bundle/team, Associated Domains, notification extension and keychain group verified.
- Before install: expected R3 bundle `7FD5D1E7-DD47-4732-AB58-3BE4D27BABCB`, all 160 R3 web hashes match.
- After install: bundle `4F6BFDA3-0DBB-45A6-A7D5-21435558FFED`, all 160 candidate web hashes match.
- Account 28, actual **29 drafts + 3 failed actions**, all row hashes/durable journal and push hashes preserved before, immediately before/after install and around the diagnostic relaunch. The earlier 31-draft wording is superseded by the coordinator's actual-baseline instruction.
- Final cleanup snapshot: **30 drafts + 3 failed actions**. All original 32 rows are byte-for-byte unchanged; a new `draft:message:main:211` has zero text characters and zero files. It appeared during navigation and was left intact. Push hashes still match, and the durable journal matches working storage. The phone ends on Feed with zero dialogs/call rooms. This is a disclosed extra empty draft, not an exact-count preservation pass.
- No message/share/comment/like/favourite/Verse-join/request/report/block was submitted. An unintended call join occurred during late navigation and was left, as disclosed below. No account change, uninstall, data clear or production operation. The only typed character was a temporary `q` in an initially empty, non-durable feedback form; native Backspace removed it before closing.

## Physical observations

Evidence consistency: `python3 docs/reports/main-batch5/ios/review-client-3c540600/evidence/verify-evidence.py` passes with the explicit incident/count-delta expectations. It checks 159 card measurements, all original rows, 160 assets before/after, gesture/keyboard outcomes and test totals. **226 native frames recorded; 30 representatives published**, with hashes for the full recorded sequences.

Captured through the rora-iphone skill's exclusive lock, XCTest input, native screenshots/frame recording. Web Inspector reads accompany them for geometry and preservation; they do not substitute for touch.

| Scope | Observation and limit |
| --- | --- |
| B5-3.01/.02 cards | Joined, Library and Owned photographed. Every recorded card's row ends one border pixel above its card bottom. Fixed-width CTA, opposite stats, no ellipsis, resting transparent star, one-line description and quiet missing-description fallback. Existing Aesthetic like is scarlet; no favourite/like toggled. |
| B5-3.03 names/detail | Display names and custom native classes visible; Aesthetic sparkles only on the preview title. Card detail contains description and actions. C1 prevents a full U11 pass. Legacy API descriptions differ between Joined/Library until the new identity backend is deployed; this was not claimed as new-backend physical proof. |
| B5-3.06.1 keyboard | Comment sheet stays y=472/h=424 through a real keyboard opening (visual viewport 896→508); field bottom=500. Generic support stays y=134.40625/h=761.59375; field bottom=500. Profile and post Share stay anchored with full-screen backgrounds; search and Send lift. No text sent. |
| B5-3.07 viewer/share | Feed Reader uses original header/content/footer; Share opens above it and closes independently; outside closes parent. Chat Showcase uses the same bare Feed viewer, without the old wrapper/X, and outside closes it. Saved Reader opening returned an error during an API timeout; native Saved rendering/nested Share remain unverified. Broader families are covered by fixtures, not claimed as all physically exercised. |
| B5-3.08.1 gestures | Preview nonedge remains open; edge returns to Verses. Settings root and Appearance subpage return correctly. DM nonedge stays; short edge follows up to 48px then returns to x=0/thread; long edge follows and returns to list. Native frames and 760 WebView animation samples retained. A clean profile repeat (no modal) stays on `/profile/rora` after a nonedge swipe and returns to the existing DM after an edge swipe. Its probe used an obsolete thread selector, so the route and visible conversation text, not that false boolean, establish the return. |
| B5-3.08.2 outside | Real feedback sheet retains a one-character unsaved value on outside tap, then closes when cleared. Reader and Showcase outside closing observed. Destructive fixture guards pass; the first physical Block attempt encountered the inherited host issue described below. |
| B5-3.P.1 | Native gesture and keyboard frames recorded. Motion judged visually in those paths; no frame-time certification. Star/Sent motion is fixture-only because the installed app has no isolated mutation fixture and real writes are prohibited. |

## Inherited issue encountered during observation

Opening Block from another profile mounted its phone sheet outside the styled Main shell, below the viewport (layer y=896, dialog y=924.09375), while making Main inert. The subsequent attempted profile gesture was therefore blocked by an open modal; it is **not** a valid swipe-back result. This host fallback and provider placement already exist at accepted R3; this review does not reopen them as a new round-3 regression. `blank-dialog-chain.json` records the exact state. No Block confirmation was pressed.

The view was recovered by normal app relaunch, with preservation before and after. CoreDevice's first launch command returned error 10004 after terminating the old process; normal native activation succeeded. No app reinstall or data reset was used. Physical destructive-confirmation coverage remains unverified; isolated dirty/destructive fixtures pass.

## Observation limits and unintended call

The Saved Reader item “Drafts” reached the opening state and then “This post could not be opened.” Rora subsequently displayed “Can’t reach Rora — The connection timed out.” The service dialog was closed without retrying a write. `saved-reader-error.json`, `service-timeout.json` and their native screenshots preserve the result. This establishes incomplete device coverage, not a client-regression diagnosis. Recheck Saved with an available API in the bounded correction review. The additional chat Reader attempt could not obtain an onscreen hit target and was not clicked.

**U3 observation incident:** after that attempt, a navigation script reused coordinates from the earlier profile screen while still in the DM view. A tap landed on a call control. The UI subsequently reported a connected voice room with one participant and Mic/Cam on; the message composer was empty and Send disabled. On discovery, testing stopped, the post viewer was dismissed, and the exact accessible **Leave call** control was hit-tested and tapped. At **2026-10-20 10:00:05Z**, `incident-after-leave.json` confirms “Left call,” zero call rooms/dialogs and zero composer characters. No “End for everyone” operation was used. This was an execution mistake, not a product finding or an authorized test. Whether the join emitted a call notification or left a call-history entry was not established; nothing was deleted to conceal it. The coordinator/owner should be told. B5-3.R.5 is therefore **not certified for this turn**, despite the preserved drafts/session. No further physical testing followed; only read-only preservation and return to Feed.

## Coexistence and remaining delivery

VERSE-LANE FILES TOUCHED: none by iMac (review and reports only). The candidate's declared 18 frontend Verse-territory edits were inspected: 16 airplane imports, `blocks/features/postBlock.jsx` liked-state prop, and `verses/aestheticPhone/verse-aesthetic-phone.css` scarlet states. The exact inventory is in [the candidate report](https://github.com/iamnaym0ri/rora/blob/3c540600df9104274fc46bc254f0ef66b1ff18dc/docs/reports/main-batch5/android/round3-candidate.md#verse-lane); backend `verseArch/verseService.js` was already reviewed with 703aa118.

VERSE-LANE CONTACT: none external. No Verse branch/worktree used. The installed pre-review bundle and assets matched the expected B5 R3 receipt.

Android should correct C1 and publish a bounded candidate. Final combined-R assembly, owner release application, read-only deployment verification and same-R phone installs remain separate. Carried owner checks (chat-app cold/warm link taps and unfurls, signed-out signup, admin look and historical draft-count questions) remain unclaimed.
