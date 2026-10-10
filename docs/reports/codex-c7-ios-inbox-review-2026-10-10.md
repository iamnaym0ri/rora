# Update019 — exact inbox filter successor review

**PASS for scoped source review of ANDROID-INBOX-LARGE-TEXT** on `d3d201fc9491428a049279b655594d383cddbf30`, frontend `91d51f5769f70fef16f43e9c0f19e964a414c1b5`. Corrected-build physical acceptance remains pending. **INBOX-ROW-FOOTER-LARGE-TEXT-STRESS remains separate and open for Android/coordinator triage; this PASS does not waive it.**

## Identity, scope and preserved state

Parent accepted client `eeaf3a881d2396bfa2bdd883013bbe9853a83f58`, frontend `062c36c7120abf38165230e7d37dda5f8b33979a`; review `ceddff3639150dfc564ed0670f3e33d3bbaada7d` carries forward. Android report was pinned at documentation head `b3a67d1afb9c9290f33629ccfc7f175822c1a40d`. The receipt checked again at the completion boundary still pins d3d201fc; no follow-up source was identified.

Authorized GitHub comparison confirms exactly one runtime file, `src/main/main.css`, plus `tests/visual/inbox-large-text.spec.ts`. The isolated worktree `/Users/josh/Projects/rora-ios-c7-inbox-review` reconstructs the verified eeaf frontend and applies that exact delta. Git's resulting frontend subtree matches the coordinator and remote tree exactly. HEAD remains R2: this is a complete frontend reconstruction, not a complete successor repository checkout suitable for an exact-R build. Runtime tracked working files match the index. Test overlays are untracked and no competing runtime repair was made.

useMessageScroll.js, nativeKeyboard.js, MainInboxOverlay.jsx and inboxSectionSwipe.js are byte-identical to eeaf; recorded hashes support carrying the accepted scrolling/keyboard/recovery evidence. The changed CSS selectors are restricted to existing phone-sheet rules under max-width599.98px. No global overflow or gesture ownership change is introduced.

The iPhone remains installed R2 `1605270d40847ee95a9d9c869b7c0fa3496cd683`, account28, preserved signing/data/drafts. R3 `1c07b7f12717f69f819e28ba425090dc850ded8e` installation never started and remains held. Independent R2 preflight/offline/export/accessibility cases are incomplete pending owner availability. Android's reported installed pr-13/R3 is a different platform receipt, not this iPhone's identity.

## CSS review

The phone sheet gains min-width0, overriding the generic340px minimum at narrow widths. The header can wrap, with its action group aligned to the right. Tabs wrap and use auto height/min-height32px; vertical padding2px preserves the ordinary26px buttons plus borders within one32px row. Both existing overflow:hidden boundaries remain, but filter content now grows vertically rather than remaining horizontally hidden.

The existing content ResizeObserver measures the taller surface; no new listener, controller or cleanup path was added. The tests verify title/action/toolbar/list ordering and access to a populated list. Selector checks confirm min-width0 only for a phone + mobile-sheet at599px, and the original340px minimum at600px or without either class. This is computed-style boundary evidence, not complete tablet/desktop product acceptance.

## Enlargement fidelity and honest test disposition

The supplied `webkitTextSizeAdjust` mechanism does **not work in this desktop Playwright WebKit build**. A direct probe shows both prefixed and unprefixed CSS.supports return false, inline style remains unchanged, glyph height stays12px and no text-scale marker appears. Thus the supplied enlarged tests fail their setup assertion before product acceptance. This is not evidence that actual iPhone WKWebView ignores its native text-size setting; no device was tested.

Unmodified supplied suite: **3 ordinary-size PASS, 8 enlargement-setup FAIL, 1 CDP-touch SKIP**. These eight failures are retained and not relabeled product passes.

A separate local overlay uses root-rem enlargement and retains the actual glyph-growth assertion, clipping-ancestor checks, text fit, center hit test, all-six-filter activation, mocked GET selection, roving tab/panel association and default restoration. It removes only the unsupported marker expectation and restores the original root font after the model. It neither fakes the marker nor rewrites application runtime. This is a different browser model: rem-relative dimensions can also enlarge, so it is supporting layout evidence, not native fontScale/Dynamic Type fidelity.

The rem run initially had9 passes,2 failures,1 CDP skip. One failure was an immediate hit test during the normal opening animation; another was focus-visible after locator.focus rather than keyboard entry. Independent normal-motion reopen hit testing similarly raced the entrance animation; reduced motion passed. The failures remain archived.

Targeted corrections to the **test overlays only**:
- Pure hit-test polling, bounded2s, before any tap/focus/scroll, resolved the opening/reopening race without moving content.
- Real Tab-key entry replaced locator.focus for the keyboard case. ArrowRight/Left, Home/End, active element, focus-visible outline, selected panel and restoration to one32px row all passed. The measured outline is4px auto rgb(26,169,255).

Final coverage, not an assertion of one all-green unmodified suite:

| Coverage | Disposition |
| --- | --- |
| Original Update018 normal/rem1.5 reproducer | 2 PASS |
| Supplied normal320/384/412 cases | 3 PASS unchanged |
| Rem matrix320/384/412 ×1/1.5/2 | 9 cases covered PASS;384/1 uses bounded observational rerun |
| Enlarged keyboard/default restoration | PASS with real Tab entry |
| Populated320/2 header/filter/list access | PASS in rem overlay; not row-footer certification |
| Independent coordinate taps/list keyboard access/close/reopen | PASS both motions; normal reopen uses observational rerun |
| Independent phone-selector boundary | PASS |
| Supplied trusted raw-touch case | SKIP in WebKit: Chromium CDP only |
| Runtime scope, exact frontend tree, diff whitespace | PASS |

Counts overlap; do not sum them into unique product cases. Independent coordinate taps use touchscreen.tap at measured centers after visibility/hit testing, not locator-assisted scrolling. List keyboard access uses a test-only tabindex and focus with preventScroll on the list, then End; it does not substitute for physical touch dragging or native screen-reader navigation. All six filters are tested, including selected labels and panel correspondence. The supplied populated fixture includes unread123/99+.

The helper's range-height growth check guards against accidentally testing unchanged text; the direct unsupported-property probe explains why the original WebKit setup fails. The published source tests were never silently modified. The test overlays, logs, hashes and local traces make the distinctions reproducible. No irrelevant baseline suite was repeated and no CSS/TypeScript ESLint pass is claimed.

## Separate footer finding and physical remainder

Android reports synthetic320px/200% row metadata/action overlap on both eeaf and d3d201fc. Android owns bounded usability triage. The populated-list pass establishes title/access path and header/filter layout only, not every footer control. No iPhone physical defect or corrected footer acceptance is claimed. Any follow-up source must be reviewed as a new delta before its final exact-source verdict; this verdict applies only to d3d201fc.

Affected physical checks on the agreed corrected build: Android actual fontScale1.0/1.5; iPhone actual larger text and VoiceOver focus/speech/activation; all six labels and ordinary activation before assisted scrolling; header actions, list access/vertical scrolling, section swipes and close/handle dismissal; restore settings. Phone-width Safari/browser enlargement remains relevant. Retain the existing separately coordinated scrolling/native-editor/recovery acceptance queue.

The accepted scrolling/latest-reentry/Android keyboard source passes and unrelated C2 proofs carry by unchanged source. They do not certify new physical behavior. Photo312/A1/closed iPhone A7 evidence is not repeated.

## Handoff

Scoped filter source review is ready for coordinator/server integration decisions, with footer triage explicitly unresolved. A new combined candidate must pin this exact client or a separately reviewed follow-up and its matching iMac review. Existing exact-R build/install/preflight authorization applies only after candidate control allows it, full combined source/runtime verification and safe owner/device/pending-operation conditions. Do not install held R3 or build the frontend-only review reconstruction.

No phone action, live test send/upload, account change, notification measurement, collector, installation or production action occurred. All web fixtures use mocked authenticated APIs; supplied/rem interaction fixtures abort unmatched external requests and WebSockets.

Evidence: `docs/reports/codex-c7-ios-inbox-review-2026-10-10-evidence/`; raw traces/screenshots remain in the owner019 evidence directory with hashes. Publication SHA is recorded after the guarded commit in owner publication.json. Previous ceddff review is archived intact; the current receipt records this source review and separate unresolved footer finding.
