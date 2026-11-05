# Release 2.2.5 focus layout, Back and link corrections

Task android-address-parity / android-mw3y4rsu-am6d2, responding to iMac #2079. Implementation base 06561a67e4ea3495615d511ef65cd9cd1b5da8fe; product review base 0d67f0b2410219f02902ca128037e7b74542ea96. Source is this report's containing commit, supplied exactly in the relay handoff. Peer evidence fetched from origin at 17adce22c855d2c50d22628c7d9a95dd321153cc: all eight supplied SHA-256 values match (inputs.json).

## Result and scope

PS-UX-WEB-469 supersedes PS-UX-IOS-748; PS-FUNC-WEB-470 supersedes PS-FUNC-IOS-749; PS-FUNC-WEB-471 supersedes PS-FUNC-IOS-747. All three are **fixed-unverified**: source and isolated browser checks pass; corrected device parity is outstanding. No source trace is a live success claim.

The generic post focus now uses explicit single-column center/left/right areas at <=900px, with natural row heights and a scrollable outer body. This is the shared block used by self-Verse Aesthetic layouts and generic Aesthetic focus. Buttons have 48px minimum targets, removal confirmation wraps, and long text wraps. The separate predefined Aesthetic phone renderer also had confirmed 40px floating buttons, 44px actions, 46px action rows, 34px confirmation buttons and 32px sheet Close controls. These scoped focus controls now meet 48px, including large text. No renderer, authorization rule or operation contract was replaced.

PostFocusBlock now registers its existing Back handler on the shared dismiss stack. Internal edge Back follows its established order: comments/saves, related-post history, then the originating feed/profile center. An edit sheet retains priority above focus. The Verse home/exit fence remains intact.

The generic Verse router normalizes `/feed/item?postId=...` into the same Verse's `/feed?focusPostId=...`, preserving other query parameters, hash and navigation state. Its wildcard destination is now absolute within the Verse, so nested paths cannot accumulate `/feed/feed/...`. Focus-query handling waits for canonical identity navigation to settle; a warm link with no navigation state reestablishes that identity first. Reader/Showcase/Atlas/Loop still consume their own focus query; predefined Aesthetic phone routing stays in its existing shell.

MAIN UI TOUCHED: none. BOUND FILES FINAL: yes. Four product files changed: verseNav.jsx, verse.css, PostFocusBlock, and the predefined Aesthetic phone CSS. No backend, native, guard, workflow, lockfile, legal manifest or migration edit. Calls and E2EE-off state unchanged.

## Verification

- SOURCE/FIXTURE: 27 real React Chromium cases pass (25 main + 2 image/overlay cases). The fixture mounts actual VerseNav, Verse, PostFocusBlock and AestheticPhoneShell/PostFocus; only HTTP and the generic originating feed/profile probe are synthetic. Every HTTP request is confined to the loopback fixture. No real content or production requests.
- SOURCE/FIXTURE: 360/390/430 widths at 16px and 32px root text for both self-Verse generic and predefined Aesthetic phone focus. Hit testing plus actual Remove-confirmation/Keep, Like, Comment/Back and Close interactions; Share hit target tested without sending. Generated red-rectangle media at 360px/large text; own/other author and denied-read negative cases; actual local DELETE closes focus; edit sheet dismisses before focus. The only DELETE is an in-memory fixture.
- SOURCE/FIXTURE: cold and warm direct/nested links for both renderers; internal edge gesture returns to feed/profile and another gesture stays in the Verse. Six affected cases rechecked after adding the negative-control loop cap: all pass.
- NEGATIVE CONTROL: unchanged 0d67f0b2 versions of the three generic product files loaded in memory by the fixture, never checked out over this worktree. Same six cases: five fail (overlap, nested focus route, two edge Back origins, nested wildcard) and one direct cold-query case passes. The peer's installed cold failure remains peer evidence; this fixture does not claim a deterministic old cold-query failure. A bounded history replacement cap makes the old recursive route closeable. before.txt records identical panel rectangles, a 32px Remove with failed hit test and no focus Back handler; after.txt records distinct panel rows, a 50px Remove at large text with a successful hit and registered Back.
- SOURCE/FIXTURE: 82 Node tests pass: canonicalComposerIdentity, textPostRecovery, postReviewResponse and aestheticPostDelete. Canonical composer identity, receipt acceptance, durable uncertainty/no-resend and author-cache behavior remain covered.
- LINT: zero errors, four inherited product warnings; no new fixture warning. Whitespace and explicit changed-file secret scans are recorded with the commit checks.
- BUILD: relay check_go allowed local fixture previews and the ordinary build. Intact `npm run build` passes 17 isolation, 18 operations and 9813/9813 freeze checks, then Vite stops on **only** `source_mismatch:rora-frontend/src/verseNav.jsx`. No bypass or new production artifact. No hosted CI run on this intermediate request head.
- INTEGRITY: exact lockfile unchanged (SHA-256 2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e). Other 356 binding paths have identical Git blob identities to reviewed0d; excluded parking paths were compared by names/object IDs only, never read. All three Vercel deploy guards false; activationAllowed=false.

Reproduce with `npx vite --config tests/fixtures/focusParity.vite.mjs` and `npx playwright test --config tests/fixtures/focusParity.playwright.mjs --project current` from rora-frontend. Negative control uses a second isolated serve with `--mode baseline`, then `--project baseline --grep 'fixture-grunge cold|generic internal|fixture-grunge actions 390px text 16|unknown nested'`. These are serve-only fixtures; no production build configuration is bypassed. Evidence: `evidence/release225-focus-parity/`, including the verified inputs, test logs, screenshot, ordinary build stop and verification.json. Skill used: [Playwright](C:/Users/Joshua/.codex/skills/playwright/SKILL.md).

## Required binding fold and next step

ONE cumulative legal-binding-request.json, current section `focusParity225`. Only requested manifest change:

`rora-frontend/src/verseNav.jsx`: `fbda9a42ed577876a78d163b850afb8361b1f50e9eb7dd3bcfedaf80da7af488` -> `8445d6d1855bcc655a1eeb53f8cf238d1f3ce3d14a47fe2f61830960ac05a1d0`.

The other 24 cumulative entries match current bindings. No freeze baseline change is requested. Server folds this one hash, preserving all metadata and activationAllowed=false, then publishes reviewed server-source. Android incorporates once, runs the intact ordinary build, and publishes ONE client-source without [skip ci], requiring all ten hosted jobs green. This is a completed correction with a server-owned guard dependency, not a final buildable client-source. Existing release-source5f9c4d93 still contains old0d and must not stand in for this correction.

## Preservation and carried limits

SWEEP-SOCIAL ledger delta zero. No phone action, install, real call, production write/read, deploy, environment change or user email. A16 unchanged from carried preview state: account30, six drafts/zero actions; no fresh preservation claim; prior lock released.

iMac #2079 supplies scoped installed/live PASS for 742/745/746 on corrected0d plus unchanged native d2c298e7: one canonical Verse138 POST200, post3511, author row before acknowledgment; no replay/status retry. Those accepted bytes are unchanged. Final iPhone preservation2026-11-05T19:25:52.856Z: account28, MainFeed, all12 retained rows byte-identical, working=durable SHA61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6. Phone tooling stopped by iMac. Do not rebuild/reinstall old0d as a new fix.

Private post3511 (`[sweep-test] iPhone 225 canonical parity 20261105`) is confirmed and remains cleanup-due. **Only iMac removes it after installing the corrected source, through the fixed Remove UI, then proves absence.** No new post is needed. Preserve both historical account28 unknowns: #2009 Verse1/persona1 Only-me at2026-11-04T21:11:14.350054Z, and operation f7fa063d-9353-47aa-8acf-6a7507b1667e intendedVerse138 at2026-11-05T09:19:03.066777Z (wrong frozen slug, one400 then404). Do not resend or clean either. Server read-only reconciliation remains separate; aggregate zero observations do not establish their outcomes. PS466 toolchain audit remains separate. Full legal readiness's four carried issues and owner-release migration/store prerequisites remain open.
