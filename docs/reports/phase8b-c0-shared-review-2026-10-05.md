# C0 shared frontend integration review — 2026-10-05

The bounded Main composer/menu slice from Android C0 is usable for integration
with the server lead's current branch. It gives a created post an explicit
published or in-review result, offers its author a confirmed Delete before
leaving that result, and puts Create on Main first in the phone menu. This does
not complete persistent profile posts, inbox v2, DM history, or mobile readiness.

## Reviewed provenance and scope

- Source candidate: `32b75fb04eb02180e64c8ecc354af0eda4b9a2e6`, Android branch
  `android/phase8b-device-testing`; candidate is explicitly **C0 interim**.
- Committed status blob: `7a36ff4c81357853c3da3492e848ae177da0cd51`, updated
  `2026-10-05T20:40:00Z`. It identifies C0 as usable for iPhone testing of
  `a8bda4575b7af72dc44712ade4980cad3f63f7cc` with iOS `04ffe41f`, and C1 as
  the forthcoming inbox/profile/history/accessibility candidate.
- Local integration base: `fa9489bcc0434a8cae35c30df1add1057c0db79e`.
- Non-truncated recursive GitHub API frontend tree:
  `a85184bcb597b770b5306e2243e9252541a52e3e` (1,738 blobs). Compared with the
  local base, 255 frontend paths differ: 72 Android/iOS paths and 183 outside
  those native directories. All 183 outside-native source blobs were available
  for review and their Git object hashes were verified. The receipt inventories
  the changed paths; inclusion is explicitly bounded below.
- `.github`, root package/lock, root scripts, and admin portal trees match the
  lead base. The candidate's shared legal release manifest is not imported.

Seven files started as exact C0 imports: `MainComposerOverlay.jsx`,
`MainPostDeleteConfirm.jsx`, `editOutcome.js`, `mainPostDelete.js`, and the
`mainCreateReview`, `mainPostDelete`, and `phoneShellMenu` contract tests.
The composer, delete dialog, delete copy, and delete contract test then receive the narrow integration corrections below. Three other files receive only the required reviewed C0 hunks: the MainShell
phone-menu Create callback/action, seven CSS lines for the composer's danger
button, and the five-line inert-parent guard in `useModalFocus`. The delete
dialog and guard originate in `a8bda457`; Main review handling and the menu
entry are also present in the exact C0 tree. Per-file source and resulting
hashes are committed in the evidence receipt.

No source was edited on the Android branch. The server lead's worktree, native
projects, deployment configuration, database schema, and production state were
not changed by this review.

## Contract compatibility

The composer consumes the existing Main create response (`201`, canonical
`id`, `postType`, `author.userId`; optional `review.status = "in_review"`).
A held result says it is in review rather than published. Absence of the review
marker retains the existing published behavior. The source helper's introductory
comment still describes an older Main create contract; its actual marker-based
logic and its Main tests handle the current response.

Delete is shown only when the created canonical record is a Main post and its
author matches the signed-in user. The existing server remains the permission
authority: `DELETE /rora/main/content/:postId`. Successful deletion or the
existing owner-scoped 404 removes the result. Other failures stay inline with
retry; cancellation makes no request; pending deletion disables dismissal.
The lead's transactional delete repair should be included in the final server
candidate. The new profile-posts API is independent of this immediate composer
Delete path.

The existing local `MobileBottomSheet` already supplies `dismissible`, focus,
and back-stack behavior needed by the dialog. Its broader C0 gesture changes
are unnecessary for this slice and were not imported. On phones the initial
focus is the safe Close button; on desktop it is Keep it. Both stay inside the
top dialog and restore focus to Delete post after cancellation.

## Deferred candidate areas

- C0 `useMainInbox` still calls legacy `/rora/main/inbox`; grouped-row helpers
  do not implement the current v2 list/count/ack/read/read-all/dismiss contract.
  Use the forthcoming C1 contract integration instead of marking C0 inbox-ready.
- Persistent Main posts and DM history/profile-return are listed by the status
  as C1 work. C0 is not an implementation of the new server profile-posts
  contract. The existing author filter alone cannot substitute for profile
  privacy, author-only notices, and the bounded cursor contract.
- Message, attachment, realtime, protected-media, auth/session, account settings,
  appearance, text scale, motion, and installed-client changes remain outside
  this bounded slice's behavior validation. These are **not rejected as
  incompatible or all blocked by C1**. Additional completed C0 fixes remain
  locally reviewable (173 outside-native changed paths after this ten-file
  slice), including the small installed-client supported recipe keys and
  independent settings/accessibility helpers. No dependency-only stopping
  condition or wholesale readiness claim follows from this first integration.
- Android/iOS files and mobile build helpers remain owned by their phone tracks.
  Their different native hashes are intentional, not a reason to synchronize
  production to the full C0 SHA.

## Validation and integration requirements

- `npm ci --ignore-scripts --no-audit --no-fund` installed this checkout's exact
  frontend lockfile in its own ignored dependency directory.
- Three selected contract files: **17 passed**, zero failures/skips.
- ESLint on the six changed production JavaScript/JSX files: passed.
- Initial exact-C0 production slice `npm run build`: passed before the Escape/copy correction. The final integrated production rebuild is delegated to the lead to avoid concurrent heavy builds. Command Panel prerequisite checks
  passed (17-file isolation, 18 operations checks, 9,526 freeze assertions).
  Postbuild private-data-plane scan: 69 text assets, 7,605,635 bytes, zero
  forbidden findings. Vite reported its existing large-chunk warning.
- Original Playwright fixture against that built artifact: **4 passed** before adding idle Escape. The extended idle-Escape probe then exposed the desktop defect below; it is not a passing final-code claim. Corrected actual-source browser rerun: **4 passed**,
  desktop 1366×900 and phone-width 390×844, both published and held responses.
  Covers entry, one create, Done focus, distinct review message, author Delete,
  safe initial focus, keyboard wrapping/background inertness, cancellation and
  focus restoration, idle Escape cancellation, pending Escape blocking, inline 500 failure, and successful
  retry. All API responses are synthetic; no live authenticated write, physical
  phone, TalkBack, or VoiceOver claim is made.
- `git diff --check`: passed.

Build verification used the ordinary legal integrity guard after refreshing
only two stale bindings in this isolated checkout: the already-integrated
profile API's `backend-logic/roraArch/mainController.js` and this slice's
`rora-frontend/src/main/MainShell.jsx`. All 306 bindings passed; activation
remained false. That temporary manifest is recorded in the evidence receipt
and omitted from the patch so the server lead can bind its final combined tree,
including its pending deletion repair. The required MainShell SHA-256 is
`ec652bded72a7da8f9163f9833d7d9450266966144d6cd893f10bbdbc36123c9`.
Rebind and run the ordinary build guard on the final integrated tree before
deployment. Do not import Android's manifest wholesale.

To rerun the browser fixture after a successful frontend build:
`npx --no-install playwright test --config=playwright.c0-review.config.ts`.
It owns local preview port 4187 and refuses to reuse another server.

## Narrow corrections for the common frontend owner

The extended browser probe found a defect in exact C0 desktop behavior, not a
missing prerequisite: after opening Delete, pressing idle Escape closes both
the confirmation and the composer. Keep it works; busy Escape stays blocked.
`useModalFocus` invokes cancel in document capture; React can update the later
composer window listener before the same key bubbles to it. C0's remaining
focus-return additions do not consume this event and cannot correct the race.

Two minimal production integration hunks fix it: `MainPostDeleteConfirm.cancel`
marks its Escape event default-prevented, and the composer ignores an already
handled key event. No peer branch is edited. The extended runtime fixture
asserts confirmation close, composer survival, return focus to Delete post,
and zero DELETE requests, before testing the separate Keep it and busy paths.

A second existing C0 issue is corrected in the same scoped contract: the
generic failure said “It wasn't deleted” even after a lost response, whose
outcome is unknown. It now says “Couldn't confirm deletion. Try again.” A
focused contract test covers network failure followed by an exact 404 retry.
The server may have committed the first request; retry semantics are unchanged.
Both deviations are explicit integration repairs for the Android common owner
under the lead's §10.2.4 direction, not an assertion that exact C0 passed.

For lightweight source verification without rebuilding the large bundle, the
same four browser cases can run with the config's server command changed from
`npm run preview` to `npm run dev`; the committed preview configuration remains
the required final-artifact check for the lead's combined build.

Initial failed attempts are not claimed as acceptance: old shared dependency
links lacked Vite/Capacitor; the first build correctly rejected stale bindings;
concurrent dev/build pressure timed out a browser navigation; early test
selectors confused the progress Publish button with footer Publish and assumed
the desktop initial-focus control on phones. The final fixture uses the built
artifact, exact control scope, and each existing sheet's safe focus target.

Evidence: `phase8b-c0-shared-review-2026-10-05-evidence/receipt.json`, committed
status snapshot, inventory, and successful build/contract/browser/lint logs.
