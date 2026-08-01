# Phase 4A · Channel Hub · R8 — Switchboard Context Island + Inline Node Stream

**Date:** 2026-07-29
**Recipe / presentation:** `chat_community.channel_hub` · Switchboard (Direction A)
**Governing decision:** D-036 (`docs/variant-layer/DECISIONS.md`)
**Supersedes:** R7 (`phase-04a-channel-hub-r7-secondary-live-channel-dock-final-reconstruction-report.md`)
in full; the R3A clause that placed the context triggers in the stage masthead.

---

## 1. What changed and why

Owner direction, in three parts.

**a. The context surface becomes a two-part island stack.** The People / Material / Refer triggers
were in the stage masthead, while the surface they opened was a flush side column with no boundary of
its own. Trigger and surface read as unrelated chrome, and nothing on screen said *which channel* the
surface belonged to.

They are now one stack, aligned to a single shared inset:

- **Context island** (`.sbw-ctxisland`, in the domain mast) — a bordered group titled with the name
  of the channel it governs, holding the three triggers plus a dismiss control.
- **Dock island** (`.sbw-context`) — the surface itself, rounded on every corner and inset from the
  shell edges, sitting directly beneath the island that opens it.

Both are `--sbw-context-w` wide with `--sbw-island-inset` of outside margin, `box-sizing: border-box`
on each so their outer edges line up exactly. Verified identical at 1600 / 1440 / 1280 / 1024.

From **1000px up the mast is a single row** — identity on the left, presence/invite, then the island
on the right — so the identity band stops where the island starts instead of running edge to edge.
Below 1000px the two stack, because a 288px island beside identity leaves nothing for the Verse name.

The dock island is inset on **both** sides of its grid track, not just the outer one. Flush against
the stage, the stage surface and the masthead rule that terminates with it ran straight into the
island and framed the two as a single container; a gutter on the stage side is what makes it read as
a detached surface. It also carries `--sbw-shadow-lift` rather than the flat shadow.

**b. Selecting a channel re-scopes the stack instead of closing it.** The island title follows the
selection and the open panel re-loads for the newly selected channel.

**c. The R7 live dock is retired; the wall carries live activity inline.** Each readable node renders
a bounded stream of the channel's newest safe lines, so the wall shows every channel at once — more
than the dock showed for one. Cards gained a permanent border, a clickable unread marker on the
leading corner, and this order:

```
[unread]  # channel                      [policy]
          topic
          ● ▣▣▣  8 here                        5d     ← live status
          (pfp) sender   message                      ← stream, chrome-free
          (pfp) sender   message
          (pfp) sender   message
```

Live status sits **above** the stream: who is here and how fresh the channel is frames the
conversation you are about to read. The stream itself has no frame and no inset surface — it is part
of the card, and each line carries its sender's avatar mark and name so it reads as conversation
rather than as a text field.

The mast is 88px on the Floor and 95px with a channel open (single row, ≥1000px).

---

## 2. Cross-scope safety (the part that is easy to get wrong)

Keeping the surface open across a channel switch must never show the previous channel's content.

The guarantee is still the controller's: `createChannelHubContextController.bind()` clears every pane
snapshot on a scope change. The subtle part is **who re-opens**, and when.

React runs child effects before parent effects. `SwitchboardShell` is a child of `SwitchboardRuntime`,
and the controller is bound in the runtime. A shell-issued re-open on a channel switch would therefore
fire against the **old** scope and then be wiped by the re-bind — leaving the shell believing a pane
was open while the controller held a cleared, never-refilled snapshot.

So the shell no longer calls `open()` on scope change at all. It holds only display state. The runtime
owns a `requestedPane` and re-opens in an effect declared *after* `useChannelHubContextSystems`, keyed
on `(contextRoomId, contextChannelId, requestedPane)` — which in the same commit runs after the bind.

`switchboardContextMount.contract.mjs` asserts this ordering directly, so the trap cannot be
reintroduced silently.

Leaving the channel view (the Floor) still drops the surface outright: there is no channel scope for
People / Material / Reference to describe.

---

## 3. Read model — the new `recent` field

`switchboardWallSummary` v1 readable channels may now carry:

```
recent: [ { messageId, createdAt, safeText?, author? } ]   // max 3, oldest first
```

- Same safe shape and the same restriction rules as `latest`: a moderated or pending-review message
  degrades to the authorless, content-free `{ messageId, createdAt }` tombstone. The presentation
  renders that as "Message removed".
- `recent[last] === latest`. Absent when the channel has no safe messages — never fabricated.
- Bounded at 3 by both the backend zod contract and the frontend parser
  (`wallSummaryContract.js`); raising the depth requires raising both.
- Added to `LOCKED_CONTENT_KEYS` in `adapterContracts.js`: a locked placeholder can never carry one.

**The wall stays one aggregate read.** `recent` is built from `messagesByChannel`, which the service
already loads, and the single moderation lookup simply receives a wider (still bounded) id set —
`page × 3` ≤ 90 against a 500-row ceiling. The fixed eleven-model-call / fifteen-query production
shape is unchanged, and `channelHubWallSummaryContracts.mjs` still proves sparse and dense fixtures
issue identical calls.

---

## 4. Presentation notes worth keeping

- **The stream lives inside a `<button>`.** The node card is a button, whose content model is
  phrasing content only — so the stream is spans, not a list. A list element there would be invalid
  markup.
- **The stream window is `overflow: hidden`, not `auto`.** It is a glance surface inside a button; it
  must never become its own scroll target or swallow the wall's wheel. The node pins it to the newest
  line by assigning `scrollTop` (which still works under `overflow: hidden`) rather than
  `scrollIntoView`, so a card deep in the wall can never scroll the wall itself.
- **The unread marker is a sibling of the card button, not a child.** A button inside a button is
  invalid and breaks keyboard semantics. It is absolutely positioned on the corner, and the head row
  yields 22px of leading padding only while `[data-unread="true"]`.
- **Card height is deterministic.** The window is exactly `3 × --sbw-node-stream-row`, so a busy
  channel advances in place instead of growing its card. A quiet channel collapses it to one row:
  holding three empty rows open reads as a rendering failure, not as calm.
- **A tombstone gets no avatar.** It carries no author, and inventing a face for a removed message is
  exactly the fabrication the tombstone exists to prevent.
- **`box-sizing: border-box` is set explicitly** on `.sbw-node`, `.sbw-node-locked-inner`,
  `.sbw-ctxisland`, `.sbw-context` and `.sbw-mast`. The shell root imposes no global reset, and a
  `<div>` (unlike a `<button>`) does not default to border-box — the locked placeholder overflowed the
  wall until this was set, and `--sbw-mast-h` silently meant *content* height (117px actual for an
  88px token) until the mast got it too. The puck's vertical anchor is derived from that height, so
  the two must stay honest together.
- **The close animation keeps the pane mounted.** `[data-context-phase="closing"]` renders the island
  for `CONTEXT_EXIT_MS` (240ms) while it animates out and the stage reclaims the width. At ≥1300px the
  context grid track is always present and animates `0px ↔ width`; a track-*count* change would not
  interpolate, which is why the closed state is a zero-width track rather than a removed one.
- **Focus return waits for the exit.** A modal pane makes the mast inert while it is on screen, so
  returning focus to the trigger mid-exit would silently land on `<body>`. The shell defers it to the
  `contextPhase === "none"` transition.
- **The global Command puck has a reserved slot, and it moves with the composition.** The puck is
  `position: fixed`, so it cannot read `--sbw-*` (those are scoped to `.sbw`) and its offsets are
  resolved by hand in `selfVerseCommandLauncher.css` under the **same 1000px boundary** the mast uses:

  | mast | slot | puck anchor |
  | --- | --- | --- |
  | stacked (<1000px) | identity band's end inset | `top: 6px; right: 16px` |
  | single row (≥1000px) | gap between identity and island | `top: 23px; right: 319px` |

  `319 = island inset (14) + island width (288) + half the free gutter (17)`, and
  `23 = (mast 95 − puck 48) / 2`. That leaves 17px of clear space on each side of the puck, verified
  against measured geometry. An *expanded* puck grows leftward (it is `right`-anchored) and its
  collapse control is the rightmost child, so nothing ever grows toward the island. Changing
  `--sbw-island-inset`, `--sbw-context-w`, `--sbw-mast-launcher-gutter` or `--sbw-mast-h` means
  changing those two offsets with them.

---

## 5. Unread acknowledgement

The marker emits `MARK_READ`; the shell writes nothing. `SwitchboardRuntime` routes it to the existing
owner (`verseNav.markChannelRead` → `POST /verses/:id/channels/:channelId/read`) and records a local
ack. The ack only suppresses the marker until a wall page whose `generatedAt` is later than the ack
lands, at which point the server's count is authoritative again and the ack is retired. Acks are
cleared on scope change, so the map stays bounded.

---

## 6. Removed

Frontend, deleted outright:

- `switchboard/SwitchboardLiveDock.jsx`, `switchboard/switchboard.dock.css`
- `runtime/dock/` (controller, transport, hook, contract + its three contract tests)
- `contracts/fixtures/dockScenes.js` and `contracts/__tests__/dockScenes.contract.mjs`
- the per-node `Dock` control, the shell's dock props / capability probing / `data-dock` state, the
  `r7-dock` harness rows, and the `--sbw-dock-w` token.

**Deliberately left in place:** the backend `channelHub/dock/` service and its `GET` route, plus the
`DOCK_CHANNEL` entry in the shared intent vocabulary. The route is now unused by any client; removing
it is a separate, independently-testable cleanup and was not in scope here. `DOCK_CHANNEL` stays
because it is part of frozen contract enums on both sides.

---

## 7. Verification

| Suite | Result |
| --- | --- |
| `backend-logic/tests/channelHub*.mjs` (24 node suites) | pass |
| `backend-logic` vitest channel-hub suites (3 files, 75 tests) | pass |
| frontend `channel-hub/**/*.contract.mjs` (26 suites) | pass |
| `designStudioSwitchboardPresetCatalog.mjs`, `switchboardPresetPreview.contract.mjs` | pass |
| `eslint src/blocks/features/channel-hub` | clean |
| `vite build` | pass |

New backend coverage in `channelHubWallSummaryContracts.mjs`: stream bounds + ordering + `latest`
identity, moderated-entry tombstone degradation, and omission when a channel has no safe messages.

Contract tests updated for the new topology: `switchboardContextMount.contract.mjs` now asserts the
trigger group lives in the mast (and *not* in the stage), and asserts the re-open-after-rebind
ordering described in §2.

Visual evidence captured from the R1B fixture harness at 1600 / 1440 / 1280 / 1024 / 768 / 390 / 320,
including the Floor, the docked and floating island bands, the mid-close frame, long names, the
removed/restricted stream tombstone, and the private-outsider locked placeholder.

---

## 8. Known follow-ups

1. The Playwright visual specs (`switchboard-r3a.spec.ts`, `switchboard-r3b.spec.ts`) and the stored
   evidence PNGs under `phase-04a-channel-hub-r*-evidence/` still describe the pre-R8 composition
   (stage-masthead triggers, the live dock). They need a re-baseline.
2. The backend live-dock route is dead code pending the cleanup noted in §6.
3. The mast is 88px on the Floor and 95px with a channel open (≥1000px); below 1000px it stacks and
   the step is larger. The step is deliberate — the island is what makes the mast taller — but it is
   a visible layout shift on channel open.
4. `selfVerseCommandLauncher.css` now carries hand-resolved Switchboard geometry (see §4). Nothing
   enforces that those two offsets track the tokens they were derived from; a token change that
   forgets them puts the puck back on the island's controls.
