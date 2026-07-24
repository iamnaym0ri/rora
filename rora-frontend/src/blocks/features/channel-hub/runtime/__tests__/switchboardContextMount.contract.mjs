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
const shell = read("switchboard/SwitchboardShell.jsx");
const stage = read("switchboard/SwitchboardStage.jsx");
const pane = read("switchboard/SwitchboardContextPane.jsx");
const peopleView = read("switchboard/SwitchboardPeopleView.jsx");
const materialView = read("switchboard/SwitchboardMaterialView.jsx");
const referenceView = read("switchboard/SwitchboardReferenceView.jsx");
const states = read("switchboard/SwitchboardContextStates.jsx");
const adapter = read("switchboard/contextPresentationAdapter.js");
const controlAdapter = read("runtime/context/contextControlAdapter.js");

const views = [peopleView, materialView, referenceView, states, adapter, pane, stage].join("\n");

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
check(!views.includes("setInterval") && !views.includes("setTimeout"), "context presentation adds no poller/timer refresh");
check(!adapter.includes("atob") && !adapter.includes("btoa") && !adapter.includes("JSON.parse"), "the adapter never decodes/constructs an opaque cursor");

// 4 — one contextual surface owner; controller drives open/close; scope safety
check(runtime.includes("context={contextForShell}"), "the runtime passes one context object to the shell");
check(shell.includes("actions?.open?.(id)") && shell.includes("actions?.close?.()"), "the shell drives the one controller open/close from its single surface owner");
check(shell.includes("channelChanged") && shell.includes("setOpenContext(null)"), "the shell closes/clears the surface on scope change (no stale cross-scope content)");
check((pane.match(/SwitchboardContextPane/g) || []).length >= 1 && shell.includes("<SwitchboardContextPane"), "exactly one contextual surface owner (SwitchboardContextPane)");

// 5 — focus + keyboard discipline lives at the surface owner
check(pane.includes('e.key === "Escape"') && pane.includes("closeRef.current.focus()"), "Escape closes and focus enters the surface");
check(shell.includes("returnFocusRef") && shell.includes("el.focus"), "closing restores focus to the initiating trigger");
check(stage.includes("aria-expanded={active}"), "context triggers expose expanded/selected state");

// 6 — legacy fallback for the R3 standalone harness is preserved in the views
check(peopleView.includes("Legacy R3 standalone-harness path"), "People view preserves the legacy envelope path");
check(materialView.includes("Legacy R3 standalone-harness path"), "Material view preserves the legacy envelope path");
check(referenceView.includes("Legacy R3 standalone-harness path"), "Reference view preserves the legacy envelope path");

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) { process.stderr.write(`${failures.join("\n")}\n`); process.exit(1); }
