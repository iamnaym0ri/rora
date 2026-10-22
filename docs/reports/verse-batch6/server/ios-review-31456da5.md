# Server review of ios-source `31456da5` (native `1a00eb44`) and findings `7ada7205`

Task `server-review-ios`, execution `server-mvhfmbyy-1yua4`, 2026-10-21. Inputs: ios-source `31456da52dbba75959a05b64ab4a3816ec3e7731` (#588), whose native code is `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8`; findings-only `7ada720554bd217165782d52288ec754eae5fd40` (#581). Reviewed delta: from the B6 base `dec33f21`.

**Verdict: review-pass, with one binding release condition (NR-1)** that the assembler enforces. No change to the native code is required.

## 1. Scope and integrity [C]

| Check | Result |
|---|---|
| Lineage | `dec33f21` is an ancestor; `31456da5` adds only docs over `1a00eb44` |
| Non-doc diff from base | exactly three files, all under `rora-frontend/ios`: `App/App/RoraMainScrollPolicy.swift`, `App/App/SceneDelegate.swift`, `App/Tests/MainScrollPolicyFixtures/main.swift` |
| Other trees equal to base | `rora-frontend/src` `1c7c4a59`, `public`, `package.json`, `package-lock.json`, `rora-frontend/android`, `backend-logic` `f294d256`, `shared` `289c7cfd`, `rora-admin-portal`, `infra`. Web bytes are equal by tree identity; the iMac's 152/152 bundled-asset check agrees |
| Dependency / bridge | none: no project, Podfile, package or Capacitor config change; no new plugin, message handler or JS-visible API |
| Legal | none of the three files is bound; inherited four readiness issues only |

## 2. Native change [C]

- `holdsOuterOrigin(url:localURL:isPhone:)` keeps the local scheme, host and port guard and the `/main` and `/profile` rules **unchanged** (the Profile rule's exact shapes still hold). The new rule is `isPhone && parts.count >= 3 && parts[1] == "verse"`, so it needs a segment after `/verse`.
- **The match can't catch a Main path.** The client's only `/verse/` route is `/verse/:verseName/*` → `VerseNav` (`main.jsx:129`). The Verse preview lives under `/main/:verseName/preview` (already held), and `/verse-settings`, `/verses/...`, `/showcase/...`, bare `/verse` and `/verse/`, non-local schemes and other hosts or ports are all excluded (fixtures). React Router matches case-insensitively, while this native match is case-sensitive, so an oddly cased URL simply isn't held: fail-safe, the same behaviour as before.
- `SceneDelegate` passes `UIDevice.current.userInterfaceIdiom == .phone`. The hold mechanics are unchanged: the synchronous `contentOffset` KVO to the adjusted rest origin, the saved and restored `isScrollEnabled` when leaving all held routes, and the bottom inset kept so `visualViewport` reports the keyboard. Delegates, text scaling and nested DOM scroll views are untouched. **iPad policy unchanged** (fixtures assert `isPhone: false` never holds a Verse route).
- **Web contract agreement:** when the phone Verse runtime mounts, `index.css:79-91` already freezes `html`, `body` and `#root` (`overflow: hidden`). The loading and error states render inside that runtime root (`verseNav.jsx:5904-5910`). iPhone is portrait-only (`Info.plist` `UISupportedInterfaceOrientations~iphone`), and portrait widths stay under the web phone breakpoint `599.98px` (`useMobileViewport.js:3`). So the native hold changes exactly one thing on Verse routes: WebKit's keyboard-avoidance pan of the outer view.
- The 66 Swift fixture checks are the iMac's evidence (I). This host has no Swift toolchain, so I verified the route logic by reading it and the fixture list.

## 3. NR-1: binding release condition (widens I6-NATIVE-02)

Removing the outer pan is right (V2/D2: the Verse must not pan like a web page). But the pan was the only thing keeping a focused field above the keyboard on any `/verse/` surface that doesn't fit itself into the visible region. The iMac measured this for the Reader discussion (I6-NATIVE-02) and recorded it as release-blocking "with the old frame". **The hold, however, admits every `/verse/` route on iPhone.** Static evidence at `31456da5`:

| Surface class | Keyboard-signal consumption (`--mobile-keyboard-inset`, `--mobile-visible-*`, `useKeyboardInset`, `visualViewport`) | Risk without the outer pan |
|---|---|---|
| Reader roots, work, discussion, dialogs | none in `blocks/features/reader/*.css`; measured field under the keyboard | **I6-NATIVE-02** (iMac) |
| **Channel Hub Switchboard** (canonical runtime; Stage Rail, Community Map) | none in `channel-hub/**`; the one keyboard rule (`verse-channel-hub.css:6268-6313`) targets `.layout-chat-hub`, but the Switchboard mounts in an early-return branch of `Verse.jsx:633-669`, outside that layout | the message composer, Channel Hub's primary task, can sit under the keyboard |
| **Showcase** composer, discussion, edit dialogs | none in `blocks/features/showcase/**`, `verse-showcase.css` | fields can sit under the keyboard |
| Command Panel forms and search | partial handling in `commandPanelBlock.jsx`; the iMac measured the panel still 800px tall under the keyboard | lower fields hidden |
| Design Studio inspector | `designStudio/Inspector.jsx` only | unverified |
| Shared discussion composer | `useComposerReveal.js` reveals inside its scroller using `--mobile-visible-*` | works only if its scroller is sized to the visible region (I6-NATIVE-02's lesson) |
| Aesthetic (predefined) | consumes the signals (`verses/aestheticPhone/*`, 3 files); smoke outer 0 | lower risk; verify a focused input |
| Legacy recipe Verses still live (Hearth, Open Hours, Discovery Loop, Collection Atlas, legacy chat layouts) | `.layout-chat-hub` rule for `four_region_chat` only | unverified |

**Condition:** native `1a00eb44` enters a combined R (or any dev install handed to the owner) only together with a client candidate that keeps the focused field and its primary action visible on iPhone for **every** row above. That means physical iPhone evidence per surface class at the R's exact bytes, or a surface explicitly shown unreachable. If the Channel Hub or Showcase frames (units D, E) aren't ready, the native commit waits; it isn't shipped against old recipe frames. The native match can't be narrowed per recipe, because the URL doesn't carry the recipe, and a new bridge is out of policy. The assembler (server) records this as gate **C6-NATIVE-01** in `contracts.md` and checks it at `server-assemble`.

**For android:** treat NR-1's table as part of the frame contract for units B to E. Every Verse input surface consumes `--mobile-visible-top/height` (or `--mobile-keyboard-inset`) once and reveals inside its own scrollport (native-frame-contract §obligations 2-3).

**For the iMac:** add focused-input checks for Channel Hub, Showcase, the Command Panel and Aesthetic to the slice reviews that carry this native commit.

## 4. Findings `7ada7205` vs C6 [C]

Docs and evidence only (no non-doc change). Consistent with the contracts:
- C6-ID.2: official title, archive name and work author are kept separate; no slug used as a label.
- C6-CMD: the member panel as a desktop overlay with clipped tabs (P1); the launcher drawn over content but inert (P5 corrected); engineering copy (V15).
- C6-OP.1 and C6-OP.3 cited as server/isolation dependencies, correctly.
- The Reader presence heartbeat and visit telemetry are described accurately as normal reads with an incidental write (C6-MAIN activity row).

The 30 → 28 draft change is evidenced as seven-day expiry of two empty rows, with every retained row and failed action hash-identical: preservation is honoured and reported faithfully. No conflict with the C6 contracts; no server change needed from these findings. (I6-PHONE-08, Main scroll lost on exit, is a client seam; android's frame `f08d42f7` adds the Hub scroll origin, reviewed in C6-FRAME-01.)

## 5. Not in this review

The owner's Q4-Q6 (public Showcase wall, the Main-seam mute, CH-L1 grants) are untouched. No phone was used by the server. No build, install or deploy.

MAIN UI TOUCHED: none (Main hold behaviour unchanged; reviewed).
