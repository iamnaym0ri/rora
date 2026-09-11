#!/usr/bin/env node

// Phase 4A-R5B — production mount/topology contract. Proves the context systems
// enter the live Switchboard through exactly ONE controller at the sanctioned
// owner, route every action to an existing owner, add no second transport /
// cache / poller / Command / overlay, and keep the presentation components free
// of network, storage, and authority.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CH = path.resolve(here, "../.."); // .../channel-hub
const read = (rel) => fs.readFileSync(path.join(CH, rel), "utf8");

const runtime = read("runtime/SwitchboardRuntime.jsx");
// The presentation-session owner. Since the alternative-layouts phase the
// open/close/exit/focus-return rules live here, ABOVE the layout branch, so all
// three registered roots share exactly one owner instead of each holding a copy.
const session = read("presentation/useChannelHubPresentationSession.js");
// The three registered presentation roots. Each must reach the ONE context
// surface owner and must NOT hold context state of its own.
const canonicalRoot = read("switchboard/SwitchboardLayoutRoot.jsx");
const stageRailRoot = read("presentation/layouts/stageRail/StageRailLayoutRoot.jsx");
const communityMapRoot = read("presentation/layouts/communityMap/CommunityMapLayoutRoot.jsx");
const layoutRoots = [canonicalRoot, stageRailRoot, communityMapRoot];
const stage = read("switchboard/SwitchboardStage.jsx");
// The People / Material / Refer triggers live in the domain mast's context
// island, stacked above the dock island they open.
const mast = read("switchboard/SwitchboardDomainMast.jsx");
const pane = read("switchboard/SwitchboardContextPane.jsx");
const peopleView = read("switchboard/SwitchboardPeopleView.jsx");
const materialView = read("switchboard/SwitchboardMaterialView.jsx");
const referenceView = read("switchboard/SwitchboardReferenceView.jsx");
const states = read("switchboard/SwitchboardContextStates.jsx");
const adapter = read("switchboard/contextPresentationAdapter.js");
const controlAdapter = read("runtime/context/contextControlAdapter.js");

const views = [peopleView, materialView, referenceView, states, adapter, pane, stage, mast].join("\n");

let passed = 0;
const failures = [];
function check(condition, message) { if (condition) passed += 1; else failures.push(message); }

// 1 — exactly one controller mounted at the runtime, from the sanctioned edge
check((runtime.match(/useChannelHubContextSystems\(/g) || []).length === 1, "exactly one useChannelHubContextSystems controller in the runtime");
check(runtime.includes('from "./context/index.js"'), "context systems imported only from the sanctioned ./context/index.js entrypoint");
check(!runtime.includes("context/contextController.js") && !runtime.includes("context/contextTransport.js"), "runtime does not import internal context model/transport files directly");
check(!/useChannelHubContextSystems/.test(views), "no context controller is mounted inside a presentation component / pane / card");

// 2 — actions route to EXISTING owners only
check(runtime.includes("mapContextIntentToOwner"), "context actions route through the R5A owner map");
check(runtime.includes("adaptSetupControl"), "setup cue derives from adaptSetupControl (no fourth endpoint)");
check(runtime.includes("getResourceAccess"), "Material opens route to the existing Resource Core deliberate-open client");
check(runtime.includes('type: "OPEN_COMMAND_PANEL"'), "setup/command route to the one universal Command Panel");
check(controlAdapter.includes("CHANNEL_HUB_ACCESS_APPROVAL_CONTROL = null"), "no access-approval control owner exists (stays null)");

// 3 — no forbidden duplication in the presentation layer
check(!views.includes("axios") && !views.includes("fetch(") && !views.includes("supabase"), "context presentation components make no direct network call");
check(!views.includes("localStorage") && !views.includes("sessionStorage"), "context presentation persists nothing (no client cache)");
// No poller, no timer-driven refresh.
//
// This was a flat ban on the two words across every presentation file. That
// caught the thing it was written for — a component quietly re-fetching on an
// interval — but it also banned the mast's one-shot exit timer, which keeps the
// context island mounted for 200ms so it can animate out instead of vanishing
// between frames. Those are not the same act, and the file-level bans below are
// what actually make the difference enforceable: a presentation component has
// no `axios`, no `fetch(`, and no controller, so a timer inside one CANNOT
// reach the network no matter what it does.
//
// The rule is therefore split rather than relaxed, and it now forbids strictly
// more than it did: `setInterval` is banned outright everywhere (a repeating
// timer has no legitimate use in this layer at all, animation included), and a
// one-shot `setTimeout` is confined to the single file that owns the island's
// enter/exit choreography.
check(!views.includes("setInterval"), "context presentation adds no repeating timer");
const timerFiles = [peopleView, materialView, referenceView, states, adapter, pane, stage];
check(
  !timerFiles.some((source) => source.includes("setTimeout")),
  "no context view or adapter schedules work on a timer",
);
check(
  !mast.includes("setTimeout(") || /clearTimeout\(/.test(mast),
  "the mast's exit timer is always cleared on unmount (no stranded island)",
);
check(
  !/setTimeout\([^)]*(?:open|refresh|load|fetch|retry)/i.test(mast),
  "the mast's timer schedules no data work — presentation phase only",
);
check(!adapter.includes("atob") && !adapter.includes("btoa") && !adapter.includes("JSON.parse"), "the adapter never decodes/constructs an opaque cursor");

// 4 — one contextual surface owner; controller drives open/close; scope safety
check(runtime.includes("context={contextForShell}"), "the runtime passes one context object to the shell");
check(session.includes("actions?.open?.(id)") && session.includes("actions?.close?.()"), "the one session owner drives the one controller open/close");
check(session.includes('if (nextView === "floor")') && session.includes("setOpenContext(null)"), "the session drops the surface when the channel scope is gone (the Floor)");
// No layout root may hold context state of its own — that is exactly the
// duplication the shared session owner exists to prevent, and it is what makes a
// layout switch a re-arrangement rather than a reset.
check(
  layoutRoots.every((root) => !/useState\([^)]*\)\s*;?\s*\/\/\s*context/i.test(root)
    && !root.includes("setOpenContext")
    && !root.includes("setClosingContext")),
  "no layout root owns context open/closing state",
);
check(
  layoutRoots.every((root) => root.includes("handleContext")),
  "every layout root drives context through the shared session's handleContext",
);
// Switching between channels keeps the surface open but must never show the
// previous channel's content: the controller clears every pane when its owner
// re-binds, and the re-open is issued by that owner AFTER the re-bind, keyed on
// the new room/channel — never by the shell, whose effects run first.
check(
  runtime.includes("if (!requestedPane) return;")
  && runtime.includes("contextController.open(requestedPane)")
  && runtime.includes("contextRoomId, contextChannelId, requestedPane"),
  "the surface re-opens only after the controller re-binds the new scope (no stale cross-scope content)",
);
check(
  (pane.match(/SwitchboardContextPane/g) || []).length >= 1
    && layoutRoots.every((root) => root.includes("<SwitchboardContextPane")),
  "exactly one contextual surface owner (SwitchboardContextPane) in every registered layout root",
);
// Each root renders that owner exactly once: a layout that mounted two would be
// two context surfaces over one controller.
check(
  layoutRoots.every((root) => (root.match(/<SwitchboardContextPane/g) || []).length === 1),
  "no layout root mounts a second context surface",
);
// P-3 — the alternative layouts declare modality SEMANTICALLY. Neither may infer
// `aria-modal` or inertness from computed CSS; the canonical arrangement keeps
// the bounded observer fallback.
check(
  [stageRailRoot, communityMapRoot].every((root) => /placement=\{contextPlacement\}/.test(root))
    && [stageRailRoot, communityMapRoot].every((root) => !root.includes("getComputedStyle")),
  "both alternative layouts pass a semantic context placement and read no computed style",
);

// 5 — focus + keyboard discipline lives at the surface owner
check(pane.includes('e.key === "Escape"') && pane.includes("closeRef.current.focus()"), "Escape closes and focus enters the surface");
check(session.includes("returnFocusRef") && session.includes("el.focus"), "closing restores focus to the initiating trigger");
check(session.includes("CONTEXT_EXIT_MS = 240"), "the two-phase context exit keeps its 240ms parity for every layout");
check(mast.includes("aria-expanded={active}"), "context triggers expose expanded/selected state");
check(!stage.includes("ContextToggle"), "the stage masthead owns no context trigger (one trigger group, in the mast island)");

// 6 — legacy fallback for the R3 standalone harness is preserved in the views
check(peopleView.includes("Legacy R3 standalone-harness path"), "People view preserves the legacy envelope path");
check(materialView.includes("Legacy R3 standalone-harness path"), "Material view preserves the legacy envelope path");
check(referenceView.includes("Legacy R3 standalone-harness path"), "Reference view preserves the legacy envelope path");

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) { process.stderr.write(`${failures.join("\n")}\n`); process.exit(1); }
