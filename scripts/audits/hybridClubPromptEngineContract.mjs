#!/usr/bin/env node
/**
 * Hybrid Club (Phase 2) — Prompt Engine contract.
 *
 * Executable contract for the shared Prompt Engine primitive (Prompt + Response)
 * that powers Hearth (always-on) and, later, Open Hours (via Cadence). Proves
 * the schema shape, the instance-native service/model surface, response-shape
 * validation, the permission matrix, live-seed-at-creation, the moderation +
 * analytics/event hooks, reactions, and the setup-checklist completion — all
 * WITHOUT a live database (pure policy functions + compiled manifests + source/
 * SQL scans), the same pure-contract pattern as the Phase 8A scaffolding audit
 * and the self-verse repair contracts.
 *
 * The live DB behavior (real seed row, real upsert, one-per-member enforcement)
 * is proven separately by the integration probe / a live apply once the SQL
 * artifact (backend-logic/scripts/sql/2026-06-15_verse_prompt_engine.sql) is
 * applied — see the Phase 2 report.
 *
 * Run: node scripts/audits/hybridClubPromptEngineContract.mjs
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const { compileVersePayload } = await import("../../backend-logic/verseArch/templateCompiler/index.cjs");
const policy = await import("../../backend-logic/verseArch/promptEngine/promptEnginePolicy.js");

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

function compile(recipe, verseId) {
  const cfg = { name: `HC ${recipe}`, slug: `hc-${recipe.replace(/_/g, "-")}`, tone: "intimate", privacy: "invite_only", archetype: "hybrid_club", recipe, hero: { type: "palette", value: "#e8a24a" } };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId });
  if (!out.valid) throw new Error(`compile(${recipe}) failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return out.payload;
}

// Source blobs for the scan-based assertions.
const SQL = read("backend-logic/scripts/sql/2026-06-15_verse_prompt_engine.sql");
const SRC_SERVICE = read("backend-logic/verseArch/promptEngine/promptEngineService.js");
const SRC_MODEL = read("backend-logic/verseArch/promptEngine/promptEngineModel.js");
const SRC_MOD = read("backend-logic/verseArch/services/verseModerationService.js");
const SRC_BLOCK = read("rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx");

// Extract each real CREATE TABLE block (the table names also appear in the
// header/rollback comments, so slice on the actual DDL statements).
const I_PROMPTS = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_prompts (");
const I_RESP = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_prompt_responses (");
const I_REACT = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_prompt_response_reactions (");
const BLK_PROMPTS = SQL.slice(I_PROMPTS, I_RESP);
const BLK_RESP = SQL.slice(I_RESP, I_REACT);
const BLK_REACT = SQL.slice(I_REACT);

// ════════════════════════════════════════════════════════════════════════════
// Case 1 — Schema contract
// ════════════════════════════════════════════════════════════════════════════
{
  ok("1: verse_prompts table defined", /CREATE TABLE IF NOT EXISTS verse_prompts/.test(SQL));
  ok("1: verse_prompt_responses table defined", /CREATE TABLE IF NOT EXISTS verse_prompt_responses/.test(SQL));
  for (const col of ["verse_id", "recipe_instance_id", "text", "response_shape", "response_options", "status", "opens_at", "closes_at", "cadence_id", "created_by", "created_at"]) {
    ok(`1: verse_prompts has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_PROMPTS));
  }
  for (const col of ["prompt_id", "verse_id", "subaccount_id", "value", "created_at", "edited_at"]) {
    ok(`1: verse_prompt_responses has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_RESP));
  }
  ok("1: unique(prompt_id, subaccount_id) present", /UNIQUE\s*\(prompt_id,\s*subaccount_id\)/.test(SQL));
  ok("1: verse_prompts indexed by (verse_id, status)", /verse_prompts\s*\(verse_id,\s*status\)/.test(SQL));
  ok("1: verse_prompts indexed by (recipe_instance_id, status)", /verse_prompts\s*\(recipe_instance_id,\s*status\)/.test(SQL));
  ok("1: responses indexed by (prompt_id, created_at)", /verse_prompt_responses\s*\(prompt_id,\s*created_at\)/.test(SQL));
  ok("1: responses indexed by (verse_id)", /verse_prompt_responses\s*\(verse_id\)/.test(SQL));
  ok("1: responses indexed by (subaccount_id)", /verse_prompt_responses\s*\(subaccount_id\)/.test(SQL));
  ok("1: cadence_id is nullable", /cadence_id\s+uuid\s+NULL/.test(SQL));
  ok("1: cadence_id FK to verse_cadences is DEFERRED (no FK constraint here)", !/REFERENCES\s+verse_cadences/.test(SQL));
  ok("1: NO Ambient table created", !/CREATE TABLE[^;]*verse_ambient_state/.test(SQL));
  ok("1: NO Presence Trace table created", !/CREATE TABLE[^;]*verse_presence_traces/.test(SQL));
  ok("1: NO Cadence table created", !/CREATE TABLE[^;]*verse_cadences/.test(SQL));
  ok("1: status enum is draft/live/closed/archived", /status\s+IN\s*\('draft','live','closed','archived'\)/.test(SQL));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 2 — Prompt Engine service contract (operation surface)
// ════════════════════════════════════════════════════════════════════════════
{
  const required = [
    "getLivePromptForVerse", "listPromptsForVerse", "createPrompt", "updatePrompt",
    "closePrompt", "archivePrompt", "respondToPrompt", "editPromptResponse",
    "getPromptResponses", "getViewerResponse", "reactToPromptResponse",
    "seedLivePromptsForNewVerse", "getPromptAnalytics", "isFirstPromptComplete",
    "getPromptResponseModerationTarget", "acceptSuggestedPrompt",
  ];
  for (const fn of required) {
    ok(`2: service exposes ${fn}`, new RegExp(`export (async )?function ${fn}\\b|export const ${fn}\\b|export \\{[^}]*\\b${fn}\\b`).test(SRC_SERVICE));
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Case 3 — Instance-native scoping
// ════════════════════════════════════════════════════════════════════════════
{
  // Every model read/write scopes by verse_id.
  ok("3: model getPromptById scopes by verse_id", /getPromptById[\s\S]{0,400}\.eq\("verse_id"/.test(SRC_MODEL));
  ok("3: model getLivePromptForVerse scopes by verse_id", /getLivePromptForVerse[\s\S]{0,400}\.eq\("verse_id"/.test(SRC_MODEL));
  ok("3: model getViewerResponse scopes by verse_id", /getViewerResponse[\s\S]{0,500}\.eq\("verse_id"/.test(SRC_MODEL));
  ok("3: model listResponses scopes by verse_id", /listResponses[\s\S]{0,400}\.eq\("verse_id"/.test(SRC_MODEL));
  ok("3: no prompt read keyed by template_key", !/\.eq\("template_key"/.test(SRC_MODEL));
  ok("3: no aesthetic_club used as a query value in the prompt model", !/["']aesthetic_club["']/.test(SRC_MODEL));
  // Pure moderation targets never use templateKey identity + carry recipeInstanceId.
  const t = policy.resolvePromptResponseModerationTarget({
    verseId: 7, recipeInstanceId: "ri-9",
    prompt: { id: "p1", recipe_instance_id: "ri-9" },
    response: { id: "r1", prompt_id: "p1", verse_id: 7, subaccount_id: 42, value: { text: "hi" } },
    navTarget: { path: "/verse/x" },
  });
  ok("3: response moderation target carries verseId", t.verseId === 7);
  ok("3: response moderation target preserves recipeInstanceId", t.recipeInstanceId === "ri-9");
  ok("3: response moderation target never uses templateKey identity", t.usedTemplateKeyIdentity === false);
  // A response with no verseId fails closed (never invents identity).
  const bad = policy.resolvePromptResponseModerationTarget({ prompt: { id: "p1" }, response: { id: "r1", prompt_id: "p1" } });
  ok("3: response target fails closed without verseId", bad.ok === false);
}

// ════════════════════════════════════════════════════════════════════════════
// Case 4 — Hearth live seed-at-creation
// ════════════════════════════════════════════════════════════════════════════
{
  const payload = compile("hearth", 6001);
  const seeds = policy.resolveSeedPrompts(payload);
  eq("4: Hearth seeds exactly one prompt", seeds.length, 1);
  ok("4: seed status = live", seeds[0].status === "live");
  ok("4: seed is always-on", seeds[0].alwaysOn === true);
  ok("4: seed response shape is runtime-valid", policy.RUNTIME_RESPONSE_SHAPES.includes(seeds[0].responseShape));
  // The seed write keys by verseId + recipeInstanceId.
  ok("4: seed write keys by verseId", /verse_id:\s*Number\(verseId\)/.test(SRC_SERVICE));
  ok("4: seed write keys by recipeInstanceId", /recipe_instance_id:\s*resolvedRecipeInstanceId/.test(SRC_SERVICE));
  ok("4: seed status written as live with null cadence/opens/closes",
    /status:\s*"live"[\s\S]{0,160}cadence_id:\s*null/.test(SRC_SERVICE));
  // Frontend renders the LIVE row from the hook, never the manifest seed.
  ok("4: block fetches live prompt via usePromptEngine", /usePromptEngine/.test(SRC_BLOCK) && /pe\.data\?\.livePrompt/.test(SRC_BLOCK));
  ok("4: block never reads a manifest seed as a live row", !/data\.seed|primitiveBindings/.test(SRC_BLOCK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 5 — Open Hours: no scheduler
// ════════════════════════════════════════════════════════════════════════════
{
  const payload = compile("open_hours", 6002);
  const seeds = policy.resolveSeedPrompts(payload);
  eq("5: Open Hours seeds NO live prompt (no Cadence yet)", seeds.length, 0);
  ok("5: Open Hours still carries prompt binding config", !!payload.manifest.recipe.primitiveBindings.prompt);
  ok("5: no verse_cadences table required by the service", !/verse_cadences/.test(SRC_SERVICE) && !/verse_cadences/.test(SRC_MODEL));
  ok("5: no scheduler/cron in the Prompt Engine", !/setInterval|cron|scheduler|nextRunAt|next_run_at/.test(SRC_SERVICE + SRC_MODEL));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 6 — Response upsert (one per member, editable)
// ════════════════════════════════════════════════════════════════════════════
{
  ok("6: unique(prompt_id, subaccount_id) enforces one-per-member", /UNIQUE\s*\(prompt_id,\s*subaccount_id\)/.test(SQL));
  ok("6: upsert updates same row on repeat (reads existing first)", /upsertResponse[\s\S]{0,400}getViewerResponse/.test(SRC_MODEL));
  ok("6: edit sets edited_at", /edited_at:\s*nowIso/.test(SRC_MODEL));
  ok("6: insert path does NOT overwrite created_at (preserved on edit)",
    /insert\(\[\{ prompt_id:\s*promptId,\s*verse_id:\s*vid,\s*subaccount_id:\s*sid,\s*value,\s*status:\s*"visible" \}\]\)/.test(SRC_MODEL));
  // member cannot edit another member's response: upsert is keyed by the
  // viewer's own subaccount_id (service passes membership.subaccount_id only).
  ok("6: respond keys the upsert by the viewer's own subaccount", /subaccountId\s*=\s*instance\.membership\.subaccount_id/.test(SRC_SERVICE));
  // closed/archived prompt rejects responses.
  ok("6: closed/archived prompt rejects responses", /status === "closed" \|\| prompt\.status === "archived"[\s\S]{0,120}PROMPT_CLOSED/.test(SRC_SERVICE));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 7 — Response shape validation
// ════════════════════════════════════════════════════════════════════════════
{
  const opts = [{ key: "yes", label: "Yes" }, { key: "no", label: "No" }];
  eq("7: one_tap accepts an allowed option", policy.validateResponseValue({ shape: "one_tap", value: "yes", options: opts }), { ok: true, value: { option: "yes" } });
  ok("7: one_tap rejects a disallowed option", policy.validateResponseValue({ shape: "one_tap", value: "maybe", options: opts }).code === "OPTION_NOT_ALLOWED");
  ok("7: one_tap rejects empty", policy.validateResponseValue({ shape: "one_tap", value: "", options: opts }).code === "EMPTY_RESPONSE");
  ok("7: one_tap rejects when no options exist", policy.validateResponseValue({ shape: "one_tap", value: "x", options: [] }).code === "OPTIONS_REQUIRED");
  ok("7: word accepts a short word", policy.validateResponseValue({ shape: "word", value: "golden" }).ok === true);
  ok("7: word rejects > 60 chars", policy.validateResponseValue({ shape: "word", value: "x".repeat(61) }).code === "TOO_LONG");
  ok("7: short_text accepts <= 280", policy.validateResponseValue({ shape: "short_text", value: "x".repeat(280) }).ok === true);
  ok("7: short_text rejects > 280", policy.validateResponseValue({ shape: "short_text", value: "x".repeat(281) }).code === "TOO_LONG");
  ok("7: short_text rejects empty", policy.validateResponseValue({ shape: "short_text", value: "   " }).code === "EMPTY_RESPONSE");
  ok("7: invalid shape rejected", policy.validateResponseValue({ shape: "banana", value: "x" }).code === "INVALID_SHAPE");
  ok("7: choice/media not supported in Phase 2 runtime", policy.validateResponseValue({ shape: "choice", value: "x" }).code === "SHAPE_NOT_SUPPORTED");
  // prompt definition validation
  ok("7: prompt def rejects empty text", policy.validatePromptDefinition({ text: "", responseShape: "short_text" }).code === "EMPTY_PROMPT");
  ok("7: one_tap prompt def requires options", policy.validatePromptDefinition({ text: "Pick one", responseShape: "one_tap", responseOptions: [] }).code === "OPTIONS_REQUIRED");
}

// ════════════════════════════════════════════════════════════════════════════
// Case 8 — Permissions (owner/cohost create; member respond)
// ════════════════════════════════════════════════════════════════════════════
{
  ok("8: owner can manage prompts", policy.canManagePrompts({ role: "owner", status: "active" }) === true);
  ok("8: cohost can manage prompts", policy.canManagePrompts({ role: "cohost", status: "active" }) === true);
  ok("8: mod can manage prompts", policy.canManagePrompts({ role: "mod", status: "active" }) === true);
  ok("8: member CANNOT manage prompts", policy.canManagePrompts({ role: "member", status: "active" }) === false);
  ok("8: inactive owner CANNOT manage prompts", policy.canManagePrompts({ role: "owner", status: "inactive" }) === false);
  ok("8: missing membership CANNOT manage prompts", policy.canManagePrompts(null) === false);
  ok("8: active member with seat can respond", policy.canRespond({ status: "active", subaccount_id: 42 }) === true);
  ok("8: member without a seat CANNOT respond (fail closed)", policy.canRespond({ status: "active" }) === false);
  ok("8: inactive member CANNOT respond", policy.canRespond({ status: "inactive", subaccount_id: 42 }) === false);
  ok("8: non-member CANNOT respond", policy.canRespond(null) === false);
  // service gates: respond requires membership + seat; create requires manage role.
  ok("8: service respond requires membership + canRespond", /respondToPrompt[\s\S]{0,400}canRespond\(instance\.membership\)/.test(SRC_SERVICE));
  ok("8: service create requires canManagePrompts", /createPrompt[\s\S]{0,400}canManagePrompts\(instance\.membership\)/.test(SRC_SERVICE));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 9 — Moderation target
// ════════════════════════════════════════════════════════════════════════════
{
  const t = policy.resolvePromptResponseModerationTarget({
    verseId: 9, recipeInstanceId: "ri-1",
    prompt: { id: "p9" },
    response: { id: "r9", prompt_id: "p9", verse_id: 9, subaccount_id: 5, value: { text: "be nice" } },
    navTarget: { path: "/verse/x", verseId: 9 },
  });
  ok("9: target resolves verseId", t.verseId === 9);
  ok("9: target includes promptId", t.promptId === "p9");
  ok("9: target includes responseId", t.responseId === "r9");
  ok("9: target includes subaccountId", t.subaccountId === 5);
  ok("9: target includes navTarget", !!t.navTarget);
  ok("9: target carries content for the classifier", t.content === "be nice");
  // verseModerationService gained the prompt_response branch + did not regress.
  ok("9: moderation service handles prompt_response target", /targetType === "prompt" \|\| targetType === "prompt_response"/.test(SRC_MOD));
  ok("9: moderation service preserves existing message/post/channel targets",
    /targetType === "message"/.test(SRC_MOD) && /targetType === "post"/.test(SRC_MOD) && /targetType === "channel"/.test(SRC_MOD));
  ok("9: unknown target_type still fails last (no regress)", /unknown target_type/.test(SRC_MOD));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 10 — Analytics / event context
// ════════════════════════════════════════════════════════════════════════════
{
  const evt = policy.buildPromptEventPayload({
    event: policy.PROMPT_EVENTS.RESPONSE_CREATED,
    instance: { verseId: 9, slug: "hc-h", recipeKey: "hearth", recipeInstanceId: "ri-1", navTarget: { path: "/verse/hc-h/feed" } },
    promptId: "p1", responseId: "r1", actorSubaccountId: 5, actorUserId: 28,
  });
  ok("10: event carries verseId", evt.verseId === 9);
  ok("10: event carries recipeKey", evt.recipeKey === "hearth");
  ok("10: event carries recipeInstanceId", evt.recipeInstanceId === "ri-1");
  ok("10: event carries promptId + responseId", evt.promptId === "p1" && evt.responseId === "r1");
  ok("10: event carries actor + navTarget", evt.actorSubaccountId === 5 && evt.actorUserId === 28 && !!evt.navTarget);
  // counters
  const a = policy.summarizePromptAnalytics({
    prompts: [{ status: "live" }, { status: "closed" }],
    responses: [{ subaccount_id: 1, created_at: new Date().toISOString() }, { subaccount_id: 1 }, { subaccount_id: 2 }],
    memberCount: 4,
  });
  eq("10: livePromptCount", a.livePromptCount, 1);
  eq("10: promptResponseCount", a.promptResponseCount, 3);
  eq("10: promptResponderCount (distinct seats)", a.promptResponderCount, 2);
  eq("10: promptResponseRate = responders/members", a.promptResponseRate, 0.5);
  // events go through the instance-native owner-audit sink, NOT the predefined
  // event registry, and never write aesthetic_club identity.
  ok("10: events use the owner-audit instance sink", /recordOwnerAuditEvent/.test(SRC_SERVICE));
  ok("10: events build canonical instance context", /buildEventInstanceContext/.test(SRC_SERVICE));
  ok("10: no aesthetic_club identity written in events", !/["']aesthetic_club["']/.test(SRC_SERVICE));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 11 — Reactions (narrow instance-native adapter)
// ════════════════════════════════════════════════════════════════════════════
{
  ok("11: reaction table exists", /CREATE TABLE IF NOT EXISTS verse_prompt_response_reactions/.test(SQL));
  for (const col of ["response_id", "prompt_id", "verse_id", "subaccount_id", "reaction"]) {
    ok(`11: reaction table has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_REACT));
  }
  ok("11: reaction unique(response_id, subaccount_id, reaction)", /UNIQUE\s*\(response_id,\s*subaccount_id,\s*reaction\)/.test(SQL));
  ok("11: model reaction insert is scoped by verse_id + subaccount_id", /verse_id: vid, subaccount_id: sid, reaction/.test(SRC_MODEL));
  ok("11: service react verifies response belongs to the verse first", /getResponseById\(\{ responseId, verseId \}\)/.test(SRC_SERVICE));
  ok("11: reaction does not cross verse (scoped by verseId)", /reactToPromptResponse[\s\S]{0,500}verseId/.test(SRC_SERVICE));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 12 — Setup checklist (first-prompt completes from a real live row)
// ════════════════════════════════════════════════════════════════════════════
{
  ok("12: isFirstPromptComplete lists prompts by verseId", /isFirstPromptComplete[\s\S]{0,400}listPromptsForVerse\(\{ verseId/.test(SRC_SERVICE));
  ok("12: first-prompt completes only when a live row exists (count > 0)", /complete:\s*scoped\.length > 0/.test(SRC_SERVICE));
  ok("12: lounge state reports firstPromptComplete from live promptCount", /firstPromptComplete:\s*\(analytics\.summary\?\.promptCount \|\| 0\) > 0/.test(SRC_SERVICE));
  // frontend completes the task ONLY from live state, never from the manifest seed.
  ok("12: block reads firstPromptComplete from live lounge state", /firstPromptComplete\s*=\s*!!pe\.data\?\.setup\?\.firstPromptComplete/.test(SRC_BLOCK));
  ok("12: block marks write-first-prompt complete only when live-complete", /task\.key === "write-first-prompt" && firstPromptComplete/.test(SRC_BLOCK));
}

// ─── Summary ────────────────────────────────────────────────────────────────
process.stdout.write("\nHybrid Club Prompt Engine Contract (Phase 2)\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);
if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const f of failures) process.stdout.write(`  ${f}\n`);
}
process.stdout.write(failed === 0 ? "\nCONTRACT_RESULT=PASS\n" : "\nCONTRACT_RESULT=FAIL\n");
process.exit(failed === 0 ? 0 : 1);
