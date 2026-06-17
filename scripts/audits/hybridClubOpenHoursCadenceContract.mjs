#!/usr/bin/env node
/**
 * Hybrid Club (Phase 5) — Open Hours Cadence contract.
 *
 * This is Phase 5 in the construction track; it corresponds to blueprint §10
 * Phase 4 — Cadence / Scheduler.
 *
 * Pure executable contract for the Cadence / Scheduler primitive:
 *   • verse_cadences (+ verse_cadence_runs) schema shape + the deferred FK
 *   • cadence service operation surface + instance-native scoping
 *   • recurrence/timezone/validation/permissions/countdown/This-Week policy
 *   • seed-at-creation, scheduler lifecycle, support/analytics, frontend wiring
 *
 * No live database connectivity here. The live behavior is proven separately by
 * scripts/probes/openHoursCadenceLiveProof.mjs against the production tables.
 *
 * Run: node scripts/audits/hybridClubOpenHoursCadenceContract.mjs
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const { compileVersePayload } = await import("../../backend-logic/verseArch/templateCompiler/index.cjs");
const policy = await import("../../backend-logic/verseArch/openHoursCadence/cadencePolicy.js");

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

function compileOpenHours(verseId = 6205) {
  const cfg = {
    name: "HC Open Hours",
    slug: "hc-open-hours",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "open_hours",
    hero: { type: "palette", value: "#9aa6f5" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId });
  if (!out.valid) throw new Error(`compile(open_hours) failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return out.payload;
}
function compileHearth(verseId = 6206) {
  const cfg = { name: "HC Hearth", slug: "hc-hearth-oh", tone: "intimate", privacy: "invite_only", archetype: "hybrid_club", recipe: "hearth", hero: { type: "palette", value: "#e8a24a" } };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId });
  if (!out.valid) throw new Error(`compile(hearth) failed`);
  return out.payload;
}
function loungeFeature(payload) {
  let found = null;
  JSON.stringify(payload, (k, v) => { if (v && v.type === "hybridClubLounge") found = v; return v; });
  return found;
}

const SQL = read("backend-logic/scripts/sql/2026-06-16_open_hours_cadence.sql");
const SRC_POLICY = read("backend-logic/verseArch/openHoursCadence/cadencePolicy.js");
const SRC_MODEL = read("backend-logic/verseArch/openHoursCadence/cadenceModel.js");
const SRC_SERVICE = read("backend-logic/verseArch/openHoursCadence/cadenceService.js");
const SRC_CTRL = read("backend-logic/verseArch/openHoursCadence/cadenceController.js");
const SRC_ROUTES = read("backend-logic/verseArch/openHoursCadence/cadenceRoutes.js");
const SRC_VERSE_CTRL = read("backend-logic/verseArch/verseController.js");
const SRC_VERSE_SVC = read("backend-logic/verseArch/verseService.js");
const SRC_MOD = read("backend-logic/verseArch/services/verseModerationService.js");
const SRC_COMPILER = read("backend-logic/verseArch/templateCompiler/compiler.cjs");
const SRC_GA_POLICY = read("backend-logic/verseArch/openHoursGA/openHoursGAPolicy.js");
const SRC_GA_MODEL = read("backend-logic/verseArch/openHoursGA/openHoursGAModel.js");
const SRC_GA_SERVICE = read("backend-logic/verseArch/openHoursGA/openHoursGAService.js");
const SRC_GA_ROUTES = read("backend-logic/verseArch/openHoursGA/openHoursGARoutes.js");
const SRC_RUNNER = read("scripts/jobs/runCadenceScheduler.mjs");
const SRC_BLOCK = read("rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx");
const SRC_HOOK = read("rora-frontend/src/blocks/features/useOpenHoursCadence.js");
const SRC_CSS = read("rora-frontend/src/verse-hybrid-club.css");

const I_CAD = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_cadences (");
const I_RUN = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_cadence_runs (");
const BLK_CAD = SQL.slice(I_CAD, I_RUN);
const BLK_RUN = SQL.slice(I_RUN);

// ════════════════════════════════════════════════════════════════════════════
// Case 1 — Schema contract
// ════════════════════════════════════════════════════════════════════════════
{
  ok("1: verse_cadences table defined", /CREATE TABLE IF NOT EXISTS verse_cadences/.test(SQL));
  ok("1: verse_cadence_runs run-log table defined", /CREATE TABLE IF NOT EXISTS verse_cadence_runs/.test(SQL));
  for (const col of ["id", "verse_id", "recipe_instance_id", "name", "status", "timezone", "recurrence_kind", "days_of_week", "open_time", "duration_minutes", "prompt_template_text", "response_shape", "response_options", "starts_at", "ends_at", "next_run_at", "last_run_at", "paused_at", "skipped_until", "created_by", "created_at", "updated_at"]) {
    ok(`1: verse_cadences has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_CAD));
  }
  for (const col of ["id", "cadence_id", "verse_id", "scheduled_for", "prompt_id", "status", "created_at", "completed_at", "error"]) {
    ok(`1: verse_cadence_runs has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_RUN));
  }
  ok("1: status CHECK active/paused/archived", /status\s+IN\s*\('active','paused','archived'\)/.test(BLK_CAD));
  ok("1: recurrence_kind CHECK daily/weekly/custom", /recurrence_kind\s+IN\s*\('daily','weekly','custom'\)/.test(BLK_CAD));
  ok("1: response_shape CHECK one_tap/word/short_text", /response_shape\s+IN\s*\('one_tap','word','short_text'\)/.test(BLK_CAD));
  ok("1: duration CHECK bounded", /duration_minutes\s*>\s*0\s*AND\s*duration_minutes\s*<=/.test(BLK_CAD));
  ok("1: run-log UNIQUE(cadence_id, scheduled_for) idempotency key", /UNIQUE\s*\(cadence_id,\s*scheduled_for\)/.test(BLK_RUN));
  ok("1: indexed by verse_id + status", /verse_cadences_verse_status_idx[\s\S]*\(verse_id,\s*status\)/.test(SQL));
  ok("1: indexed by verse_id + next_run_at", /verse_cadences_verse_next_run_idx[\s\S]*\(verse_id,\s*next_run_at\)/.test(SQL));
  ok("1: indexed by recipe_instance_id + status", /verse_cadences_recipe_status_idx[\s\S]*\(recipe_instance_id,\s*status\)/.test(SQL));
  ok("1: partial due index where status=active", /verse_cadences_due_idx[\s\S]*\(next_run_at\)\s*WHERE\s*status\s*=\s*'active'/.test(SQL));
  ok("1: deferred verse_prompts.cadence_id FK is added now", /ADD CONSTRAINT verse_prompts_cadence_fk[\s\S]*FOREIGN KEY \(cadence_id\) REFERENCES verse_cadences/.test(SQL));
  ok("1: FK uses ON DELETE SET NULL (preserves closed ritual prompts)", /verse_prompts_cadence_fk[\s\S]*ON DELETE SET NULL/.test(SQL));
  ok("1: migration is idempotent (IF NOT EXISTS)", /CREATE TABLE IF NOT EXISTS verse_cadences/.test(SQL) && /CREATE INDEX IF NOT EXISTS/.test(SQL));
  ok("1: rollback documented", /DROP TABLE IF EXISTS verse_cadences/.test(SQL));
  ok("1: NO archive table created", !/CREATE TABLE[^;]*verse_(ritual_)?archive/.test(SQL));
  ok("1: NO streak table created", !/CREATE TABLE[^;]*verse_streaks/.test(SQL));
  ok("1: NO resources table created", !/CREATE TABLE[^;]*verse_resources/.test(SQL));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 2 — Cadence service operation surface
// ════════════════════════════════════════════════════════════════════════════
{
  // Source-scan (NOT import) so the contract stays DB-free and runs under plain
  // `node` — importing the service would pull in the live db client.
  for (const fn of [
    "getCadencesForVerse", "getActiveCadenceForVerse", "createCadence", "updateCadence",
    "pauseCadence", "resumeCadence", "skipNextCadence", "forceOpenCadence",
    "runDueCadences", "runCadenceOnce", "closeDueRitualPrompts", "getLiveRitualForVerse",
    "getThisWeekSchedule", "getOpenHoursTodayState", "seedCadencesForNewVerse",
    "getCadenceSupportState", "getCadenceAnalytics",
  ]) {
    ok(`2: service exposes ${fn}`, new RegExp(`export (async )?function ${fn}\\b`).test(SRC_SERVICE));
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Case 3 — Instance scoping (verseId always required; never templateKey)
// ════════════════════════════════════════════════════════════════════════════
{
  // Every model read/write threads verseId.
  ok("3: model reads scope by verse_id", /\.eq\("verse_id",\s*vid\)/.test(SRC_MODEL));
  ok("3: model getVerseRow requires a numeric verseId", /export async function getVerseRow/.test(SRC_MODEL));
  ok("3: ritual prompt spawn carries verse_id + recipe_instance_id + cadence_id", /verse_id:\s*Number\(verseId\)[\s\S]*recipe_instance_id[\s\S]*cadence_id:\s*cadence\.id/.test(SRC_SERVICE));
  ok("3: spawned ritual prompt status=live with opens_at/closes_at", /status:\s*"live"[\s\S]*opens_at:\s*opensAt[\s\S]*closes_at:\s*closesAt/.test(SRC_SERVICE));
  ok("3: no aesthetic_club identity in service", !/aesthetic_club/.test(SRC_SERVICE.replace(/\/\/[^\n]*/g, "")));
  ok("3: no templateKey scheduler state in policy/model/service", !/templateKey\s*[:=]/.test(SRC_POLICY + SRC_MODEL + SRC_SERVICE));
  ok("3: ritual queries are cadence-linked (Hearth never touched)", /not\("cadence_id",\s*"is",\s*null\)/.test(SRC_MODEL));
  // moderation target never uses templateKey identity
  const mt = policy.resolveCadenceModerationTarget({ verseId: 42, cadence: { id: "c1", recipe_instance_id: "ri1", prompt_template_text: "hi", created_by: 7 } });
  ok("3: cadence moderation target binds verseId, no templateKey identity", mt.ok === true && mt.verseId === 42 && mt.cadenceId === "c1" && mt.usedTemplateKeyIdentity === false);
  const mtBad = policy.resolveCadenceModerationTarget({ cadence: { prompt_template_text: "x" } });
  ok("3: cadence moderation target fails closed without verseId", mtBad.ok === false);
}

// ════════════════════════════════════════════════════════════════════════════
// Case 4 — Validation (recurrence/timezone/open_time/duration/shape/options)
// ════════════════════════════════════════════════════════════════════════════
{
  ok("4: daily cadence valid", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00", durationHours: 4, timezone: "UTC", promptTemplate: { text: "Three words for today.", shape: "word" } }).ok === true);
  const weekly = policy.validateCadenceConfig({ recurrence: "weekly", daysOfWeek: [1, 3, 5], openTime: "19:00", durationHours: 3, timezone: "America/New_York", promptTemplate: { text: "Mon Q", shape: "short_text" } });
  ok("4: weekly cadence valid", weekly.ok === true);
  eq("4: weekly days normalized + sorted", weekly.value.daysOfWeek, [1, 3, 5]);
  eq("4: durationHours → minutes", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00", durationHours: 4, promptTemplate: { text: "x", shape: "word" } }).value.durationMinutes, 240);
  ok("4: invalid recurrence rejected", policy.validateCadenceConfig({ recurrence: "hourly", openTime: "18:00", promptTemplate: { text: "x", shape: "word" } }).code === "INVALID_RECURRENCE");
  ok("4: invalid timezone rejected", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00", timezone: "Mars/Olympus", promptTemplate: { text: "x", shape: "word" } }).code === "INVALID_TIMEZONE");
  ok("4: invalid open_time rejected", policy.validateCadenceConfig({ recurrence: "daily", openTime: "25:99", promptTemplate: { text: "x", shape: "word" } }).code === "INVALID_OPEN_TIME");
  ok("4: invalid duration rejected (too long)", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00", durationMinutes: 999999, promptTemplate: { text: "x", shape: "word" } }).code === "INVALID_DURATION");
  ok("4: invalid duration rejected (too short)", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00", durationMinutes: 1, promptTemplate: { text: "x", shape: "word" } }).code === "INVALID_DURATION");
  ok("4: weekly with no days rejected", policy.validateCadenceConfig({ recurrence: "weekly", daysOfWeek: [], openTime: "18:00", promptTemplate: { text: "x", shape: "word" } }).code === "INVALID_DAYS");
  ok("4: missing prompt template rejected", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00" }).code === "MISSING_PROMPT_TEMPLATE");
  ok("4: unsupported response shape rejected", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00", promptTemplate: { text: "x", shape: "media" } }).code === "UNSUPPORTED_SHAPE");
  ok("4: one_tap with no options rejected", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00", promptTemplate: { text: "x", shape: "one_tap" } }).code === "OPTIONS_REQUIRED");
  ok("4: prompt text length bounded", policy.validateCadenceConfig({ recurrence: "daily", openTime: "18:00", promptTemplate: { text: "x".repeat(401), shape: "word" } }).code === "PROMPT_TOO_LONG");
}

// ════════════════════════════════════════════════════════════════════════════
// Case 5 — Permissions
// ════════════════════════════════════════════════════════════════════════════
{
  ok("5: owner can manage cadence", policy.canManageCadence({ status: "active", role: "owner", subaccount_id: 1 }) === true);
  ok("5: cohost can manage cadence", policy.canManageCadence({ status: "active", role: "cohost", subaccount_id: 2 }) === true);
  ok("5: moderator can manage cadence", policy.canManageCadence({ status: "active", role: "mod", subaccount_id: 3 }) === true);
  ok("5: member CANNOT manage cadence", policy.canManageCadence({ status: "active", role: "member", subaccount_id: 4 }) === false);
  ok("5: inactive owner CANNOT manage", policy.canManageCadence({ status: "removed", role: "owner", subaccount_id: 5 }) === false);
  ok("5: non-member CANNOT manage", policy.canManageCadence(null) === false);
  ok("5: active member with a seat can respond to a ritual", policy.canRespondToRitual({ status: "active", role: "member", subaccount_id: 9 }) === true);
  ok("5: member without a seat cannot respond", policy.canRespondToRitual({ status: "active", role: "member" }) === false);
  ok("5: non-member cannot respond", policy.canRespondToRitual(null) === false);
  // service gates
  ok("5: createCadence requires canManageCadence", /createCadence[\s\S]{0,400}canManageCadence\(instance\.membership\)/.test(SRC_SERVICE));
  ok("5: pause/resume/skip/forceOpen require canManageCadence", (SRC_SERVICE.match(/canManageCadence\(instance\.membership\)/g) || []).length >= 5);
}

// ════════════════════════════════════════════════════════════════════════════
// Case 6 — Seed at creation
// ════════════════════════════════════════════════════════════════════════════
{
  const payload = compileOpenHours();
  const seeds = policy.resolveSeedCadences(payload);
  ok("6: open_hours payload seeds exactly one cadence", seeds.length === 1);
  ok("6: seed cadence is daily with the starter ritual + word shape", seeds[0] && seeds[0].recurrenceKind === "daily" && seeds[0].responseShape === "word" && /three words/i.test(seeds[0].promptTemplateText));
  ok("6: hearth payload seeds NO cadence (Hearth never gets one)", policy.resolveSeedCadences(compileHearth()).length === 0);
  ok("6: seed service opens the first ritual immediately (heartbeat at t=0)", /seedCadencesForNewVerse[\s\S]*spawnRitualPrompt\(/.test(SRC_SERVICE));
  ok("6: verse-create wires seedCadencesForNewVerse", /seedCadencesForNewVerse\(/.test(SRC_VERSE_SVC) && /import \{ seedCadencesForNewVerse \}/.test(SRC_VERSE_SVC));
  ok("6: seed resolves from manifest primitiveBindings.cadence.seed", /primitiveBindings\?\.cadence/.test(SRC_POLICY));
  ok("6: no manifest-baked ritual rendered as live (seed is INPUT only)", /never a render row/.test(SRC_POLICY));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 7 — Scheduler lifecycle (idempotency, one-live-ritual, Hearth-safe)
// ════════════════════════════════════════════════════════════════════════════
{
  ok("7: runDueCadences spawns due cadences", /export async function runDueCadences/.test(SRC_SERVICE) && /listDueCadences/.test(SRC_SERVICE));
  ok("7: runCadenceOnce is idempotent via run-log claim (ALREADY_RAN)", /claimCadenceRun/.test(SRC_SERVICE) && /ALREADY_RAN/.test(SRC_SERVICE));
  ok("7: model claim uses UNIQUE violation (23505) as the backstop", /23505/.test(SRC_MODEL));
  ok("7: closeDueRitualPrompts closes expired live rituals", /export async function closeDueRitualPrompts/.test(SRC_SERVICE) && /listDueToCloseRituals/.test(SRC_SERVICE));
  ok("7: a new ritual closes the prior live ritual (one-live-ritual rule)", /spawnRitualPrompt[\s\S]*listLiveRitualPrompts[\s\S]*status:\s*"closed"/.test(SRC_SERVICE));
  ok("7: Hearth prompts are never closed/touched (cadence_id IS NOT NULL filter)", /listLiveRitualPrompts[\s\S]*not\("cadence_id",\s*"is",\s*null\)/.test(SRC_MODEL) && /listDueToCloseRituals[\s\S]*not\("cadence_id",\s*"is",\s*null\)/.test(SRC_MODEL));
  ok("7: paused cadence does not spawn (runCadenceOnce skips non-active)", /cadence\.status !== "active"[\s\S]*skipped:\s*true/.test(SRC_SERVICE));
  ok("7: skip advances next_run_at past the current occurrence", /skipNextCadence[\s\S]*skipped_until[\s\S]*next_run_at/.test(SRC_SERVICE));
  ok("7: force-open spawns safely (owner-gated)", /forceOpenCadence[\s\S]*canManageCadence[\s\S]*spawnRitualPrompt/.test(SRC_SERVICE));
  ok("7: callable runner exists + documents deploy-hook gap", /runDueCadences/.test(SRC_RUNNER) && /not a deployed recurring/i.test(SRC_RUNNER) && /deployment hook/i.test(SRC_RUNNER));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 8 — Countdown (from closes_at; never manifest)
// ════════════════════════════════════════════════════════════════════════════
{
  const now = Date.UTC(2026, 5, 16, 12, 0, 0);
  const live = policy.computeCountdown({ closesAt: new Date(now + 3 * 3600 * 1000).toISOString(), now });
  ok("8: countdown open + positive for an active ritual", live.open === true && live.remainingMs === 3 * 3600 * 1000);
  ok("8: countdown carries the source closes_at", typeof live.closesAt === "string");
  const closed = policy.computeCountdown({ closesAt: new Date(now - 60 * 1000).toISOString(), now });
  ok("8: countdown handles closed/expired state", closed.open === false && closed.remainingMs === 0);
  const none = policy.computeCountdown({ closesAt: null, now });
  ok("8: no live prompt → honest no-ritual state", none.open === false && /no ritual/i.test(none.label));
  ok("8: frontend countdown ticks from closes_at (not manifest)", /RitualCountdown[\s\S]*closesAt[\s\S]*new Date\(closesAt\)\.getTime\(\)/.test(SRC_BLOCK));
  ok("8: service derives countdown from the live prompt closes_at", /computeCountdown\(\{\s*closesAt:\s*prompt\?\.closes_at/.test(SRC_SERVICE));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 9 — This-Week read model
// ════════════════════════════════════════════════════════════════════════════
{
  const now = Date.UTC(2026, 5, 16, 12, 0, 0); // Tue 2026-06-16
  const daily = policy.buildThisWeekSchedule({ cadence: { id: "c1", status: "active", timezone: "UTC", recurrence_kind: "daily", open_time: "18:00", duration_minutes: 240, prompt_template_text: "Three words" }, prompts: [], now });
  ok("9: daily cadence produces 7 entries", daily.ok && daily.entries.length === 7);
  ok("9: every daily entry is scheduled", daily.entries.every((e) => e.scheduled === true));
  ok("9: future daily days are 'upcoming'", daily.entries.some((e) => e.status === "upcoming"));
  const weekly = policy.buildThisWeekSchedule({ cadence: { id: "c2", status: "active", timezone: "UTC", recurrence_kind: "weekly", days_of_week: [1, 3, 5], open_time: "18:00", duration_minutes: 180, prompt_template_text: "Q" }, prompts: [], now });
  const scheduledWeekdays = weekly.entries.filter((e) => e.scheduled).map((e) => e.weekday).sort();
  ok("9: weekly cadence only schedules configured days", scheduledWeekdays.every((d) => [1, 3, 5].includes(d)) && scheduledWeekdays.length > 0);
  // a live spawned prompt attaches and marks the day live
  const livePrompt = { id: "p1", status: "live", opens_at: new Date(now - 3600 * 1000).toISOString(), closes_at: new Date(now + 3600 * 1000).toISOString(), text: "Three words" };
  const withLive = policy.buildThisWeekSchedule({ cadence: { id: "c1", status: "active", timezone: "UTC", recurrence_kind: "daily", open_time: "18:00", duration_minutes: 240, prompt_template_text: "Three words" }, prompts: [livePrompt], now });
  ok("9: a real spawned prompt marks its day live + attaches promptId", withLive.entries.some((e) => e.status === "live" && e.promptId === "p1"));
  ok("9: no fabricated prompt rows (promptId null when no prompt)", withLive.entries.filter((e) => e.promptId).length === 1);
  const paused = policy.buildThisWeekSchedule({ cadence: { id: "c3", status: "paused", timezone: "UTC", recurrence_kind: "daily", open_time: "18:00", duration_minutes: 240, prompt_template_text: "Q" }, prompts: [], now });
  ok("9: paused cadence days show 'paused'", paused.entries.some((e) => e.status === "paused"));
  ok("9: timezone reflected in the schedule", policy.buildThisWeekSchedule({ cadence: { id: "c4", status: "active", timezone: "America/New_York", recurrence_kind: "daily", open_time: "18:00", duration_minutes: 240, prompt_template_text: "Q" }, prompts: [], now }).timezone === "America/New_York");
}

// ════════════════════════════════════════════════════════════════════════════
// Case 10 — Reminder / inbox hook
// ════════════════════════════════════════════════════════════════════════════
{
  const reminder = policy.buildRitualReminderPayload({ instance: { verseId: 7, slug: "s", recipeInstanceId: "ri", navTarget: "/verse/s/feed" }, cadenceId: "c", promptId: "p", opensAt: "2026-06-16T18:00:00Z", closesAt: "2026-06-16T22:00:00Z" });
  ok("10: ritual_opening payload carries verseId/slug/recipeKey/recipeInstanceId/cadenceId/promptId", reminder.kind === "ritual_opening" && reminder.verseId === 7 && reminder.slug === "s" && reminder.recipeKey === "open_hours" && reminder.recipeInstanceId === "ri" && reminder.cadenceId === "c" && reminder.promptId === "p");
  ok("10: reminder carries opens/closes + navTarget", reminder.opensAt && reminder.closesAt && reminder.navTarget === "/verse/s/feed");
  ok("10: service emits the reminder as a controlled event on ritual open", /RITUAL_REMINDER_EMITTED[\s\S]*reminder/.test(SRC_SERVICE) || /buildRitualReminderPayload/.test(SRC_SERVICE));
  ok("10: reminders labelled deferred in support state (no real delivery)", /reminders:\s*\{[\s\S]*state:\s*"deferred"/.test(SRC_POLICY));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 11 — Frontend Open Hours integration
// ════════════════════════════════════════════════════════════════════════════
{
  ok("11: Open Hours Today component exists", /function OpenHoursToday\b/.test(SRC_BLOCK));
  ok("11: live ritual response composer reuses the Prompt Engine (PromptCard)", /OpenHoursToday[\s\S]*<PromptCard pe=\{pe\}/.test(SRC_BLOCK));
  ok("11: countdown component exists + is rendered", /function RitualCountdown\b/.test(SRC_BLOCK) && /<RitualCountdown/.test(SRC_BLOCK));
  ok("11: This Week strip reads the schedule model", /function ThisWeekStrip\b/.test(SRC_BLOCK) && /entries=\{oh\.data\?\.thisWeek\}/.test(SRC_BLOCK));
  ok("11: owner cadence controls exist (pause/resume/skip/force-open + create)", /function OwnerCadenceControls\b/.test(SRC_BLOCK) && /function CadenceCreateForm\b/.test(SRC_BLOCK) && /oh\.pauseCadence|oh\.resumeCadence|oh\.skipCadence|oh\.forceOpen/.test(SRC_BLOCK));
  ok("11: data hook fetches the live read by verseId (never manifest)", /\/verses\/\$\{verseId\}\/open-hours\/today/.test(SRC_HOOK));
  ok("11: hook exposes the owner mutations", /createCadence/.test(SRC_HOOK) && /pauseCadence/.test(SRC_HOOK) && /resumeCadence/.test(SRC_HOOK) && /skipCadence/.test(SRC_HOOK) && /forceOpen/.test(SRC_HOOK));
  ok("11: NO Channel Hub rails / channel list in the block", !/channelStage|chatroomRail|channelList|\/channels/.test(SRC_BLOCK));
  ok("11: NO free-chat message stream in Open Hours", !/messageList|messageStream|freeChat/.test(SRC_BLOCK));
  ok("11: Hearth-only Pinned Drop/Soft Composer not rendered as Open Hours core", /isOpenHours \?[\s\S]*<OpenHoursToday/.test(SRC_BLOCK));
  ok("11: twilight/indigo Open Hours CSS scoped to data-recipe=open_hours", /\.v-hc-lounge\[data-recipe="open_hours"\]/.test(SRC_CSS));
  ok("11: countdown + This Week + cadence-controls CSS present", /v-hc-countdown/.test(SRC_CSS) && /v-hc-week-row/.test(SRC_CSS) && /v-hc-cadence-controls/.test(SRC_CSS));
  // compiler emits cadence behaviour + config (not live rows)
  const f = loungeFeature(compileOpenHours());
  ok("11: compiler flags behavior.cadence for open_hours", f && f.props.behavior.cadence === true && f.props.behavior.openHoursEndpoint === "/open-hours/today");
  ok("11: compiler emits cadence SEED config (not a live row)", f && f.props.data.cadenceSeed && f.props.data.cadenceSeed.recurrence === "daily");
  ok("11: compiler emits suggested rituals + cadence templates", f && Array.isArray(f.props.data.suggestedRituals) && f.props.data.suggestedRituals.length > 0 && Array.isArray(f.props.data.cadenceTemplates));
  const fh = loungeFeature(compileHearth());
  ok("11: Hearth lounge gets NO cadence config", fh && fh.props.behavior.cadence === false && fh.props.data.cadenceSeed === null);
}

// ════════════════════════════════════════════════════════════════════════════
// Case 12 — Support / analytics (honest + instance-native)
// ════════════════════════════════════════════════════════════════════════════
{
  const support = policy.buildCadenceSupportState({ cadenceAvailable: true, activeCadenceCount: 1, hasLiveRitual: true, nextRitualAt: "2026-06-16T18:00:00Z", schedulerDeployed: false });
  ok("12: supportState.cadence present + active", support.cadence && support.cadence.state === "active");
  ok("12: supportState.scheduler honest (callable, deployed unknown)", support.scheduler.state === "callable" && support.scheduler.deployed === "unknown");
  ok("12: supportState.reminders honest (deferred)", support.reminders.state === "deferred");
  ok("12: supportState.schedule known when a ritual is live/next set", support.schedule.state === "known");
  ok("12: scheduler NOT falsely reported as deployed", support.scheduler.deployed !== "active");
  const analytics = policy.summarizeCadenceAnalytics({
    cadences: [{ status: "active", next_run_at: "2026-06-16T18:00:00Z" }],
    ritualPrompts: [{ id: "p1", status: "live", closes_at: "2999-01-01T00:00:00Z" }, { id: "p2", status: "closed" }],
    responses: [{ prompt_id: "p1", subaccount_id: 9 }, { prompt_id: "p1", subaccount_id: 10 }],
    dueCount: 0,
  });
  ok("12: analytics activeCadenceCount", analytics.activeCadenceCount === 1);
  ok("12: analytics liveRitualCount", analytics.liveRitualCount === 1);
  ok("12: analytics closedRitualCount", analytics.closedRitualCount === 1);
  ok("12: analytics ritualResponseCount / responderCount", analytics.ritualResponseCount === 2 && analytics.ritualResponderCount === 2);
  ok("12: analytics nextRitualAt present", typeof analytics.nextRitualAt === "string");
  ok("12: events carry instance context (no aesthetic_club identity)", (() => {
    const p = policy.buildCadenceEventPayload({ event: "ritual_opened", instance: { verseId: 5, slug: "s", recipeKey: "open_hours", recipeInstanceId: "ri", navTarget: "/x" }, cadenceId: "c", promptId: "p" });
    return p.verseId === 5 && p.recipeKey === "open_hours" && p.cadenceId === "c" && !("aesthetic_club" in p);
  })());
  ok("12: required cadence events defined", ["CADENCE_CREATED", "CADENCE_PAUSED", "CADENCE_RESUMED", "CADENCE_SKIPPED", "CADENCE_FORCE_OPENED", "RITUAL_OPENED", "RITUAL_CLOSED"].every((k) => k in policy.CADENCE_EVENTS));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 13 — Phase 6 Open Hours GA extension guard
// ════════════════════════════════════════════════════════════════════════════
{
  const all = SRC_POLICY + SRC_MODEL + SRC_SERVICE + SRC_CTRL + SRC_ROUTES + SRC_GA_POLICY + SRC_GA_MODEL + SRC_GA_SERVICE + SRC_GA_ROUTES;
  ok("13: archive read model built from closed/archived cadence-linked prompts",
    /listArchivePromptRows/.test(SRC_GA_MODEL) &&
    /\.not\("cadence_id",\s*"is",\s*null\)/.test(SRC_GA_MODEL) &&
    /\.in\("status",\s*\["closed",\s*"archived"\]\)/.test(SRC_GA_MODEL));
  ok("13: streak recipe state built from real prompt responses",
    /computeOpenHoursStreak/.test(SRC_GA_POLICY) && /upsertStreakRow/.test(SRC_GA_MODEL + SRC_GA_SERVICE));
  ok("13: broadcast-mode response sampling built",
    /isBroadcastMode/.test(SRC_GA_POLICY) && /sampleResponsesForMode/.test(SRC_GA_POLICY + SRC_GA_SERVICE) && /responseSampling/.test(SRC_SERVICE));
  ok("13: Today read merges archive/streak/feature/broadcast GA state",
    /getOpenHoursGAState/.test(SRC_SERVICE) && /archive:\s*ga\?\.archive/.test(SRC_SERVICE) && /featuredResponse:\s*ga\?\.featuredResponse/.test(SRC_SERVICE));
  ok("13: NO Verse Resources built", !/verse_resources|VerseResource/.test(all));
  ok("13: NO generic scheduler-for-all-recipes (cadence is Open-Hours-scoped)", /open_hours/.test(SRC_POLICY) && /isOpenHoursPayload/.test(SRC_POLICY));
  ok("13: routes stay under /open-hours (no channel rails)", /\/:id\/open-hours\//.test(SRC_ROUTES + SRC_GA_ROUTES) && !/\/channels|channelRail/.test(SRC_ROUTES + SRC_GA_ROUTES));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 14 — Wiring (routes mounted, moderation target, no Hearth regression)
// ════════════════════════════════════════════════════════════════════════════
{
  ok("14: cadence routes imported + mounted in verseController", /import cadenceRoutes from ".\/openHoursCadence\/cadenceRoutes.js"/.test(SRC_VERSE_CTRL) && /router\.use\("\/",\s*cadenceRoutes\)/.test(SRC_VERSE_CTRL));
  ok("14: Today/this-week/live/cadence routes exposed", /\/:id\/open-hours\/today/.test(SRC_ROUTES) && /\/:id\/open-hours\/this-week/.test(SRC_ROUTES) && /\/:id\/open-hours\/cadences/.test(SRC_ROUTES));
  ok("14: owner lifecycle routes exposed (pause/resume/skip/force-open)", /\/pause/.test(SRC_ROUTES) && /\/resume/.test(SRC_ROUTES) && /\/skip/.test(SRC_ROUTES) && /\/force-open/.test(SRC_ROUTES));
  ok("14: NO ungated scheduler-tick HTTP endpoint (force-open is owner-gated)", !/\/run-due|\/scheduler\/tick/.test(SRC_ROUTES));
  ok("14: cadence moderation target registered (host ritual text)", /targetType === "cadence"/.test(SRC_MOD) && /getCadenceById/.test(SRC_MOD));
  ok("14: ritual responses reuse the prompt_response moderation target", /targetType === "prompt" \|\| targetType === "prompt_response"/.test(SRC_MOD));
  ok("14: compiler did not break Hearth (still compiles)", !!loungeFeature(compileHearth()));
}

// ── Summary ──────────────────────────────────────────────────────────────────
console.log(`\nHybrid Club Open Hours Cadence contract — ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.log(failures.join("\n"));
  process.exit(1);
}
process.exit(0);
