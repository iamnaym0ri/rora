#!/usr/bin/env node
/**
 * Hybrid Club (Phase 6) — Open Hours GA contract.
 *
 * DB-free executable contract for archive, streaks, featured responses,
 * broadcast sampling, setup/support truth, moderation, and frontend wiring.
 *
 * Run: node scripts/audits/hybridClubOpenHoursGAContract.mjs
 */

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");
const exists = (rel) => existsSync(resolve(ROOT, rel));

const { compileVersePayload } = await import("../../backend-logic/verseArch/templateCompiler/index.cjs");
const ga = await import("../../backend-logic/verseArch/openHoursGA/openHoursGAPolicy.js");

let passed = 0;
let failed = 0;
const failures = [];
function ok(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`x ${label}`);
}
function eq(label, actual, expected) {
  const match = JSON.stringify(actual) === JSON.stringify(expected);
  if (match) { passed += 1; return; }
  failed += 1;
  failures.push(`x ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
}

function compileOpenHours(verseId = 6301, overrides = {}) {
  const cfg = {
    name: "HC Open Hours GA",
    slug: "hc-open-hours-ga",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "open_hours",
    hero: { type: "palette", value: "#9aa6f5" },
    ...overrides,
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId });
  if (!out.valid) throw new Error(`compile(open_hours) failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return out.payload;
}
function loungeFeature(payload) {
  return payload.routes.feed.features.find((f) => f.type === "hybridClubLounge");
}

const SRC_POLICY = read("backend-logic/verseArch/openHoursGA/openHoursGAPolicy.js");
const SRC_MODEL = read("backend-logic/verseArch/openHoursGA/openHoursGAModel.js");
const SRC_SERVICE = read("backend-logic/verseArch/openHoursGA/openHoursGAService.js");
const SRC_CTRL = read("backend-logic/verseArch/openHoursGA/openHoursGAController.js");
const SRC_ROUTES = read("backend-logic/verseArch/openHoursGA/openHoursGARoutes.js");
const SRC_CAD_SERVICE = read("backend-logic/verseArch/openHoursCadence/cadenceService.js");
const SRC_CAD_MODEL = read("backend-logic/verseArch/openHoursCadence/cadenceModel.js");
const SRC_PROMPT_MODEL = read("backend-logic/verseArch/promptEngine/promptEngineModel.js");
const SRC_PROMPT_SQL = read("backend-logic/scripts/sql/2026-06-15_verse_prompt_engine.sql");
const SRC_COMPILER = read("backend-logic/verseArch/templateCompiler/compiler.cjs");
const SRC_CATALOG = read("backend-logic/verseArch/templateCompiler/diversityCatalog.cjs");
const SRC_MOD = read("backend-logic/verseArch/services/verseModerationService.js");
const SRC_BLOCK = read("rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx");
const SRC_HOOK = read("rora-frontend/src/blocks/features/useOpenHoursCadence.js");
const SRC_CSS = read("rora-frontend/src/verse-hybrid-club.css");
const SRC_RUNNER = read("scripts/jobs/runCadenceScheduler.mjs");

const ALL_GA = SRC_POLICY + SRC_MODEL + SRC_SERVICE + SRC_CTRL + SRC_ROUTES;

// Case 1 — Scope guard
{
  ok("1: GA code creates no Verse Resources or generic resource registry", !/verse_resources|VerseResource|resource_registry|archive_registry/i.test(ALL_GA + SRC_BLOCK));
  ok("1: GA routes stay under /open-hours", /\/:id\/open-hours\/archive/.test(SRC_ROUTES) && /\/:id\/open-hours\/responses\/:responseId\/feature/.test(SRC_ROUTES));
  ok("1: no Channel Hub rails or chat-first UI in Open Hours", !/chatroomRail|channelList|channelStage|message-list-first|messageList|freeChat/.test(SRC_BLOCK + SRC_CSS));
  ok("1: Prompt Engine is reused, not rewritten", /usePromptEngine/.test(SRC_BLOCK) && /getResponseById/.test(SRC_SERVICE) && !/CREATE TABLE[^;]*prompt_engine_v2/i.test(SRC_PROMPT_SQL + ALL_GA));
  ok("1: Hearth GA code is not imported into Open Hours GA", !/hearthGA|hearthCore|PinnedDrop|SoftComposer/.test(ALL_GA));
}

// Case 2 — Archive contract
{
  const prompts = [
    { id: "p-closed", cadence_id: "c-1", status: "closed", text: "Closed ritual", opens_at: "2026-06-14T18:00:00Z", closes_at: "2026-06-14T22:00:00Z" },
    { id: "p-live", cadence_id: "c-1", status: "live", text: "Live ritual", opens_at: "2026-06-16T18:00:00Z", closes_at: "2026-06-16T22:00:00Z" },
    { id: "p-hearth", cadence_id: null, status: "closed", text: "Hearth prompt", opens_at: "2026-06-13T18:00:00Z", closes_at: "2026-06-13T22:00:00Z" },
  ];
  const responses = [
    { id: "r-1", prompt_id: "p-closed", verse_id: 1, subaccount_id: 10, value: { text: "renew" }, created_at: "2026-06-14T19:00:00Z" },
    { id: "r-2", prompt_id: "p-closed", verse_id: 1, subaccount_id: 11, value: { text: "gather" }, created_at: "2026-06-14T19:01:00Z" },
  ];
  const featuredRows = [{ id: "f-1", prompt_id: "p-closed", cadence_id: "c-1", response_id: "r-2", status: "featured", featured_at: "2026-06-14T20:00:00Z", featured_by: 9 }];
  const archive = ga.buildArchiveItems({ prompts, responses, featuredRows, navTarget: "/verse/oh/feed" });
  ok("2: archive includes only closed/archived cadence-linked prompts", archive.length === 1 && archive[0].promptId === "p-closed");
  ok("2: archive counts responses and responders", archive[0].responseCount === 2 && archive[0].responderCount === 2);
  ok("2: archive shapes featured response", archive[0].featuredResponse?.responseId === "r-2");
  ok("2: archive nav target points to archive surface", /surface=archive/.test(archive[0].navTarget));
  ok("2: model query excludes live and non-cadence prompts", /\.not\("cadence_id",\s*"is",\s*null\)/.test(SRC_MODEL) && /\.in\("status",\s*\["closed",\s*"archived"\]\)/.test(SRC_MODEL));
  ok("2: response reads are visible-only", /verse_prompt_responses/.test(SRC_MODEL) && /\.eq\("status",\s*"visible"\)/.test(SRC_MODEL + SRC_PROMPT_MODEL + SRC_CAD_MODEL));
  ok("2: no fake archive rows from compiler/manifest", !/archiveItems|liveRitual|featuredResponse/.test(JSON.stringify(loungeFeature(compileOpenHours())?.props?.data || {})));
}

// Case 3 — Streak contract
{
  const prompts = [
    { id: "p1", cadence_id: "c1", opens_at: "2026-06-14T18:00:00Z" },
    { id: "p2", cadence_id: "c1", opens_at: "2026-06-15T18:00:00Z" },
    { id: "p3", cadence_id: null, opens_at: "2026-06-16T18:00:00Z" },
  ];
  const responses = [
    { id: "r1", prompt_id: "p1", subaccount_id: 50, created_at: "2026-06-14T18:20:00Z" },
    { id: "r2", prompt_id: "p2", subaccount_id: 50, created_at: "2026-06-15T18:20:00Z" },
    { id: "r3", prompt_id: "p3", subaccount_id: 50, created_at: "2026-06-16T18:20:00Z" },
  ];
  const streak = ga.computeOpenHoursStreak({ prompts, responses, cadence: { recurrence_kind: "daily", timezone: "UTC" }, subaccountId: 50, now: Date.parse("2026-06-15T23:00:00Z") });
  ok("3: streak computes current/best from cadence-linked responses", streak.currentStreak === 2 && streak.longestStreak === 2);
  ok("3: Hearth/non-cadence response does not count", streak.lastParticipatedPromptId === "p2");
  ok("3: missed state is non-punitive", ga.computeOpenHoursStreak({ prompts, responses, cadence: { recurrence_kind: "daily", timezone: "UTC" }, subaccountId: 50, now: Date.parse("2026-06-18T23:00:00Z") }).punitive === false);
  ok("3: timezone helper is used for period keys", ga.periodKeyForInstant({ instant: "2026-06-15T01:00:00Z", timezone: "America/Los_Angeles", recurrenceKind: "daily" }).startsWith("day:"));
  ok("3: service persists narrow streak row", /verse_open_hours_streaks/.test(SRC_MODEL) && /upsertStreakRow/.test(SRC_SERVICE));
  ok("3: model streak reads are verse-scoped", /verse_open_hours_streaks[\s\S]*\.eq\("verse_id",\s*vid\)/.test(SRC_MODEL));
}

// Case 4 — Featured response contract
{
  ok("4: owner/cohost/mod gate is reused for feature mutations", /featureResponse[\s\S]{0,500}canManageCadence\(instance\.membership\)/.test(SRC_SERVICE));
  ok("4: feature resolves response by responseId + verseId", /getResponseById\(\{\s*responseId,\s*verseId\s*\}\)/.test(SRC_SERVICE));
  ok("4: feature requires cadence-linked prompt", /!prompt \|\| !prompt\.cadence_id/.test(SRC_SERVICE));
  ok("4: hidden response cannot be featured", /response\.status[\s\S]{0,120}RESPONSE_HIDDEN/.test(SRC_SERVICE));
  ok("4: one active feature per prompt is enforced by clear-then-insert", /eq\("prompt_id",\s*row\.prompt_id\)[\s\S]*insert/.test(SRC_MODEL));
  ok("4: clear featured route exists", /delete\("\/:id\/open-hours\/featured\/:featureId"/.test(SRC_ROUTES));
  ok("4: featured response moderation target exists", /open_hours_featured_response/.test(SRC_MOD) && /getFeaturedResponseById/.test(SRC_MOD));
  ok("4: archive reads featured responses", /listFeaturedResponsesForPrompts/.test(SRC_SERVICE) && /featuredResponse/.test(SRC_POLICY));
}

// Case 5 — Broadcast mode contract
{
  const responses = Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, prompt_id: "p", subaccount_id: i, value: { text: `answer ${i}` }, created_at: new Date(Date.UTC(2026, 5, 16, 18, i)).toISOString() }));
  const sampled = ga.sampleResponsesForMode({ responses, modeKey: "broadcast" });
  ok("5: broadcast mode bounds the response stream", sampled.mode === "broadcast" && sampled.sampled === true && sampled.responses.length === ga.BROADCAST_SAMPLE_LIMIT);
  ok("5: broadcast carries visible total/displayed counts", sampled.totalCount === 8 && sampled.displayedCount === ga.BROADCAST_SAMPLE_LIMIT);
  ok("5: club mode remains non-sampled in the GA summary", ga.sampleResponsesForMode({ responses, modeKey: "club" }).sampled === false);
  ok("5: Today read exposes responseSampling", /responseSampling:\s*ga\?\.responseSampling/.test(SRC_CAD_SERVICE));
  ok("5: frontend renders broadcast sampling separately from Prompt Engine stream", /function OpenHoursBroadcastSample/.test(SRC_BLOCK) && /data-role="broadcast-sampling"/.test(SRC_BLOCK));
}

// Case 6 — Host scheduling polish contract
{
  for (const fn of ["createCadence", "updateCadence", "pauseCadence", "resumeCadence", "skipNextCadence", "forceOpenCadence"]) {
    ok(`6: cadence service exposes ${fn}`, new RegExp(`export async function ${fn}\\b`).test(SRC_CAD_SERVICE));
  }
  ok("6: owner controls render pause/resume/skip/start", /function OwnerCadenceControls/.test(SRC_BLOCK) && /Start now/.test(SRC_BLOCK) && /Pause/.test(SRC_BLOCK) && /Skip next/.test(SRC_BLOCK));
  ok("6: create form captures template, response shape, duration/timezone", /CadenceCreateForm/.test(SRC_BLOCK) && /daysOfWeek/.test(SRC_BLOCK) && /durationHours/.test(SRC_BLOCK) && /resolvedOptions\(\)\.timeZone/.test(SRC_BLOCK));
  ok("6: member gates fail closed through canManageCadence", (SRC_CAD_SERVICE.match(/canManageCadence\(instance\.membership\)/g) || []).length >= 5);
  ok("6: support state is visible in frontend", /function OpenHoursSupportState/.test(SRC_BLOCK) && /data-role="support-state"/.test(SRC_BLOCK));
}

// Case 7 — Setup checklist contract
{
  for (const key of ["pick-ritual-cadence", "confirm-first-ritual", "invite-first-open-hour", "archive-first-ritual", "start-ritual-rhythm", "feature-first-response"]) {
    ok(`7: catalog includes setup task ${key}`, SRC_CATALOG.includes(`key: '${key}'`) || SRC_CATALOG.includes(`key: "${key}"`));
  }
  ok("7: cadence task completes from real cadence", /cadenceSetComplete:\s*!!cadence/.test(SRC_CAD_SERVICE));
  ok("7: first ritual task completes from live/closed prompt state", /firstRitualComplete:\s*!!ritual/.test(SRC_CAD_SERVICE));
  ok("7: invite task uses active member count", /getActiveMemberCount/.test(SRC_CAD_SERVICE) && /inviteFirstOpenHourComplete:\s*Number\(activeMemberCount/.test(SRC_CAD_SERVICE));
  ok("7: archive/featured/rhythm tasks complete from GA state", /archiveStartedComplete/.test(SRC_CAD_SERVICE) && /featuredResponseComplete/.test(SRC_CAD_SERVICE) && /streakStartedComplete/.test(SRC_CAD_SERVICE));
  ok("7: frontend maps Phase 6 setup completions", /archive-first-ritual/.test(SRC_BLOCK) && /feature-first-response/.test(SRC_BLOCK) && /start-ritual-rhythm/.test(SRC_BLOCK));
}

// Case 8 — Suggested objects contract
{
  const lounge = loungeFeature(compileOpenHours());
  ok("8: compiler emits suggested rituals and cadence templates as config", Array.isArray(lounge?.props?.data?.suggestedRituals) && Array.isArray(lounge?.props?.data?.cadenceTemplates));
  ok("8: suggestions are not live ritual rows", !("liveRitual" in (lounge?.props?.data || {})) && !("archive" in (lounge?.props?.data || {})));
  ok("8: accepting suggested ritual/cadence uses createCadence", /suggestedRituals/.test(SRC_BLOCK) && /cadenceTemplates/.test(SRC_BLOCK) && /oh\.createCadence/.test(SRC_BLOCK));
  ok("8: cadence template days flow into real cadence config", /daysOfWeek:\s*Array\.isArray\(template\.days\)/.test(SRC_BLOCK));
}

// Case 9 — Reminder/scheduler decision contract
{
  const support = ga.buildOpenHoursGASupportState({ archiveCount: 1, hasStreakState: true, featuredCount: 1, modeKey: "broadcast" });
  ok("9: scheduler truth is callable with recurring deployment unknown", support.scheduler.state === "callable" && support.scheduler.deployed === "unknown");
  ok("9: reminder delivery truth is deferred", support.reminders.state === "deferred");
  ok("9: UI does not claim reminders are delivered", !/reminders[\s\S]{0,180}(delivered|active notification)/i.test(SRC_BLOCK + SRC_POLICY));
  ok("9: runner documents it is not deployed recurring automation", /not a deployed recurring/i.test(SRC_RUNNER) && /deployment hook/i.test(SRC_RUNNER));
}

// Case 10 — Support/analytics/events contract
{
  ok("10: support state includes archive/streak/feature/broadcast/reminder/scheduler", ["archive", "streaks", "featuredResponse", "broadcast", "reminders", "scheduler"].every((k) => new RegExp(`${k}:\\s*\\{`).test(SRC_POLICY)));
  ok("10: GA events include archive/streak/feature events", ["ARCHIVE_VIEWED", "STREAK_REFRESHED", "RESPONSE_FEATURED", "RESPONSE_UNFEATURED"].every((k) => k in ga.OPEN_HOURS_GA_EVENTS));
  const evt = ga.buildOpenHoursGAEventPayload({ event: "response_featured", instance: { verseId: 7, slug: "oh", recipeKey: "open_hours", recipeInstanceId: "ri", navTarget: "/verse/oh/feed" }, cadenceId: "c", promptId: "p", responseId: "r", actorUserId: 28, actorSubaccountId: 50 });
  ok("10: events carry verseId/recipeInstanceId/cadenceId/promptId/responseId", evt.verseId === 7 && evt.recipeInstanceId === "ri" && evt.cadenceId === "c" && evt.promptId === "p" && evt.responseId === "r");
  ok("10: no aesthetic_club event identity", !("aesthetic_club" in evt) && !/aesthetic_club/.test(SRC_SERVICE.replace(/\/\/[^\n]*/g, "")));
  ok("10: service emits owner audit events for GA actions", /recordOwnerAuditEvent/.test(SRC_SERVICE) && /open_hours\.\$\{event\}/.test(SRC_SERVICE));
}

// Case 11 — Frontend Open Hours GA contract
{
  for (const name of ["OpenHoursFeaturedResponse", "OpenHoursStreakPanel", "OpenHoursBroadcastSample", "OpenHoursArchive", "OpenHoursSupportState"]) {
    ok(`11: frontend component ${name} exists`, new RegExp(`function ${name}\\b`).test(SRC_BLOCK));
  }
  for (const role of ["ritual", "this-week", "archive", "streak-state", "featured-response", "broadcast-sampling", "cadence-controls", "support-state"]) {
    ok(`11: data-role ${role} exists`, SRC_BLOCK.includes(`data-role="${role}"`));
  }
  ok("11: hook exposes feature/clear mutations", /featureResponse/.test(SRC_HOOK) && /clearFeaturedResponse/.test(SRC_HOOK));
  ok("11: Phase 6 CSS selectors exist", /v-hc-oh-featured/.test(SRC_CSS) && /v-hc-oh-streak/.test(SRC_CSS) && /v-hc-oh-archive/.test(SRC_CSS) && /v-hc-oh-broadcast/.test(SRC_CSS));
  ok("11: Open Hours still renders live Today via hook", /useOpenHoursCadence\(verseId/.test(SRC_BLOCK) && /<OpenHoursToday/.test(SRC_BLOCK));
}

// Case 12 — Existing regressions are covered by required sibling contracts
{
  for (const rel of [
    "scripts/audits/hybridClubOpenHoursCadenceContract.mjs",
    "scripts/audits/hybridClubHearthGAContract.mjs",
    "scripts/audits/hybridClubHearthCoreContract.mjs",
    "scripts/audits/hybridClubPromptEngineContract.mjs",
    "scripts/audits/hybridClubScaffoldingContract.mjs",
  ]) {
    ok(`12: prior contract exists: ${rel}`, exists(rel));
  }
  ok("12: compiler behavior declares Phase 6 Open Hours GA", /phase:\s*'6'/.test(SRC_COMPILER) && /openHoursGA:\s*recipeKey === 'open_hours'/.test(SRC_COMPILER));
}

console.log(`Hybrid Club Open Hours GA contract: ${passed} passed, ${failed} failed`);
if (failed) {
  console.error(failures.join("\n"));
  process.exit(1);
}
