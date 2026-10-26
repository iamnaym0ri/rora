#!/usr/bin/env node
// Command Panel V2 — Phase 0. THE EXECUTION CONTRACT SUITE.
// ---------------------------------------------------------------------------
//   node tests/commandPanelExecution.contract.mjs
//
// The freeze suite next door proves the command SURFACE did not drift. This one
// proves the things Phase 0 added actually hold, and every assertion here is
// written so that reverting its repair turns it red.
//
// Deliberately pure: no network, no database, no browser. The three properties
// this cannot reach — a live listener at dispatch time, real focus movement, and
// the backend authority hop — are covered by the browser spec
// (`rora-frontend/tests/visual/commandPanelExecution.spec.js`) and named as
// gaps in the phase report §J.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../..");
const FRONTEND = (p) => resolve(REPO_ROOT, "rora-frontend/src", p);
const BACKEND = (p) => resolve(REPO_ROOT, "backend-logic", p);
const read = (p) => readFileSync(p, "utf8");

let passed = 0;
const failures = [];
function assert(label, ok) {
  if (ok) { passed += 1; return; }
  failures.push(label);
}
function section(name) { return (label, ok) => assert(`[${name}] ${label}`, ok); }

// ── 1. The result contract ──────────────────────────────────────────────────
{
  const t = section("result");
  const mod = await import(pathToFileURL(FRONTEND("commands/commandResult.js")).href);
  const S = mod.COMMAND_RESULT_STATE;

  t("declares exactly the six states the brief names", (() => {
    const want = ["completed", "partially_applied", "failed", "unavailable", "cancelled", "accepted"].sort();
    return JSON.stringify(Object.values(S).sort()) === JSON.stringify(want);
  })());

  // THE CENTRAL INVARIANT. A handler that returns nothing must not be promoted
  // to success — that is the pre-Phase-0 lie rebuilt one layer in.
  const fromUndefined = mod.normalizeCommandResult(undefined, { commandId: "x", intent: "Y" });
  t("an undefined return becomes `failed`, never `completed`", fromUndefined.state === S.FAILED);
  t("an undefined return carries a machine reason", !!fromUndefined.reason);
  t("an undefined return carries a user-facing message", !!fromUndefined.message);

  const fromGarbage = mod.normalizeCommandResult({ ok: true }, { commandId: "x", intent: "Y" });
  t("an untyped object return becomes `failed`", fromGarbage.state === S.FAILED);

  // Reason and message are REQUIRED for the three attention states. A result
  // that says "unavailable" with no reason is not usable by anything.
  for (const make of [
    () => mod.unavailable(null, null),
    () => mod.failed(null, null),
    () => mod.partiallyApplied({ applied: ["a"], notApplied: ["b"] }),
  ]) {
    const r = mod.normalizeCommandResult(make(), { commandId: "c", intent: "I" });
    t(`${r.state} is never emitted without a reason`, !!r.reason);
    t(`${r.state} is never emitted without a message`, !!r.message);
  }

  const partial = mod.normalizeCommandResult(
    mod.partiallyApplied({ applied: ["saved"], notApplied: ["removed"] }),
    { commandId: "c", intent: "I" },
  );
  t("partially_applied carries what succeeded", Array.isArray(partial.applied) && partial.applied.length === 1);
  t("partially_applied carries what did not", Array.isArray(partial.notApplied) && partial.notApplied.length === 1);
  t("only partially_applied carries applied/notApplied",
    mod.normalizeCommandResult(mod.completed(), { commandId: "c", intent: "I" }).applied === undefined);

  t("every result carries a correlation id",
    !!mod.normalizeCommandResult(mod.completed(), { commandId: "c", intent: "I" }).correlationId);
  t("correlation ids are distinct per execution", mod.mintCorrelationId() !== mod.mintCorrelationId());

  t("`accepted` defaults focus to the destination",
    mod.normalizeCommandResult(mod.accepted(), { commandId: "c", intent: "I" }).focus === "destination");
  t("`failed` defaults focus back to the trigger",
    mod.normalizeCommandResult(mod.failed("r", "m"), { commandId: "c", intent: "I" }).focus === "restore");
}

// ── 2. The handler registry ─────────────────────────────────────────────────
{
  const t = section("registry");
  const reg = await import(pathToFileURL(FRONTEND("commands/commandHandlerRegistry.js")).href);
  const surface = JSON.parse(read(resolve(HERE, "commandPanelFreeze/frozen/intent-surface.json")));
  const inventory = JSON.parse(read(resolve(HERE, "commandPanelFreeze/frozen/command-inventory.json")));

  const armIntents = new Set(surface.arms.flatMap((a) => a.intents));
  const registered = new Set(reg.registeredIntents());

  // COMPLETENESS, both ways. An arm added to verseNav without a registry entry
  // becomes unreachable from the panel — or, worse, reachable from a manifest
  // with no policy attached. A registry entry with no arm is a dangling
  // allowlist.
  const armsNotRegistered = [...armIntents].filter((i) => !registered.has(i));
  const registeredWithNoArm = [...registered].filter((i) => !armIntents.has(i));
  t(`every handler arm is registered (missing: ${armsNotRegistered.join(", ") || "none"})`, armsNotRegistered.length === 0);
  t(`every registered intent has an arm (dangling: ${registeredWithNoArm.join(", ") || "none"})`, registeredWithNoArm.length === 0);
  t(`the registry covers all ${surface.caseCount} case labels`, registered.size === surface.caseCount);

  // THE ALLOWLIST. Every intent a command row emits must be panel-executable,
  // and nothing beyond the panel arms may be.
  const commandIntents = new Set(inventory.commands.map((c) => c.intent));
  const notExecutable = [...commandIntents].filter((i) => !reg.isPanelExecutable(i));
  t(`every command-reachable intent is panel-executable (blocked: ${notExecutable.join(", ") || "none"})`,
    notExecutable.length === 0);

  // The injection seam. `manifestCommands` rows are the only ones not authored
  // in this repository; the registry is what bounds them.
  t("an unregistered intent is not panel-executable", !reg.isPanelExecutable("TOTALLY_MADE_UP_INTENT"));
  t("an unregistered intent is not registered at all", !reg.isRegisteredIntent("TOTALLY_MADE_UP_INTENT"));
  t("a registered NON-panel intent is refused at the panel boundary",
    reg.isRegisteredIntent("ARCHIVE_CHANNEL") && !reg.isPanelExecutable("ARCHIVE_CHANNEL"));
  t("EXIT_VERSE is registered but not panel-executable",
    reg.isRegisteredIntent("EXIT_VERSE") && !reg.isPanelExecutable("EXIT_VERSE"));

  // H09 — the split. These two shared one arm; approval always 409s and denial
  // works, so they were the two outcomes that most needed to differ.
  const armWithBoth = surface.arms.find(
    (a) => a.intents.includes("APPROVE_ACCESS_REQUEST") && a.intents.includes("DENY_ACCESS_REQUEST"),
  );
  // SR-TEST-INH-01 (turn 29), restated with evidence: H09's split guarded
  // "approval always 409s". Approval was repaired (Stage 1 channel grants,
  // approve_channel_access_request_v1; proven on postgres:17, panel writes
  // X4/X5), and both decisions now share ONE arm that sends the decision.
  t("APPROVE_ACCESS_REQUEST and DENY_ACCESS_REQUEST share one deciding arm (H09 superseded: approval works)", Boolean(armWithBoth));

  // H10 — the arm that did not exist.
  t("REFRESH_VERSE_MEMBERS has a handler arm", armIntents.has("REFRESH_VERSE_MEMBERS"));
  t("REFRESH_VERSE_MEMBERS is registered", reg.isRegisteredIntent("REFRESH_VERSE_MEMBERS"));
  t("no emitted intent is left without a case",
    Array.isArray(surface.emittedIntentsWithoutCase) && surface.emittedIntentsWithoutCase.length === 0);

  // Every panel handler declares a destination shape, and every shape declares
  // its minimum observable guarantee.
  const shapes = new Set(Object.values(reg.DESTINATION_SHAPE));
  const badShape = Object.entries(reg.PANEL_HANDLERS).filter(([, h]) => !shapes.has(h.shape));
  t(`every panel handler declares a known shape (bad: ${badShape.map((e) => e[0]).join(", ") || "none"})`,
    badShape.length === 0);
  const ungoverned = [...shapes].filter((s) => !reg.SHAPE_GUARANTEE[s]);
  t(`every shape declares an observable guarantee (missing: ${ungoverned.join(", ") || "none"})`,
    ungoverned.length === 0);
}

// ── 3. Confirmation at the boundary ─────────────────────────────────────────
{
  const t = section("confirmation");
  const conf = await import(pathToFileURL(FRONTEND("commands/commandConfirmation.js")).href);
  const reg = await import(pathToFileURL(FRONTEND("commands/commandHandlerRegistry.js")).href);

  const actions = Object.values(conf.DESTRUCTIVE_ACTION);
  const noCopy = actions.filter((a) => !conf.destructiveActionPrompt(a, { displayName: "X" }));
  t(`every destructive action has prompt copy (missing: ${noCopy.join(", ") || "none"})`, noCopy.length === 0);

  // Refusing an unknown action is the safe direction: a destructive path that
  // forgets to register its copy must not become an UNCONFIRMED path.
  t("an unknown action has no prompt", conf.destructiveActionPrompt("not.an.action") === null);
  t("an unknown action is refused, not waved through", await conf.confirmDestructive("not.an.action") === false);
  // No `window.confirm` here (this is Node), so a real action is also refused —
  // which is the point: a non-interactive caller cannot perform a destructive
  // write by virtue of having no UI.
  t("a real action with no confirm channel is refused",
    await conf.confirmDestructive(conf.DESTRUCTIVE_ACTION.MEMBER_BAN, { displayName: "X" }) === false);

  // THE AUTHORING PASS. `design:reset` is the one first-party row that itself
  // performs destructive state replacement.
  const reset = reg.resolveConfirmation({ intent: "RESET_DESIGN_TO_DEFAULT" });
  t("RESET_DESIGN_TO_DEFAULT requires confirmation", reset.required === true);
  t("RESET_DESIGN_TO_DEFAULT is marked danger", reset.danger === true);
  t("RESET_DESIGN_TO_DEFAULT names its confirmation action",
    reset.action === conf.DESTRUCTIVE_ACTION.DESIGN_RESET);

  // Opening a composer is not dangerous — the rule has to exclude as well as
  // include, or "everything is dangerous" makes the flag meaningless.
  for (const intent of ["READER_RUNTIME_ACTION", "OPEN_COMMAND_PANEL", "OPEN_MEMBER_LIST", "OPEN_INVITE_SHEET"]) {
    t(`${intent} does not require confirmation`, reg.resolveConfirmation({ intent }).required === false);
  }

  // THE MANIFEST SEAM. A row may RAISE confirmation; it may never lower it.
  t("a manifest row can raise confirmation on a benign intent",
    reg.resolveConfirmation({ intent: "OPEN_MEMBER_LIST", requiresConfirmation: true }).required === true);
  t("a manifest row CANNOT lower confirmation on a destructive intent",
    reg.resolveConfirmation({ intent: "RESET_DESIGN_TO_DEFAULT", requiresConfirmation: false }).required === true);

  // The nested destructive controls the recon found unconfirmed. Asserted
  // against the real component source, because that is where the omission was.
  const memberSurface = read(FRONTEND("blocks/features/commandPanelMembersSection.jsx"));
  const controlSurface = read(FRONTEND("blocks/features/commandPanelControlSurface.jsx"));
  const catalog = read(BACKEND("verseArch/templateCompiler/diversityCatalog.cjs"));
  const sheet = read(FRONTEND("blocks/features/actionSheetBlock.jsx"));
  // VERSE-B6S2 CP03-FREEZE-04: the members task pages replaced the shared
  // MEMBER_CONFIRMATION map with an in-page review step. The property is the
  // same (no member action is sent without asking), so either shape passes, and
  // the review step is read strictly: every action opens the action page, whose
  // only button for an action is "Review change" (setConfirm), and the request
  // leaves only from the confirm step. The note page (not an action) saves
  // directly. Two submit call sites in total, or the check fails.
  const memberGovernance = existsSync(FRONTEND("commands/memberGovernance.js")) ? read(FRONTEND("commands/memberGovernance.js")) : "";
  const memberReviewStep = (src) => /onClick=\{\(\) => page === 'note' \? submit\(\) : setConfirm\(true\)\}/.test(src)
    && /\{confirm && <>[\s\S]{0,700}?onClick=\{submit\}/.test(src)
    && /available\.map\(action => [\s\S]{0,300}?setPage\('action'\)/.test(src)
    && [...src.matchAll(/\bsubmit\(\)|onClick=\{submit\}/g)].length === 2;
  const reviewed = (action) => memberReviewStep(memberSurface)
    && new RegExp(`\\b${action}: '`).test(memberGovernance.split("export const memberActionLabels")[1]?.split("};")[0] || "");
  t("member kick is confirmed", /kick:\s*DESTRUCTIVE_ACTION\.MEMBER_KICK/.test(memberSurface) || reviewed("kick"));
  t("member ban is confirmed", /ban:\s*DESTRUCTIVE_ACTION\.MEMBER_BAN/.test(memberSurface) || reviewed("ban"));
  t("member mute is confirmed", /mute:\s*DESTRUCTIVE_ACTION\.MEMBER_MUTE/.test(memberSurface) || reviewed("mute"));
  t("member set-role is confirmed", /set_role:\s*DESTRUCTIVE_ACTION\.MEMBER_SET_ROLE/.test(memberSurface) || reviewed("set_role"));
  // A true absence still fails: a direct submit, or a third send path.
  t("the review-step reading still catches a member action sent without asking",
    !memberReviewStep(memberSurface.replace("page === 'note' ? submit() : setConfirm(true)", "submit()"))
      && !memberReviewStep(`${memberSurface}\n<button onClick={submit}>Remove</button>`)
      && !reviewed("promote"));
  t("moderation remove-target is confirmed",
    /confirm:\s*['"]moderation\.remove_target['"]/.test(catalog)
      && /await confirmDestructive\(confirm/.test(controlSurface));
  t("room archive is confirmed through the boundary", sheet.includes("DESTRUCTIVE_ACTION.ROOM_ARCHIVE"));
  t("member moderation no longer submits without asking",
    /const confirmation = MEMBER_CONFIRMATION\[action\]/.test(memberSurface) || memberReviewStep(memberSurface));

  const nav = read(FRONTEND("verseNav.jsx"));
  t("channel archive is confirmed through the boundary", nav.includes("DESTRUCTIVE_ACTION.CHANNEL_ARCHIVE"));
  const resources = read(FRONTEND("blocks/features/commandPanelResourcesSection.jsx"));
  for (const a of ["RESOURCE_ARCHIVE", "RESOURCE_DELETE", "RESOURCE_DETACH"]) {
    t(`resource ${a} is confirmed through the boundary`, resources.includes(`DESTRUCTIVE_ACTION.${a}`));
  }
}

// ── 4. The executor ordering ────────────────────────────────────────────────
{
  const t = section("executor");
  const panel = read(FRONTEND("blocks/features/commandPanelBlock.jsx"));

  // THE ORDERING CHANGE. Before: `close()` was the first statement of
  // runCommand. That is why every outcome looked the same.
  const run = panel.slice(panel.indexOf("const runCommand = useCallback("));
  const body = run.slice(0, run.indexOf("const onKeyDown"));
  t("runCommand awaits the handler", /await emitIntent\(/.test(body));
  t("runCommand no longer closes before dispatching",
    body.indexOf("await emitIntent(") < body.indexOf("if (!keepOpen && !result.ownsOverlay) close();") || !/close\(\);\s*\n\s*if \(typeof window/.test(body));
  t("the close is conditional on ownsOverlay", /!result\.ownsOverlay\) close\(\)/.test(body));
  // VERSE-B6S2 CP03 (android 86a9781b): the handler's raw result may first be
  // classified by intentOutcome (C6-S2-RS); it is still normalized, with the
  // same identity, on every path. Only that exact wrapping is accepted.
  t("every path normalizes into a typed result", /normalizeCommandResult\((?:intentOutcome\(raw\)|raw), identity\)/.test(body));
  t("every path reports", /reportCommandResult\(result\)/.test(body));
  t("an unregistered intent fails visibly", /isPanelExecutable\(cmd\.intent\)/.test(body));
  t("a thrown handler becomes a typed failure", /COMMAND_REASON\.HANDLER_THREW/.test(body));
  t("declining confirmation keeps the panel open", /\{ keepOpen: true \}/.test(body));
  t("focus is restored or handed to a named fallback",
    /restoreCommandTrigger\(\)/.test(body) && /focusCommandLauncher\(\)/.test(body));
  t("the trigger is captured inside the click", /captureCommandTrigger\(\)/.test(body));

  // The unlistened telemetry event is gone; the result signal replaced it.
  t("the unlistened `execute` telemetry event is gone",
    !panel.includes("rora:command-panel:execute"));
  const reporter = read(FRONTEND("commands/commandResultReporter.jsx"));
  t("the result signal fires after the outcome is known",
    reporter.includes("rora:command-panel:result"));
  // SR-TEST-INH-01 (turn 29), restated with evidence: since dfbf64d8 (1 Sep)
  // toast timing follows Main's global four-second contract, and attention
  // outcomes travel in the result signal for the mounted surface (Stage 2:
  // errors in place). The old `duration: Infinity` pin is obsolete.
  t("attention outcomes are flagged in the result signal for the mounted surface", /needsAttention: resultNeedsAttention\(result\)/.test(reporter));
  t("results are stamped for browser assertion", /data-state=\{result\.state\}/.test(reporter));
}

// ── 5. Runtime dispatch acknowledgement (the headline silent failure) ───────
{
  const t = section("runtime-ack");
  const bridge = await import(pathToFileURL(FRONTEND("commands/runtimeEventBridge.js")).href);

  // Simulate the browser's synchronous dispatch semantics, which is what makes
  // the acknowledgement race-free.
  const listeners = new Map();
  globalThis.window = {
    addEventListener: (n, h) => { listeners.set(n, [...(listeners.get(n) || []), h]); },
    removeEventListener: (n, h) => { listeners.set(n, (listeners.get(n) || []).filter((x) => x !== h)); },
    dispatchEvent: (evt) => { for (const h of listeners.get(evt.type) || []) h(evt); return true; },
  };
  globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };

  // NO LISTENER — the exact defect. The wall is on another route.
  const unmounted = bridge.dispatchRuntimeWindowAction("rora:test-action", { action: "new-work" });
  t("an unmounted runtime reports NOT handled", unmounted.handled === false);
  t("an unmounted runtime names the reason", unmounted.reason === "no_listener");

  // A mounted listener that recognises the action.
  const mounted = (e) => { if (e.detail.action === "new-work") bridge.acknowledgeRuntimeAction(e, "TestHost"); };
  globalThis.window.addEventListener("rora:test-action", mounted);
  const ok = bridge.dispatchRuntimeWindowAction("rora:test-action", { action: "new-work" });
  t("a mounted runtime reports handled", ok.handled === true);
  t("a mounted runtime identifies itself", ok.by === "TestHost");

  // MOUNTED BUT CANNOT DO IT. This must NOT read as success — it is the second
  // way a runtime dispatch can silently do nothing.
  const unknownAction = bridge.dispatchRuntimeWindowAction("rora:test-action", { action: "not-a-thing" });
  t("a mounted runtime that does not implement the action reports NOT handled",
    unknownAction.handled === false);

  delete globalThis.window;
  delete globalThis.CustomEvent;

  // The three real listeners must claim per-case, not blanket.
  const showcase = read(FRONTEND("blocks/features/showcase/ShowcaseHost.jsx"));
  const atlas = read(FRONTEND("blocks/features/collectionAtlasBlock.jsx"));
  const loop = read(FRONTEND("blocks/features/discoveryLoopBlock.jsx"));
  for (const [name, src] of [["Showcase", showcase], ["Atlas", atlas], ["Loop", loop]]) {
    t(`${name} acknowledges commands it takes`, /acknowledgeRuntimeAction\(/.test(src));
    t(`${name} does not acknowledge from its default case`,
      !/default:\s*claim\(\)/.test(src));
  }

  // verseNav must turn a non-acknowledgement into `unavailable`, not silence.
  const nav = read(FRONTEND("verseNav.jsx"));
  const runtimeArms = ["SHOWCASE_RUNTIME_ACTION", "COLLECTION_ATLAS_RUNTIME_ACTION", "DISCOVERY_LOOP_RUNTIME_ACTION", "READER_RUNTIME_ACTION"];
  for (const arm of runtimeArms) {
    const i = nav.indexOf(`case "${arm}"`);
    const armBody = nav.slice(i, nav.indexOf("case \"", i + 10));
    t(`${arm} reports RUNTIME_NOT_MOUNTED when unacknowledged`,
      armBody.includes("COMMAND_REASON.RUNTIME_NOT_MOUNTED"));
    t(`${arm} no longer dispatches without reading an acknowledgement`,
      !/window\.dispatchEvent\(/.test(armBody));
  }
}

// ── 6. Defect repairs ───────────────────────────────────────────────────────
{
  const t = section("defects");

  // H01 — attach to the current channel sent the literal string "null".
  const resources = read(FRONTEND("blocks/features/commandPanelResourcesSection.jsx"));
  const panelContract = read(FRONTEND("commands/commandPanelContract.js"));
  const resourcesCore = read(FRONTEND("api/verseResourcesCore.js"));
  t("H01: route-target scopes resolve their declared id",
    /scopeId = value == null \? null : String\(value\)/.test(panelContract));
  t("H01: unavailable route-target scopes are omitted",
    /available = !!scopeId/.test(panelContract));
  t("H01: a missing scope id is refused before the request",
    /scopeType !== "verse" && \(scopeId == null/.test(resources)
      && /scopeNeedsId\(scopeType\) && !scopeId/.test(resourcesCore));

  // H03 — View account 409'd on Reader and Showcase. Phase 4 supersedes the
  // Phase 0 contract-gated button with a recipe-neutral account in the panel.
  const members = read(FRONTEND("blocks/features/commandPanelMembersSection.jsx"));
  t("H03: the account surface renders inline",
    /data-role="command-panel-member-preview"/.test(members));
  t("H03: the inline account is explicitly recipe-neutral",
    /data-account-neutrality="recipe-neutral"/.test(members));
  t("H03: the recipe-specific account intent is no longer emitted",
    !/OPEN_CHANNEL_HUB_ACCOUNT/.test(members));
  const transport = read(FRONTEND("blocks/features/channel-hub/profile/profileTransport.js"));
  t("H03: a recipe refusal is a distinct, permanent failure",
    transport.includes("RECIPE_UNSUPPORTED") && transport.includes("CHANNEL_HUB_RECIPE_REQUIRED"));
  const controller = read(FRONTEND("blocks/features/channel-hub/profile/profileController.js"));
  t("H03: the permanent refusal is not worded as a transient outage",
    /RECIPE_UNSUPPORTED\]:\s*\{[^}]*doesn't have member account cards/.test(controller));

  // H05 — Open setup revealed nothing.
  const nav = read(FRONTEND("verseNav.jsx"));
  const setupArm = nav.slice(nav.indexOf('case "OPEN_OWNER_SETUP"'), nav.indexOf('case "RESET_DESIGN_TO_DEFAULT"'));
  t("H05: the setup surface is revealed, not just uncovered",
    setupArm.includes("rora:owner-setup:reveal"));
  t("H05: the setup surface is VERIFIED after revealing",
    /querySelector\('\[data-role="owner-setup-checklist"\]'\)/.test(setupArm));
  t("H05: an absent setup surface is reported",
    setupArm.includes("COMMAND_REASON.SURFACE_ABSENT"));
  t("H05: the checklist can be brought back after dismissal",
    read(FRONTEND("blocks/features/ownerSetupBlock.jsx")).includes("rora:owner-setup:reveal"));

  // H09 — Approve always failed.
  const sheet = read(FRONTEND("blocks/features/actionSheetBlock.jsx"));
  const controlSurface = read(FRONTEND("blocks/features/commandPanelControlSurface.jsx"));
  const catalog = read(BACKEND("verseArch/templateCompiler/diversityCatalog.cjs"));
  t("H09: the Approve affordance is gone", !sheet.includes("APPROVE_ACCESS_REQUEST"));
  // SR-TEST-INH-01 (turn 29), restated: decisions moved to the one access tool
  // (owner O9); approve is no longer doomed, so it is sent, and counts only when
  // the request reads back approved AND the grant reads back active.
  const accessOps = read(FRONTEND("commands/pages/channelAccessOperations.js"));
  t("H09 superseded: an approval counts only when the request is approved and the grant active",
    /status === 'approved' && \(data\?\.request\?\.status !== 'approved' \|\| data\?\.grant\?\.status !== 'active'\)/.test(accessOps));
  t("H09 superseded: the panel arm decides through that helper (approved or denied), never a local refusal",
    /case "DENY_ACCESS_REQUEST": \{[\s\S]{0,600}resolveChannelAccess\(axios, \{[\s\S]{0,200}status: intent\.type === "APPROVE_ACCESS_REQUEST" \? "approved" : "denied"/.test(nav));

  // H10 — the roster went stale.
  t("H10: REFRESH_VERSE_MEMBERS refreshes the roster",
    /case "REFRESH_VERSE_MEMBERS": \{[\s\S]{0,900}await refreshVerseMembers\(/.test(nav));
  t("H10: a failed refresh after a successful write is PARTIAL, not clean",
    /case "REFRESH_VERSE_MEMBERS": \{[\s\S]{0,1400}return partiallyApplied\(/.test(nav));

  // H13 — the most dangerous: false completion over live content.
  const route = read(BACKEND("verseArch/moderationRoutes.js"));
  t("H13: the route no longer drops the resource outcome",
    /resourceModeration: result\.resourceModeration \?\? null/.test(route));
  const modService = read(BACKEND("verseArch/services/verseModerationService.js"));
  t("H13: the service says WHICH action it was reporting on",
    /requested: resolutionAction/.test(modService));
  t("H13: the sheet reads the outcome instead of blindly reloading",
    /readDeclaredPath\(response\?\.data \?\? \{\}, submit\.partial\.responsePath\)/.test(controlSurface));
  t("H13: a failed removal is surfaced as a partial application",
    /could NOT be removed/.test(catalog));
  t("H13: a silent backend is treated as unknown, not as success",
    /did not confirm what happened to the reported resource/.test(catalog));

  // H15 — read failures rendered as zero.
  const analytics = read(BACKEND("verseArch/services/verseAnalyticsService.js"));
  t("H15: no read failure is reported as available",
    !/available: true, value: 0, error: "read_failed"/.test(analytics));
  t("H15: failures go through the three-state rule",
    /unavailableValue\(VALUE_REASON\.READ_FAILED\)/.test(analytics));
  t("H15: 'no recipe instance' is not_applicable, not unavailable",
    /notApplicableValue\(VALUE_REASON\.NO_SUCH_ENTITY\)/.test(analytics));
  const telemetryRendering = read(FRONTEND("blocks/features/commandPanelTelemetry.jsx"));
  const telemetrySections = read(FRONTEND("blocks/features/commandPanelTelemetrySections.jsx"));
  t("H15: the stats sheet renders three states",
    /<TelemetryValue envelope=/.test(telemetrySections)
      && /state === "not_applicable"/.test(telemetryRendering)
      && /data-value-state=\{state\}/.test(telemetryRendering));
  t("H15: Insights renders three states",
    /<TelemetryValue envelope=/.test(read(FRONTEND("blocks/features/commandPanelInsightsSection.jsx")))
      && /data-value-state=\{state\}/.test(telemetryRendering));

  // H22 — a failed private room could survive.
  const verseService = read(BACKEND("verseArch/verseService.js"));
  t("H22: the owner-membership insert is guarded",
    /createVerseRoomHandler\.ownerMembership/.test(verseService));
  t("H22: a failed dependent write compensates the primary",
    /archiveVerseRoom\(\{ roomId: room\.id \}\)/.test(verseService));
  t("H22: a failed compensation is REPORTED, not assumed",
    /ROOM_CREATE_PARTIAL/.test(verseService) && /partiallyApplied: !compensated/.test(verseService));
  t("H22: the audit records the state that actually holds",
    /room\.creation_rolled_back/.test(verseService) && /room\.creation_partial/.test(verseService));

  // H11 — mute wrote an expiry nothing read. ENFORCE was the authorized choice.
  const authority = read(BACKEND("verseArch/services/channelHubChatAuthority.js"));
  t("H11: the mute is read at the write boundary",
    /normalizedAction === "write" && !isOwner/.test(authority) && /resolveMuteState\(membership\)/.test(authority));
  t("H11: a muted member is refused with a distinct code",
    /CHAT_AUTHORITY_CODES\.MUTED/.test(authority));

  // H12 — slow mode was a column with no write path. REMOVE was authorized.
  t("H12: slow_mode_seconds is no longer serialized",
    !/slow_mode_seconds:\s*row\.slow_mode_seconds/.test(verseService));
}

// ── 7. Mute enforcement, executed ───────────────────────────────────────────
// The regexes above prove the code is wired. This proves it BEHAVES — a mute in
// the future denies a write, an expired one does not, and reads are untouched.
{
  const t = section("mute");
  const { resolveMuteState, createChannelHubChatAuthority, ChannelHubChatAuthorityError, CHAT_AUTHORITY_CODES } =
    await import(pathToFileURL(BACKEND("verseArch/services/channelHubChatAuthority.js")).href);

  const now = Date.parse("2026-08-19T12:00:00Z");
  const future = "2026-08-19T13:00:00Z";
  const past = "2026-08-19T11:00:00Z";

  t("a future mute is muted", resolveMuteState({ metadata: { muted_until: future } }, now).muted === true);
  t("an expired mute is NOT muted — expiry is lazy, no sweeper needed",
    resolveMuteState({ metadata: { muted_until: past } }, now).muted === false);
  t("no mute metadata is not muted", resolveMuteState({ metadata: {} }, now).muted === false);
  t("absent metadata is not muted", resolveMuteState({}, now).muted === false);
  // Fail-OPEN on garbage: one malformed write must not silence a member forever
  // with no control anywhere able to lift it.
  t("an unparseable expiry is not muted", resolveMuteState({ metadata: { muted_until: "soon" } }, now).muted === false);

  const VERSE_ID = 9;
  const OWNER_ID = 1;
  const MEMBER_ID = 2;
  function modelWith(mutedUntil) {
    const membership = {
      verse_id: VERSE_ID, user_id: MEMBER_ID, role: "member", status: "active",
      subaccount_id: 20, metadata: mutedUntil ? { muted_until: mutedUntil } : {},
    };
    return {
      fetchVerseById: async () => ({ verse_id: VERSE_ID, id: VERSE_ID, status: "active", owner_user_id: OWNER_ID, template_key: "hub" }),
      getVerseChannelById: async () => ({ id: 30, room_id: 40, verse_id: VERSE_ID, status: "active", write_policy: "members", read_policy: "members", posting_mode: "free" }),
      getVerseChannelByRoomAndSlug: async () => null,
      getVerseRoomById: async () => ({ id: 40, verse_id: VERSE_ID, status: "active", is_private: false }),
      fetchActiveMembership: async () => membership,
      isRoomMember: async () => true,
      fetchSubAccountById: async () => ({ id: 20, user_id: MEMBER_ID, verse_id: VERSE_ID }),
      getVerseChatMessageById: async () => null,
    };
  }
  const coords = { requestVerseId: VERSE_ID, actorUserId: MEMBER_ID, channelId: 30, requireChannel: true };

  async function attempt(mutedUntil, action) {
    const resolve_ = createChannelHubChatAuthority({ model: modelWith(mutedUntil) });
    try {
      await resolve_({ ...coords, action });
      return { ok: true };
    } catch (err) {
      if (!(err instanceof ChannelHubChatAuthorityError)) throw err;
      return { ok: false, code: err.code, status: err.httpStatus };
    }
  }

  const farFuture = new Date(Date.now() + 3600_000).toISOString();
  const farPast = new Date(Date.now() - 3600_000).toISOString();

  const mutedWrite = await attempt(farFuture, "write");
  t("a muted member CANNOT write — this is the assertion H11's whole defect was",
    mutedWrite.ok === false && mutedWrite.code === CHAT_AUTHORITY_CODES.MUTED);
  t("a muted write is refused with 403", mutedWrite.status === 403);

  const mutedRead = await attempt(farFuture, "read");
  t("a muted member can still READ — silenced, not ejected", mutedRead.ok === true);

  t("an unmuted member can write", (await attempt(null, "write")).ok === true);
  t("a member whose mute expired can write again", (await attempt(farPast, "write")).ok === true);
}

// ── 8. The three-state value rule ───────────────────────────────────────────
{
  const t = section("value-state");
  const v = await import(pathToFileURL(BACKEND("roraArch/contracts/valueState.js")).href);

  t("declares exactly three states",
    JSON.stringify(Object.values(v.VALUE_STATE).sort()) === JSON.stringify(["not_applicable", "ok", "unavailable"]));

  // THE ENFORCEABLE FORM of "never collapse a failure into a zero".
  t("a value field is legal only in ok", v.okValue(5).value === 5);
  t("unavailable carries no value", v.unavailableValue().value === undefined);
  t("not_applicable carries no value", v.notApplicableValue().value === undefined);
  t("unavailable carries a reason", !!v.unavailableValue().reason);
  t("not_applicable carries a reason", !!v.notApplicableValue().reason);

  t("readValue returns the number for ok", v.readValue(v.okValue(7)) === 7);
  t("readValue returns null — not 0 — for unavailable", v.readValue(v.unavailableValue()) === null);
  t("readValue returns null — not 0 — for not_applicable", v.readValue(v.notApplicableValue()) === null);

  // The legacy bridge must make `available` finally tell the truth.
  t("legacy envelope reports available for ok", v.toLegacyEnvelope(v.okValue(3)).available === true);
  t("legacy envelope reports UNAVAILABLE for a failed read",
    v.toLegacyEnvelope(v.unavailableValue()).available === false);
  t("legacy envelope reports UNAVAILABLE for not_applicable",
    v.toLegacyEnvelope(v.notApplicableValue()).available === false);
  t("legacy envelope keeps the reason", !!v.toLegacyEnvelope(v.unavailableValue()).reason);
  t("legacy envelope keeps the state", v.toLegacyEnvelope(v.notApplicableValue()).state === "not_applicable");

  // The verseCapabilityGate reconciliation finding, asserted so a later phase
  // cannot quietly assume the two vocabularies were merged here.
  const gate = await import(pathToFileURL(BACKEND("roraArch/contracts/verseCapabilityGate.js")).href);
  const gateLevels = new Set(["full", "partial", "unavailable"]);
  t("verseCapabilityGate still uses its own three levels",
    gateLevels.has(gate.getCapability("aesthetics", "verse.feed.recent")));
  t("the two vocabularies share only the token `unavailable`",
    gateLevels.has("unavailable") && Object.values(v.VALUE_STATE).includes("unavailable")
    && !gateLevels.has("ok") && !gateLevels.has("not_applicable"));
}

// ── Summary ─────────────────────────────────────────────────────────────────
const total = passed + failures.length;
for (const f of failures) console.log(`✗ ${f}`);
console.log(`Command Panel execution contract (Phase 0) — ${passed}/${total} passed`);
process.exit(failures.length ? 1 : 0);
