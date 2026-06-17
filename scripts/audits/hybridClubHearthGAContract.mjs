#!/usr/bin/env node
/**
 * Hybrid Club (Phase 4) — Hearth GA contract.
 *
 * Pure executable contract for Hearth GA:
 *   • Pinned Drop (one host-pinned focus targeting a real drop/answer/trace)
 *   • Soft Composer drops (member-authored note/link rows)
 *   • Host Steward, setup/support/analytics wiring, moderation target visibility
 *
 * No live database connectivity here. The live behavior is proven separately by
 * scripts/probes/hearthGALiveProof.mjs after the SQL artifact is applied.
 *
 * Run: node scripts/audits/hybridClubHearthGAContract.mjs
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const { compileVersePayload } = await import("../../backend-logic/verseArch/templateCompiler/index.cjs");
const policy = await import("../../backend-logic/verseArch/hearthGA/hearthGAPolicy.js");

let passed = 0;
let failed = 0;
const failures = [];
function ok(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}
function eq(label, actual, expected) {
  const match = JSON.stringify(actual) === JSON.stringify(expected);
  if (match) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
}

function compileHearth(verseId = 6204) {
  const cfg = {
    name: "HC Hearth GA",
    slug: "hc-hearth-ga",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "hearth",
    hero: { type: "palette", value: "#e8a24a" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId });
  if (!out.valid) throw new Error(`compile(Hearth) failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return out.payload;
}

const SQL = read("backend-logic/scripts/sql/2026-06-16_hearth_ga_pins_drops.sql");
const SRC_POLICY = read("backend-logic/verseArch/hearthGA/hearthGAPolicy.js");
const SRC_MODEL = read("backend-logic/verseArch/hearthGA/hearthGAModel.js");
const SRC_SERVICE = read("backend-logic/verseArch/hearthGA/hearthGAService.js");
const SRC_CTRL = read("backend-logic/verseArch/hearthCore/hearthCoreController.js");
const SRC_ROUTES = read("backend-logic/verseArch/hearthCore/hearthCoreRoutes.js");
const SRC_MOD = read("backend-logic/verseArch/services/verseModerationService.js");
const SRC_CATALOG = read("backend-logic/verseArch/templateCompiler/diversityCatalog.cjs");
const SRC_COMPILER = read("backend-logic/verseArch/templateCompiler/compiler.cjs");
const SRC_BLOCK = read("rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx");
const SRC_HOOK = read("rora-frontend/src/blocks/features/useHearthCore.js");
const SRC_CSS = read("rora-frontend/src/verse-hybrid-club.css");
const SRC_DESIGN = read("docs/designSpecs.html");

const I_DROPS = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_hearth_drops (");
const I_PINS = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_hearth_pins (");
const BLK_DROPS = SQL.slice(I_DROPS, I_PINS);
const BLK_PINS = SQL.slice(I_PINS);

// ════════════════════════════════════════════════════════════════════════════
// Case 1 — Scope guard / schema shape
// ════════════════════════════════════════════════════════════════════════════
{
  ok("1: verse_hearth_drops table defined", /CREATE TABLE IF NOT EXISTS verse_hearth_drops/.test(SQL));
  ok("1: verse_hearth_pins table defined", /CREATE TABLE IF NOT EXISTS verse_hearth_pins/.test(SQL));
  for (const col of ["id", "verse_id", "recipe_instance_id", "subaccount_id", "kind", "body", "url", "status", "created_at", "updated_at"]) {
    ok(`1: drops has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_DROPS));
  }
  for (const col of ["id", "verse_id", "recipe_instance_id", "target_type", "target_id", "label", "status", "created_by", "created_at", "unpinned_by", "unpinned_at"]) {
    ok(`1: pins has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_PINS));
  }
  ok("1: drops kind CHECK in (note, link)", /kind\s+IN\s*\('note','link'\)/.test(BLK_DROPS));
  ok("1: drops status CHECK in (visible, hidden, deleted)", /status\s+IN\s*\('visible','hidden','deleted'\)/.test(BLK_DROPS));
  ok("1: pins target_type CHECK in prompt_response/presence_trace/hearth_drop", /target_type\s+IN\s*\('prompt_response','presence_trace','hearth_drop'\)/.test(BLK_PINS));
  ok("1: pins status CHECK in (active, removed)", /status\s+IN\s*\('active','removed'\)/.test(BLK_PINS));
  ok("1: drops indexed by verse_id + created_at", /verse_hearth_drops\s*\(verse_id,\s*created_at DESC\)/.test(SQL));
  ok("1: pins indexed by verse_id + status", /verse_hearth_pins\s*\(verse_id,\s*status,\s*created_at DESC\)/.test(SQL));
  ok("1: NO cadence table created", !/CREATE TABLE[^;]*verse_cadences/.test(SQL));
  ok("1: NO archive table created", !/CREATE TABLE[^;]*verse_(ritual_)?archive/.test(SQL));
  ok("1: NO streak table created", !/CREATE TABLE[^;]*verse_streaks/.test(SQL));
  ok("1: GA source does not introduce scheduler/cron", !/setInterval|cron|scheduler|nextRunAt|next_run_at/.test(SRC_POLICY + SRC_MODEL + SRC_SERVICE));
  ok("1: GA routes stay under /hearth and introduce no channel rails", !/channelStage|chatroomRail|channelList|\/channels/.test(SRC_ROUTES + SRC_BLOCK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 2 — Soft Composer policy + gates
// ════════════════════════════════════════════════════════════════════════════
{
  ok("2: valid note drop accepted", policy.validateDropInput({ kind: "note", body: "small thought" }).ok === true);
  ok("2: empty note rejected", policy.validateDropInput({ kind: "note", body: "  " }).code === "EMPTY_DROP");
  ok("2: long note rejected", policy.validateDropInput({ kind: "note", body: "x".repeat(policy.HEARTH_LIMITS.dropBody + 1) }).code === "DROP_TOO_LONG");
  ok("2: valid http link accepted", policy.validateDropInput({ kind: "link", body: "read later", url: "https://example.com/a" }).ok === true);
  ok("2: javascript link rejected", policy.validateDropInput({ kind: "link", url: "javascript:alert(1)" }).code === "INVALID_URL");
  ok("2: active member with a seat can create a drop", policy.canCreateHearthDrop({ status: "active", role: "member", subaccount_id: 50 }) === true);
  ok("2: member without a seat cannot create a drop", policy.canCreateHearthDrop({ status: "active", role: "member" }) === false);
  ok("2: non-member cannot create a drop", policy.canCreateHearthDrop(null) === false);
  ok("2: service createDrop requires canCreateHearthDrop", /createDrop[\s\S]{0,600}canCreateHearthDrop\(instance\.membership\)/.test(SRC_SERVICE));
  ok("2: service writes viewer's own subaccount_id", /subaccount_id:\s*Number\(instance\.membership\.subaccount_id\)/.test(SRC_SERVICE));
  ok("2: create route exists", /post\("\/:id\/hearth\/drops"/.test(SRC_ROUTES));
  ok("2: accept-suggested route exists", /post\("\/:id\/hearth\/drops\/accept-suggested"/.test(SRC_ROUTES));
  ok("2: hook posts soft drops through /drops", /axios\.post\(`\$\{base\}\/drops`/.test(SRC_HOOK));
  ok("2: frontend has SoftComposer component", /function SoftComposer\b/.test(SRC_BLOCK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 3 — Pinned Drop target vocabulary + host gates
// ════════════════════════════════════════════════════════════════════════════
{
  eq("3: pin target vocabulary is exact", policy.HEARTH_PIN_TARGET_TYPES, ["prompt_response", "presence_trace", "hearth_drop"]);
  ok("3: valid pin target accepted", policy.validatePinInput({ targetType: "hearth_drop", targetId: "11111111-1111-4111-8111-111111111111" }).ok === true);
  ok("3: bad target type rejected", policy.validatePinInput({ targetType: "post", targetId: "11111111-1111-4111-8111-111111111111" }).code === "INVALID_PIN_TARGET");
  ok("3: bad target id rejected", policy.validatePinInput({ targetType: "hearth_drop", targetId: "not-a-uuid" }).code === "INVALID_TARGET_ID");
  ok("3: owner can manage Hearth", policy.canManageHearth({ status: "active", role: "owner" }) === true);
  ok("3: cohost can manage Hearth", policy.canManageHearth({ status: "active", role: "cohost" }) === true);
  ok("3: member cannot manage Hearth", policy.canManageHearth({ status: "active", role: "member" }) === false);
  ok("3: service pinTarget requires canManageHearth", /pinTarget[\s\S]{0,700}canManageHearth\(instance\.membership\)/.test(SRC_SERVICE));
  ok("3: service unpin requires canManageHearth", /unpin[\s\S]{0,500}canManageHearth\(instance\.membership\)/.test(SRC_SERVICE));
  ok("3: service resolves hearth_drop by verseId", /getDropById\(\{ dropId:\s*targetId,\s*verseId \}\)/.test(SRC_SERVICE));
  ok("3: service resolves prompt_response by verseId", /getResponseById\(\{ responseId:\s*targetId,\s*verseId \}\)/.test(SRC_SERVICE));
  ok("3: service resolves presence_trace by verseId and hides expired/hidden traces", /getTraceById\(\{ traceId:\s*targetId,\s*verseId \}\)[\s\S]{0,220}isTraceLive/.test(SRC_SERVICE));
  ok("3: service hides unresolved active pin targets", /hiddenTarget:\s*true/.test(SRC_SERVICE));
  ok("3: pin and unpin routes exist", /post\("\/:id\/hearth\/pin"/.test(SRC_ROUTES) && /delete\("\/:id\/hearth\/pin/.test(SRC_ROUTES));
  ok("3: frontend has PinnedDrop component", /function PinnedDrop\b/.test(SRC_BLOCK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 4 — Instance scoping / model fail-closed behavior
// ════════════════════════════════════════════════════════════════════════════
{
  ok("4: getDropById scopes by id + verse_id", /getDropById[\s\S]{0,450}\.eq\("id"[\s\S]{0,160}\.eq\("verse_id"/.test(SRC_MODEL));
  ok("4: listDropsForVerse scopes by verse_id", /listDropsForVerse[\s\S]{0,400}\.eq\("verse_id"/.test(SRC_MODEL));
  ok("4: getActivePin scopes by verse_id", /getActivePin[\s\S]{0,450}\.eq\("verse_id"/.test(SRC_MODEL));
  ok("4: getPinById scopes by id + verse_id", /getPinById[\s\S]{0,450}\.eq\("id"[\s\S]{0,160}\.eq\("verse_id"/.test(SRC_MODEL));
  ok("4: model never reads Hearth GA by template_key", !/\.eq\("template_key"/.test(SRC_MODEL));
  ok("4: model never uses aesthetic_club as a query value", !/["']aesthetic_club["']/.test(SRC_MODEL));
  ok("4: missing GA tables degrade with explicit code", /HEARTH_GA_TABLES_ABSENT/.test(SRC_MODEL + SRC_SERVICE + SRC_HOOK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 5 — Moderation target visibility
// ════════════════════════════════════════════════════════════════════════════
{
  const target = policy.resolveDropModerationTarget({
    verseId: 9,
    recipeInstanceId: "ri-9",
    drop: { id: "d1", verse_id: 9, subaccount_id: 50, kind: "note", body: "soft", recipe_instance_id: "ri-9" },
    navTarget: { path: "/verse/hc/feed", verseId: 9 },
  });
  ok("5: drop moderation target carries verseId", target.verseId === 9);
  ok("5: drop moderation target carries dropId", target.dropId === "d1");
  ok("5: drop moderation target carries subaccountId", target.subaccountId === 50);
  ok("5: drop moderation target never uses templateKey identity", target.usedTemplateKeyIdentity === false);
  ok("5: drop moderation target fails closed without verseId", policy.resolveDropModerationTarget({ drop: { id: "d2" } }).ok === false);
  ok("5: moderation service handles hearth_drop target", /targetType === "hearth_drop"/.test(SRC_MOD));
  ok("5: moderation service preserves prompt_response target", /targetType === "prompt" \|\| targetType === "prompt_response"/.test(SRC_MOD));
  ok("5: moderation service preserves presence_trace target", /targetType === "presence_trace"/.test(SRC_MOD));
  ok("5: drop moderation route exists", /get\("\/:id\/hearth\/drops\/:dropId\/moderation-target"/.test(SRC_ROUTES));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 6 — Host Steward / setup checklist completion
// ════════════════════════════════════════════════════════════════════════════
{
  ok("6: Host Steward service exists", /export async function getHostSteward/.test(SRC_SERVICE));
  ok("6: Host Steward requires canManageHearth", /getHostSteward[\s\S]{0,400}canManageHearth\(instance\.membership\)/.test(SRC_SERVICE));
  ok("6: Host Steward route exists", /get\("\/:id\/hearth\/host-steward"/.test(SRC_ROUTES));
  ok("6: frontend has HostSteward component", /function HostSteward\b/.test(SRC_BLOCK));
  for (const key of ["set-room-mood", "write-first-prompt", "invite-first-members", "leave-first-trace", "drop-first-thought", "pin-first-drop"]) {
    ok(`6: catalog includes setup task ${key}`, SRC_CATALOG.includes(`key: '${key}'`) || SRC_CATALOG.includes(`key: "${key}"`));
  }
  ok("6: setup invite completion reads real invite rows", /countInviteRows/.test(SRC_SERVICE) && /from\("verse_invites"\)/.test(SRC_MODEL));
  ok("6: setup first drop completes from visible drop rows", /firstDropComplete:\s*drops\.length > 0/.test(SRC_SERVICE));
  ok("6: setup pin focus completes from active visible pin", /pinFocusComplete:\s*!!pinned\.pin && !pinned\.hiddenTarget/.test(SRC_SERVICE));
  ok("6: frontend maps Phase 4 setup completions", /drop-first-thought/.test(SRC_BLOCK) && /pin-first-drop/.test(SRC_BLOCK) && /invite-first-members/.test(SRC_BLOCK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 7 — Suggested-object polish / compiler manifest contract
// ════════════════════════════════════════════════════════════════════════════
{
  const payload = compileHearth();
  const lounge = payload.routes.feed.features.find((f) => f.type === "hybridClubLounge");
  // Phase 6 bumped the shared lounge behavior descriptor to '6' (Open Hours GA
  // is now live). Hearth itself is unchanged; cadence/GA stay false for it.
  ok("7: Hearth lounge behavior phase = 6", lounge?.props?.behavior?.phase === "6");
  ok("7: Hearth gets NO cadence (cadence flag false)", lounge?.props?.behavior?.cadence === false);
  ok("7: Hearth gets NO Open Hours GA flag", lounge?.props?.behavior?.openHoursGA === false);
  ok("7: Hearth GA behavior flag enabled", lounge?.props?.behavior?.hearthGA === true);
  ok("7: Prompt Engine and Hearth Core flags remain enabled", lounge?.props?.behavior?.promptEngine === true && lounge?.props?.behavior?.hearthCore === true);
  ok("7: compiler emits suggestedDrops from suggestedObjects.dropIdeas", Array.isArray(lounge?.props?.data?.suggestedDrops));
  ok("7: catalog carries Hearth drop ideas", /dropIdeas/.test(SRC_CATALOG));
  ok("7: hook can dismiss suggestions through existing route", /suggestions\/\$\{encodeURIComponent\(slug\)\}\/dismiss/.test(SRC_HOOK));
  ok("7: compiler declares no Cadence endpoint for Hearth", !/\/cadences|\/rituals/.test(JSON.stringify(lounge?.props || {})));
  ok("7: compiler comments mark drops as persisted suggestions, not fake rows",
    /suggestedDrops[\s\S]{0,360}verse_hearth_drops row|verse_hearth_drops row[\s\S]{0,360}suggestedDrops/.test(SRC_COMPILER));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 8 — Support state / analytics / event payload
// ════════════════════════════════════════════════════════════════════════════
{
  const support = policy.buildHearthSupportState({ traceAvailable: true, dropAvailable: true, pinAvailable: true, hasPrompt: true, hasMood: true });
  ok("8: support state labels presence as polling fallback", support.presence.mode === "polling" && support.presence.realtime === false);
  ok("8: support state labels trace as polling", support.trace.mode === "polling");
  ok("8: support state includes softComposer + pinnedDrop + inviteJoin", !!support.softComposer && !!support.pinnedDrop && !!support.inviteJoin);
  const evt = policy.buildHearthEventPayload({
    event: policy.HEARTH_EVENTS.DROP_PINNED,
    instance: { verseId: 159, slug: "hearth", recipeKey: "hearth", recipeInstanceId: "ri-1", navTarget: { path: "/verse/hearth/feed" } },
    actorUserId: 28,
    actorSubaccountId: 50,
    pinId: "11111111-1111-4111-8111-111111111111",
    targetType: "hearth_drop",
    targetId: "22222222-2222-4222-8222-222222222222",
  });
  ok("8: event payload carries verseId", evt.verseId === 159);
  ok("8: event payload carries recipe instance", evt.recipeInstanceId === "ri-1");
  ok("8: event payload carries actor and target ids", evt.actorUserId === 28 && evt.actorSubaccountId === 50 && evt.targetType === "hearth_drop");
  ok("8: all required event keys exist", ["DROP_CREATED", "DROP_HIDDEN", "DROP_PINNED", "DROP_UNPINNED", "HOST_PANEL_VIEWED", "LOUNGE_VIEWED", "INVITE_ACTION"].every((k) => !!policy.HEARTH_EVENTS[k]));
  ok("8: service emits audit events for drops/pins/host steward", /hearth\.\$\{event\}/.test(SRC_SERVICE) && /HOST_PANEL_VIEWED/.test(SRC_SERVICE));
  ok("8: analytics includes soft drop and pinned counters", /softDropCount/.test(SRC_SERVICE) && /pinnedDropPresent/.test(SRC_SERVICE));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 9 — Frontend integration / responsive proof hooks
// ════════════════════════════════════════════════════════════════════════════
{
  const blockWithoutHookReads = SRC_BLOCK.replace(/hc\.data/g, "hcHookData");
  ok("9: lounge reads Hearth GA state from hc.data, not manifest seed rows",
    /hc\.data\?\.pinnedDrop/.test(SRC_BLOCK) && /hc\.data\?\.drops/.test(SRC_BLOCK) && !/\bdata\??\.(pinnedDrop|drops)\b/.test(blockWithoutHookReads));
  ok("9: frontend pins prompt responses", /targetType:\s*"prompt_response"/.test(SRC_BLOCK));
  ok("9: frontend pins presence traces", /targetType:\s*"presence_trace"/.test(SRC_BLOCK));
  ok("9: frontend pins Hearth drops", /targetType:\s*"hearth_drop"/.test(SRC_BLOCK));
  ok("9: frontend hides drops through moderation-safe route", /hideDrop\(drop\.id\)/.test(SRC_BLOCK));
  ok("9: desktop layout uses main + side column", /v-hc-room-layout[\s\S]{0,180}grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(210px,\s*260px\)/.test(SRC_CSS));
  ok("9: mobile layout collapses to one column", /@media \(max-width: 640px\)[\s\S]{0,180}v-hc-room-layout[\s\S]{0,120}grid-template-columns:\s*1fr/.test(SRC_CSS));
  ok("9: implementation carries the design target labels and dimensions",
    SRC_DESIGN.length > 0 && /Host pinned/.test(SRC_BLOCK) && /leave a thought/.test(SRC_BLOCK) && /210px/.test(SRC_CSS));
  ok("9: frontend has no Channel Hub rails", !/chatroomRail|channelList|channelStage/.test(SRC_BLOCK + SRC_CSS));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 10 — Existing Phase 2/3 surfaces remain intact
// ════════════════════════════════════════════════════════════════════════════
{
  ok("10: prompt response UI still renders live prompt hook", /usePromptEngine/.test(SRC_BLOCK) && /pe\.data\?\.livePrompt/.test(SRC_BLOCK));
  ok("10: ambient mood UI still reads live ambient row", /hc\.data\?\.ambient\?\.state/.test(SRC_BLOCK));
  ok("10: presence trace UI still reads live trace stream", /presence\?\.recentTraces/.test(SRC_BLOCK));
  ok("10: Hearth Core hook mutations are preserved", /setMood/.test(SRC_HOOK) && /leaveTrace/.test(SRC_HOOK) && /featureTrace/.test(SRC_HOOK) && /hideTrace/.test(SRC_HOOK));
  // Phase 5 replaced the Open Hours cadence placeholder with the live
  // OpenHoursToday surface (still no manifest-baked render row).
  ok("10: Open Hours renders the live OpenHoursToday surface (cadence live in Phase 5)", /OpenHoursToday/.test(SRC_BLOCK) && !/Cadence · later/.test(SRC_BLOCK));
}

console.log(`Hybrid Club Hearth GA contract: ${passed} passed, ${failed} failed`);
if (failed) {
  console.error(failures.join("\n"));
  process.exit(1);
}
