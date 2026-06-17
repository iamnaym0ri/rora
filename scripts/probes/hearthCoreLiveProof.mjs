#!/usr/bin/env node
/**
 * Hybrid Club Phase 3 — Hearth Core LIVE proof (controlled, tagged).
 *
 * Exercises Ambient Room State + Presence Trace end-to-end against the LIVE
 * production tables, reusing the Phase 2 controlled Hearth verse (159, owner =
 * user 28, member = user 50 — both operator-owned). It sets the mood as owner,
 * resolves the bounded tokens, completes the set-mood setup task, leaves
 * check-in/wave/note traces as a member, verifies the recent stream + latest-
 * per-member + recency exclusion + prune, the trace moderation target, the
 * analytics counters, and route safety. The Phase 2 prompt rows are preserved.
 *
 * Marker: [phase3-hearth-core]. All created row ids are printed at the end.
 *
 * Run: node --env-file=backend-logic/.env scripts/probes/hearthCoreLiveProof.mjs
 */
import { supabase } from "../../backend-logic/shared/db.js";
import * as ambient from "../../backend-logic/verseArch/ambientRoomState/ambientRoomStateService.js";
import * as ambModel from "../../backend-logic/verseArch/ambientRoomState/ambientRoomStateModel.js";
import * as trace from "../../backend-logic/verseArch/presenceTrace/presenceTraceService.js";
import * as trcModel from "../../backend-logic/verseArch/presenceTrace/presenceTraceModel.js";
import { computeExpiresAt } from "../../backend-logic/verseArch/presenceTrace/presenceTracePolicy.js";
import { getActiveRecipeInstanceForVerse } from "../../backend-logic/verseArch/services/recipeInstanceService.js";
import { buildVerseInstanceRefFromVerseRow, buildVerseRouteTarget } from "../../backend-logic/verseArch/shared/verseInstanceRef.js";

const MARK = "[phase3-hearth-core]";
const VERSE = Number(process.env.HEARTH_PROOF_VERSE || 159);
const OWNER = 28, MEMBER = 50, NONMEMBER = 9999999;
let pass = 0, fail = 0;
const created = { verseId: VERSE, moodKind: "mood", traceIds: [], expiredTraceId: null };
function check(label, cond, extra = "") {
  if (cond) { pass += 1; console.log(`PASS  ${label}${extra ? "  — " + extra : ""}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra ? "  — " + extra : ""}`); }
}

try {
  const verseRow = await ambModel.getVerseRow(VERSE);
  if (!verseRow) throw new Error(`proof verse ${VERSE} not found — set HEARTH_PROOF_VERSE to a controlled Hearth verse`);
  const ri = await getActiveRecipeInstanceForVerse(VERSE).catch(() => null);
  console.log(`Using Hearth verse ${VERSE} (slug=${verseRow.slug}, recipeInstance=${ri?.id || "—"})`);

  // ── 0. Phase 2 prompt rows preserved ──────────────────────────────────────
  const { count: promptCount } = await supabase.from("verse_prompts").select("id", { count: "exact", head: true }).eq("verse_id", VERSE);
  check("Phase 2 prompt rows still present (not disturbed)", (promptCount || 0) >= 1, `prompts=${promptCount}`);

  // ── 1. Set mood as owner ───────────────────────────────────────────────────
  const set = await ambient.setAmbientState({ verseId: VERSE, userId: OWNER, kind: "mood", label: `slow & golden ${MARK}`, warmth: 78 });
  check("owner can set the room mood", set.ok && set.ambient && set.ambient.kind === "mood" && Number(set.ambient.warmth) === 78, `set_by=${set.ambient?.set_by}`);
  check("set-mood returns bounded --hc-ambient-* token overrides (not raw literals)",
    set.ok && set.tokens && Object.keys(set.tokens).every((k) => k.startsWith("--hc-ambient-")) && /^#[0-9a-f]{6}$/i.test(set.tokens["--hc-ambient-accent"] || ""),
    JSON.stringify(set.tokens));

  // ── 2. Member CANNOT set mood ──────────────────────────────────────────────
  const memberSet = await ambient.setAmbientState({ verseId: VERSE, userId: MEMBER, kind: "mood", label: "not allowed" });
  check("member CANNOT set the mood (403 FORBIDDEN)", memberSet.ok === false && memberSet.httpStatus === 403);

  // ── 3. Read ambient + resolve tokens by verseId ────────────────────────────
  const resolved = await ambient.getResolvedAmbient({ verseId: VERSE, kind: "mood" });
  check("ambient reads live by verseId + resolves tokens (contrast-guarded)",
    resolved.ok && resolved.ambient && resolved.ambient.label.includes(MARK) && Object.keys(resolved.tokens).length === 3);

  // ── 4. Setup checklist: set-mood completes from the live row ────────────────
  const moodComplete = await ambient.isMoodSetComplete({ verseId: VERSE });
  check("set-room-mood setup task completes from the live ambient row", moodComplete.complete === true);

  // ── 5. Leave traces as member (check_in → wave → note) ──────────────────────
  const ci = await trace.leaveTrace({ verseId: VERSE, userId: MEMBER, kind: "check_in" });
  check("member can leave a check_in", ci.ok && ci.trace.kind === "check_in", `id=${ci.trace?.id}`);
  if (ci.trace) created.traceIds.push(ci.trace.id);
  const wv = await trace.leaveTrace({ verseId: VERSE, userId: MEMBER, kind: "wave" });
  check("member can leave a wave", wv.ok && wv.trace.kind === "wave");
  if (wv.trace) created.traceIds.push(wv.trace.id);
  const nt = await trace.leaveTrace({ verseId: VERSE, userId: MEMBER, kind: "note", note: `${MARK} working quietly tonight` });
  check("member can leave a note", nt.ok && nt.trace.kind === "note" && nt.trace.note.includes(MARK));
  if (nt.trace) created.traceIds.push(nt.trace.id);

  // ── 6. Validation: note requires text; non-member rejected ──────────────────
  const emptyNote = await trace.leaveTrace({ verseId: VERSE, userId: MEMBER, kind: "note", note: "   " });
  check("empty note rejected (422)", emptyNote.ok === false && emptyNote.httpStatus === 422);
  const nonMember = await trace.leaveTrace({ verseId: VERSE, userId: NONMEMBER, kind: "check_in" });
  check("non-member CANNOT leave a trace (403)", nonMember.ok === false && nonMember.httpStatus === 403);

  // ── 7. Recent stream + latest-per-member ───────────────────────────────────
  const recent = await trace.listRecentTraces({ verseId: VERSE, userId: OWNER });
  check("recent stream returns the live member traces (newest first)", recent.ok && recent.traces.length >= 3 && recent.traces[0].kind === "note");
  // resolve the member's subaccount to check latest-per-member
  const memberMem = await trcModel.getActiveMembership({ verseId: VERSE, userId: MEMBER });
  const latest = await trace.getLatestTraceByMember({ verseId: VERSE, subaccountId: memberMem.subaccount_id });
  check("latest-trace-per-member resolves the newest trace (the note)", latest.ok && latest.trace && latest.trace.kind === "note");

  // ── 8. Recency exclusion + prune ───────────────────────────────────────────
  const nowIso = new Date().toISOString();
  const { data: expiredRow } = await supabase.from("verse_presence_traces").insert([{
    verse_id: VERSE, subaccount_id: memberMem.subaccount_id, kind: "check_in", note: `${MARK} stale`,
    status: "visible", created_at: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
    expires_at: new Date(Date.now() - 1000).toISOString(),
  }]).select("id").single();
  created.expiredTraceId = expiredRow?.id || null;
  const afterExpired = await trace.listRecentTraces({ verseId: VERSE, userId: OWNER });
  check("an already-expired trace is EXCLUDED from the recent stream", !afterExpired.traces.some((t) => t.id === expiredRow.id), `expired=${expiredRow?.id}`);
  const pruned = await trace.pruneExpiredTraces({ verseId: VERSE, userId: OWNER });
  check("owner prune flips expired traces to status=expired (non-destructive)", pruned.ok && pruned.pruned >= 1, `pruned=${pruned.pruned}`);

  // ── 9. Trace moderation target ─────────────────────────────────────────────
  const mod = await trace.getTraceModerationTarget({ verseId: VERSE, traceId: nt.trace.id });
  check("presence_trace moderation target resolves verseId/traceId/subaccountId/kind/navTarget",
    mod.ok && mod.target.verseId === VERSE && mod.target.traceId === nt.trace.id && mod.target.subaccountId != null &&
    mod.target.kind === "note" && !!mod.target.navTarget && mod.target.usedTemplateKeyIdentity === false);

  // ── 10. Analytics ──────────────────────────────────────────────────────────
  const tAn = await trace.getTraceAnalytics({ verseId: VERSE });
  check("trace analytics: traceCount/checkInCount/traceMemberCount/recentTraceCount present",
    tAn.ok && tAn.summary.traceCount >= 2 && tAn.summary.checkInCount >= 1 && tAn.summary.traceMemberCount >= 1 && typeof tAn.summary.recentTraceCount === "number",
    JSON.stringify(tAn.summary));
  const aAn = await ambient.getAmbientAnalytics({ verseId: VERSE });
  check("ambient analytics: hasMood + moodChangeCount + latestMoodAge", aAn.ok && aAn.summary.hasMood === true && typeof aAn.summary.moodChangeCount === "number" && aAn.summary.latestMoodAgeMs != null, JSON.stringify(aAn.summary));

  // ── 11. Route safety (never /verse/aesthetic_club) ─────────────────────────
  const ref = buildVerseInstanceRefFromVerseRow(verseRow, { recipeInstance: ri, source: "verse_row" });
  const route = buildVerseRouteTarget(ref);
  check("route is slug-based + safe, never /verse/aesthetic_club",
    route.safe === true && route.pathname.startsWith(`/verse/${verseRow.slug}`) && !route.pathname.includes("aesthetic_club"), route.pathname);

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
