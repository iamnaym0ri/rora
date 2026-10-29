# Phase 3 Round 2 — Main F round

Task `android-fix-continue`, execution `android-mvtwmdam-u9i9h`, revision2. Base and validated own input #1170: `1a9266d52cd38ce0b1d9ce7c9d42c76b4e7b72e9`. Changes and evidence belong to this report's containing commit. Part4 authorizes all five Main fixes and407 where overlapping. This is **client-work**: implemented with source/browser fixtures, awaiting ordinary build, independent review and physical verification.

## Changes and proposed register states

| Finding | Change | Proposed state |
|---|---|---|
| PS-UX-ANDROID-403 | Phone Settings index scrolls in `.main-settings-body`; non-shrinking wrapper and clipped rail no longer consume row-area gestures. Detail-screen scrolling is retained. | fixed-unverified |
| PS-UX-ANDROID-413; duplicate PS-UX-IOS-716 | The global Block/Restrict sheet portals to `document.body` after its anchor commits. Scoped moderation CSS gives it viewport geometry independent of Main/Verse ancestors. The provider remains above the router; the existing sheet retains focus, inert background, scroll lock, native Back registration and exit handling. |413 fixed-unverified;716 remains iMac's duplicate |
| PS-UX-ANDROID-412; F-WA7b | The member shared-post path saves the existing conversation snapshot, including phone detail state and reading anchor. Enter Verse uses the existing deep-link return contract. No new navigation-state protocol or backend contract. | fixed-unverified; F-WA7b physical closure pending |
| PS-UX-ANDROID-422 | Phone DM timestamps use the existing `--rora-type-a66` semantic colour. | fixed-unverified |
| PS-UX-IOS-704 | Lifecycle Close explicitly resets generic padding, fixes its48px target and prevents the17px SVG from shrinking. | proposed fixed-unverified for iMac; no edit to its register |
| PS-UX-ANDROID-407; R-024 carry | Settings Back48x48, Logout at least48px high; lifecycle Close overlap included. | deferred remainder under owner's Part4 decision; overlap implemented, physical proof pending |

Android register:23 records,11open/10fixed-unverified/1verified/1deferred. Severities unchanged:1P0/5P1/14P2/3P3. Neither R-024 nor F-WA7b is claimed closed. No risk acceptance inferred.

Product files: `rora-frontend/src/main/main.css`, `messages/MessagesSection.jsx`, `components/SharedVersePostDialog.jsx`, `mobile/MobileOverlayPrimitives.jsx`, `moderation/BlockUserModal.jsx`, `moderation/moderation.css` (last five relative to `rora-frontend/src/main/`). Source hashes are in [verification.json](evidence/round2-main-f/verification.json).

## Verification

All browser results below use actual shared components in `rora-frontend/tests/fixtures/platform-sweep-f.{html,jsx}` with bundled fonts, global styles and light refinements. The API methods are in-memory fixtures; non-local browser requests are aborted and the dedicated Vite server rejects API proxy paths. No authenticated live-web session, social mutation, relationship update, lifecycle submission or phone action occurred.

- **403 /407:** actual SettingsPage at390x844 and320x568, plus200% root-font enlargement. Wheel over rows moves the single body to168/444px; wrapper stays0. No horizontal overflow. Back48x48, Logout height48. Reapplying both old overflow/containment rules traps the wheel at0; removing them restores168. The first attempted fix on the wrapper alone failed: the rail's separate containment also had to be removed.
- **704:** actual lifecycle confirmation opened and closed without submission. SVG remains17x17 inside48x48 at normal/enlarged root font. Reapplying old padding/width/flex gives0x17, reproducing the invisible icon. The lifecycle content itself can scroll; no deletion-system claim.
- **413 /716:** actual UserModerationProvider/BlockUserModal, outside Main's root.390x844,320x568 and200% root font over a fixture Verse destination show the sheet and footer within the viewport; enlarged content scrolls inside. Background is inert, Tab stays in the dialog, Escape/Cancel/native-dismiss callback close it and return focus, and native-dismiss stack returns to baseline. The body portal survives retirement of the underlying route. Removing only the scoped class recreates a static dialog top871.59/bottom1645.08 in844px viewport. These are CSS fault-injection controls, not an old-source build. No Block or Restrict submission.
- **412:** actual MessagesSection → SharedVersePostDialog → fixture Verse destination → existing return helper. Both return-helper and browser-history paths restore all40rows, thread991 and the same reading position (anchors1018/1020; offsets unchanged). The next Back opens the conversation list. Full Verse runtime/native hardware Back remains a physical proof item.
- **422:** computed colour/background chains on actual timestamp DOM; six dark/light normal/hover/selected samples. Minimum8.4956349258:1, above WCAG2.2AA SC1.4.3's4.5:1. Alpha compositing uses the complete flat background chain. Custom wallpapers, media and installed rendering are outside this sample.
- `node --test` on sharedContentReturn, conversationReturn and deepLinkReturn: **28/28**. Changed production JS/JSX plus fixture ESLint: **0errors**, existing SharedVersePostDialog Fast Refresh export warning and fixture-only export warning. `git diff --check` passes. No unrelated suite rerun.

Raw browser results, source hashes and assertions: [verification.json](evidence/round2-main-f/verification.json); reproducible browser scripts and server in [evidence/round2-main-f](evidence/round2-main-f/). Screenshots: block390/default,320/default,390/enlarged and lifecycle/enlarged. Browser enlargement and wheel checks do not certify native text-size/swipes. TalkBack/VoiceOver remain owner-deferred.

## Build and review dependencies

No build/install attempted this turn. A read-only integrity check confirms exactly the **same six** mismatched bindings requested by #1170 in [binding-request.json](evidence/round2-safety-forms/binding-request.json); each requested file hash is unchanged. None of this chunk's six product files is newly bound. The server owns the refresh; no bypass, legal-file edit or environment change. `activationAllowed=false` and all three Vercel deployment guards remain unchanged/false.

The imported server source remains exact `fa6070fd54abb53035a4897f15cab73fd41d68a0`, **not live**. Inbox #1168 changes-required supersedes any inference of complete011 coverage: forwarding/staged-send bypasses, receipt precedence and logging remain server work;012 portal countdown/06 legal sensitivity were also raised. The previous client form/refusal fixtures remain client evidence, not an end-to-end pass. Await the corrected validated server-source and binding refresh before an ordinary build/A16 dev install. No new owner action is needed for this checkpoint.

Remaining independent client work:400headers,401/402Android,408dependencies,717Showcase recovery/discard,703Apple wiring. Age/birthday/quiet-hours/state/country/update screens depend on server contracts. Round1L1 remains separate; this Round2 source is not its phone installation source.

## Preservation and handoff

MAIN UI TOUCHED: approved Settings index scroll and overlapping48px targets; global phone Block/Restrict presentation; shared-post→Verse→DM return state; timestamp contrast; lifecycle Close icon/target. No other Main changes.

SWEEP-SOCIAL ledger delta0; prior cleanup and phone evidence carry unchanged. No fresh phone-preservation claim. Original12untracked entries preserved. No backend/admin/iOS/legal writes, production changes, deploy, new environment variables, store action or account change.

Skills used: Playwright CLI (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`). No phone skill/device access this turn.

Next: coordinator continues the independent Round2 client-work chain; server supplies the six unchanged binding refreshes and corrected contracts; iMac consumes a later client-source for physical parity. PS-3.17 moves in_progress, not verified. Context: [context.md](context.md) at this report's containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-main-f.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-main-f/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
