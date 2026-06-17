#!/usr/bin/env node
/**
 * Hybrid Club (Phase 3) — Hearth Core contract.
 *
 * Executable contract for the two Hearth-Core primitives:
 *   • Ambient Room State (Mood) + the bounded ambient→token resolver (§6.2)
 *   • Presence Trace (check_in / wave / note) + recency/prune + moderation
 *
 * Proves the schema shape, the instance-native service/model surfaces, the
 * permission gates, the bounded+contrast-guarded token resolver, live-seed-at-
 * creation, the moderation + analytics/event hooks, the setup-checklist
 * completion, and the Open-Hours non-Cadence guard — all WITHOUT a live database
 * (pure policy functions + compiled manifests + source/SQL scans), the same
 * pure-contract pattern as the Phase 2 Prompt Engine audit.
 *
 * The live DB behavior (real mood row, real traces, prune, one-per-member-latest)
 * is proven separately by scripts/probes/hearthCoreLiveProof.mjs once the SQL
 * artifact (backend-logic/scripts/sql/2026-06-15_verse_ambient_trace.sql) is
 * applied — see the Phase 3 report.
 *
 * This corresponds to blueprint §10 Phase 2 — Ambient Room State + Presence
 * Trace (construction-track Phase 3 — Hearth Core).
 *
 * Run: node scripts/audits/hybridClubHearthCoreContract.mjs
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const { compileVersePayload } = await import("../../backend-logic/verseArch/templateCompiler/index.cjs");
const amb = await import("../../backend-logic/verseArch/ambientRoomState/ambientRoomStatePolicy.js");
const trace = await import("../../backend-logic/verseArch/presenceTrace/presenceTracePolicy.js");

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
const SQL = read("backend-logic/scripts/sql/2026-06-15_verse_ambient_trace.sql");
const SRC_AMB_SVC = read("backend-logic/verseArch/ambientRoomState/ambientRoomStateService.js");
const SRC_AMB_MODEL = read("backend-logic/verseArch/ambientRoomState/ambientRoomStateModel.js");
const SRC_TRC_SVC = read("backend-logic/verseArch/presenceTrace/presenceTraceService.js");
const SRC_TRC_MODEL = read("backend-logic/verseArch/presenceTrace/presenceTraceModel.js");
const SRC_MOD = read("backend-logic/verseArch/services/verseModerationService.js");
const SRC_BLOCK = read("rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx");
const SRC_HOOK = read("rora-frontend/src/blocks/features/useHearthCore.js");

// Extract each real CREATE TABLE block.
const I_AMB = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_ambient_state (");
const I_TRC = SQL.indexOf("CREATE TABLE IF NOT EXISTS verse_presence_traces (");
const BLK_AMB = SQL.slice(I_AMB, I_TRC);
const BLK_TRC = SQL.slice(I_TRC);

// ════════════════════════════════════════════════════════════════════════════
// Case 1 — Schema contract
// ════════════════════════════════════════════════════════════════════════════
{
  ok("1: verse_ambient_state table defined", /CREATE TABLE IF NOT EXISTS verse_ambient_state/.test(SQL));
  ok("1: verse_presence_traces table defined", /CREATE TABLE IF NOT EXISTS verse_presence_traces/.test(SQL));
  for (const col of ["verse_id", "kind", "label", "warmth", "accent", "set_by", "set_at"]) {
    ok(`1: verse_ambient_state has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_AMB));
  }
  for (const col of ["id", "verse_id", "subaccount_id", "kind", "note", "surface_ref", "status", "created_at", "expires_at"]) {
    ok(`1: verse_presence_traces has ${col}`, new RegExp(`\\b${col}\\b`).test(BLK_TRC));
  }
  ok("1: ambient PRIMARY KEY (verse_id, kind)", /PRIMARY KEY\s*\(verse_id,\s*kind\)/.test(BLK_AMB));
  ok("1: trace index (verse_id, created_at DESC)", /verse_presence_traces\s*\(verse_id,\s*created_at DESC\)/.test(SQL));
  ok("1: trace index (verse_id, expires_at)", /verse_presence_traces\s*\(verse_id,\s*expires_at\)/.test(SQL));
  ok("1: trace index (verse_id, subaccount_id, created_at DESC)", /verse_presence_traces\s*\(verse_id,\s*subaccount_id,\s*created_at DESC\)/.test(SQL));
  ok("1: trace index (verse_id, status)", /verse_presence_traces\s*\(verse_id,\s*status\)/.test(SQL));
  ok("1: ambient kind CHECK in (mood, theme)", /kind\s+IN\s*\('mood','theme'\)/.test(SQL));
  ok("1: trace kind CHECK in (check_in, wave, note, reaction)", /kind\s+IN\s*\('check_in','wave','note','reaction'\)/.test(SQL));
  ok("1: trace status CHECK in (visible, hidden, expired)", /status\s+IN\s*\('visible','hidden','expired'\)/.test(SQL));
  ok("1: warmth bounded 0..100", /warmth\s*>=\s*0\s*AND\s*warmth\s*<=\s*100/.test(SQL));
  ok("1: expires_at is NOT NULL (recency required)", /expires_at\s+timestamptz\s+NOT NULL/.test(BLK_TRC));
  ok("1: NO verse_cadences table created", !/CREATE TABLE[^;]*verse_cadences/.test(SQL));
  ok("1: NO archive table created", !/CREATE TABLE[^;]*verse_(ritual_)?archive/.test(SQL));
  ok("1: NO streak table created", !/CREATE TABLE[^;]*verse_streaks/.test(SQL));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 2 — Ambient service contract (operation surface)
// ════════════════════════════════════════════════════════════════════════════
{
  const required = ["getAmbientState", "getAmbientForVerse", "setAmbientState", "seedAmbientForNewVerse", "resolveAmbientTokens", "isMoodSetComplete"];
  for (const fn of required) {
    ok(`2: ambient service exposes ${fn}`, new RegExp(`export (async )?function ${fn}\\b|export const ${fn}\\b|export \\{[^}]*\\b${fn}\\b`).test(SRC_AMB_SVC));
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Case 3 — Ambient instance scoping
// ════════════════════════════════════════════════════════════════════════════
{
  ok("3: model getAmbientState scopes by verse_id", /getAmbientState[\s\S]{0,400}\.eq\("verse_id"/.test(SRC_AMB_MODEL));
  ok("3: model upsertAmbientState scopes by verse_id", /upsertAmbientState[\s\S]{0,1500}\.eq\("verse_id"/.test(SRC_AMB_MODEL));
  ok("3: no ambient read keyed by template_key", !/\.eq\("template_key"/.test(SRC_AMB_MODEL));
  ok("3: no aesthetic_club used as a query value in the ambient model", !/["']aesthetic_club["']/.test(SRC_AMB_MODEL));
  // PK (verse_id, kind) ⇒ mood and theme are separate rows; two verses are
  // independent; an Open Hours theme can never overwrite a Hearth mood.
  ok("3: PK (verse_id, kind) keeps mood/theme independent", /PRIMARY KEY\s*\(verse_id,\s*kind\)/.test(SQL));
  const t = amb.resolveAmbientModerationTarget({ verseId: 7, ambient: { verse_id: 7, kind: "mood", label: "x" } });
  ok("3: ambient target carries verseId", t.verseId === 7);
  ok("3: ambient target never uses templateKey identity", t.usedTemplateKeyIdentity === false);
  const bad = amb.resolveAmbientModerationTarget({ ambient: { kind: "mood", label: "x" } });
  ok("3: ambient target fails closed without verseId", bad.ok === false);
}

// ════════════════════════════════════════════════════════════════════════════
// Case 4 — Ambient validation + permission
// ════════════════════════════════════════════════════════════════════════════
{
  ok("4: valid mood label accepted", amb.validateAmbientState({ kind: "mood", label: "slow & golden", warmth: 70 }).ok === true);
  ok("4: empty label rejected", amb.validateAmbientState({ kind: "mood", label: "  " }).code === "EMPTY_LABEL");
  ok("4: long label rejected", amb.validateAmbientState({ kind: "mood", label: "x".repeat(61) }).code === "LABEL_TOO_LONG");
  ok("4: warmth below 0 rejected", amb.validateAmbientState({ kind: "mood", label: "ok", warmth: -1 }).code === "WARMTH_OUT_OF_RANGE");
  ok("4: warmth above 100 rejected", amb.validateAmbientState({ kind: "mood", label: "ok", warmth: 101 }).code === "WARMTH_OUT_OF_RANGE");
  ok("4: non-integer warmth rejected", amb.validateAmbientState({ kind: "mood", label: "ok", warmth: 50.5 }).code === "INVALID_WARMTH");
  ok("4: invalid accent rejected", amb.validateAmbientState({ kind: "mood", label: "ok", accent: "not-a-color" }).code === "INVALID_ACCENT");
  ok("4: valid accent accepted + normalized", amb.validateAmbientState({ kind: "mood", label: "ok", accent: "#ABC" }).value.accent === "#aabbcc");
  // permission gate
  ok("4: owner can set mood", amb.canSetMood({ role: "owner", status: "active" }) === true);
  ok("4: cohost can set mood", amb.canSetMood({ role: "cohost", status: "active" }) === true);
  ok("4: member CANNOT set mood", amb.canSetMood({ role: "member", status: "active" }) === false);
  ok("4: inactive owner CANNOT set mood", amb.canSetMood({ role: "owner", status: "inactive" }) === false);
  ok("4: null membership CANNOT set mood", amb.canSetMood(null) === false);
  ok("4: service gates setAmbientState on canSetMood", /setAmbientState[\s\S]{0,400}canSetMood\(instance\.membership\)/.test(SRC_AMB_SVC));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 5 — Ambient token resolver (bounded + contrast-guarded)
// ════════════════════════════════════════════════════════════════════════════
{
  const base = { accent: "#e8a24a" };
  const miss = amb.resolveAmbientTokenOverrides(null, {}, base);
  ok("5: missing ambient falls back to variant tokens (empty overrides)", miss.fellBack === true && Object.keys(miss.tokens).length === 0);

  const w0 = amb.resolveAmbientTokenOverrides({ kind: "mood", label: "x", warmth: 0 }, {}, base);
  const w50 = amb.resolveAmbientTokenOverrides({ kind: "mood", label: "x", warmth: 50 }, {}, base);
  const w100 = amb.resolveAmbientTokenOverrides({ kind: "mood", label: "x", warmth: 100 }, {}, base);
  ok("5: warmth=50 is neutral (accent ≈ base)", w50.tokens["--hc-ambient-accent"].toLowerCase() === "#e8a24a");
  ok("5: warmth=0 produces a bounded cool override (accent shifts, surface alpha > 0)", w0.tokens["--hc-ambient-accent"].toLowerCase() !== "#e8a24a" && /0\.(0[1-9]|1[0-4])/.test(w0.tokens["--hc-ambient-surface"]));
  ok("5: warmth=100 produces a bounded warm override", w100.tokens["--hc-ambient-accent"].toLowerCase() !== "#e8a24a");
  // bounded: the accent never moves more than the safe mix toward an anchor.
  const cold = amb.hexToRgb(w0.tokens["--hc-ambient-accent"]);
  const warm = amb.hexToRgb(w100.tokens["--hc-ambient-accent"]);
  ok("5: warm accent is redder than cool accent (temperature applied, bounded)", warm[0] >= cold[0] && warm[2] <= cold[2]);
  // invalid accent in a (legacy/bad) row is ignored, not emitted raw.
  const badAccent = amb.resolveAmbientTokenOverrides({ kind: "mood", label: "x", warmth: 70, accent: "javascript:alert(1)" }, {}, base);
  ok("5: invalid row accent ignored (no raw literal leaks)", badAccent.notes.includes("invalid_accent_ignored") && /^#[0-9a-f]{6}$/i.test(badAccent.tokens["--hc-ambient-accent"]));
  // contrast guard: a too-dark base is pulled back toward legibility.
  const dark = amb.resolveAmbientTokenOverrides({ kind: "mood", label: "x", warmth: 0 }, {}, { accent: "#0a0a0a" });
  ok("5: contrast guard exists + applies on a too-dark accent", dark.contrastGuarded === true);
  // navigationSkin / structure can NEVER be emitted by ambient.
  ok("5: navigationSkin cannot be changed by ambient", !Object.keys(w100.tokens).some((k) => /navigation|skin|structure/i.test(k)));
  // every output is a CSS custom property, never a bare control name.
  ok("5: output uses --hc-ambient-* token keys only", Object.keys(w100.tokens).every((k) => k.startsWith("--hc-ambient-")));
  // maxTokenDelta clamp is honored when supplied tighter than the ceiling.
  const tight = amb.resolveAmbientTokenOverrides({ kind: "mood", label: "x", warmth: 100 }, { ambientBinding: { maxTokenDelta: 0.02 } }, base);
  const tightRgb = amb.hexToRgb(tight.tokens["--hc-ambient-accent"]);
  const looseRgb = amb.hexToRgb(w100.tokens["--hc-ambient-accent"]);
  ok("5: tighter maxTokenDelta shifts the accent less", Math.abs(tightRgb[0] - 232) <= Math.abs(looseRgb[0] - 232));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 6 — Hearth ambient seed
// ════════════════════════════════════════════════════════════════════════════
{
  const payload = compile("hearth", 6101);
  const seed = amb.resolveSeedAmbient(payload);
  ok("6: Hearth seeds a mood row", !!seed && seed.kind === "mood");
  eq("6: seed label from the variant starter mood", seed.label, "slow & golden");
  ok("6: seed warmth carried from the binding", seed.warmth === 70);
  // the seed write keys by verseId + recipeInstanceId in the service.
  ok("6: seed write keys by verseId", /upsertAmbientState\(\{[\s\S]{0,160}verseId/.test(SRC_AMB_SVC));
  ok("6: seed write keys by recipeInstanceId", /recipeInstanceId:\s*resolvedRecipeInstanceId/.test(SRC_AMB_SVC));
  // frontend renders the LIVE ambient row, never the manifest seed label.
  ok("6: block fetches live ambient via useHearthCore", /useHearthCore/.test(SRC_BLOCK) && /hc\.data\?\.ambient\?\.state/.test(SRC_BLOCK));
  ok("6: block never renders the manifest seed label as a live Hearth mood", !/ambientSeedLabel[\s\S]{0,40}data-live="true"/.test(SRC_BLOCK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 7 — Presence Trace service contract (operation surface)
// ════════════════════════════════════════════════════════════════════════════
{
  const required = ["leaveTrace", "listRecentTraces", "getLatestTraceByMember", "getPresenceTraceSummary", "pruneExpiredTraces", "getTraceModerationTarget", "featureTrace", "hideTrace"];
  for (const fn of required) {
    ok(`7: trace service exposes ${fn}`, new RegExp(`export (async )?function ${fn}\\b|export const ${fn}\\b|export \\{[^}]*\\b${fn}\\b`).test(SRC_TRC_SVC));
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Case 8 — Presence Trace validation
// ════════════════════════════════════════════════════════════════════════════
{
  ok("8: valid check_in accepted (no note needed)", trace.validateTraceInput({ kind: "check_in" }).ok === true);
  ok("8: valid wave accepted (no note needed)", trace.validateTraceInput({ kind: "wave" }).ok === true);
  ok("8: note trace requires note", trace.validateTraceInput({ kind: "note", note: "  " }).code === "NOTE_REQUIRED");
  ok("8: note trace accepted with text", trace.validateTraceInput({ kind: "note", note: "working quietly" }).ok === true);
  ok("8: note length bounded", trace.validateTraceInput({ kind: "note", note: "x".repeat(201) }).code === "NOTE_TOO_LONG");
  ok("8: invalid kind rejected", trace.validateTraceInput({ kind: "shout" }).code === "INVALID_KIND");
  ok("8: reaction requires a surface_ref target", trace.validateTraceInput({ kind: "reaction" }).code === "SURFACE_REF_REQUIRED");
  // expires_at generated in the future from the recency window.
  const exp = trace.computeExpiresAt({ createdAt: Date.now(), windowHours: 48 });
  ok("8: expires_at generated in the future", new Date(exp).getTime() > Date.now());
  ok("8: window clamps to the hard ceiling", trace.resolveWindowHours(99999) === trace.TRACE_LIMITS.maxWindowHours);
  // expired traces excluded by the recency filter.
  const past = { status: "visible", expires_at: new Date(Date.now() - 1000).toISOString() };
  const future = { status: "visible", expires_at: new Date(Date.now() + 60000).toISOString(), subaccount_id: 1, created_at: new Date().toISOString() };
  ok("8: expired trace is not live", trace.isTraceLive(past) === false);
  ok("8: hidden trace is not live", trace.isTraceLive({ status: "hidden", expires_at: future.expires_at }) === false);
  ok("8: live trace passes", trace.isTraceLive(future) === true);
  // permission: non-member / no-seat fails closed.
  ok("8: active member with seat can leave a trace", trace.canLeaveTrace({ status: "active", subaccount_id: 5 }) === true);
  ok("8: member without a seat CANNOT leave a trace", trace.canLeaveTrace({ status: "active" }) === false);
  ok("8: non-member CANNOT leave a trace", trace.canLeaveTrace(null) === false);
  // service gates: leave requires membership + a seat; trace keyed by own seat.
  ok("8: service leaveTrace requires canLeaveTrace", /leaveTrace[\s\S]{0,500}canLeaveTrace\(instance\.membership\)/.test(SRC_TRC_SVC));
  ok("8: service writes the trace with the viewer's OWN subaccount", /subaccount_id:\s*Number\(instance\.membership\.subaccount_id\)/.test(SRC_TRC_SVC));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 9 — Trace stream scoping
// ════════════════════════════════════════════════════════════════════════════
{
  ok("9: model listRecentTraces scopes by verse_id", /listRecentTraces[\s\S]{0,500}\.eq\("verse_id"/.test(SRC_TRC_MODEL));
  ok("9: model getLatestTraceByMember scopes by verse_id + subaccount_id", /getLatestTraceByMember[\s\S]{0,600}\.eq\("verse_id"[\s\S]{0,200}\.eq\("subaccount_id"/.test(SRC_TRC_MODEL));
  ok("9: recent read enforces visible + not-expired", /listRecentTraces[\s\S]{0,500}\.eq\("status",\s*"visible"\)[\s\S]{0,120}\.gt\("expires_at"/.test(SRC_TRC_MODEL));
  ok("9: no trace read keyed by template_key", !/\.eq\("template_key"/.test(SRC_TRC_MODEL));
  ok("9: no aesthetic_club used as a query value in the trace model", !/["']aesthetic_club["']/.test(SRC_TRC_MODEL));
  // pure filter drops hidden + expired even if a stale row slips through.
  const rows = [
    { id: "a", status: "visible", subaccount_id: 1, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 60000).toISOString() },
    { id: "b", status: "hidden", subaccount_id: 1, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 60000).toISOString() },
    { id: "c", status: "visible", subaccount_id: 2, created_at: new Date().toISOString(), expires_at: new Date(Date.now() - 60000).toISOString() },
  ];
  const live = trace.filterLiveTraces(rows);
  eq("9: filterLiveTraces keeps only the visible, unexpired trace", live.map((r) => r.id), ["a"]);
  const latest = trace.latestTracePerMember(rows);
  ok("9: latestTracePerMember resolves per subaccount", latest.has(1) && latest.has(2));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 10 — Trace moderation target
// ════════════════════════════════════════════════════════════════════════════
{
  const t = trace.resolveTraceModerationTarget({
    verseId: 9, recipeInstanceId: "ri-1",
    trace: { id: "tr9", verse_id: 9, subaccount_id: 5, kind: "note", note: "be kind", created_at: new Date().toISOString() },
    navTarget: { path: "/verse/x", verseId: 9 },
  });
  ok("10: target resolves verseId", t.verseId === 9);
  ok("10: target includes traceId", t.traceId === "tr9");
  ok("10: target includes subaccountId", t.subaccountId === 5);
  ok("10: target includes kind + note content", t.kind === "note" && t.content === "be kind");
  ok("10: target includes navTarget", !!t.navTarget);
  ok("10: target never uses templateKey identity", t.usedTemplateKeyIdentity === false);
  const bad = trace.resolveTraceModerationTarget({ trace: { id: "tr1", kind: "note" } });
  ok("10: cross-verse / no-verseId target fails closed", bad.ok === false);
  // moderation service gained presence_trace + did not regress.
  ok("10: moderation service handles presence_trace target", /targetType === "presence_trace"/.test(SRC_MOD));
  ok("10: moderation service preserves prompt_response target (no regression)", /targetType === "prompt" \|\| targetType === "prompt_response"/.test(SRC_MOD));
  ok("10: moderation service preserves Channel Hub targets (no regression)", /targetType === "message"/.test(SRC_MOD) && /targetType === "channel"/.test(SRC_MOD) && /targetType === "post"/.test(SRC_MOD));
  ok("10: unknown target_type still fails last", /unknown target_type/.test(SRC_MOD));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 11 — Analytics / events
// ════════════════════════════════════════════════════════════════════════════
{
  const me = amb.buildAmbientEventPayload({
    event: amb.AMBIENT_EVENTS.MOOD_SET,
    instance: { verseId: 9, slug: "hc-h", recipeKey: "hearth", recipeInstanceId: "ri-1", navTarget: { path: "/verse/hc-h/feed" } },
    kind: "mood", label: "slow & golden", warmth: 70, actorSubaccountId: 5, actorUserId: 28,
  });
  ok("11: ambient_mood_set carries verseId", me.verseId === 9 && me.event === "ambient_mood_set");
  ok("11: ambient event carries recipeKey/recipeInstanceId", me.recipeKey === "hearth" && me.recipeInstanceId === "ri-1");
  ok("11: ambient event carries actor + navTarget", me.actorSubaccountId === 5 && me.actorUserId === 28 && !!me.navTarget);
  ok("11: no aesthetic_club identity in the ambient event", JSON.stringify(me).indexOf("aesthetic_club") === -1);

  const te = trace.buildTraceEventPayload({
    event: trace.TRACE_EVENTS.TRACE_CREATED,
    instance: { verseId: 9, slug: "hc-h", recipeKey: "hearth", recipeInstanceId: "ri-1", navTarget: { path: "/verse/hc-h/feed" } },
    traceId: "tr1", kind: "check_in", actorSubaccountId: 5, actorUserId: 28,
  });
  ok("11: presence_trace_created carries verseId", te.verseId === 9 && te.event === "presence_trace_created");
  ok("11: trace event carries traceId + actor + navTarget", te.traceId === "tr1" && te.actorSubaccountId === 5 && !!te.navTarget);

  const a = trace.summarizeTraceAnalytics({
    traces: [
      { subaccount_id: 1, kind: "check_in", created_at: new Date().toISOString() },
      { subaccount_id: 1, kind: "wave", created_at: new Date().toISOString() },
      { subaccount_id: 2, kind: "check_in", created_at: new Date().toISOString() },
    ],
  });
  eq("11: traceCount", a.traceCount, 3);
  eq("11: checkInCount", a.checkInCount, 2);
  eq("11: traceMemberCount (distinct seats)", a.traceMemberCount, 2);
  ok("11: recentTraceCount present", typeof a.recentTraceCount === "number");
  // moodChangeCount counter is wired in the ambient analytics.
  ok("11: ambient analytics includes moodChangeCount", /moodChangeCount/.test(SRC_AMB_SVC));
  // events go through the instance-native owner-audit sink, not the predefined registry.
  ok("11: ambient events use the owner-audit instance sink", /recordOwnerAuditEvent/.test(SRC_AMB_SVC));
  ok("11: trace events use the owner-audit instance sink", /recordOwnerAuditEvent/.test(SRC_TRC_SVC));
  ok("11: events build canonical instance context", /buildEventInstanceContext/.test(SRC_AMB_SVC) && /buildEventInstanceContext/.test(SRC_TRC_SVC));
  ok("11: no aesthetic_club identity written in ambient/trace services", !/["']aesthetic_club["']/.test(SRC_AMB_SVC) && !/["']aesthetic_club["']/.test(SRC_TRC_SVC));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 12 — Setup checklist
// ════════════════════════════════════════════════════════════════════════════
{
  ok("12: isMoodSetComplete reads the live ambient row by verseId", /isMoodSetComplete[\s\S]{0,400}getAmbientState\(\{ verseId/.test(SRC_AMB_SVC));
  ok("12: set-mood completes only when a real labelled row exists", /complete\s*=\s*!!\(ambient && String\(ambient\.label/.test(SRC_AMB_SVC));
  // frontend completes the task ONLY from live state, never from the manifest seed.
  ok("12: block reads moodSetComplete from live lounge state", /moodSetComplete\s*=\s*!!hc\.data\?\.setup\?\.moodSetComplete/.test(SRC_BLOCK));
  ok("12: block marks set-room-mood complete only when live-complete", /task\.key === "set-room-mood" && moodSetComplete/.test(SRC_BLOCK));
  ok("12: write-first-prompt task still completes from the live prompt", /task\.key === "write-first-prompt" && firstPromptComplete/.test(SRC_BLOCK));
  // cadence tasks stay deferred (no completion wiring for them).
  ok("12: no cadence task completion wired", !/pick-ritual-cadence[\s\S]{0,40}complete/.test(SRC_BLOCK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 13 — Frontend integration
// ════════════════════════════════════════════════════════════════════════════
{
  ok("13: Mood Band reads live ambient state", /MoodBand/.test(SRC_BLOCK) && /hc\.data\?\.ambient\?\.state/.test(SRC_BLOCK));
  ok("13: ambient tokens applied as CSS variables (not raw literals)", /style=\{ambientTokens\}/.test(SRC_BLOCK) && /hc\.data\.ambient\.tokens/.test(SRC_BLOCK));
  ok("13: Trace Stream reads live traces", /recentTraces/.test(SRC_BLOCK) && /v-hc-trace-stream/.test(SRC_BLOCK));
  ok("13: Leave Trace mutation exists", /leaveTrace/.test(SRC_BLOCK) && /leaveTrace/.test(SRC_HOOK));
  ok("13: set-mood mutation exists", /setMood/.test(SRC_BLOCK) && /setMood/.test(SRC_HOOK));
  ok("13: Prompt Block still reads the live prompt (Phase 2 not regressed)", /usePromptEngine/.test(SRC_BLOCK) && /PromptCard/.test(SRC_BLOCK));
  ok("13: hook fetches live rows by verseId from /hearth/lounge", /\/verses\/\$\{verseId\}\/hearth\/lounge/.test(SRC_HOOK));
  ok("13: no channel rail / message-stream introduced", !/channelRail|channel-list|messageStream|channel_tabs/i.test(SRC_BLOCK));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 14 — Open Hours non-Cadence guard
// ════════════════════════════════════════════════════════════════════════════
{
  // Strip comments/prose so the "no scheduler" scan checks real CODE, not the
  // explanatory comments that legitimately say "no scheduler / no cron".
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
  const CODE = stripComments(SRC_AMB_SVC) + stripComments(SRC_AMB_MODEL) + stripComments(SRC_TRC_SVC) + stripComments(SRC_TRC_MODEL);
  ok("14: no verse_cadences table created", !/CREATE TABLE[^;]*verse_cadences/.test(SQL));
  ok("14: no scheduler/cron primitives in the ambient or trace code", !/setInterval\(|setTimeout\(|node-cron|cron\.schedule|next_run_at|nextRunAt|verse_cadences/.test(CODE));
  // Open Hours' theme seed is structurally supported but NOT written live in P3.
  const ohPayload = compile("open_hours", 6102);
  const ohSeed = amb.resolveSeedAmbient(ohPayload);
  ok("14: Open Hours ambient seed resolves as a theme (structural)", ohSeed && ohSeed.kind === "theme");
  ok("14: seed service DEFERS a non-mood (theme) seed (no live theme row in P3)", /seed\.kind\s*!==\s*"mood"[\s\S]{0,120}non_mood_seed_deferred/.test(SRC_AMB_SVC));
  // Phase 5 replaced the deferred placeholder with the live OpenHoursToday
  // surface (its countdown is derived from the live prompt's closes_at, never
  // faked from manifest config).
  ok("14: block renders the live OpenHoursToday surface (Phase 5)", /function OpenHoursToday\b/.test(SRC_BLOCK) && !/ritual-placeholder/.test(SRC_BLOCK));
  ok("14: countdown derives from closes_at, not faked from manifest config", /function RitualCountdown\b/.test(SRC_BLOCK) && /new Date\(closesAt\)\.getTime\(\)/.test(SRC_BLOCK) && !/durationHours[\s\S]{0,40}countdown/i.test(SRC_BLOCK));
  ok("14: no archive/streak behavior introduced", !/archiv|streak/i.test(stripComments(SRC_TRC_SVC) + stripComments(SRC_AMB_SVC)));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 15 — Phase 2 / prior surfaces not regressed (structural)
// ════════════════════════════════════════════════════════════════════════════
{
  // The Hearth-Core migration does NOT touch the Prompt-Engine tables.
  ok("15: ambient/trace migration does not alter verse_prompts", !/ALTER TABLE\s+verse_prompts|DROP TABLE\s+verse_prompts/.test(SQL));
  ok("15: ambient/trace migration is additive (only the two new tables)", (SQL.match(/CREATE TABLE IF NOT EXISTS/g) || []).length === 2);
  ok("15: Prompt Engine lounge endpoint still emitted by the block", /usePromptEngine/.test(SRC_BLOCK));
}

// ─── Summary ────────────────────────────────────────────────────────────────
process.stdout.write("\nHybrid Club Hearth Core Contract (Phase 3)\n");
process.stdout.write("  (blueprint §10 Phase 2 — Ambient Room State + Presence Trace)\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);
if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const f of failures) process.stdout.write(`  ${f}\n`);
}
process.stdout.write(failed === 0 ? "\nCONTRACT_RESULT=PASS\n" : "\nCONTRACT_RESULT=FAIL\n");
process.exit(failed === 0 ? 0 : 1);
