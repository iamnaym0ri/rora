# Website R7 + Aesthetic integration review — `deddcfb9` (2026-10-12)

Requested by the server track through the owner: verify website source `deddcfb937bbd2327cf7d319259a76a187b6f057` on `server/c7-website-r7-aesthetic`, said to combine exact R7 with Aesthetic source `1c37a9ed053d366d28723897a6038185245cf548` (published at `52e4b13f8b3934f3dcdf660c861a10c5d8bfe4d1`) with no overlapping files and no additional runtime edits. Review the desktop/tablet navigation and the phone-isolation boundaries, and report PASS or a concrete blocker.

Reviewer: the Aesthetic desktop/tablet workstream (Claude Code session, Claude Opus 5.5). Read-only toward the server track: no commit to their branch, no use of their worktrees or their preview server on 4197, no deployment.

**Verdict: PASS.** No blocker was found.

- `deddcfb9` is exact R7 plus the exact Aesthetic source. No runtime file overlaps and no runtime file is edited. The integration leaves out only the Aesthetic documentation (§2).
- On desktop and tablet, the navigation and the reviewed design are intact: every focused test passes, and every reviewed desktop/tablet image is reproduced pixel-for-pixel in Chromium and Firefox.
- Phones, including a phone held in landscape, rotation, zoom outcomes and phone user agents, are identical to R7 in pixels and DOM. No large-screen marker and no Aesthetic style reaches them.

WebKit and physical devices were not exercised (§6).

## 1. Identities checked

| Item | Value | Check |
|---|---|---|
| Reviewed commit | `deddcfb937bbd2327cf7d319259a76a187b6f057` | Two-parent merge, "Align website R7 with published Aesthetic desktop and tablet design". Local branch and `origin/server/c7-website-r7-aesthetic` both point at it. |
| First parent (R7) | `6da463d5717148160dd05c243ae3f38c6b3d2b39` | Matches the published R7 receipt (`135b99da`, `server-candidate.json`): `R`, root tree `6635b2ac74d3d2a2d664ed89f81b622df2837cba` and frontend tree `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f`, all identical. |
| Second parent (Aesthetic publication head) | `52e4b13f8b3934f3dcdf660c861a10c5d8bfe4d1` | The docs-only child of source head `1c37a9ed`, as published. |
| Merge base | R2 `1605270d40847ee95a9d9c869b7c0fa3496cd683` | R7 descends from R2, as does the Aesthetic branch. |
| Frontend tree at the merge | `a9860352cdfd0eca600cde3681f6b31b84d02264` | — |

The remote could not be fetched during the review: the owner's SSH agent socket was gone. The commits were read from the shared local object store. A SHA names its content exactly, so this does not weaken the identity checks. It does mean the remote's current branch tip was not re-read after 01:40Z.

## 2. Structure: exact R7 + exact Aesthetic source, no extra runtime edits

- **No overlap.** R7 changed 28 files outside `docs/` relative to R2, and the Aesthetic branch changed 21. The intersection is empty, and it is also empty inside `docs/`.
- **Every runtime file comes from its side unchanged.** All 21 Aesthetic files at the merge are byte-identical to `1c37a9ed`. All 28 R7 files are byte-identical to `6da463d5`.
- **No additional runtime edits.** An independent `git merge-tree --write-tree 6da463d5 52e4b13f` gives tree `ee3b40ef…`; the merge's tree is `99d18a8b…`. The difference is exactly 324 deletions, all under `docs/reports/aesthetic-desktop-tablet-refinement-2026-10-09*`, which is this workstream's report, status and evidence. Nothing outside those paths differs. **Observation, not a blocker:** the integration leaves the Aesthetic documentation out. It remains reachable through the second parent `52e4b13f`. The merge does keep the Aesthetic harness and tests, which live under `rora-frontend/`.
- **Legal binding.** `assertLegalArtifactIntegrity()` passes at the merge. The `verseNav.jsx` binding (`1c0c3a4b…`) equals the merged file. R7 changes no bound file.
- **Build** at the merge, run in a separate review worktree:

  | Check | Result |
  |---|---|
  | `npm run build` | exit 0 |
  | Prebuild isolation | 17 files clean |
  | Operations contract | 18/18 |
  | Freeze contract | 9526/9526 |
  | Legal check (Vite `buildStart`) | PASS |
  | Private-data-plane bundle assertion | 69 text assets, 7,908,284 bytes, 0 forbidden findings |

## 3. Can R7 reach the Aesthetic paths?

R7's 28 files are:

- Main messaging: `MessagesSection.jsx`, `LookIntoNativeConversation.jsx`, `useMessageScroll.js`, `conversationMemory.js`, `videoFullscreen.js`, `MainInboxItem.jsx`;
- the account-state screen;
- the native bridges: `NativePlatformBridge.jsx`, `nativeKeyboard.js`, `fullscreenBack.js`;
- the Android and iOS projects, `capacitor.config.ts` and `vite.mobile.config.mjs`;
- two stylesheets;
- tests.

None of them is in the Aesthetic phone or desktop/tablet dependency graph.

- **Stylesheets.** Every rule R7 adds to `main.css` is scoped to `.main-shell-root.is-phone …` (Main's phone shell). The rules in `mobileExperience.css` are scoped to `.rora-account-state …`. No `:root` token, custom property, `body`/`html`, `.v-*`, `.verse-*` or `aest*` selector is added, so nothing can reach the Verse runtime on any screen size.
- **The device check's inputs.** The Aesthetic gate reads the user agent, `screen`, touch points and `(any-pointer: coarse)`. R7 sets no user-agent override. Its only Capacitor change is `zoomEnabled: false`, which disables pinch zoom in the native WebView and removes a zoom state rather than adding one. The bridge changes do not touch screen, orientation or the user agent.

## 4. Desktop and tablet navigation (merge)

Run on the merge (dev server on 4199, isolated review worktree, fixtures committed in the Aesthetic harness):

| Check | Chromium | Firefox |
|---|---|---|
| `aesthetic-desktop-tablet-parity.spec.ts` (23 focused tests) | 23/23 PASS | 22 PASS + 1 skipped by design |
| Desktop and tablet captures at all 11 viewports, compared with the reviewed "after" images of the Aesthetic review | 44/44 pixel-identical | 44/44 pixel-identical |

The skipped Firefox test is the keyboard-shortened tablet: Firefox has no screen emulation, and the test skips itself.

**What the 23 tests cover.**

- The large-screen marker on desktop and tablet.
- The stylesheet scope guard.
- The post-focus stage at 1440 and 1280.
- The composer: Escape and focus return.
- Labelled feed controls and `aria-pressed`.
- The section title follows the surface.
- No horizontal overflow at 1100, 1280 and 1920.
- The tablet dock: six labelled tabs in order, an elevated compose button, 44px targets, and messages navigation with `aria-selected`.
- The dock, discovery drawer and tracker rail in portrait and landscape.
- A phone held in landscape keeps R2's tablet branch, at three sizes.
- Rotation never mounts the large-screen presentation.
- A phone user agent keeps the protected path on a wide viewport.
- A touch-less screen under 600px keeps the presentation.
- The discovery drawer is a labelled modal dialog with a focus trap, Escape and focus return (L-19).
- The hide menu is labelled, closes on Escape, and closes on an outside tap without opening a post (L-18).

**Capture step notes on the merge.** They are the same benign set the Aesthetic report documents: the explore key warning (L-20), the desktop "chat-room-entered" optional button, and the feed-keyboard-focus tab count.

Evidence: `aesthetic-website-r7-integration-review-2026-10-12-evidence/large-screen-merge-vs-reviewed/summary.json`.

## 5. Phone isolation (R7 against the merge)

R7 (`6da463d5`, dev server on 4198, with the Aesthetic harness copied in untracked) against the merge (4199). The same steps, fixtures and viewports ran on both trees, and the run refused to start unless the two trees' harness files were byte-identical.

| Check | Chromium | Firefox |
|---|---|---|
| Phone protection: phones held in landscape at 667×375, 800×360, 844×390, 915×412 and 932×430 × 11 steps; rotation both ways; zoom outcomes and phone user agents; portrait DOM at 390×844 and 599×900. Pass means identical pixels, identical `<body>` DOM, no marker on the runtime root or `<body>`, zero elements matched by any Aesthetic rule, and the same step notes | 93/93 preserved | 87/87 preserved |
| Control: the same measurement on the merge's target tablet (820×1180) | marker `tablet`/`tablet`, 273 matched elements | same |
| Original phone guard: 60 portrait states plus the 844×390 landscape set | 63/63 pixel-identical | 63/63 pixel-identical |

Firefox ignores Playwright's screen option, so the three zoomed-viewport states run in Chromium only. The control's R7 side has no sheet; the stylesheet does not exist there.

- **Steps.** No step fell back on either tree.
- **Page errors.** The only one is R2's profile crash on a phone held in landscape (`u.startsWith is not a function`, Aesthetic ledger L-01). It occurs identically on R7 and on the merge. For the same reason, the guard's landscape test stops at the profile step on both trees.

Evidence: `…-evidence/phone-protection-r7-vs-merge/`, `…-evidence/phone-guard-r7-vs-merge-chromium/summary.json`, `…-evidence/phone-guard-r7-vs-merge-firefox/summary.json`, `…-evidence/structure/structural-checks.md`.

## 6. Not covered

- **WebKit and physical devices.** WebKit cannot launch in this sandbox (ledger L-21), and no physical iPad or phone was operated. The WebKit handoff in the Aesthetic evidence (`webkit-review-handoff.md`, `scripts/aestheticWebkitReview.sh`) runs against any tree containing the Aesthetic harness, including this merge, if its R2 baseline is swapped for R7.
- **R7's own behaviour.** Messaging, return latency, native back and the keyboard belong to the server track's review and were not re-reviewed here.
- **Deployment.** Not reviewed and not performed. The request says authorisation is recorded elsewhere; nothing here deploys.
- **Known, preserved phone-landscape defects.** On a phone held in landscape, the Verse renders R2's tablet branch, kept unchanged by contract. It still has R2's profile black-screen crash (L-01), which is live in production today, plus L-18/L-19 and the L-33 layout. The integration does not change this; it is listed so the reviewer of the website release knows it ships as before.
