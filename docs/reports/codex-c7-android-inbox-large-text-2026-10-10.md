# C7 Android inbox large-text successor

**Source repair ready for exact-source iMac review. Corrected-build physical acceptance is NOT RUN.** The confirmed R2 filter defect is repaired in an isolated successor of accepted client eeaf. The accepted commit and previous scrolling/keyboard corrections are preserved.

## Exact identities and current device

| Identity | Value |
| --- | --- |
| Successor client source | `d3d201fc9491428a049279b655594d383cddbf30` |
| Successor frontend tree | `91d51f5769f70fef16f43e9c0f19e964a414c1b5` |
| Parent accepted client | `eeaf3a881d2396bfa2bdd883013bbe9853a83f58` |
| Parent frontend tree | `062c36c7120abf38165230e7d37dda5f8b33979a` |
| Source/publication branch | `android/c7-inbox-large-text` |
| Isolated worktree | `C:/rw/c7inbox` |
| Actual installed build / revision | **pr-13 / 3** |
| Installed combined R | `1c07b7f12717f69f819e28ba425090dc850ded8e` |
| Installed C | `eeaf3a881d2396bfa2bdd883013bbe9853a83f58` |
| Installed combined frontend | `e4e12200ff5ff5e749cfc0c8106e9944877933b8` |
| Installed APK SHA-256 | `b7a3fcc5ab51819fbb6544946412df1a80706fc4310649b8fd48b9eaf5d04839` |
| Preserved debug signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |

R3 installation **had already completed at 2026-10-10 20:02:55.123 UTC**, with preflight and cleanup complete before the repair injection. It was installed over pr-12 with account30/session/two original drafts preserved and zero pending actions. The actual installation receipt/report/evidence are published on `android/phase8b-device-testing` at `a7cc73ac9340fd74831be67430cfdded5fc95da2`; see `docs/reports/codex-c7-android-install-r3-2026-10-10.md` and `android-install.json`. No successor APK was built or installed during this repair.

The independent R2 owner step ended safely: TalkBack off, original font scale1.0/settings/temporary Photos and TalkBack permissions restored, no active attachment/editor/instrumentation/collector, ADB forward removed, phone at Android Home. The R3 cleanup confirms preserved data and settings. No phone interaction was needed for this source repair. Historical R1/R2 evidence and all other worktrees remain intact.

## Confirmed failure and retained evidence

`ANDROID-INBOX-LARGE-TEXT` remains anchored to **actual installed R2 and actual Android fontScale1.5**, not a browser simulation:

- Filter strip client width361px, content446px.
- Mentions partially clipped; Social off-screen.
- Real horizontal swipe left `scrollLeft=0` at approximately 19:56:22 UTC.
- Owner: header readable, section buttons not all readable; suggested internal horizontal scrolling if available. Owner relayed the finding and confirmed “done.”

The original independent report and evidence are preserved in `codex-c7-android-independent-r2-2026-10-10.md` and the `independent-r2-20261010` evidence folder. This report's evidence includes byte copies of the published swipe, visible-layout and disposition/cleanup JSON. The prior accepted-source receipt is also archived here rather than overwritten without history.

Owner-relayed iMac Update018 independently reproduced clipping in desktop WebKit at phone width/simulated1.5x text. That supports the source diagnosis; it does not certify physical iPhone font scaling. Its warning about locator auto-scroll masking clipping is addressed by assertions **before** tap/focus/scrollIntoView.

## Mechanism, choice and exact delta

The phone sheet has two clipping ancestors: the toolbar and the tabs both use `overflow:hidden`. The tab row additionally had fixed height32px and `flex-wrap:nowrap`; individual labels do not shrink or wrap. Enlarged labels exceed the available inline space. Neither ordinary wheel/strip swipes nor list-section swipes provide a way to expose those hidden tabs. The list's gesture controller intentionally starts only within `.main-inbox-list`.

The fix lets the **tabs wrap into additional rows** when space is insufficient. The toolbar can grow naturally and the existing inbox-surface `ResizeObserver` supplies the updated sheet height. No nested horizontal scrolling or new gesture ownership is introduced.

Runtime diff: **one file, eight additions / three deletions**, all inside existing phone-sheet selectors in `rora-frontend/src/main/main.css`:

1. Phone sheet `min-width:0` overrides the generic340px minimum, preventing sheet overflow at320px.
2. Phone header `flex-wrap:wrap`, with action-group `margin-left:auto`, keeps adjacent title/actions reachable when they need separate lines.
3. Tabs use `height:auto`, retain `min-height:32px`, and change to `flex-wrap:wrap`.
4. Vertical tab-container padding becomes2px so the existing26px tabs plus borders retain the normal32px single-row height.

Both local `overflow:hidden` rules remain. There is **no global overflow change**, no new scroll listener, no modified tab handler and no unrelated row styling. At ordinary384px/100% the filters remain one32px row. Narrow320px also gains reachability at normal text, fixing the same pre-existing width constraint.

The only other source-commit file is `rora-frontend/tests/visual/inbox-large-text.spec.ts`.

## Verification

| Check | Result / scope |
| --- | --- |
| Exact eeaf,384px/150% browser enlargement | **Expected FAIL** before the clipped tab can be tapped; right edge393.03125 exceeds viewport384 |
| Exact eeaf,320px/100% | **Expected FAIL**; right edge354.703125 exceeds viewport320 |
| Exact eeaf, populated320px/200% | **Expected FAIL**; header overlap fails initial hit testing; retained screenshot/trace |
| Successor matrix:320/384/412px x100/150/200% | **9 PASS**; all six labels fit and hit-test inside viewport and clipping ancestors before tapping; actual tap selects each filter and produces the matching mocked GET |
| Keyboard/default restoration | **PASS**; ArrowRight/Left, Home/End, focus-visible outline, selected panel association, single roving tab stop; restore100% to one32px row |
| Populated narrow/enlarged layout | **PASS for tested scope**; title, header actions including99+ unread count, tabs and enclosing toolbar; list begins below toolbar; last row title remains accessible after vertical list scroll |
| Existing list/sheet touch interaction on enlarged layout | **PASS**; trusted Chromium touch sequence changes sections left/right; vertical drag scrolls without changing section; handle dismisses sheet |
| Final focused run | **12/12 PASS** in1.4min, Chromium, full local app |
| Source scope / guards / whitespace | **PASS**; only listed CSS/test delta, `git diff --check`, all three Vercel deployment guards remain false |

The enlarged empty strip at384px has toolbar/tab height62px, strip client width360px/scroll width360px, and no hidden horizontal remainder. Exact geometry and screenshots are retained. Browser enlargement uses `webkitTextSizeAdjust`, verifies actual glyph-height growth and the text-scale marker, and is labelled **simulated browser evidence**, not Android OS or native iPhone acceptance.

The test uses synthetic inbox rows and mocked authentication/API responses. Unmatched external requests and WebSockets are blocked; only the isolated localhost Vite server can reach the network. No test sends, uploads, fixture edits or production mutation occurred. Vite transformed the real CSS during these checks. No unrelated baseline suite, mobile build, deployment or backend test was repeated. Existing ESLint only covers JS/JSX; neither changed, so an ignored CSS/TypeScript lint invocation is not reported as a pass.

For review, restore the retained `playwright-config.ts.txt` as `rora-frontend/playwright.c7-inbox.local.config.ts`, then run from that directory:

```text
node node_modules/@playwright/test/cli.js test tests/visual/inbox-large-text.spec.ts --config playwright.c7-inbox.local.config.ts --reporter=list
```

Use the iMac's isolated WebKit config/browser for its review. The final raw-touch case explicitly skips non-Chromium engines because it uses CDP; the other11 layout/activation/focus cases are available for WebKit. Browser font-scaling fidelity still needs reviewer confirmation. The local config was removed after testing; all test-launched servers stopped.

## Additional finding and evidence limitations

**Separate pre-existing finding for coordinator triage: `INBOX-ROW-FOOTER-LARGE-TEXT-STRESS`.** In the synthetic populated320px/200% browser case, row metadata and action text overlap on **both exact accepted eeaf and the successor**. See `old-populated.png` and `fixed-narrow-populated.png`. No physical device confirmation is claimed. Row content styling is outside this filter-strip repair and was not silently expanded. The last-row-access pass checks the title/access path; it does **not** certify every row-footer action at200% text.

Two intermediate logs are retained honestly: the first interaction check used an overly strict heading-glyph-versus-line-box assertion (headings use line-height1); it was corrected to check the enclosing header. The second applied a whole-row text-fit assertion and exposed the pre-existing footer issue above. Final checks explicitly distinguish target filter/header reachability and list access from that separate finding. Their failures are not discarded or counted as final passes.

## Platform impact and carried proof

The changed selector is shared `.main-shell-root.is-phone .main-inbox-overlay.is-mobile-sheet`: **Android, iOS and phone-width browser clients** are affected. Desktop/tablet rules outside that phone selector are unchanged by this patch. No desktop physical acceptance or broad accessibility certification is inferred.

`useMessageScroll.js`, `nativeKeyboard.js`, `MainInboxOverlay.jsx` and `inboxSectionSwipe.js` are Git-blob-identical to accepted eeaf. All other tracked source files are equal to that parent. `source-verification.json` records Git blobs/SHA256 values and guards. The proven early-Jump/latest-reentry, keyboard action-reveal, recovery, cancellation, ownership and reconnect repairs are retained. Their applicable prior passes carry forward by source identity; pending physical scrolling/editor checks remain pending.

Photo312/event1917 and video323/event1928 stay CLOSED; operations0947aa67/20dcb1ce are never replayed. The independent export destination/open gap, unresolved TalkBack device-versus-app usability, and unrun camera/picker checks remain separately recorded. This report is not overall beta acceptance.

## Handoff and smallest affected physical reruns

The single handoff fetch reached server `d905a28d` and confirmed the separate `server-candidate-control.json` hold. The immutable candidate receipt still names R3/eeaf; its old installation permission is overridden by that control. The control expects revision4 after this exact successor and matching iMac PASS. The fetched iOS device branch still names prior review `ceddff36`; no exact-successor review or revision4 source was available at this boundary. No repeated polling or installation followed.

1. iMac: review exact `d3d201fc9491428a049279b655594d383cddbf30` / tree `91d51f5769f70fef16f43e9c0f19e964a414c1b5`, especially enclosing-toolbar growth, pre-action hit testing, roving tabs, focus and populated-list access. Triage the separate footer stress finding through the owner.
2. Server: after matching review, assemble the next combined candidate with existing backend corrections, guards and the documented `savedSubmissionsLive.test.mjs` correction. Report actual combined frontend tree separately from client runtime equivalence.
3. Device installation: existing exact-R build/install/preflight authorization continues when the matching reviewed combined receipt and safe/data/signer conditions are satisfied. A fresh platform receipt is required; pr-13's receipt cannot certify the new CSS.
4. Corrected Android physical rerun: actual fontScale1.0 and1.5, all six filter labels visible and ordinarily tappable before assisted scrolling; selected section matches; header controls/list remain usable; section swipe, vertical last-row access and close/handle dismissal; restore original setting. Check a narrower layout where available. Hardware-keyboard Arrow/Home/End only where practical.
5. Corrected iPhone: actual larger text on the same shared phone path, filter activation/selected visibility, header and list access, restore setting. Desktop WebKit simulation is supporting proof, not this acceptance.

Carry the already prepared scrolling/native-editor physical rerun queue separately. No message, upload, account switch or notification measurement is required for this CSS case. No new live window starts from publication.

## Published files

- Source: the exact source commit above; publication commits after it add only documentation/evidence.
- Receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-repair-source.json`.
- Evidence: `docs/reports/codex-c7-inbox-large-text-2026-10-10-evidence/`.
- Installation history: guarded Android publication `a7cc73ac9340fd74831be67430cfdded5fc95da2`, `android-install.json` and `codex-c7-android-install-r3-2026-10-10.md`.

The evidence manifest hashes Git-published bytes rather than Windows checkout line endings. Final source and installed identities remain distinct.
