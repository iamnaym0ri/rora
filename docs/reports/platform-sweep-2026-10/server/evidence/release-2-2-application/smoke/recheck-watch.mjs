// Release 2.2 step 5: after the switch, read the re-check status (service_role, READ ONLY) and audit counts until the
// first full pass has started, then a few ticks more. Prints mode, cycle and counts only; never an object or outcome.
import { audit, svc } from "./smoke-db.mjs";
const rows = [];
const end = Date.now() + 6 * 60 * 1000; let started = null;
while (Date.now() < end) {
  const s = await svc(async (q) => ({ v: (await q("SELECT public.media_recheck_status_v1() v"))[0].v }));
  const a = await audit(async (q) => { const o = {}; for (const t of ["media_recheck_mode_log", "media_recheck_items", "media_object_withholds", "media_object_withhold_events"]) o[t] = Number((await q("SELECT sweep_audit.row_count($1::regclass) n", ["public." + t]))[0].n); return o; });
  const h = await (await fetch("https://api.rorasocial.com/health")).json();
  const w = h.workers?.["essential.media_recheck"] || {};
  const row = { at: new Date().toISOString(), status: { mode: s.v.mode, cycle: s.v.cycle, cycleStartedAt: s.v.cycleStartedAt, inventory: s.v.inventory, checkedThisCycle: s.v.checkedThisCycle, due: s.v.due, batchSize: s.v.batchSize },
    audit: Object.fromEntries(Object.entries(a).filter(([k]) => k !== "as")), worker: { status: w.status, totalRuns: w.totalRuns, successRuns: w.successRuns, processed: w.processed, halted: w.halted }, health: h.status, knownContent: h.knownContent?.state };
  rows.push(row); console.log(JSON.stringify(row));
  if (s.v.cycle >= 1 && !started) started = Date.now();
  if (started && Date.now() - started > 150000) break;
  await new Promise((r) => setTimeout(r, 30000));
}
