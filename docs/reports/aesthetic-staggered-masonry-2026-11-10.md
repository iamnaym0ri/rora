# Aesthetic staggered masonry — 10 Nov 2026

**Superseded:** the owner reported a broken feed after this change. Its custom
positioning was removed in the [subsequent masonry repair](aesthetic-masonry-repair-2026-11-10.md). This is a historical
record, not the current implementation or acceptance status.

## Result

The desktop Aesthetic feed now starts its three columns at 0px, 56px and 28px. Narrower desktop feeds keep at most three columns and use a 40px offset when only two fit. The iPad/tablet feed uses two columns, starting at 0px and 40px. Later cards fill the shortest column, retaining a consistent gap of approximately 12px plus pixel rounding.

Cards now fit their actual content instead of inheriting viewport-height rules through their legacy `layout-*` classes. This makes the masonry visible throughout the feed, not only at its top. The full-width page layout is preserved.

## Implementation

- `src/largeScreen/aesthetic/MasonryFeed.jsx` and `masonry-feed.css`: scoped presentation wrapper shared by the desktop and authorized tablet feed. It measures natural card heights, batches position updates in animation frames, and updates when images/card sizes, list contents or viewport width change. The list keeps its measured height for scrolling. Cleanup removes observers and all layout attributes/properties.
- `src/desktop/aesthetic/AestheticBlock.jsx`: applies that wrapper only to the existing desktop Aesthetic feed presentation.
- `src/tablet/aesthetic/TabletAestheticFeed.jsx`: wraps the existing tablet component, only while the tablet feed section is active. The post viewer retains its existing presentation.
- `src/Verse.jsx`: adds the isolated tablet entry behind the existing compile-time exclusions. Both large-screen entries reject phone user agents, touch screens with a short side below 600px, and phone-width viewports. The tablet entry also requires the existing tablet media classification and predefined Aesthetic identity.
- `PHONE-FREEZE.md`: records the owner's narrow authorization for tablet Aesthetic masonry. No freeze reference or check implementation was changed.

The existing FeedBlock still owns cards, source order, data loading, paging and interactions. No React-owned card nodes are moved or replaced by the layout helper. Desktop and tablet styles require the new scoped wrapper; leaving that presentation removes the scope.

## Verification

Final focused browser run: **10 passed** (`final-browser-tests.log`). Browser tests used local API fixtures and blocked external requests.

- Full-width/no-horizontal-overflow checks at desktop 1280×900, 1440×900, 1920×1080, 2560×1080, 3440×1440 and 3840×2160; touch tablet 820×1180, 1180×820 and 1366×1024.
- Twenty-four-card masonry checks on desktop and tablet portrait/landscape: opening offsets, natural card heights, no overlapping cards and consistent gaps.
- Desktop resize and tablet rotation maintain the column limits. Keyboard activation opens the current post viewer; returning restores tablet masonry. Shrinking into phone width removes the wrapper.
- iPhone 390×844 and 844×390, Android 412×915 and 915×412: exact PNG matches against the existing phone references. No desktop, tablet or large-screen presentation modules requested at those phone sizes.
- A phone requesting a wide desktop site cannot load any of the Aesthetic desktop/tablet/shared masonry modules.
- Focused ESLint: **PASS, zero warnings/errors**. `git diff --check`: **PASS**.
- `phone:freeze-check`: **PASS**. App: 152 byte-identical files (`cacdad7a943aa6d5`), native shells and locked dependencies unchanged. Web-phone reference with the optional large-screen entries compiled out: 192 byte-identical files (`ee650808577419f7`).
- `phone:freeze-gate`: **PASS**. Five desktop output files loaded on desktop and none on the checked phone/tablet sizes. The Aesthetic runtime tests separately prove that the new tablet/shared masonry modules are excluded from phones.

The earlier broad run also passed desktop navigation, composer, tracker, profile, messages and settings checks. Two test-harness corrections were necessary: the width audit now waits for the lazy tablet presentation to finish loading, and the wide-phone assertion targets Aesthetic presentation modules (the preexisting generic desktop bootstrap is unchanged). The initial tablet post-opening assertion was corrected to use the tablet viewer's own controls. These corrected checks all pass in the final/focused runs.

This verification uses Chromium device emulation, not physical iPad testing. Phone references were copied unchanged from the earlier Aesthetic port evidence. No backend, native shell, phone component, dependency, production environment, deployment, commit or push was changed by this task. Earlier workspace changes were preserved.

## Evidence

[/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-stagger](/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-stagger)

- `stagger-desktop.png`, `stagger-ipad-portrait.png`, `stagger-ipad-landscape.png`: final 24-card captures.
- `stagger-*.json`: measured card positions, heights and media heights.
- `width-measurements.json`, `width-*.png`: final viewport matrix.
- `phone-pixel-comparison.json`, `*-before.png`, `*-after.png`: unchanged phone evidence.
- `final-browser-tests.log`, `browser-tests.log`, `browser-recheck.log`, `masonry-tests.log`: browser results and earlier harness corrections.
- `freeze-check.log`, `freeze-gate.log`, `lint.log`: final validation.
- `entry-seams.patch`, `before/`: preserve the previous local entry seams and show this task's integration changes.
