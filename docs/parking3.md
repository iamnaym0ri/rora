# Channel Hub Profile + Avatar UX Sidecar — Standalone Opus 5 Implementation Brief

**Execution key:** `channel_hub_profile_avatar_ux_sidecar_v1`  
**Executor:** Claude Code Opus 5  
**Context posture:** fresh chat; this document must be sufficient to begin safely  
**Execution shape:** one continuous execution with three internal checkpoints  
**Predecessor status:** Global Design Studio production realignment is `DESIGN_STUDIO_GREEN`; this sidecar was the only unexecuted portion of the combined brief  
**Required final verdict:** `PROFILE_AVATAR_GREEN`, `YELLOW`, or `RED`

---

## 0. Direct execution instruction

Execute this brief from recon through implementation and certification in one continuous run.

Do not stop after recon merely to request permission to perform the already-authorized bounded work. Record each checkpoint in the report, then continue automatically when its gate is green. Pause only if the work requires a forbidden boundary listed in §4.3, if current source contradicts a locked owner decision, or if another agent/user owns an overlapping dirty file that cannot safely be avoided.

This is a **profile/avatar sidecar**, not a fourth Design Studio pass. The completed Design Studio realignment is frozen conceptually for this execution. Do not redesign, restructure, or “clean up” the Studio while working here.

Do not commit, push, deploy, apply SQL, change a live binding, seal/unseal a Verse, or mutate production data.

---

## 1. Required outcome

Refine the already-implemented Channel Hub profile and member-avatar experience so it feels like a polished human profile rather than a rigid account inspector, while preserving the completed profile authority, Resource Core lifecycle, privacy projection, concurrency, and responsive architecture.

The finished result must provide:

1. A cleaner and taller profile overlay whose composition is balanced at every supported viewport.
2. Circular profile pictures in profile view, profile edit, and Channel Hub member surfaces.
3. A banner that visually fades/scrims into the profile canvas without harming identity contrast.
4. Friendly member-facing language and hierarchy—no labels such as `LEDGER` or `Identity scope`, and no boxed account table unless actual content requires one.
5. A full-height, useful live preview in edit mode instead of a short preview followed by dead space.
6. Authorized real profile pictures in People/here-now/member surfaces when the viewer-safe projection says the avatar is available.
7. Correct initials fallback when an avatar is genuinely absent, unavailable, denied, malformed, or withheld.
8. Clickable/tappable member avatars that open the existing viewer-safe Channel Hub profile for the exact `(verseId, subaccountId)` and restore focus to the exact trigger on close.
9. No unsafe media exposure and no server-side per-member/per-message Resource projection N+1.
10. Complete responsive, keyboard, accessibility, privacy, authority, request-count, build, and regression evidence.

This is not complete if the overlay looks better but known available avatars still render as initials. It is also not complete if pictures work through raw URLs, duplicated Resource authority, broadened permissions, or N+1 projection queries.

---

## 2. Current project truth to preserve

The following is the reported post-closure truth. Verify it against current source before editing; current executable source outranks stale prose.

### 2.1 Design Studio is already complete

The Global Design Studio production realignment reached:

- `SHELL_GREEN`;
- `INTERACTION_GREEN`;
- `DESIGN_STUDIO_GREEN`.

It now uses a Command-Panel-bounded overlay plate, plate-relative responsive composition, a design-map rail/sheet, grouped frame/state popovers, a full-height inspector, a compact preset list, and bounded internal scroll ownership. Its production build, accessibility checks, containment checks, and viewport matrix passed.

Do not alter its components or styles for this sidecar. Preserve the logical closures:

- **L-001:** rollback revalidates the complete final historical presentation across every declared surface;
- **L-002:** preview navigation exposes every exact registry-declared frame/state;
- **L-003:** target demand uses explicit bounded `idle`, `loading`, `ready`, `empty`, and `unavailable` states with retry and stale-response suppression.

### 2.2 Frozen Channel Hub contract

The production Channel Hub contract identity must remain byte- and hash-identical:

| Coordinate | Frozen value |
| --- | --- |
| Archetype | `chat_community` |
| Recipe | `channel_hub` |
| Recipe version | `1` |
| Shape Contract schema | `1.3.0` |
| Presentation capability | `1.1.0` |
| Frozen hash | `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c` |

Do not change the contract, registry identity, mutable-property ledger, presets, responsive applicability, payload authority, renderer key, or hash to make this refinement easier.

Profile content—avatar, banner, display name, biography, and music—is not Verse-wide Design Studio state. Member-specific profile canvas appearance remains profile-owned recipe-sanctioned appearance, not Config Core state.

### 2.3 Existing profile implementation and authority

The Channel Hub already has one canonical recipe-owned profile overlay and integrated self-edit flow. It is not to be rebuilt.

Reported current topology:

```text
existing Channel Hub profile intent
  -> authenticated Verse + subaccount target
  -> server-owned viewer relationship and membership checks
  -> viewer-safe Channel Hub profile projection
       -> profile content
       -> membership context
       -> Resource-backed avatar/banner descriptors
       -> editableFields[]
       -> availableActions[]
  -> Channel Hub profile host/overlay
       -> view mode
       -> self-only integrated edit mode
       -> descriptor-driven member actions
  -> one canonical profile mutation authority
       -> current authority recheck
       -> strict validation
       -> Resource validation/lifecycle
       -> revision/CAS + idempotency
       -> atomic write + audit
       -> refreshed safe projection/roster
```

Reported durable/write truth after the logical and Resource closure:

- canonical save endpoint: `PATCH /verses/:verseId/channel-hub/profile/me`;
- canonical database mutation authority: `mutate_channel_hub_profile_v1`, reached through the profile model only;
- revision coordinate: `profiledata.chProfile.revision`, with absent treated as revision `0`;
- replay coordinate: bounded fingerprinted `profiledata.chProfile.writeReceipts[0..15]`;
- canonical media value: `{ resourceId, renditionKey, focalPoint? }`;
- sanctioned rendition keys: `avatar.sq` and `banner.wide`;
- browser display source: the authenticated Resource rendition gate, display-only and never written back;
- historical string media: compatibility-only and policy-filtered; never the canonical new shape;
- avatar/banner availability: `absent | available | unavailable`, without exposing denial/moderation reasons;
- Resource binding, replacement, removal, moderation, cleanup, and rendition access remain Resource Core responsibilities;
- old Channel Hub profile writers are retired from mutating the same content;
- owner/moderator viewing another member receives actions only when server-issued and never receives profile-content editability.

Do not resurrect a legacy writer, old account card, legacy designer, or alternate profile renderer.

### 2.4 Live/canary posture

Verse `151` (`chatc`) has been used as the Channel Hub Design Studio canary and may currently be bound in `TESTING`. This sidecar must not inspect or mutate production unless the owner separately authorizes a live canary after source certification. Do not bind, unbind, seal, rotate, suspend, resume, or Apply anything.

---

## 3. Conflict order

Resolve conflicts in this order:

1. The owner direction and acceptance criteria in this brief.
2. Current repository source and executable tests.
3. The current approved Channel Hub profile blueprint and interactive profile artifact.
4. The latest profile logical/persistence/Resource closure report.
5. The latest Design Studio realignment and logic-closure reports.
6. Variant Layer decisions and architecture documents.
7. Older profile implementation reports and historical design prose.

Older reports may describe pre-closure URL media, `lastWriteKey`, missing Resource ownership, unregistered profile terms, or incomplete concurrency. Those are historical if current source contains the later RPC/receipt/Resource closure. Do not regress current architecture to match an older report.

If current source materially contradicts §2.3, record the exact source-backed truth and continue only if the correction stays within §4.2.

---

## 4. Scope and boundaries

### 4.1 Required scope

- Channel Hub profile view presentation.
- Channel Hub integrated profile edit presentation.
- Profile avatar/banner presentation and crop/focal rendering.
- People, here-now, member list/rail/dock, and any existing avatar-bearing Channel Hub member surfaces.
- Existing profile-opening intents on those avatar surfaces.
- Viewer-safe avatar projection/adapter wiring only where recon proves the current safe value is being omitted or ignored.
- Focus return, stale-target suppression, responsive behavior, accessibility, query/request bounds, tests, evidence, and report.

### 4.2 Narrow semantic backend authorization

Prefer a frontend-only correction. A narrowly bounded backend projection or serializer change is authorized only if recon proves that a Channel Hub roster/People projection cannot currently carry an already-authorized stable avatar identity or authenticated rendition-gate path.

Any such change must:

- reuse Account/Profile authority and Resource Core;
- preserve same-Verse and viewer filtering;
- return stable Resource identity/gate data only;
- preserve `absent` versus `unavailable` semantics;
- remain bounded and batch-safe;
- introduce no new durable profile field;
- include adversarial privacy and query-count proofs;
- keep the frozen Shape Contract hash unchanged.

### 4.3 Hard-stop conditions

Stop and report the exact blocker instead of improvising if the required correction needs:

- a migration, table, column, index, RLS/grant, or SQL function change;
- a new Resource lifecycle or media owner;
- a broad historical media backfill or re-upload;
- a new permission/role vocabulary;
- a new public/global profile route or adapter;
- a second profile writer, cache, poller, or background refresh system;
- a Config Core profile-content region;
- a Shape Contract, registry, renderer identity, payload authority, preset, binding, or hash change;
- a broad Command Panel, Design Studio, Switchboard layout, or Creator reconstruction;
- destructive interference with owner-owned dirty work.

---

## 5. Mandatory context gathering

Read through EOF before editing.

### 5.1 Governing documents

Find the current repository paths rather than assuming parking filenames are stable:

- repository `AGENTS.md`;
- `docs/variant-layer-docs/variantContext.md`;
- `docs/blueprint.md`;
- complete `docs/variant-layer/DECISIONS.md`;
- approved Channel Hub profile overlay blueprint;
- profile standalone/interactive design artifact, if retained;
- the completed three-pass profile implementation report;
- the profile logical/persistence/Resource closure report;
- the pre-DS-R5 preflight closure;
- the authoritative DS-R5 contract/freeze report and its in-place closure;
- the Channel Hub live-integration correction closure;
- the Design Studio logical blocker closure for L-001/L-002/L-003;
- the Global Design Studio production realignment implementation report;
- the brief that originally contained this sidecar, if present.

If a named historical artifact is missing, record that once and continue from current source. Do not reconstruct missing files from memory.

### 5.2 Source owners to inspect

Inspect all current source and tests owning:

- `rora-frontend/src/blocks/features/channel-hub/profile/**`;
- profile host, overlay, parts, editor, edit parts, controller, draft, transport, contract adapter, trigger registry, and styles;
- `backend-logic/verseArch/channelHub/profile/**`;
- profile projection, service, patch schema, model/RPC caller, media adapter, Resource authority, routes, and public-safe diagnostics;
- `backend-logic/verseArch/resources/**` paths used by profile media/renditions;
- People/context projections and member list consumers;
- Switchboard member/presence surfaces and any avatar-bearing author chips;
- every producer and consumer of the existing profile-open intent;
- exact focus-containment and focus-return owner;
- current Resource descriptor-to-display adapter;
- current presence/role vocabulary;
- profile and People request/query tests;
- existing browser harnesses and evidence directories;
- production bundle isolation and recipe boundary tests.

Search all Channel Hub avatar fallbacks and profile triggers. Do not fix only the one screenshot while leaving the same defect in another member surface.

### 5.3 Dirty-worktree safety

Before editing:

- record branch and HEAD;
- capture complete `git status --short`;
- classify every dirty path as owner-owned, completed Design-Studio-owned, profile-sidecar-owned, or unrelated;
- record the exact current diff in any file you may touch;
- preserve all unrelated changes;
- never reset, clean, stash, checkout, rebase, amend, or perform broad formatting.

The completed Design Studio realignment may still be uncommitted in the same worktree. Preserve it exactly.

---

## 6. Checkpoint A — source-backed profile/avatar recon

Produce a concise ledger in the eventual report before the first edit. This is a checkpoint, not a separate phase request.

### 6.1 Profile overlay inventory

Record:

- exact component and CSS owners for view and edit;
- overlay host geometry, max height, safe-area behavior, and scroll owners;
- banner, canvas, avatar, identity, biography/voice, music, membership facts, status, action rail, and edit inspector composition;
- desktop/tablet/phone composition rules;
- current visual and hit-area avatar sizes;
- current labels that expose internal terminology;
- exact cause of the short/dead edit-preview column;
- focus trap, Escape ladder, dirty-dismiss protection, and exact trigger-return flow.

### 6.2 Avatar consumer graph

Inventory every relevant consumer:

- People member list;
- here-now/presence row;
- any member rail or dock;
- message authors or author chips that visibly own an avatar;
- own-member chip;
- access/moderation target rows where the existing profile intent applies;
- any legacy consumer still displaying initials or unsafe compatibility media.

For each consumer record:

- input shape;
- available avatar fields;
- fallback rule;
- visual size and hit target;
- whether it already emits a profile intent;
- whether adding an avatar button would create invalid nested interactivity;
- request/query cost.

### 6.3 Missing-avatar root cause

Trace one known member whose full profile displays an actual picture but whose People/here-now/member row displays initials.

Classify the cause as exactly one or more of:

1. consumer ignores an already-present sanctioned `src`/descriptor;
2. frontend safe adapter drops an already-authorized field;
3. viewer-safe member serializer omits an already-authorized descriptor/gate path;
4. People/roster projection carries only availability and needs a narrow bounded descriptor projection;
5. rendition route/access/moderation failure;
6. historical compatibility value cannot be safely mapped;
7. legitimately absent/unavailable/denied media;
8. another source-proven cause.

Do not treat every initials fallback as broken. Prove availability for the chosen known-avatar fixture/member and prove exactly where the safe image identity is lost.

### 6.4 Request/query baseline

Measure or prove from counting tests:

- one profile open;
- one People/roster/context load;
- entering edit;
- rendering N members with zero, one, and several available avatars;
- repeated React renders;
- opening profile A then quickly profile B;
- closing and reopening the same member while fresh.

Distinguish the member projection query count from ordinary browser image requests to the authenticated rendition gate. The projection must not issue one Resource database query per member/message. Each displayed image may use the existing authenticated rendition request exactly as designed, but it must not be repeatedly resolved on every render or mint a browser-owned URL.

### 6.5 Checkpoint A gate — `SIDECAR_RECON_GREEN`

Continue automatically when:

- every relevant owner and consumer is named;
- the missing-avatar cause is proven;
- the safe bounded fix is within §4.2;
- no migration, contract/hash, authority, or Design Studio change is required;
- the expected query topology is explicit;
- owned files do not conflict irreconcilably with another active change.

If any hard-stop condition is reached, stop with a `YELLOW` report containing the exact blocker and the smallest owner decision required.

---

## 7. Checkpoint B — profile view and integrated edit refinement

### 7.1 Visual direction

Use the current polished Channel Hub as the visual authority:

- warm near-black layered surfaces;
- restrained ember accent;
- serif identity/display voice;
- readable body type;
- controlled mono only for identifiers or compact metadata;
- hairline separation instead of generic dashboard cards;
- no gradients in chrome, no glassmorphism, no pill soup, no settings-modal feel.

This is a refinement of the accepted profile design—not a Discord clone and not a new profile concept.

### 7.2 View-mode requirements

Implement:

- a truly circular avatar using `border-radius: 50%` in every profile presentation;
- preserved focal/crop behavior and a restrained presence indicator that does not deform the circle;
- a banner fade/scrim into the profile canvas, with identity text and focus contrast certified over real imagery;
- a taller usable overlay bounded by viewport and safe areas;
- intrinsic content sizing so minimal profiles do not become a giant empty fixed-height plate;
- a cleaner identity hierarchy led by display name, then public identifier, then restrained role/self/presence context;
- biography/voice and optional music as actual human profile content;
- friendly membership facts such as `Member since …` where useful;
- removal of the visible heading `LEDGER`;
- removal of `Identity scope` as a member-facing label;
- elimination of the rigid boxed three-row account table unless current content genuinely needs a container;
- fewer and calmer Owner/You/Active badges; role and presence truth must remain, but need not become three competing pills;
- descriptor-driven owner/moderator actions kept visually subordinate and logically separate from self profile editing;
- graceful complete composition with no banner, no avatar, no bio, no music, or minimal data.

Never infer authority from a visible role badge.

### 7.3 Edit-mode requirements

Preserve integrated editing inside the same profile experience and the one canonical save flow.

Refine it so:

- the live preview extends through the available overlay height and no longer stops above a large empty region;
- the preview contains a balanced full profile composition rather than a stretched blank surface;
- the avatar is circular in the live preview and media-control specimen;
- the banner uses the same fade/scrim treatment as view mode;
- inspector tabs/groups, media cards, locked identifier explanation, empty states, labels, and spacing read as a polished profile editor rather than a developer console;
- the preview is semantically faithful to the current draft;
- the inspector has one clear scroll owner;
- the save bar stays reachable and clear of keyboard/safe areas;
- desktop uses the accepted preview + inspector relationship;
- tablet/phone use the accepted stacked Preview/Edit model rather than squeezing desktop columns;
- focus/scroll context is preserved when changing groups;
- circular crop/focal controls remain keyboard accessible.

Preserve without behavioral drift:

- banner/avatar selection, replacement, removal, focal point, staged cleanup, and failure isolation;
- strict content/music/paint validation;
- `paintContrastLowerBound` as the sole paint accessibility authority;
- one draft;
- revision/CAS;
- bounded idempotent replay;
- review/pending/accepted/replayed/conflict/failed/offline/authority-lost states;
- local draft preservation on every failure path;
- self-only editability;
- exact dismiss/dirty confirmation and Escape ladder.

Do not add links, badges, streaming integration, external media, new profile fields, role editing, or a second save path.

### 7.4 Responsive acceptance

Certify profile view and edit at:

| Target | Required posture |
| --- | --- |
| 1440 | balanced modal; full identity and content; preview + inspector in edit |
| 1280 | same hierarchy without crowding |
| 1024 | bounded tablet landscape composition and ≥44px touch targets |
| 768 | single-column/stacked editing; no squeezed inspector |
| 390 | safe-area full-height sheet; reachable close and save above keyboard |
| 320 | wrapped names/identifier, stacked actions, no clipping or horizontal overflow |
| 200% zoom | single-column reading/editing, visible focus, no horizontal overflow |
| reduced motion | instant state changes; no banner/overlay/width tween dependence |

### 7.5 Checkpoint B gate — `PROFILE_REFINEMENT_GREEN`

Continue when:

- view and edit satisfy the visual requirements at every target;
- no technical/internal profile language remains in member-facing view;
- the avatar and banner treatments remain accessible;
- no dead edit-preview space or unreachable action remains;
- all profile state-machine behavior and authority tests remain green;
- no profile contract, writer, Resource lifecycle, or frozen Shape Contract change occurred.

---

## 8. Checkpoint C — member avatars, profile intent, and full certification

### 8.1 Safe real-avatar rendering

For every in-scope member surface:

- render the authorized Resource-backed picture only when availability is `available` and a sanctioned descriptor/authenticated gate path is present;
- keep initials for `absent`, `unavailable`, denied, withheld, malformed, or failed media;
- make the image circular with correct `object-fit` and focal point where the consumer contract carries it;
- increase the visual avatar enough to make an actual picture legible while preserving the accepted Channel Hub layout architecture and density;
- provide a ≥44px touch hit area even if the visible desktop circle is smaller;
- avoid layout shift while the image loads or fails;
- treat failed image decode/access as fallback, never as a broken-image icon or leaked error.

Never expose or persist:

- bucket name;
- object key/path;
- storage URL;
- public URL;
- signed URL/token;
- checksum;
- moderation reason;
- auth/user identity;
- policy internals;
- private profile fields.

The browser may receive the existing same-origin authenticated rendition-gate path. It may not construct or mint Resource access itself.

### 8.2 Avatar-triggered profile opening

- Use the existing Channel Hub profile intent and target identity.
- Make each eligible avatar a semantic button, or reuse the existing contained link/button contract if the row is already interactive.
- Avoid nested buttons and duplicate tab stops.
- Self avatar opens the self viewer-safe projection and exposes edit only when the server supplies self editability.
- Another member opens that member's safe projection with no content-edit controls.
- Owner/moderator actions remain server descriptors, not client-computed authority.
- Restricted/removed targets resolve to their authorized safe state or tombstone.
- Restore focus to the exact avatar trigger when the profile closes.
- If the triggering row disappears, restore to the nearest surviving owning region according to the existing focus contract.
- On rapid A → B selection, abort or suppress A's late response; A content may never render under B identity.

### 8.3 Query and request constraints

Prove:

- no Resource query per member inside People/roster/message projection;
- descriptors/gate identities are projected in the existing bounded member query or through one bounded batch, as current architecture permits;
- no request per React render;
- no request on hover;
- no polling;
- no duplicate profile projection on entering edit;
- same-target fresh reopen follows the existing reuse rule;
- avatar rendition failures do not trigger unbounded retry loops;
- post-save projection/roster refresh remains bounded exactly as the canonical controller specifies.

### 8.4 Security/adversarial requirements

Prove server-side or at the safe adapter boundary:

- unauthenticated, inactive, foreign-Verse, removed, and unauthorized viewers receive no protected media/content;
- client-spoofed role, relationship, availability, editable field, action, Resource id, or subaccount id grants nothing;
- an owner/moderator cannot edit another member's profile;
- foreign, removed, moderated, or unavailable Resource descriptors fail closed;
- unknown projection keys and unknown action ids are dropped;
- legacy strings never re-enter the canonical save shape;
- no raw/signed URL or private field reaches profile/member payloads or DOM;
- stale target responses are discarded;
- rejected save or media validation causes zero partial profile/Resource mutation.

### 8.5 Required browser/state evidence

Cover:

- self;
- owner viewing another member;
- moderator viewing another member;
- ordinary member;
- restricted viewer;
- removed target;
- complete profile;
- minimal profile;
- no banner;
- no avatar;
- no bio;
- no music;
- long display name;
- long identifier;
- long biography;
- loading;
- stale;
- offline with draft;
- withheld/unavailable media;
- transient profile failure;
- conflict;
- save failure;
- authority loss;
- reduced motion;
- keyboard-only interaction;
- exact focus restoration;
- real available image load with `complete === true` and `naturalWidth > 0`;
- initials fallback for absent and unavailable media.

Use safe same-origin test assets or controlled Resource fixtures. Do not use `data:` fixtures that the production-safe adapter rejects and then claim image coverage from a fallback screenshot.

### 8.6 Exit gate — `PROFILE_AVATAR_GREEN`

The sidecar is GREEN only when:

- profile view and edit refinements are complete;
- known available authorized avatars render in member surfaces;
- legitimate fallback states remain correct;
- avatar triggers open exact viewer-safe profiles and restore focus;
- query/request bounds are measured and green;
- privacy and authority negative proofs pass;
- every required viewport and state is usable and accessible;
- production build and bundle isolation pass;
- existing Channel Hub, profile, Resource Core, Command/member-action, and Design Studio boundaries remain green;
- frozen contract hash remains exact;
- no forbidden operation occurred.

---

## 9. Verification floor

Discover and run the repository's current canonical commands. At minimum include the current equivalents of:

### 9.1 Profile backend

- profile projection;
- profile save/CAS/idempotency;
- adversarial matrix;
- contract parity;
- model/RPC-only mutation contract;
- disposable PostgreSQL proof if the environment supports it.

If PostgreSQL cannot run, record the exact environment limitation. Do not silently label it passing. Because this sidecar should not alter the mutation authority, an environment-only skip may be non-blocking only when all changed backend paths are projection-only and the owning database proof was already green at the same source lineage.

### 9.2 Resource Core and Channel Hub backend

- Resource access/private-storage/moderation/cleanup/profile-media suites;
- Channel Hub context/People/member projection suites;
- same-Verse and foreign-Resource negative tests;
- explicit query-count/batch proof.

### 9.3 Frontend contracts

- profile contract/safe adapter;
- profile controller;
- profile editing/draft;
- profile request ledger;
- profile trigger registry/focus return;
- People/context/member consumers;
- Switchboard frontend contract floor.

### 9.4 Browser

- existing profile view and edit suites;
- new refinement and avatar-intent suite;
- all viewport/state/accessibility cases in §§7–8;
- axe or repository-standard equivalent with zero serious/critical violations;
- no horizontal overflow;
- no clipped focus ring;
- no unreachable close/save/action;
- actual image-load assertions, not screenshot inference alone.

### 9.5 Neighbor and build

- production frontend build;
- production bundle isolation;
- relevant Channel Hub Switchboard browser floor;
- Command/member moderation integration;
- Design Studio boundary/isolation tests sufficient to prove this sidecar did not alter it;
- targeted lint, syntax, and `git diff --check`.

Do not add overlapping test counts together as though they are unique. Report each suite clearly and identify overlap.

---

## 10. Changed-file discipline

Expected primary ownership:

- `rora-frontend/src/blocks/features/channel-hub/profile/**`;
- bounded Channel Hub People/member avatar consumers;
- existing profile-intent adapter/trigger registry;
- bounded backend profile/context projection code only if Checkpoint A proves it necessary;
- owning tests, new evidence directory, and one report.

Normally untouched:

- `rora-frontend/src/designStudio/**`;
- Design Studio backend, registries, Config Core, Shape Contract, presets, loader maps, and binding lifecycle;
- profile mutation SQL/RPC and migration files;
- Resource Core lifecycle/storage implementation unless a test-only fixture or existing narrow adapter requires a bounded correction;
- Command Panel architecture;
- Creator;
- global profile/account systems;
- Channel Hub breakpoint/layout architecture;
- owner parking/design documents.

If a normally untouched file must change, justify the exact owning seam before editing and prove that the change does not widen scope.

---

## 11. Required final report

Write one authoritative report under the repository's existing Channel Hub/Variant Layer report convention. Include:

1. Executive verdict: `PROFILE_AVATAR_GREEN`, `YELLOW`, or `RED`.
2. Branch, starting/final HEAD, and dirty-worktree ownership.
3. Mandatory sources read and any missing/audit-mismatch documents.
4. Checkpoint A source-backed profile/avatar consumer ledger.
5. Exact missing-avatar root cause.
6. Before/after profile view composition.
7. Before/after integrated edit composition.
8. Avatar safe-projection and authenticated rendition topology.
9. Profile intent and exact focus-return behavior.
10. Query/request ledger before and after, including N-member proof.
11. Privacy, authority, Resource, and adversarial results.
12. Responsive/accessibility matrix and evidence index.
13. Complete changed-file list and ownership justification.
14. Test ledger without double-counting overlapping invocations.
15. Existing tests changed, with why each change preserves or strengthens its invariant.
16. Fixed, partially fixed, deferred, and audit-mismatch findings.
17. Exact frozen contract hash before and after.
18. Explicit proof that L-001/L-002/L-003 and the completed Studio realignment remain intact.
19. Migration verdict.
20. Deployment/rollback posture.
21. Explicit no-operations statement covering commit, push, deploy, SQL, production access/mutation, binding, sealing, and Apply.

Create a new evidence directory. Do not overwrite accepted historic profile or Design Studio evidence.

---

## 12. Verdict rules

### `PROFILE_AVATAR_GREEN`

Use only when every §8.6 condition passes and no unresolved sidecar blocker remains.

### `YELLOW`

Use when the implementation is safe but incomplete, an environment prevents a required proof, a known available avatar still falls back, query bounds are not proven, or a hard-stop owner decision is required.

Do not call the sidecar GREEN merely because the visual profile looks good.

### `RED`

Use for any contract/hash drift, unsafe Resource/URL exposure, cross-Verse or private-profile leakage, authority widening, second writer/media owner, N+1 regression, lost draft, broken CAS/idempotency, inaccessible/unreachable UI, production mutation, or unexplained adjacent regression.

---

## 13. Final stop statement template

When and only when all gates are green, end with a statement equivalent to:

> **PROFILE_AVATAR_GREEN — the Channel Hub profile view and integrated editor are refined into a responsive, human profile experience; circular Resource-backed avatars render safely in every authorized member surface, legitimate fallback states remain intact, avatar triggers open the exact viewer-safe profile and restore focus, and projection/query bounds prevent N+1 behavior. The frozen Channel Hub Shape Contract and hash, completed Design Studio realignment, profile mutation authority, Resource Core lifecycle, privacy rules, and responsive Channel Hub architecture remain unchanged. No commit, push, deployment, migration, production mutation, binding operation, sealing operation, or Config Core Apply occurred.**

---

## 14. Fresh-chat execution message

The owner may paste this above the brief:

> Execute the attached Channel Hub Profile + Avatar UX Sidecar brief continuously in one run. This is the unfinished sidecar after the Global Design Studio realignment reached GREEN. Begin with the required source/query recon, record Checkpoint A, then continue automatically through profile refinement, safe real-avatar integration, and full certification as long as the work remains within the brief's bounded authority. Do not stop after recon to request a second go-ahead. Preserve the frozen Channel Hub contract/hash and the completed Design Studio diff. Do not commit, push, deploy, apply SQL, alter bindings, seal a Verse, or touch production. Return one authoritative report with the exact root cause, query topology, evidence, tests, and final verdict.

