Rora — Phase 3 mobile experience

Executor: Fable
Date: September 22, 2026
Track: B — iOS and Android app construction
Proposed branch: track-b/p3-mobile-experience
Proposed worktree: /home/iamnaym0ri/projects/rora-p3-mobile-experience

1. Mission and authorization

Turn the existing Rora product into a coherent, polished mobile app experience using the bundled Capacitor foundation. Own the interaction design and its implementation: app entry, navigation, screen hierarchy, touch behavior, composers, sheets, transitions, accessibility, and mobile Verse layouts.

The operator wants a legitimate, high-quality iPhone and Android app. Make the core journeys feel deliberately designed for a phone: clear destinations, reachable actions, stable screens, readable content, predictable back behavior, and uninterrupted task flow. A narrower desktop page is not the acceptance criterion.

Phase 2 and its closure addendum have been reviewed at the report level. Fable is authorized to begin Phase 3 after gathering context. Verify the actual branch and handoff before editing. This is an implementation brief; do not stop after recommendations, mockups, a component gallery, or a design proposal.

Reuse Rora's React product, backend services, recipe/compiler contracts, current design system, and platform adapters. Preserve responsive web behavior, brand identity, permissions, and the existing feature set. Capacitor remains selected. Do not restart framework selection or replace the application architecture.

2. Standing rule for every phase: construction now, external gate last

This instruction applies to all construction phases 1–7 and must be copied into the next handoff:

Complete architecture, code, configuration templates, setup instructions, and checks supported by the tools already available locally.

Defer anything requiring physical hardware, missing build tools, external accounts, credentials, provider consoles, signing, or live integration to Phase 8.

Do not request an iPhone, Android phone, Mac, account enrollment, paid service, or new external tooling to finish this phase. Missing access must not repeatedly stop independent construction.

Prepare precise later verification steps in the single deferred register. Phase 8 includes fixes and retesting after those checks.

Distinguish implemented behavior, local browser evidence, and native-device evidence. A viewport preview is useful evidence of layout; it is not proof of an actual iOS keyboard, gesture, accessibility service, or frame rate.

This does not move known missing software into the testing gate. Finish Phase 3's code now. Carry explicitly assigned later-phase implementation forward with its owner, including private video streaming in Phase 4.

3. Gather context before any changes

Begin read-only. Before worktree creation, dependency installation, edits, service rebinding, or commits:

Read applicable AGENTS.md, current executor instructions, the current construction brief, and shared coordination rules. Check both the original checkout and any referenced instructions directory; an inherited parking file may describe an older phase.

Read the September 20 context and September 21 parallel-launch packets, previously located at /home/iamnaym0ri/projects/docs/p1.md and p2.md. Confirm their identity and current authority.

Read the Phase 1 report, Phase 2 report, and separate docs/reports/mobile-construction-phase-02-closure.md. The main Phase 2 report preserves superseded findings; the addendum governs the closure changes.

Read docs/mobile/phase3-handoff.md, deferred-evidence.md, the mobile/staging READMEs, current transport/compatibility decisions, and linked closure evidence. Inspect the concrete functions and callers rather than relying on report summaries.

Read current Track A coordination, reports, branch history, and dirty status. Refresh shared-file overlap; the earlier five-file inventory is historical.

Inspect existing screens and components: bootstrap/router, Auth.jsx, accountState.js, Main shell and sections, mobile primitives, login/register/settings, overlays, composers, messaging, media consumers, and supported recipe renderers/layouts. Include the current platform adapters, nativeMedia.js, and back/link/lifecycle handling.

Inspect existing brand assets, typography, spacing, theme tokens, accessibility patterns, responsive work, and available visual fixtures/screenshots. Determine what already meets the desired quality and retain it.

Give a short context digest in the executor conversation: verified base, reusable UI, broken mobile journeys, file ownership, the selected navigation/interaction direction, and implementation order. Then proceed. This is a context checkpoint, not a request for another approval round.

If a referenced file is missing, search the repository and history for its current location. Keep any unresolved interface uncertainty narrow and continue independent work. Do not invent unavailable screenshots, implementation, evidence, or approvals.

4. Foundation and branch provenance

Historical anchor

Reported value; verify before use

Original checkout

/home/iamnaym0ri/projects/rora

Phase 2 worktree / branch

/home/iamnaym0ri/projects/rora-p2-auth-networking / track-b/p2-auth-networking

Complete Phase 1 tip / Phase 2 base

6a652bd6dfb06cacb84a38d1a736c8633d81ef6f

Phase 2 HEAD before closure

b0421b19

Closure implementation

41632347 — 2FA; d95af5df — Apple lifecycle; fb50d68c — final transport implementation

Last reported Track A inspection

51d60583 on track-a/a2c-founding-metrics

Resolve short commits to full SHAs. Inspect the complete Phase 2 tip for subsequent report/handoff commits and create the Phase 3 branch from that verified foundation. Do not drop documentation/evidence by branching from an earlier implementation-only commit.

Preserve all other worktrees and dirty files. Do not reset, clean, force-push, broadly merge Track A, or edit the original active checkout. Record shared touches before edits and prepare bounded reconciliation where necessary. Actual shared integration review may remain pending; do not invent sign-off or make it a reason to stop unrelated UI work.

Retained foundations include account-state projection, login/signup/linking/2FA handoffs, OAuth-only deletion initiation, request cancellation and account reset, strict URL dispatch, realtime adapter, private-image transport, and installed-client compatibility. The closure reports passing web/native bundles, private-plane guards, Capacitor sync, account/transport checks, and all nine Phase 1 privacy regression groups. Android/iOS compilation was deferred in that executor environment. Treat these as inherited results, not tests you personally ran.

5. Experience direction and coverage

Establish one coherent mobile shell and reusable interaction vocabulary. Derive the visual direction from Rora's current brand and product; make considered layout and interaction improvements without an unsolicited rebrand. Maintain both supported themes and readable contrast. Avoid decorative effects that obscure content, delay actions, or degrade scrolling.

Create a small surface inventory after context gathering. For each existing destination, record its phone entry point, primary action, return behavior, overlays, and account/error states. This inventory guides implementation; it is not a substitute for completing the screens.

Surface

Required Phase 3 outcome

App entry and account gates

Stable launch/session restoration, functional login/signup/2FA/recovery, legal/age/profile completion, and clear retry/restriction states using Phase 2 authority.

Main feed and post detail

Readable cards, clear author/context/actions, usable comments and composition, predictable media sizing, and reliable return to the prior list position.

Discovery/search and Verse Hub

Clear search/filter/join/entry hierarchy, readable cards, appropriate empty/loading states, and preserved instance identity and access checks.

Messaging and existing chat surfaces

Phone-appropriate conversation list/thread navigation, readable message actions, attachment states, and a composer that remains usable with changing viewport height.

Reader, Showcase, Channel Hub

Mobile treatment for all three supported recipe families and their current active layouts. Preserve authored identity and functionality; resolve density through appropriate sheets, drawers, or scrolling regions.

Profile, notifications, and settings

Reachable primary actions, understandable hierarchy, useful notification destinations, and clear account/privacy/danger-zone behavior.

Verse creation and owner controls

Complete existing creation/configuration journeys on a phone. Preserve role gates and locked versus mutable settings; move dense controls into workable mobile layouts.

Invites, previews, shared links, and unavailable destinations

Predictable entry/return, preserved pending destination through account gates, and truthful expired/forbidden/missing states. Preserve Track A's read-only draft previews.

Do not remove an action just because it is awkward on a small screen. Make it accessible through a suitable existing primitive or a bounded new shared primitive. Do not invent new recipe layouts, permissions, feed ranking, claim semantics, or backend features to satisfy a visual idea.

6. Implementation work

A. Navigation and app shell

Define the primary destination hierarchy after inspecting the current app. Use a stable navigation pattern with clear active state, labels where useful, and consistent placement of common actions. Reuse the route model; avoid a separate native-only navigation universe that loses web links or app state.

Specify and implement return behavior for nested screens, sheets, menus, search, and temporary tasks. Integrate with the existing back adapter and router history so one back action dismisses the appropriate top layer or returns one level. Avoid competing listeners, duplicate transitions, exit traps, and gesture handlers that interfere with scrolling or system edge gestures.

Preserve list position and ordinary in-memory task state where existing architecture supports it. Navigating back from a post or thread should not unnecessarily reset the user to the beginning. Account changes must still clear private account-scoped state. Full persistent offline drafts and lifecycle reconciliation belong to Phase 6.

Handle safe areas, system bars, orientation, and short/tall viewports through shared layout primitives. Prevent clipped headers, overlapping bottom controls, double insets, and nested page scrolling that traps the user. Tablet/desktop web must remain usable.

B. Touch, keyboard, sheets, and composition

Make controls comfortably tappable with clear pressed, disabled, and progress states. Replace hover-only discovery with visible or accessible actions. Provide alternatives to swipe/drag/long-press gestures; do not make a gesture the sole way to reach an essential action.

Keep text fields, validation messages, send/save actions, and attachment controls reachable when the viewport changes. Use existing keyboard/viewport abstractions or small shared UI logic; avoid multiple resize listeners fighting over offsets. Prevent double compensation, covered composers, and scroll jumps. Record actual OS keyboard validation for Phase 8.

Use consistent sheets/dialogs, focus management, scroll locking, dismissal rules, and restoration of focus. Protect unsaved work where dismissal would discard it; destructive actions use the established confirmation behavior. Do not stack multiple full-screen dialogs when a single coherent task view is sufficient.

C. Account screens, including Apple

Render the server-derived Phase 2 account states. Temporary backend unavailability should offer recovery without presenting it as a logout or revealing protected content in an unresolved state. Retain accessible paths for birthday/legal/profile completion, 2FA, recovery, pending deletion, restrictions, and session expiry.

Add the missing Apple sign-in/sign-up affordances on Login and Register, wired to the correct existing account action and intent. The Settings connect action already exists; connecting an identity and signing in are distinct flows. Respect signup eligibility and the current provider-availability contract. Finish provider-appropriate button presentation using approved available assets/guidance; do not require an external design service.

A frontend flag alone must not advertise an unavailable provider. Preserve disabled-by-default behavior outside isolated development fixtures, and keep live Apple enablement deferred. Use the existing configuration/availability boundary; do not rewrite token validation, handoff state, or deletion internals to style these screens.

D. Media and asynchronous states

Use the Phase 2 platform/nativeMedia.js contract for protected native images. Inspect and wire actual shared renderers/consumers as necessary; the presence of a helper alone is not UI integration. Preserve web behavior and external public asset handling. Release object URLs and cancel stale work when views disappear or accounts change, without creating a second credential/transport system.

Reserve image dimensions to avoid layout jumps. Provide meaningful loading, empty, failure, cancellation, retry, and removed/restricted-content states. Keep previously authorized content from resurfacing through stale callbacks or copied previews after an account or audience change. Reuse established mutation/idempotency behavior; UI retry buttons must not introduce duplicate sends or saves.

Private video/Range transport remains Phase 4 implementation. Build the media component boundary and its pending/error presentation so Astra can supply streaming behind it. Do not download whole videos into blobs, weaken media headers, fake successful playback, or permanently remove video from the product. Keep this capability marked incomplete in engineering evidence; use plain user-facing copy without exposing architecture details.

E. Accessibility, motion, and layout quality

Use semantic controls, useful labels, visible focus, logical focus order, readable text, and clear status/error announcements. Support enlarged text, text wrapping, both themes, and reduced-motion preferences. Preserve zoom and selection where they help reading. Dialogs and menus must remain operable without pointer gestures.

Give motion a purpose: establish hierarchy, acknowledge actions, and maintain continuity. Avoid repeated entrance animations, unnecessary full-page remounts, unstable heights, and large effects over long scrolling lists. Keep interaction feedback immediate while requests are pending; do not invent successful server outcomes to make the interface appear fast.

Actual VoiceOver/TalkBack, native gestures, keyboard edge cases, accessibility audits requiring unavailable tools, and device performance remain Phase 8 evidence. Implement the supporting semantics and behavior now.

7. Ownership boundaries and carried work

Work

Owner / treatment

Phase 3 mobile UX, implementation, Apple Login/Register buttons

Fable now.

Camera/photos/files, native sharing, permission integration, general native links

Astra, Phase 4. Fable supplies action locations, interaction states, and adapter requirements. Reuse already-working adapters where available.

Private video and authenticated Range streaming

Explicitly assigned to Astra in Phase 4. This is unfinished software, not merely a device test. Carry the actual nativeMediaMode() limitation and required component contract into the handoff.

Production push

Opus, Phase 5. Style existing inbox/notification UI now; do not simulate real push delivery or permissions as completed work.

Wider interruption recovery, persistent drafts/reliable sends, performance hardening

Astra, Phase 6. Preserve existing guarantees and record bounded problems found while building UI.

Apple storage migration and activation prerequisite

Auth/backend owner plus existing shared-table reviewers. Migration TRACK_B_2026-09-22_apple_revocation_token.sql is written and unapplied. Before live Apple enablement, its storage/lifecycle prerequisites must be enforced; missing storage must not silently be treated as completed revocation for an enabled Apple account. Preserve this as an explicit release dependency, not an accomplished guard.

OAuth-only deactivation

Separate account-lifecycle follow-up. Do not silently mark it fixed or expand Phase 3 into a backend lifecycle rewrite.

Hardware, external registration/configuration, live providers, signing, native validation

Phase 8 under the standing operator rule.

Keep backend authorization, media policy, native trust boundaries, exact-origin rules, recipe contracts, and legal/deletion semantics intact. Backend accounts and frontend compatibility descriptors remain separate authorities. Unknown recipes retain identity and payload and show the established unsupported/update state without enabling unsupported mutations.

Track A owns the audience pipeline. Preserve its /p/:token preview contract, draft notices and restrictions, and web fallback. Opening a preview must not claim, join, or accept anything automatically. Do not rewrite audience-system logic as part of navigation work.

8. Available local verification and evidence

Use the existing local tools and synthetic fixtures. Inspect the local environment before using or rebinding it; do not reset shared volumes, read production private data, or send real messages/push notifications to validate UI.

When a local browser/preview is available, exercise representative narrow and wide phone viewports, a short viewport, and the supported desktop baseline. Cover core journeys from the surface inventory and loading/error/restricted states, not only a polished home screen. Review both themes and enlarged text. Use clearly isolated development fixtures when real providers are disabled; fixtures must never bypass production auth or appear as fake real-user activity.

Capture useful before/after screenshots and, where available, a short interaction recording. Identify route, fixture, viewport, theme, and build. If capture/browser tooling is unavailable, complete the code and record missing visual evidence without inventing it or requiring external services. Do not claim pixel or interaction validation you could not perform.

Run available web/native bundles and private-data-plane guards, relevant lint, and existing focused route/account/recipe checks for changed boundaries. Add behavioral checks only where they resolve real risks such as back-stack dismissal, focus restoration, account-state rendering, stale account responses, or object-URL cleanup. Avoid unrelated test cleanup and duplicate source-string assertions.

Native sync/compilation may run only where its tools are already available. Missing JDK/Android SDK/Mac/signing is a deferred check, not a reason to acquire tools or halt UI construction. Fix actual regressions attributable to this phase; keep inherited failures separate and visible. Refresh authorized legal source bindings through the existing guard only when necessary; do not activate policies or change policy text.

9. Deliverables and completion

Deliver a working Phase 3 branch, not a prototype detached from the app. Keep changes organized around reusable primitives and real product consumers. Provide:

Implemented mobile shell, navigation/overlay behavior, and the surface coverage inventory with truthful completion states.

Working account/gate screens, Apple entry actions, and reusable loading/error/empty/permission-request presentation.

Mobile treatment across the core journeys and all three recipe families, with existing layout/permission invariants intact.

Available local build/check results and visual evidence, separated from deferred native proof.

docs/mobile/phase4-handoff.md or the repository-equivalent: exact components/functions, native action requirements, back/lifecycle ownership, media integration points, private-video/Range work, and the standing external-gate rule.

Updated docs/mobile/deferred-evidence.md, including carried software tasks separately from external/device verification.

A concise report, proposed path docs/reports/mobile-construction-phase-03.md, with full base/final implementation SHAs, branch/worktree, changed paths, context gathered, interaction decisions, coverage, checks, limitations, and Astra's Phase 4 handoff. If there is a report-only commit, identify it separately.

End the report with Shared-zone touches and Owner actions. Keep later hardware/account-holder steps consolidated and prepared, without requesting them now. Do not claim shared-review approval or store readiness.

The completion target is Phase 3 mobile experience implemented; external/device verification deferred, with the explicitly carried Phase 4 video/device work still visible. Do not call a broken primary journey, dead button, missing account state, or removed feature complete merely because the surrounding screen looks finished.

Proceed autonomously after the context digest. Make routine design choices using the product and repository evidence. If a genuine unresolved product choice blocks one part, finish independent work and present the narrow choice with concrete alternatives.

Stop after the Phase 3 report and handoff. No production merge/deployment, store submission, external enrollment, or execution of later phases is implied.