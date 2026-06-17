#!/usr/bin/env node
/**
 * Hybrid Club Phase 2 — Prompt Engine LIVE proof (controlled, tagged).
 *
 * Creates a controlled, operator-owned Hearth verse (owner = user 28, member =
 * user 50 — both the operator's own accounts, per the Phase 7B fixture), then
 * exercises the Prompt Engine end-to-end against the LIVE production tables:
 * seed-at-creation, live render, respond, edit (one-per-member), validation,
 * permissions, reactions, moderation target, analytics, setup-checklist, and
 * route safety.
 *
 * Marker: [phase2-prompt-engine]. All created row ids are printed at the end.
 *
 * Run: node scripts/probes/promptEngineLiveProof.mjs
 */
import { supabase } from "../../backend-logic/shared/db.js";
import * as svc from "../../backend-logic/verseArch/promptEngine/promptEngineService.js";
import * as model from "../../backend-logic/verseArch/promptEngine/promptEngineModel.js";
import { insertVerseInstance } from "../../backend-logic/verseArch/verseModel.js";
import { extractRecipeIdentity, insertRecipeInstance } from "../../backend-logic/verseArch/services/recipeInstanceService.js";
import { buildVerseInstanceRefFromVerseRow, buildVerseRouteTarget } from "../../backend-logic/verseArch/shared/verseInstanceRef.js";

const requireCjs = (await import("node:module")).createRequire(import.meta.url);
const { compileVersePayload } = requireCjs("../../backend-logic/verseArch/templateCompiler/index.cjs");

const MARK = "[phase2-prompt-engine]";
const OWNER = 28, MEMBER = 50, NONMEMBER = 9999999;
let pass = 0, fail = 0;
const created = { verseId: null, recipeInstanceId: null, subaccounts: [], memberships: [], promptId: null, responseId: null };
function check(label, cond, extra = "") {
  if (cond) { pass += 1; console.log(`PASS  ${label}${extra ? "  — " + extra : ""}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra ? "  — " + extra : ""}`); }
}

try {
  // ── Build a controlled Hearth verse ───────────────────────────────────────
  const slug = `hcp2-${Date.now().toString(36)}`;
  const cfg = { name: `Phase2 Hearth ${MARK}`, slug, tone: "intimate", privacy: "invite_only", archetype: "hybrid_club", recipe: "hearth", hero: { type: "palette", value: "#e8a24a" } };
  const compiled0 = compileVersePayload("aesthetic_club", cfg, {}).payload;
  const verse = await insertVerseInstance({
    owner_user_id: OWNER, slug, template_key: "aesthetic_club", visibility: "invite_only",
    status: "active", builder_config: cfg, compiled_payload: compiled0, payload_version: 1, is_predefined: false, governance: {},
  });
  const verseId = verse.verse_id;
  created.verseId = verseId;
  const compiled = compileVersePayload("aesthetic_club", cfg, { verseId }).payload;
  await supabase.from("verses").update({ compiled_payload: compiled }).eq("verse_id", verseId);

  const identity = extractRecipeIdentity({ builderConfig: cfg, compiledPayload: compiled });
  const ri = await insertRecipeInstance({ verseId, identity, builderConfig: cfg, compiledPayload: compiled, createdBy: OWNER });
  created.recipeInstanceId = ri?.id || null;
  check("recipe instance created (hearth)", ri && ri.recipe_key === "hearth", `ri=${ri?.id}`);

  // owner + member subaccounts + memberships (correctly linked → identity-invariant safe)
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

  // ── 1. Seed-at-creation ────────────────────────────────────────────────────
  const seeded = await svc.seedLivePromptsForNewVerse({ verseId, recipeInstanceId: ri.id, compiledPayload: compiled, ownerSubaccountId: ownerSub, ownerUserId: OWNER });
  check("seed-at-creation wrote one live prompt", seeded.ok && seeded.created.length === 1);
  const live = await model.getLivePromptForVerse({ verseId });
  created.promptId = live?.id || null;
  check("live prompt row: status=live, opens/closes/cadence null, keyed by verseId+recipeInstanceId",
    live && live.status === "live" && live.opens_at === null && live.closes_at === null && live.cadence_id === null &&
    Number(live.verse_id) === Number(verseId) && live.recipe_instance_id === ri.id && Number(live.created_by) === Number(ownerSub),
    `promptId=${live?.id}`);

  // ── 2. Live render (lounge state) ──────────────────────────────────────────
  const lounge = await svc.getLoungeState({ verseId, userId: OWNER });
  check("lounge renders live prompt by verseId (owner canManage)",
    lounge.ok && lounge.livePrompt && lounge.livePrompt.id === live.id && lounge.viewer.canManage === true && lounge.recipeKey === "hearth");

  // ── 3. Respond + edit (one per member) ─────────────────────────────────────
  const r1 = await svc.respondToPrompt({ verseId, userId: MEMBER, promptId: live.id, value: { text: `${MARK} golden hour` } });
  created.responseId = r1.response?.id || null;
  check("member can respond (new)", r1.ok && r1.edited === false, `responseId=${r1.response?.id}`);
  const r2 = await svc.respondToPrompt({ verseId, userId: MEMBER, promptId: live.id, value: { text: `${MARK} edited answer` } });
  check("repeat response edits the SAME row (one per member, edited_at set, created_at preserved)",
    r2.ok && r2.edited === true && r2.response.id === r1.response.id && r2.response.edited_at != null && r2.response.created_at === r1.response.created_at);
  const allResp = await model.listResponses({ promptId: live.id, verseId });
  check("exactly one response row for the member", allResp.length === 1);

  // ── 4. Validation ──────────────────────────────────────────────────────────
  const empty = await svc.respondToPrompt({ verseId, userId: MEMBER, promptId: live.id, value: { text: "   " } });
  check("empty response rejected (422)", empty.ok === false && empty.httpStatus === 422);
  const tooLong = await svc.respondToPrompt({ verseId, userId: MEMBER, promptId: live.id, value: { text: "x".repeat(400) } });
  check("over-long short_text rejected (422)", tooLong.ok === false && tooLong.httpStatus === 422);

  // ── 5. Permissions ─────────────────────────────────────────────────────────
  const memberCreate = await svc.createPrompt({ verseId, userId: MEMBER, text: "I am not allowed", responseShape: "short_text" });
  check("member CANNOT create a prompt (403 FORBIDDEN)", memberCreate.ok === false && memberCreate.httpStatus === 403);
  const nonMemberRespond = await svc.respondToPrompt({ verseId, userId: NONMEMBER, promptId: live.id, value: { text: "intruder" } });
  check("non-member CANNOT respond (403)", nonMemberRespond.ok === false && nonMemberRespond.httpStatus === 403);

  // ── 6. Reactions ───────────────────────────────────────────────────────────
  const rx1 = await svc.reactToPromptResponse({ verseId, userId: OWNER, responseId: r1.response.id });
  check("owner can react to a response (toggle on)", rx1.ok && rx1.reacted === true && rx1.count === 1);
  const rx2 = await svc.reactToPromptResponse({ verseId, userId: OWNER, responseId: r1.response.id });
  check("reaction toggles off", rx2.ok && rx2.reacted === false && rx2.count === 0);

  // ── 7. Moderation target ───────────────────────────────────────────────────
  const mod = await svc.getPromptResponseModerationTarget({ verseId, responseId: r1.response.id });
  check("prompt_response moderation target resolves verseId/promptId/responseId/subaccountId/navTarget",
    mod.ok && mod.target.verseId === Number(verseId) && mod.target.promptId === live.id && mod.target.responseId === r1.response.id &&
    mod.target.subaccountId != null && !!mod.target.navTarget && mod.target.usedTemplateKeyIdentity === false);

  // ── 8. Analytics ───────────────────────────────────────────────────────────
  const an = await svc.getPromptAnalytics({ verseId });
  check("analytics: livePromptCount=1, responseCount=1, responderCount=1, rate computed",
    an.summary.livePromptCount === 1 && an.summary.promptResponseCount === 1 && an.summary.promptResponderCount === 1 && an.summary.promptResponseRate != null,
    JSON.stringify(an.summary));

  // ── 9. Setup checklist ─────────────────────────────────────────────────────
  const setup = await svc.isFirstPromptComplete({ verseId });
  check("first-prompt setup task completes from the live row", setup.complete === true);

  // ── 10. Route safety ───────────────────────────────────────────────────────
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
