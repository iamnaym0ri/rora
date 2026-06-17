#!/usr/bin/env node
/**
 * Hybrid Club Phase 6 — Open Hours GA LIVE proof (controlled, tagged).
 *
 * Creates a fresh broadcast-mode Open Hours verse (owner user 28, member user
 * 50), then proves archive, streaks, featured response, broadcast sampling,
 * host controls, support-state truth, moderation target resolution, owner
 * audit events, route safety, and Hearth non-regression against live tables.
 *
 * Marker: [phase6-open-hours-ga]. Rows are intentionally durable proof rows.
 *
 * Run: node scripts/probes/openHoursGALiveProof.mjs
 */

import fs from "node:fs";

const requireCjs = (await import("node:module")).createRequire(import.meta.url);
const { compileVersePayload } = requireCjs("../../backend-logic/verseArch/templateCompiler/index.cjs");

const envPath = new URL("../../backend-logic/.env", import.meta.url);
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    if (!line || /^\s*#/.test(line)) continue;
    const i = line.indexOf("=");
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    const value = line.slice(i + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

const { supabase } = await import("../../backend-logic/shared/db.js");
const cadence = await import("../../backend-logic/verseArch/openHoursCadence/cadenceService.js");
const cmodel = await import("../../backend-logic/verseArch/openHoursCadence/cadenceModel.js");
const promptSvc = await import("../../backend-logic/verseArch/promptEngine/promptEngineService.js");
const promptModel = await import("../../backend-logic/verseArch/promptEngine/promptEngineModel.js");
const gaService = await import("../../backend-logic/verseArch/openHoursGA/openHoursGAService.js");
const { ensureTargetBelongsToVerse } = await import("../../backend-logic/verseArch/services/verseModerationService.js");
const { insertVerseInstance } = await import("../../backend-logic/verseArch/verseModel.js");
const { extractRecipeIdentity, insertRecipeInstance } = await import("../../backend-logic/verseArch/services/recipeInstanceService.js");
const { buildVerseInstanceRefFromVerseRow, buildVerseRouteTarget } = await import("../../backend-logic/verseArch/shared/verseInstanceRef.js");

const MARK = "[phase6-open-hours-ga]";
const OWNER = 28;
const MEMBER = 50;
const NONMEMBER = 9999999;
const HEARTH_PROOF_VERSE = 159;

let pass = 0;
let fail = 0;
const created = {
  marker: MARK,
  verseId: null,
  slug: null,
  recipeInstanceId: null,
  ownerSubaccountId: null,
  memberSubaccountId: null,
  sampleSubaccountIds: [],
  memberships: [],
  cadenceId: null,
  promptIds: [],
  visibleResponseId: null,
  hiddenResponseId: null,
  sampleResponseIds: [],
  featuredResponseId: null,
  streakRow: null,
};

function check(label, cond, extra = "") {
  if (cond) {
    pass += 1;
    console.log(`PASS  ${label}${extra ? "  - " + extra : ""}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${label}${extra ? "  - " + extra : ""}`);
  }
}

async function seat({ verseId, userId, role, name }) {
  const { data: sa, error: saErr } = await supabase.from("verse_sub_accounts")
    .insert({
      user_id: userId,
      versetype: "aesthetic_club",
      verse_id: verseId,
      profiledata: { displayName: name, name },
      acc_settings: {},
      is_default: false,
      is_pinned: false,
    })
    .select()
    .single();
  if (saErr) throw saErr;
  const { data: mem, error: memErr } = await supabase.from("verse_memberships")
    .insert({ verse_id: verseId, user_id: userId, role, subaccount_id: sa.id, status: "active" })
    .select()
    .single();
  if (memErr) throw memErr;
  created.memberships.push(mem.id);
  return sa.id;
}

async function sampleSubaccount({ verseId, index }) {
  // verse_prompt_responses has no FK to verse_sub_accounts. Keep the proof's
  // real user actions limited to owner 28 / member 50, and use synthetic
  // response authors only to exercise broadcast sampling bounds.
  const id = 900000000 + Number(verseId) * 100 + Number(index);
  created.sampleSubaccountIds.push(id);
  return id;
}

async function insertSampleResponse({ verseId, promptId, subaccountId, index }) {
  const { data, error } = await supabase.from("verse_prompt_responses")
    .insert({
      prompt_id: promptId,
      verse_id: verseId,
      subaccount_id: subaccountId,
      value: { text: `${MARK} sample ${index}` },
      status: "visible",
    })
    .select()
    .single();
  if (error) throw error;
  created.sampleResponseIds.push(data.id);
  return data;
}

try {
  const hearthBefore = await promptModel.getLivePromptForVerse({ verseId: HEARTH_PROOF_VERSE });

  const slug = `hcp6-${Date.now().toString(36)}`;
  const cfg = {
    name: `Phase6 Open Hours Proof ${Date.now().toString(36)}`,
    slug,
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "open_hours",
    mode: "broadcast",
    hero: { type: "palette", value: "#9aa6f5" },
  };
  const compiled0 = compileVersePayload("aesthetic_club", cfg, {}).payload;
  const verse = await insertVerseInstance({
    owner_user_id: OWNER,
    slug,
    template_key: "aesthetic_club",
    visibility: "invite_only",
    status: "active",
    builder_config: cfg,
    compiled_payload: compiled0,
    payload_version: 1,
    is_predefined: false,
    governance: {},
  });
  const verseId = verse.verse_id;
  created.verseId = verseId;
  created.slug = slug;
  const compiled = compileVersePayload("aesthetic_club", cfg, { verseId }).payload;
  await supabase.from("verses").update({ compiled_payload: compiled }).eq("verse_id", verseId);

  const identity = extractRecipeIdentity({ builderConfig: cfg, compiledPayload: compiled });
  const ri = await insertRecipeInstance({ verseId, identity, builderConfig: cfg, compiledPayload: compiled, createdBy: OWNER });
  created.recipeInstanceId = ri?.id || null;
  check("recipe instance created as Open Hours broadcast", ri?.recipe_key === "open_hours" && ri?.mode_key === "broadcast", `ri=${ri?.id}`);

  const ownerSub = await seat({ verseId, userId: OWNER, role: "owner", name: "Operator" });
  const memberSub = await seat({ verseId, userId: MEMBER, role: "member", name: "Proof Member" });
  created.ownerSubaccountId = ownerSub;
  created.memberSubaccountId = memberSub;
  check("owner and member seats created", !!ownerSub && !!memberSub, `ownerSub=${ownerSub} memberSub=${memberSub}`);

  const seeded = await cadence.seedCadencesForNewVerse({ verseId, recipeInstanceId: ri.id, compiledPayload: compiled, ownerSubaccountId: ownerSub, ownerUserId: OWNER });
  created.cadenceId = seeded.created?.[0] || null;
  check("cadence seeded", seeded.ok && seeded.created.length === 1, `cadence=${created.cadenceId}`);

  const activeCadence = await cmodel.getActiveCadenceForVerse({ verseId, recipeInstanceId: ri.id });
  const ritual = await cmodel.getLiveRitualPrompt({ verseId, recipeInstanceId: ri.id });
  if (ritual?.id) created.promptIds.push(ritual.id);
  check("live ritual opened with cadence_id and countdown window", ritual?.status === "live" && ritual?.cadence_id && ritual?.opens_at && ritual?.closes_at, `prompt=${ritual?.id}`);

  const countdown = await cadence.getLiveRitualForVerse({ verseId, recipeInstanceId: ri.id });
  check("countdown derives from closes_at", countdown.countdown?.open === true && countdown.countdown.closesAt === ritual.closes_at);

  const memberResp = await promptSvc.respondToPrompt({ verseId, userId: MEMBER, promptId: ritual.id, value: { text: `${MARK} visible response` } });
  created.visibleResponseId = memberResp.response?.id || null;
  check("member responds through Prompt Engine", memberResp.ok && memberResp.response?.status === "visible", `response=${created.visibleResponseId}`);

  const ownerResp = await promptSvc.respondToPrompt({ verseId, userId: OWNER, promptId: ritual.id, value: { text: `${MARK} hidden response` } });
  created.hiddenResponseId = ownerResp.response?.id || null;
  await supabase.from("verse_prompt_responses").update({ status: "hidden" }).eq("id", created.hiddenResponseId).eq("verse_id", verseId);
  const hiddenFeature = await gaService.featureResponse({ verseId, userId: OWNER, responseId: created.hiddenResponseId });
  check("hidden prompt response cannot be featured", hiddenFeature.ok === false && hiddenFeature.code === "RESPONSE_HIDDEN");

  for (let i = 0; i < 6; i += 1) {
    const sid = await sampleSubaccount({ verseId, index: i + 1 });
    await insertSampleResponse({ verseId, promptId: ritual.id, subaccountId: sid, index: i + 1 });
  }

  const todayBeforeClose = await cadence.getOpenHoursTodayState({ verseId, userId: OWNER });
  check("broadcast mode samples live response stream", todayBeforeClose.ok && todayBeforeClose.responseSampling?.mode === "broadcast" && todayBeforeClose.responseSampling.sampled === true && todayBeforeClose.responseSampling.displayedCount <= 5 && todayBeforeClose.responseSampling.totalCount >= 7, JSON.stringify(todayBeforeClose.responseSampling));
  check("support state is honest for scheduler/reminders", todayBeforeClose.supportState?.scheduler?.state === "callable" && todayBeforeClose.supportState.scheduler.deployed === "unknown" && todayBeforeClose.supportState?.reminders?.state === "deferred");
  check("setup checklist reads real invite/ritual/response state", todayBeforeClose.setup?.cadenceSetComplete === true && todayBeforeClose.setup?.firstRitualComplete === true && todayBeforeClose.setup?.inviteFirstOpenHourComplete === true && todayBeforeClose.setup?.streakStartedComplete === true);

  const feature = await gaService.featureResponse({ verseId, userId: OWNER, responseId: created.visibleResponseId, note: MARK });
  created.featuredResponseId = feature.featuredResponse?.id || null;
  check("owner can feature a visible ritual response", feature.ok && feature.featuredResponse?.responseId === created.visibleResponseId, `feature=${created.featuredResponseId}`);
  const memberFeature = await gaService.featureResponse({ verseId, userId: MEMBER, responseId: created.visibleResponseId });
  check("member cannot feature responses", memberFeature.ok === false && memberFeature.httpStatus === 403);

  await supabase.from("verse_prompts").update({ closes_at: new Date(Date.now() - 60_000).toISOString() }).eq("id", ritual.id).eq("verse_id", verseId);
  const closed = await cadence.closeDueRitualPrompts({ now: Date.now(), verseId });
  check("closeDueRitualPrompts closes the ritual", closed.closed >= 1 && closed.promptIds.includes(String(ritual.id)));

  const archive = await gaService.getOpenHoursArchive({ verseId, userId: OWNER, recipeInstanceId: ri.id, modeKey: "broadcast" });
  const item = archive.archive?.items?.find((x) => x.promptId === String(ritual.id));
  check("archive item appears from closed cadence-linked prompt", archive.ok && !!item && item.status === "closed", `items=${archive.archive?.count}`);
  check("archive includes featured response and excludes hidden response from count", item?.featuredResponse?.responseId === created.visibleResponseId && item.responseCount === 7, `responseCount=${item?.responseCount}`);

  const streak = await gaService.getOpenHoursStreak({ verseId, userId: MEMBER, recipeInstanceId: ri.id, cadence: activeCadence });
  created.streakRow = streak.streak ? { currentStreak: streak.streak.currentStreak, state: streak.streak.state } : null;
  check("member streak updates from real response", streak.ok && streak.streak?.currentStreak >= 1 && streak.streak?.punitive === false, JSON.stringify(created.streakRow));

  const week = await cadence.getThisWeekSchedule({ verseId, recipeInstanceId: ri.id });
  check("This Week carries closed ritual state", week.ok && week.schedule.entries.some((e) => e.promptId === String(ritual.id) && e.status === "closed"));

  const modTarget = await gaService.getFeaturedResponseModerationTarget({ verseId, featureId: created.featuredResponseId });
  check("featured response moderation target resolves", modTarget.ok && modTarget.target?.responseId === created.visibleResponseId && modTarget.target.usedTemplateKeyIdentity === false);
  const modEnsure = await ensureTargetBelongsToVerse({ verseId, targetType: "open_hours_featured_response", messageId: created.featuredResponseId });
  check("moderation service accepts open_hours_featured_response target", modEnsure.ok === true && modEnsure.target?.featureId === created.featuredResponseId);

  const paused = await cadence.pauseCadence({ verseId, userId: OWNER, cadenceId: activeCadence.id });
  const resumed = await cadence.resumeCadence({ verseId, userId: OWNER, cadenceId: activeCadence.id });
  const skipped = await cadence.skipNextCadence({ verseId, userId: OWNER, cadenceId: activeCadence.id });
  const forced = await cadence.forceOpenCadence({ verseId, userId: OWNER, cadenceId: activeCadence.id });
  if (forced.prompt?.id) created.promptIds.push(forced.prompt.id);
  check("owner scheduling controls pause/resume/skip/start-now work", paused.ok && resumed.ok && skipped.ok && forced.ok && forced.prompt?.status === "live");
  const memberPause = await cadence.pauseCadence({ verseId, userId: MEMBER, cadenceId: activeCadence.id });
  check("member cannot use owner scheduling controls", memberPause.ok === false && memberPause.httpStatus === 403);

  const todayAfter = await cadence.getOpenHoursTodayState({ verseId, userId: MEMBER });
  check("Today state includes archive/streak/featured/support after GA flow", todayAfter.ok && todayAfter.archive?.count >= 1 && todayAfter.streak?.currentStreak >= 1 && todayAfter.supportState?.openHoursArchive?.state === "enabled");

  const { data: auditRows, error: auditErr } = await supabase
    .from("verse_owner_audit_events")
    .select("id, action_type, target_type, target_id")
    .eq("verse_id", verseId)
    .like("action_type", "open_hours.%")
    .order("id", { ascending: false })
    .limit(20);
  check("Open Hours GA owner-audit events recorded", !auditErr && (auditRows || []).some((r) => r.action_type === "open_hours.response_featured"), `events=${auditRows?.length || 0}`);

  const hearthAfter = await promptModel.getLivePromptForVerse({ verseId: HEARTH_PROOF_VERSE });
  const hearthCadences = await cmodel.listCadencesForVerse({ verseId: HEARTH_PROOF_VERSE });
  check("Hearth proof verse remains untouched", ((!hearthBefore && !hearthAfter) || (hearthBefore && hearthAfter && hearthBefore.id === hearthAfter.id && hearthAfter.cadence_id == null)) && hearthCadences.length === 0);

  const ref = buildVerseInstanceRefFromVerseRow({ verse_id: verseId, slug, template_key: "aesthetic_club", is_predefined: false, compiled_payload: compiled }, { recipeInstance: ri, source: "verse_row" });
  const route = buildVerseRouteTarget(ref);
  check("route is slug-safe and never /verse/aesthetic_club", route.safe === true && route.pathname === `/verse/${slug}/feed` && !route.pathname.includes("aesthetic_club"), route.pathname);
  check("no /verse/aesthetic_club emitted by proof rows", slug !== "aesthetic_club" && route.pathname !== "/verse/aesthetic_club");
} catch (err) {
  fail += 1;
  console.log("FAIL  probe threw:", err.message);
  console.error(err);
} finally {
  console.log(`\n-- Created rows (marker ${MARK}) --`);
  console.log(JSON.stringify(created, null, 2));
  console.log(`\nPASS=${pass} FAIL=${fail}`);
  console.log(fail === 0 ? "LIVE_PROOF=PASS" : "LIVE_PROOF=FAIL");
  process.exit(fail === 0 ? 0 : 1);
}
