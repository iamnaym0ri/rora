#!/usr/bin/env node
/**
 * Hybrid Club Phase 5 — Open Hours Cadence LIVE proof (controlled, tagged).
 *
 * This is Phase 5 in the construction track; it corresponds to blueprint §10
 * Phase 4 — Cadence / Scheduler.
 *
 * Creates a fresh, operator-owned Open Hours verse (owner = user 28, member =
 * user 50 — both the operator's own accounts, per the Phase 7B fixture), then
 * exercises the Cadence / Scheduler end-to-end against the LIVE production
 * tables: seed-at-creation (cadence + live first ritual), countdown from
 * closes_at, member response through the Prompt Engine, scheduler idempotency,
 * close + re-open lifecycle, one-live-ritual rule, This-Week read model, owner
 * controls, member-permission rejection, support state, analytics, the Hearth
 * non-regression check (verse 159 untouched), and route safety.
 *
 * Marker: [phase5-open-hours-cadence]. All created row ids print at the end.
 *
 * Run: node scripts/probes/openHoursCadenceLiveProof.mjs
 */
import { supabase } from "../../backend-logic/shared/db.js";
import * as cadence from "../../backend-logic/verseArch/openHoursCadence/cadenceService.js";
import * as cmodel from "../../backend-logic/verseArch/openHoursCadence/cadenceModel.js";
import * as promptSvc from "../../backend-logic/verseArch/promptEngine/promptEngineService.js";
import * as promptModel from "../../backend-logic/verseArch/promptEngine/promptEngineModel.js";
import { insertVerseInstance } from "../../backend-logic/verseArch/verseModel.js";
import { extractRecipeIdentity, insertRecipeInstance } from "../../backend-logic/verseArch/services/recipeInstanceService.js";
import { buildVerseInstanceRefFromVerseRow, buildVerseRouteTarget } from "../../backend-logic/verseArch/shared/verseInstanceRef.js";

const requireCjs = (await import("node:module")).createRequire(import.meta.url);
const { compileVersePayload } = requireCjs("../../backend-logic/verseArch/templateCompiler/index.cjs");

const MARK = "[phase5-open-hours-cadence]";
const OWNER = 28, MEMBER = 50, NONMEMBER = 9999999;
const HEARTH_PROOF_VERSE = 159;
let pass = 0, fail = 0;
const created = { verseId: null, slug: null, recipeInstanceId: null, subaccounts: [], memberships: [], cadenceId: null, promptIds: [], responseId: null };
function check(label, cond, extra = "") {
  if (cond) { pass += 1; console.log(`PASS  ${label}${extra ? "  — " + extra : ""}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra ? "  — " + extra : ""}`); }
}

try {
  // ── Snapshot Hearth proof verse 159's live prompt (non-regression baseline) ─
  const hearthBefore = await promptModel.getLivePromptForVerse({ verseId: HEARTH_PROOF_VERSE });

  // ── Build a controlled Open Hours verse ────────────────────────────────────
  const slug = `hcp5-${Date.now().toString(36)}`;
  // The marker rides in the slug + response text (not the name — verse-name
  // validation rejects the marker's [ ] brackets).
  const cfg = { name: `Phase5 Open Hours Proof ${Date.now().toString(36)}`, slug, tone: "intimate", privacy: "invite_only", archetype: "hybrid_club", recipe: "open_hours", hero: { type: "palette", value: "#9aa6f5" } };
  const compiled0 = compileVersePayload("aesthetic_club", cfg, {}).payload;
  const verse = await insertVerseInstance({
    owner_user_id: OWNER, slug, template_key: "aesthetic_club", visibility: "invite_only",
    status: "active", builder_config: cfg, compiled_payload: compiled0, payload_version: 1, is_predefined: false, governance: {},
  });
  const verseId = verse.verse_id;
  created.verseId = verseId; created.slug = slug;
  const compiled = compileVersePayload("aesthetic_club", cfg, { verseId }).payload;
  await supabase.from("verses").update({ compiled_payload: compiled }).eq("verse_id", verseId);

  const identity = extractRecipeIdentity({ builderConfig: cfg, compiledPayload: compiled });
  const ri = await insertRecipeInstance({ verseId, identity, builderConfig: cfg, compiledPayload: compiled, createdBy: OWNER });
  created.recipeInstanceId = ri?.id || null;
  check("recipe instance created (open_hours)", ri && ri.recipe_key === "open_hours", `ri=${ri?.id}`);

  async function seat(userId, role, name) {
    const { data: sa, error: saErr } = await supabase.from("verse_sub_accounts")
      .insert({ user_id: userId, versetype: "aesthetic_club", verse_id: verseId, profiledata: { displayName: name, name }, acc_settings: {}, is_default: false, is_pinned: false })
      .select().single();
    if (saErr) throw saErr;
    const { data: mem, error: memErr } = await supabase.from("verse_memberships")
      .insert({ verse_id: verseId, user_id: userId, role, subaccount_id: sa.id, status: "active" })
      .select().single();
    if (memErr) throw memErr;
    created.subaccounts.push(sa.id); created.memberships.push(mem.id);
    return sa.id;
  }
  const ownerSub = await seat(OWNER, "owner", "Operator");
  await seat(MEMBER, "member", "Test Member");

  // ── 1. Seed-at-creation: cadence + live first ritual ───────────────────────
  const seeded = await cadence.seedCadencesForNewVerse({ verseId, recipeInstanceId: ri.id, compiledPayload: compiled, ownerSubaccountId: ownerSub, ownerUserId: OWNER });
  check("seed-at-creation wrote one cadence", seeded.ok && seeded.created.length === 1, `cadence=${seeded.created[0]}`);
  created.cadenceId = seeded.created[0] || null;
  const activeCadence = await cmodel.getActiveCadenceForVerse({ verseId });
  check("seeded cadence active, daily, keyed by verseId+recipeInstanceId",
    activeCadence && activeCadence.status === "active" && activeCadence.recurrence_kind === "daily" &&
    Number(activeCadence.verse_id) === Number(verseId) && activeCadence.recipe_instance_id === ri.id && activeCadence.next_run_at != null,
    `next_run_at=${activeCadence?.next_run_at}`);

  const ritual1 = await cmodel.getLiveRitualPrompt({ verseId });
  created.promptIds.push(ritual1?.id);
  check("first live ritual prompt: status=live, opens/closes populated, cadence_id set",
    ritual1 && ritual1.status === "live" && ritual1.opens_at != null && ritual1.closes_at != null &&
    String(ritual1.cadence_id) === String(activeCadence.id) && Number(ritual1.verse_id) === Number(verseId),
    `promptId=${ritual1?.id}`);

  // ── 2. Countdown derives from closes_at (never manifest) ───────────────────
  const liveOut = await cadence.getLiveRitualForVerse({ verseId });
  check("countdown is open + positive, derived from live closes_at",
    liveOut.countdown.open === true && liveOut.countdown.remainingMs > 0 && liveOut.countdown.closesAt === ritual1.closes_at,
    liveOut.countdown.label);

  // ── 3. Member responds through the Prompt Engine ───────────────────────────
  const resp = await promptSvc.respondToPrompt({ verseId, userId: MEMBER, promptId: ritual1.id, value: { text: `${MARK} renew` } });
  created.responseId = resp.response?.id || null;
  check("member responds to the live ritual via Prompt Engine", resp.ok && resp.response, `responseId=${resp.response?.id}`);
  const nonMemberResp = await promptSvc.respondToPrompt({ verseId, userId: NONMEMBER, promptId: ritual1.id, value: { text: "intruder" } });
  check("non-member CANNOT respond (403)", nonMemberResp.ok === false && nonMemberResp.httpStatus === 403);

  // ── 4. Scheduler idempotency (same scheduledFor never double-spawns) ───────
  const fixedTick = new Date(Date.now() - 60 * 60 * 1000).toISOString(); // 1h ago
  const run1 = await cadence.runCadenceOnce({ verseId, cadenceId: activeCadence.id, scheduledFor: fixedTick });
  check("runCadenceOnce spawns a ritual for the tick", run1.ok && run1.prompt && !run1.duplicated, `promptId=${run1.prompt?.id}`);
  if (run1.prompt) created.promptIds.push(run1.prompt.id);
  const run2 = await cadence.runCadenceOnce({ verseId, cadenceId: activeCadence.id, scheduledFor: fixedTick });
  check("repeated run for the SAME tick is idempotent (no duplicate)", run2.ok && run2.duplicated === true);
  const liveAfterRun = await cmodel.listLiveRitualPrompts({ verseId });
  check("exactly one live ritual after spawn (one-live-ritual rule; prior closed)", liveAfterRun.length === 1, `live=${liveAfterRun.length}`);

  // ── 5. Close the live ritual (window elapsed) ──────────────────────────────
  const currentLive = liveAfterRun[0];
  await supabase.from("verse_prompts").update({ closes_at: new Date(Date.now() - 60 * 1000).toISOString() }).eq("id", currentLive.id);
  const closeOut = await cadence.closeDueRitualPrompts({ now: Date.now(), verseId });
  check("closeDueRitualPrompts closes the expired live ritual", closeOut.closed >= 1 && closeOut.promptIds.includes(String(currentLive.id)));
  const afterClose = await cmodel.getLiveRitualPrompt({ verseId });
  check("no live ritual after close", afterClose === null);

  // ── 6. Next scheduler run opens the next ritual ────────────────────────────
  await cmodel.updateCadenceRow({ cadenceId: activeCadence.id, verseId, patch: { next_run_at: new Date(Date.now() - 30 * 1000).toISOString() } });
  const dueRun = await cadence.runDueCadences({ now: Date.now(), verseId });
  check("runDueCadences spawns the next due ritual", dueRun.ok && dueRun.processed >= 1 && dueRun.results.some((r) => r.ok && r.promptId));
  const newLive = await cmodel.getLiveRitualPrompt({ verseId });
  check("a new live ritual is open after the next run", newLive && newLive.status === "live" && String(newLive.id) !== String(currentLive.id), `promptId=${newLive?.id}`);
  if (newLive) created.promptIds.push(newLive.id);
  const priorPrompt = await promptModel.getPromptById({ promptId: currentLive.id, verseId });
  check("the previous ritual is no longer live", priorPrompt && priorPrompt.status !== "live");

  // ── 7. This Week read model ────────────────────────────────────────────────
  const week = await cadence.getThisWeekSchedule({ verseId });
  check("This Week returns 7 entries in the cadence timezone", week.ok && week.schedule.entries.length === 7, `tz=${week.schedule.timezone}`);
  check("This Week marks a live day for the open ritual", week.schedule.entries.some((e) => e.status === "live" && e.promptId));

  // ── 8. Owner controls: pause / resume ──────────────────────────────────────
  const paused = await cadence.pauseCadence({ verseId, userId: OWNER, cadenceId: activeCadence.id });
  check("owner can pause cadence (status paused, next_run cleared)", paused.ok && paused.cadence.status === "paused" && paused.cadence.next_run_at === null);
  const resumed = await cadence.resumeCadence({ verseId, userId: OWNER, cadenceId: activeCadence.id });
  check("owner can resume cadence (status active, next_run recomputed)", resumed.ok && resumed.cadence.status === "active" && resumed.cadence.next_run_at != null);

  // ── 9. Member CANNOT manage cadence ────────────────────────────────────────
  const memberPause = await cadence.pauseCadence({ verseId, userId: MEMBER, cadenceId: activeCadence.id });
  check("member CANNOT pause cadence (403)", memberPause.ok === false && memberPause.httpStatus === 403);
  const memberCreate = await cadence.createCadence({ verseId, userId: MEMBER, config: { recurrence: "daily", openTime: "09:00", promptTemplate: { text: "no", shape: "word" } } });
  check("member CANNOT create cadence (403)", memberCreate.ok === false && memberCreate.httpStatus === 403);
  const wrongVerse = await cadence.forceOpenCadence({ verseId, userId: NONMEMBER, cadenceId: activeCadence.id });
  check("non-member CANNOT force-open (403)", wrongVerse.ok === false && wrongVerse.httpStatus === 403);

  // ── 10. Force-open (owner "start now") ─────────────────────────────────────
  const forced = await cadence.forceOpenCadence({ verseId, userId: OWNER, cadenceId: activeCadence.id });
  check("owner force-open spawns a live ritual", forced.ok && forced.prompt && forced.prompt.status === "live", `promptId=${forced.prompt?.id}`);
  if (forced.prompt) created.promptIds.push(forced.prompt.id);
  const liveAfterForce = await cmodel.listLiveRitualPrompts({ verseId });
  check("still exactly one live ritual after force-open", liveAfterForce.length === 1, `live=${liveAfterForce.length}`);

  // ── 11. Support state is honest ────────────────────────────────────────────
  const support = await cadence.getCadenceSupportState({ verseId });
  const ss = support.supportState;
  check("support: scheduler callable + deployed unknown, reminders deferred, cadence active",
    ss.scheduler.state === "callable" && ss.scheduler.deployed === "unknown" && ss.reminders.state === "deferred" && ss.cadence.state === "active",
    JSON.stringify({ sched: ss.scheduler.deployed, rem: ss.reminders.state, cad: ss.cadence.state }));

  // ── 12. Analytics carry instance context ───────────────────────────────────
  const analytics = await cadence.getCadenceAnalytics({ verseId });
  const a = analytics.summary;
  check("analytics: activeCadenceCount=1, liveRitualCount=1, counters present",
    a.activeCadenceCount === 1 && a.liveRitualCount === 1 && typeof a.ritualResponseCount === "number" && "nextRitualAt" in a,
    JSON.stringify({ ac: a.activeCadenceCount, lr: a.liveRitualCount, rr: a.ritualResponseCount }));

  // ── 13. Cadence moderation target ──────────────────────────────────────────
  const mod = await cadence.getCadenceModerationTarget({ verseId, cadenceId: activeCadence.id });
  check("cadence moderation target resolves verseId/cadenceId, no templateKey identity",
    mod.ok && mod.target.verseId === Number(verseId) && mod.target.cadenceId === String(activeCadence.id) && mod.target.usedTemplateKeyIdentity === false);

  // ── 14. Open Hours Today lounge read ───────────────────────────────────────
  const today = await cadence.getOpenHoursTodayState({ verseId, userId: OWNER });
  check("Open Hours Today: live ritual + countdown + This Week + owner canManage",
    today.ok && today.liveRitual && today.countdown.open === true && Array.isArray(today.thisWeek) && today.thisWeek.length === 7 &&
    today.viewer.canManageCadence === true && today.recipeKey === "open_hours");

  // ── 15. Hearth verse 159 NOT touched ───────────────────────────────────────
  const hearthAfter = await promptModel.getLivePromptForVerse({ verseId: HEARTH_PROOF_VERSE });
  check("Hearth proof verse 159 live prompt unchanged (cadence_id still null, same id)",
    (!hearthBefore && !hearthAfter) ||
    (hearthBefore && hearthAfter && hearthBefore.id === hearthAfter.id && hearthBefore.status === hearthAfter.status && hearthAfter.cadence_id == null),
    `before=${hearthBefore?.id} after=${hearthAfter?.id}`);
  const hearthCadences = await cmodel.listCadencesForVerse({ verseId: HEARTH_PROOF_VERSE });
  check("Hearth proof verse 159 has NO cadence rows", hearthCadences.length === 0);

  // ── 16. Route safety ───────────────────────────────────────────────────────
  const ref = buildVerseInstanceRefFromVerseRow({ verse_id: verseId, slug, template_key: "aesthetic_club", is_predefined: false, compiled_payload: compiled }, { recipeInstance: ri, source: "verse_row" });
  const route = buildVerseRouteTarget(ref);
  check("route is slug-based + safe, never /verse/aesthetic_club",
    route.safe === true && route.pathname === `/verse/${slug}/feed` && !route.pathname.includes("aesthetic_club"), route.pathname);

} catch (e) {
  fail += 1;
  console.log("FAIL  probe threw:", e.message);
  console.error(e);
} finally {
  console.log("\n── Created rows (marker " + MARK + ") ──");
  console.log(JSON.stringify(created, null, 2));
  console.log(`\nPASS=${pass} FAIL=${fail}`);
  console.log(fail === 0 ? "LIVE_PROOF=PASS" : "LIVE_PROOF=FAIL");
  process.exit(fail === 0 ? 0 : 1);
}
