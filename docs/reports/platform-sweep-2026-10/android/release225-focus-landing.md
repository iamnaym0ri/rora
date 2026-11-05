# Release 2.2.5 focus-link viewport landing

PLATFORM-SWEEP r3 / android-address-parity / android-mw42y8bk-zx2sc. Causation da96caff-cc3a-43ec-bbad-bf5994f6f027, iMac #2095. Base 0c2e364c5c3016b98c2afb3ea58b4149a3231b7f; reviewed source 93affa392b63977cb40ae9b9610b5225f849607d. Prior handoff #2091 is complete.

## Finding and correction

PS-UX-WEB-472 supersedes PS-UX-IOS-750, P2. The iMac proved exact post selection on warm, cold and nested native links, but the generic self-Verse focus started at y955.5 in a 414x896 viewport. Its caption began at y1126.6875. Those are peer installed/native observations, not this turn's device work.

A shared useFocusLinkLanding hook now aligns the rendered focused view after link entry. VerseNav adds only its import and hook call; routing, canonical identity, focus state, URL parsing, authorization and existing Back/Remove implementations are unchanged. The hook recognizes the existing generic post focus, Aesthetic phone focus, Reader View, Showcase Work View, Collection Atlas ledger and Discovery Loop detail. Other recipes using generic focus share the same path.

The hook retains a pending presentation request while existing entry code consumes the query or normalizes /feed/item to /feed. It observes actual component mounting, then brings the focused view to the top of its scroll ancestors. It respects the system safe-area inset, the runtime safe-top value, visual viewport offset, and existing scroll padding. Landing is instant even under inherited smooth scrolling, so reduced-motion users receive no animated jump. Temporary scroll styles are restored. It neither moves keyboard focus nor dismisses an overlay. A pre-existing overlay or focused editor defers the landing; closing it resumes. User scrolling or leaving the destination cancels the pending adjustment. The completed landing does not keep pulling the user back.

## Verification and limits

- INPUT: exact peer ad8836849fc0ec43dcf746274793124bbb8e5577 fetched from origin; five supplied artifact SHA256 values verified against Git blobs (inputs.json).
- NEGATIVE CONTROL: actual VerseNav from exact93, with the same realistic preceding-panel fixture, fails all three cold/warm/nested initial-visibility checks at 414px: focus top1067, expected under150. See browser-before2.txt. This fixture position differs from the peer's measured955.5 and is not presented as native geometry.
- SOURCE/FIXTURE: 54/54 matrix cases pass in browser-final.txt, and5/5 final lifecycle controls pass in browser-controls-accepted.txt. These are separate runs on unchanged final product bytes; verification.json records the split. The matrix log later includes development-control failures, so it is not claimed as an all-green run. Generic and Aesthetic cases mount the actual VerseNav; the four full-surface recipe cases mount their actual focused components and shared hook with synthetic props and nested scroll containers. They prove presentation, not recipe authorization or a new native-routing pass. Widths360/390/414, cold/warm/nested, safe-top42, reduced motion at390, and inherited smooth scrolling. Assertions inspect the initial component box without clicks or test-driven scroll-to-target. A 414px generic screenshot was visually inspected: title, author, caption and Remove visible.
- REGRESSION: six actual VerseNav cases pass for feed/profile edge Back, unknown-route fallback, authorized local Remove, denied-content behavior and edit-overlay precedence (browser-regression.txt). Fifty real native-link boundary tests pass unchanged (boundaries.txt).
- LINT: zero errors, three inherited VerseNav hook warnings; the added helper and JSX fixtures have no warnings. The TypeScript browser spec is executed by Playwright, outside the ESLint config.
- BUILD: check_go allowed; intact ordinary npm run build passes isolation17, operations18 and freeze9813/9813, then the real Vite legal guard rejects exactly verseNav.jsx. No bypass, product bundle or hosted CI claim. The failure is the expected single binding dependency (ordinary-build-final.txt).
- BINDINGS: index Git-blob comparison matches356/357 current bindings and all25 cumulative required hashes. Only verseNav.jsx must change from8445d6d1855bcc655a1eeb53f8cf238d1f3ce3d14a47fe2f61830960ac05a1d0 to0f3acf0d44c8b8ce188bdf310a22dae6621be234756ace1f3fed714b2f850dab. No freeze change. Server folds the current legal-binding-request.json once; every other binding and all metadata remain unchanged. BOUND FILES FINAL: yes.

Preliminary development logs are retained separately: the first fixture omitted its declared topbar region, its simulated safe inset was initially overridden by runtime CSS, and Discovery's synthetic props initially omitted two arrays. Those fixture errors were corrected. Control tests also needed an explicit phone viewport, the actual nested scroll owner, and a wait for the asynchronous wheel event before measuring. The54 matrix results and5 final controls are the acceptance evidence. A pending-landing cancellation guard was completed before those runs. Earlier partial runs are not final verdicts. Committed text logs normalize line endings and trailing whitespace only; failures and diagnostic text are retained.

## Separate routing finding, unchanged in this delta

PS-FUNC-WEB-473, P2/open: exploratory repeated-link navigation can clear an already focused post. A second router navigation to the same post without carrying prior route state leaves the bare feed. Reproduced on exact93 VerseNav with no new alignment hook (repeated-link-carried.json), and on the current presentation branch (browser-controls-final.txt). This is SOURCE/FIXTURE evidence only; actual native duplicate suppression and live reachability are untested. It predates this change. The current coordinator note explicitly prohibits routing changes, so no fix is attempted here; coordinator triage is requested. The exploratory repeated-link assertion is separated from the750 presentation acceptance checks, and its failure remains disclosed.

## Carried acceptance and preservation

PS-FUNC-WEB-471 / PS-FUNC-IOS-747 moves to verified at the scope of peer #2095: exact3513 selected on all three native URLs without query loss or loop. C731 / PS-FUNC-IOS-731 / R221-A2 is verified closed by the peer's cold-entry, native scroll, one Remove/confirmation, DELETE200, focus close and authenticated404. The disclosed manual scroll is not counted as a 750 visible-landing pass. 748/749 and scoped742/745/746 passes carry unchanged. The iPhone check for750 moves to post-release live proofs under the coordinator's current note.

Peer Private3513 (operation6233ab6c-9592-4772-af0a-823474b0643c) was created once21:40:49Z and removed once21:44:28Z, HTTP200 then authenticated404 at21:44:38Z. Fully reversed.3511/3512 were already absent and untouched. Neither those posts nor either historical unknown is replayed, discarded or cleaned up here. Final peer21:45:51.671Z account28/me200/MainFeed/BODY/0dialogs, all12 original recovery rows and durable journal exact61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6; settings unchanged, owned iMac tooling stopped.

No Android phone or social action; no fresh A16 preservation claim. SWEEP-SOCIAL ledger delta0. Both older account28 unknowns remain UNKNOWN for separate identity-bound read-only reconciliation. PS466, legal readiness, migrations31-40, store prerequisites and deferred rows remain separate.

## Handoff dependency

Server: fold exactly the one legal source hash in the cumulative request, with no runtime, freeze or guard changes. Android then incorporates the reviewed fold once, runs the intact ordinary build and publishes ONE corrected client-source without [skip ci], only after all10 exact-source hosted jobs pass. Replacement release source also needs all10 green. This intermediate commit is [skip ci]. No production, deploy, environment, migration, user email or install action.

MAIN UI TOUCHED: none. Skills used: Playwright (existing local fixtures and real-component tests). No subagents. All23 preexisting worktree status entries preserved; no reset/clean/restore or shared-daemon changes.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-focus-landing.md

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-focus-landing/
