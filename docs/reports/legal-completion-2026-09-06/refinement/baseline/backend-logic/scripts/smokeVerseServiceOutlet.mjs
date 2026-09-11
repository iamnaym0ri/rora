// Command Panel V2 — Phase 5a — REAL-CLIENT smoke read.
//
// Phase 3's migration was structurally perfect and functionally unusable:
// direct-pg table creation did not inherit the Supabase API grants, every
// catalog check passed, and the real service-role client got a 403. A smoke read
// caught it. This is that smoke read, for this phase.
//
// It drives the ACTUAL runtime model — the same `serviceOutletModel` the routes
// use, over the same PostgREST client — rather than asserting that it would
// work. It writes nothing: the one RPC call targets a Verse id that cannot
// exist, so the function's own eligibility guard rejects it before any write.

import { serviceOutletModel } from "../verseArch/serviceOutlet/serviceOutletModel.js";
import { serviceOutlet } from "../verseArch/serviceOutlet/serviceOutletService.js";

const NO_SUCH_VERSE = 2147483600;
let ok = true;

function report(label, passed, detail = "") {
  if (!passed) ok = false;
  console.log(`${passed ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const bindings = await serviceOutletModel.listBindings({ verseId: NO_SUCH_VERSE });
report("listBindings reachable over PostgREST", bindings.ok === true,
  bindings.ok ? `${bindings.bindings.length} rows` : `${bindings.code}: ${bindings.error?.message}`);

const taps = await serviceOutletModel.listTaps({ verseId: NO_SUCH_VERSE });
report("listTaps reachable over PostgREST", taps.ok === true,
  taps.ok ? `${taps.taps.length} rows` : `${taps.code}: ${taps.error?.message}`);

const results = await serviceOutletModel.listResults({ verseId: NO_SUCH_VERSE });
report("listResults reachable over PostgREST", results.ok === true,
  results.ok ? `${results.results.length} rows` : `${results.code}: ${results.error?.message}`);

// The producer read is a READ of Phase 3's table through this phase's model.
const events = await serviceOutletModel.listOutletEvents({
  verseId: NO_SUCH_VERSE,
  families: ["entity", "health"],
  from: new Date(Date.now() - 3_600_000).toISOString(),
  through: new Date().toISOString(),
  limit: 1,
});
report("the producer read of Phase 3's event store is reachable", events.ok === true,
  events.ok ? `${events.events.length} rows` : `${events.code}: ${events.error?.message}`);

// EXECUTE reachability on the lifecycle authority. The target Verse cannot
// exist, so the function's own guard raises VSB02 and nothing is written. A 403
// here would look completely different from a VSB02.
const lifecycle = await serviceOutletModel.applyBindingLifecycle({
  verseId: NO_SUCH_VERSE,
  serviceKey: "smoke_probe",
  action: "attach",
  expectedState: null,
  nextState: "active",
  serviceVersion: "0.0.0",
  outletSchemaVersion: 1,
  attachmentMode: "owner",
  grantedClasses: ["operations"],
  actor: "operator:smoke",
  actorUserId: null,
  reason: null,
});
const message = String(lifecycle.error?.message || "");
const rejectedAsDesigned = lifecycle.ok === false
  && lifecycle.code !== "OUTLET_STORE_ABSENT"
  && /binding target/i.test(message);
report("the lifecycle authority is EXECUTE-reachable and rejects an ineligible target",
  rejectedAsDesigned, `${lifecycle.code}: ${message}`);

// The whole read path, through the real service, with the production registry.
const view = await serviceOutlet.readServices({ verseId: NO_SUCH_VERSE });
report("the panel read boundary answers `ok` with an empty, honest surface",
  view.ok === true && view.state === "ok" && view.attached.length === 0,
  JSON.stringify({ state: view.state, attached: view.attached.length, available: view.available.length }));
report("the production service registry is empty, so nothing can attach to any live Verse",
  view.available.length === 0);

console.log(ok ? "\nSMOKE: the real client reaches every outlet surface" : "\nSMOKE: FAILURES ABOVE");
process.exit(ok ? 0 : 1);
