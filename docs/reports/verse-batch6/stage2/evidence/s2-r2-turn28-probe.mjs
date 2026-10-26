// Executable desk check: android 890ddcbc recovery code vs server S2-23 wire fixtures (read-only; scratch only).
import fs from "node:fs";
import path from "node:path";
const [clientRoot, fixtureDir] = process.argv.slice(2);
const { recoverResourceAddition } = await import(path.join(clientRoot, "rora-frontend/src/commands/resourceRecovery.js"));
const { commandOutcome } = await import(path.join(clientRoot, "rora-frontend/src/commands/commandOutcome.js"));
const fx = (name) => JSON.parse(fs.readFileSync(path.join(fixtureDir, `${name}.json`), "utf8"));
const KEY = "4d2f7a1e-9c3b-4e8a-8f21-5b6c7d8e9f01";
const pendingText = { operationId: KEY, keyed: true, action: "create", body: { resource_type: "text", title: "Pinned rules" } };
const pendingFile = { operationId: KEY, keyed: true, action: "create", body: { resource_type: "image", title: "Moodboard" } };
const axiosError = (f) => Object.assign(new Error(`HTTP ${f.status}`), { response: { status: f.status, data: f.body } });
const out = [];
const sends = [];
const apiFor = (readFixture) => ({
  getResourceOperation: async () => { const f = fx(readFixture); if (f.status >= 400) throw axiosError(f); return f.body; },
  createResource: async (...a) => { sends.push(["create", ...a]); return {}; },
  uploadResource: async (...a) => { sends.push(["upload", ...a]); return {}; },
});
// finishAddition's own classification of a settled result:
const finish = (result) => commandOutcome({ response: { status: result?.pending ? 202 : 200, data: result }, message: "Saved in the library." });
async function run(label, readFixture, pending, heldFile = null, retry = false) {
  sends.length = 0;
  let r, thrown = null;
  try { r = await recoverResourceAddition({ api: apiFor(readFixture), verseId: 61, pending, heldFile, retry }); }
  catch (e) { thrown = e; }
  const shown = thrown ? commandOutcome({ error: thrown }) : r.state === "settled" ? finish(r.result) : { outcomeState: r.state, message: r.message };
  out.push({ label, recovery: thrown ? `throws (${thrown.message})` : r.state, recoveryMessage: r?.message || null, shown: { outcomeState: shown.outcomeState, message: shown.message }, resent: sends.length });
}
await run("SR-RESOPS-03 read refused (403 FORBIDDEN)", "resources.operation.refused-permission", pendingText);
await run("SR-RESOPS-03 read refused, explicit retry tap", "resources.operation.refused-permission", pendingText, null, true);
await run("SR-RESOPS-01 read: committed, placement not attached", "resources.operation.committed-partial", pendingText);
await run("SR-RESOPS-02 read: held, check not queued (bytes still held on the page)", "resources.operation.not-queued", pendingFile, { operationId: KEY, file: { name: "mood.png" } });
// The first create's 503 with details, as write() classifies it:
const first = fx("resources.create.admission-unavailable");
const firstShown = commandOutcome({ error: axiosError(first) });
out.push({ label: "SR-RESOPS-02 first create 503 MEDIA_ADMISSION_UNAVAILABLE {committed, held}", shown: { outcomeState: firstShown.outcomeState, message: firstShown.message },
  writeSettlesJournal: firstShown.outcomeState !== "uncertain" });
// The replay answer that re-queued the check:
const requeued = fx("resources.create.replayed-requeued");
const rq = commandOutcome({ response: { status: requeued.status, data: requeued.body } });
out.push({ label: "SR-RESOPS-02 replay re-queued (pending:true)", shown: { outcomeState: rq.outcomeState, message: rq.message } });
const partial = fx("resources.create.replayed-partial");
const pr = commandOutcome({ response: { status: partial.status, data: partial.body } });
out.push({ label: "SR-RESOPS-01 replay partial", shown: { outcomeState: pr.outcomeState, message: pr.message } });
const unknownPlacement = { ...partial.body, links: null, outcome: { state: "partially_applied", reason: "PLACEMENT_STATE_UNAVAILABLE", applied: ["resource_created"], notApplied: [], unknown: ["requested_placement_attached"] } };
const up = commandOutcome({ response: { status: 200, data: unknownPlacement } });
out.push({ label: "SR-RESOPS-01 placement unknown (links:null, unknown[])", shown: { outcomeState: up.outcomeState, message: up.message } });
const stateUnavailable = { status: 503, body: { error: "…", code: "MEDIA_ADMISSION_STATE_UNAVAILABLE", details: { committed: true, resourceId: "x", held: true } } };
const su = commandOutcome({ error: axiosError(stateUnavailable) });
out.push({ label: "SR-RESOPS-02 503 MEDIA_ADMISSION_STATE_UNAVAILABLE", shown: { outcomeState: su.outcomeState, message: su.message } });
const unknownCode = commandOutcome({ error: axiosError({ status: 500, body: { code: "SOMETHING_NEW" } }) });
out.push({ label: "unknown 500 code", shown: { outcomeState: unknownCode.outcomeState, message: unknownCode.message } });
console.log(JSON.stringify(out, null, 2));
