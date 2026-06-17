#!/usr/bin/env node
/**
 * Hybrid Club Phase 4 — Hearth GA LIVE proof (controlled, tagged).
 *
 * Exercises Pinned Drop, Soft Composer, Host Steward, setup/support/analytics,
 * and moderation target visibility against the LIVE production tables, reusing
 * the controlled Hearth verse 159 (owner = user 28, member = user 50).
 *
 * Marker: [phase4-hearth-ga]. Created rows are durable proof rows.
 *
 * Run: node --env-file=backend-logic/.env scripts/probes/hearthGALiveProof.mjs
 */
import { randomBytes } from "node:crypto";
import { supabase } from "../../backend-logic/shared/db.js";
import * as hearth from "../../backend-logic/verseArch/hearthGA/hearthGAService.js";
import * as hearthModel from "../../backend-logic/verseArch/hearthGA/hearthGAModel.js";
import * as prompt from "../../backend-logic/verseArch/promptEngine/promptEngineService.js";
import * as promptModel from "../../backend-logic/verseArch/promptEngine/promptEngineModel.js";
import * as ambient from "../../backend-logic/verseArch/ambientRoomState/ambientRoomStateService.js";
import * as trace from "../../backend-logic/verseArch/presenceTrace/presenceTraceService.js";
import { insertVerseInvite } from "../../backend-logic/verseArch/verseModel.js";
import { getActiveRecipeInstanceForVerse } from "../../backend-logic/verseArch/services/recipeInstanceService.js";
import { buildVerseInstanceRefFromVerseRow, buildVerseRouteTarget } from "../../backend-logic/verseArch/shared/verseInstanceRef.js";
import { ensureTargetBelongsToVerse } from "../../backend-logic/verseArch/services/verseModerationService.js";

const MARK = "[phase4-hearth-ga]";
const VERSE = Number(process.env.HEARTH_PROOF_VERSE || 159);
const OWNER = Number(process.env.HEARTH_PROOF_OWNER || 28);
const MEMBER = Number(process.env.HEARTH_PROOF_MEMBER || 50);
const NONMEMBER = 9999999;

let pass = 0;
let fail = 0;
const created = {
  verseId: VERSE,
  dropIds: [],
  pinIds: [],
  promptId: null,
  responseId: null,
  traceId: null,
  inviteId: null,
  inviteTokenPrefix: null,
};

function check(label, cond, extra = "") {
  if (cond) {
    pass += 1;
    console.log(`PASS  ${label}${extra ? "  — " + extra : ""}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${label}${extra ? "  — " + extra : ""}`);
  }
}

async function ensurePromptResponse() {
  let lounge = await prompt.getLoungeState({ verseId: VERSE, userId: OWNER });
  let livePrompt = lounge?.livePrompt || null;
  if (!livePrompt) {
    const made = await prompt.createPrompt({
      verseId: VERSE,
      userId: OWNER,
      text: `${MARK} what should stay with the room tonight?`,
      responseShape: "short_text",
      responseOptions: [],
    });
    if (!made.ok) throw new Error(`could not create prompt: ${made.error || made.code}`);
    livePrompt = made.prompt;
  }
  created.promptId = livePrompt.id;

  const response = await prompt.respondToPrompt({
    verseId: VERSE,
    userId: MEMBER,
    promptId: livePrompt.id,
    value: { text: `${MARK} keep the ember low and steady` },
  });
  if (!response.ok) throw new Error(`could not create prompt response: ${response.error || response.code}`);
  created.responseId = response.response.id;
  return { livePrompt, response: response.response };
}

async function ensureInviteRow() {
  const before = await hearthModel.countInviteRows({ verseId: VERSE });
  if (before.available && before.count > 0) return { created: false, count: before.count };

  const token = `p4_${randomBytes(18).toString("base64url")}`;
  const invite = await insertVerseInvite({
    verse_id: VERSE,
    created_by: OWNER,
    token,
    expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    max_uses: 1,
    use_count: 0,
  });
  created.inviteId = invite?.id || null;
  created.inviteTokenPrefix = token.slice(0, 8);
  const after = await hearthModel.countInviteRows({ verseId: VERSE });
  return { created: true, count: after.count };
}

try {
  const verseRow = await hearthModel.getVerseRow(VERSE);
  if (!verseRow) throw new Error(`proof verse ${VERSE} not found — set HEARTH_PROOF_VERSE to a controlled Hearth verse`);
  const ri = await getActiveRecipeInstanceForVerse(VERSE).catch(() => null);
  console.log(`Using Hearth verse ${VERSE} (slug=${verseRow.slug}, recipeInstance=${ri?.id || "—"})`);

  // ── 0. Phase 2/3 rows remain present ──────────────────────────────────────
  const [{ count: promptCount }, { count: moodCount }, { count: traceCount }] = await Promise.all([
    supabase.from("verse_prompts").select("id", { count: "exact", head: true }).eq("verse_id", VERSE),
    supabase.from("verse_ambient_state").select("verse_id", { count: "exact", head: true }).eq("verse_id", VERSE),
    supabase.from("verse_presence_traces").select("id", { count: "exact", head: true }).eq("verse_id", VERSE),
  ]);
  check("Phase 2 prompt rows still present", (promptCount || 0) >= 1, `prompts=${promptCount}`);
  check("Phase 3 ambient/trace rows still present", (moodCount || 0) >= 1 && (traceCount || 0) >= 1, `ambient=${moodCount} traces=${traceCount}`);

  // ── 1. GA tables available ────────────────────────────────────────────────
  const availability = await hearthModel.getTableAvailability();
  check("Hearth GA tables are available", availability.drops === true && availability.pins === true, JSON.stringify(availability));

  // ── 2. Baseline live prompt/response + mood/trace state ───────────────────
  const { response } = await ensurePromptResponse();
  check("Prompt response target exists for pinning", !!created.responseId, `response=${created.responseId}`);
  const mood = await ambient.setAmbientState({ verseId: VERSE, userId: OWNER, kind: "mood", label: `ember-ready ${MARK}`, warmth: 74 });
  check("owner can keep mood live for Hearth GA", mood.ok && mood.ambient?.label?.includes(MARK));
  const traceRow = await trace.leaveTrace({ verseId: VERSE, userId: MEMBER, kind: "note", note: `${MARK} a soft trace for pinning` });
  created.traceId = traceRow.trace?.id || null;
  check("member can leave a trace target for pinning", traceRow.ok && !!created.traceId, `trace=${created.traceId}`);

  // ── 3. Soft Composer drops ────────────────────────────────────────────────
  const empty = await hearth.createDrop({ verseId: VERSE, userId: MEMBER, kind: "note", body: "   " });
  check("empty soft drop rejected (422)", empty.ok === false && empty.httpStatus === 422);
  const nonmember = await hearth.createDrop({ verseId: VERSE, userId: NONMEMBER, kind: "note", body: `${MARK} intruder` });
  check("non-member cannot leave a soft drop (403)", nonmember.ok === false && nonmember.httpStatus === 403);
  const note = await hearth.createDrop({ verseId: VERSE, userId: MEMBER, kind: "note", body: `${MARK} the room keeps this note` });
  check("member can create a note drop", note.ok && note.drop?.kind === "note" && note.drop.body.includes(MARK), `drop=${note.drop?.id}`);
  if (note.drop) created.dropIds.push(note.drop.id);
  const link = await hearth.createDrop({ verseId: VERSE, userId: MEMBER, kind: "link", body: `${MARK} a link for later`, url: "https://example.com/rora-hearth-ga" });
  check("member can create a link drop", link.ok && link.drop?.kind === "link" && link.drop.url?.startsWith("https://"), `drop=${link.drop?.id}`);
  if (link.drop) created.dropIds.push(link.drop.id);
  const invalidLink = await hearth.createDrop({ verseId: VERSE, userId: MEMBER, kind: "link", body: "bad", url: "javascript:alert(1)" });
  check("unsafe link drop rejected", invalidLink.ok === false && invalidLink.httpStatus === 422);

  // ── 4. Pinned Drop: permissions, replacements, hidden target handling ─────
  const memberPin = await hearth.pinTarget({ verseId: VERSE, userId: MEMBER, targetType: "hearth_drop", targetId: note.drop.id });
  check("member cannot pin room focus (403)", memberPin.ok === false && memberPin.httpStatus === 403);
  const pinDrop = await hearth.pinTarget({ verseId: VERSE, userId: OWNER, targetType: "hearth_drop", targetId: note.drop.id, label: `${MARK} host focus` });
  check("owner can pin a Hearth drop", pinDrop.ok && pinDrop.pin?.targetType === "hearth_drop", `pin=${pinDrop.pin?.id}`);
  if (pinDrop.pin) created.pinIds.push(pinDrop.pin.id);
  const memberReadPin = await hearth.getPinnedDrop({ verseId: VERSE, userId: MEMBER });
  check("member read model sees pinned drop target", memberReadPin.ok && memberReadPin.target?.type === "hearth_drop" && memberReadPin.target.object?.id === note.drop.id);

  const pinResponse = await hearth.pinTarget({ verseId: VERSE, userId: OWNER, targetType: "prompt_response", targetId: response.id });
  check("owner can pin a prompt_response target and replace the previous pin", pinResponse.ok && pinResponse.pin?.targetType === "prompt_response" && pinResponse.replaced?.length >= 1, `pin=${pinResponse.pin?.id}`);
  if (pinResponse.pin) created.pinIds.push(pinResponse.pin.id);
  const pinTrace = await hearth.pinTarget({ verseId: VERSE, userId: OWNER, targetType: "presence_trace", targetId: created.traceId });
  check("owner can pin a presence_trace target", pinTrace.ok && pinTrace.pin?.targetType === "presence_trace", `pin=${pinTrace.pin?.id}`);
  if (pinTrace.pin) created.pinIds.push(pinTrace.pin.id);

  const hiddenDrop = await hearth.createDrop({ verseId: VERSE, userId: MEMBER, kind: "note", body: `${MARK} hide-me after pin` });
  if (hiddenDrop.drop) created.dropIds.push(hiddenDrop.drop.id);
  const pinHidden = await hearth.pinTarget({ verseId: VERSE, userId: OWNER, targetType: "hearth_drop", targetId: hiddenDrop.drop.id });
  if (pinHidden.pin) created.pinIds.push(pinHidden.pin.id);
  const hide = await hearth.hideDrop({ verseId: VERSE, userId: OWNER, dropId: hiddenDrop.drop.id });
  const hiddenRead = await hearth.getPinnedDrop({ verseId: VERSE, userId: MEMBER });
  check("hidden pinned target does not render to members", hide.ok && hiddenRead.ok && hiddenRead.hiddenTarget === true && hiddenRead.target === null);

  const finalPin = await hearth.pinTarget({ verseId: VERSE, userId: OWNER, targetType: "hearth_drop", targetId: note.drop.id, label: `${MARK} final pinned note` });
  check("owner can restore a visible pinned drop", finalPin.ok && finalPin.pin?.targetType === "hearth_drop", `pin=${finalPin.pin?.id}`);
  if (finalPin.pin) created.pinIds.push(finalPin.pin.id);

  // ── 5. Moderation target visibility ───────────────────────────────────────
  const modTarget = await hearth.getDropModerationTarget({ verseId: VERSE, dropId: note.drop.id });
  check("hearth_drop moderation target resolves verseId/dropId/subaccountId/navTarget",
    modTarget.ok && modTarget.target.verseId === VERSE && modTarget.target.dropId === note.drop.id &&
    modTarget.target.subaccountId != null && !!modTarget.target.navTarget && modTarget.target.usedTemplateKeyIdentity === false);
  const belongs = await ensureTargetBelongsToVerse({ verseId: VERSE, targetType: "hearth_drop", postId: note.drop.id });
  check("verse moderation service accepts hearth_drop target only within this verse", belongs.ok === true);
  const wrongVerse = await ensureTargetBelongsToVerse({ verseId: VERSE + 9999, targetType: "hearth_drop", postId: note.drop.id });
  check("verse moderation service rejects hearth_drop in the wrong verse", wrongVerse.ok === false);

  // ── 6. Host Steward, setup checklist, support state, analytics ────────────
  const invite = await ensureInviteRow();
  check("invite-first-members setup uses a real invite row", invite.count > 0, `invites=${invite.count}`);
  const memberSteward = await hearth.getHostSteward({ verseId: VERSE, userId: MEMBER });
  check("member cannot read Host Steward (403)", memberSteward.ok === false && memberSteward.httpStatus === 403);
  const steward = await hearth.getHostSteward({ verseId: VERSE, userId: OWNER });
  check("owner can read Host Steward", steward.ok && steward.hostSteward?.available === true);
  check("Host Steward health includes pin/drop/moderation/invite state",
    steward.ok && steward.hostSteward.health.pinnedDropPresent === true &&
    steward.hostSteward.health.softDropCount >= 2 &&
    steward.hostSteward.invite.inviteCount >= 1 &&
    typeof steward.hostSteward.health.moderationQueueSize === "number",
    JSON.stringify(steward.hostSteward?.health || {}));
  check("setup checklist completes real Phase 4 items",
    steward.ok &&
    steward.setup.firstPromptComplete === true &&
    steward.setup.moodSetComplete === true &&
    steward.setup.inviteFirstMembersComplete === true &&
    steward.setup.firstDropComplete === true &&
    steward.setup.pinFocusComplete === true &&
    steward.setup.roomActivatedComplete === true,
    JSON.stringify(steward.setup || {}));
  check("support state is explicit about polling and GA availability",
    steward.ok &&
    steward.supportState.presence.mode === "polling" &&
    steward.supportState.presence.realtime === false &&
    steward.supportState.softComposer.state === "enabled" &&
    steward.supportState.pinnedDrop.state === "enabled",
    JSON.stringify(steward.supportState || {}));
  check("analytics include soft-drop and pinned counters",
    steward.ok &&
    steward.analytics.softDropCount >= 2 &&
    steward.analytics.softDropMemberCount >= 1 &&
    steward.analytics.pinnedDropPresent === true &&
    typeof steward.analytics.moderationQueueSize === "number",
    JSON.stringify(steward.analytics || {}));

  // ── 7. Read-model route safety ────────────────────────────────────────────
  const ref = buildVerseInstanceRefFromVerseRow(verseRow, { recipeInstance: ri, source: "verse_row" });
  const route = buildVerseRouteTarget(ref);
  check("route is slug-based + safe, never /verse/aesthetic_club",
    route.safe === true && route.pathname.startsWith(`/verse/${verseRow.slug}`) && !route.pathname.includes("aesthetic_club"), route.pathname);

} catch (e) {
  fail += 1;
  console.log("FAIL  probe threw:", e.message);
  console.error(e);
} finally {
  console.log(`\n── Created rows (marker ${MARK}) ──`);
  console.log(JSON.stringify(created, null, 2));
  console.log(`\nPASS=${pass} FAIL=${fail}`);
  console.log(fail === 0 ? "LIVE_PROOF=PASS" : "LIVE_PROOF=FAIL");
  process.exit(fail === 0 ? 0 : 1);
}
