// Executable round-contract probe: android 755fc050 recovery code (pure modules) x server S2-23 wire fixtures. Read-only.
// node probe-755f.mjs <client checkout root> <server fixtures dir>
import fs from "node:fs";
import path from "node:path";
const [clientRoot, fixtureDir] = process.argv.slice(2);
const { recoverResourceAddition } = await import(path.join(clientRoot, "rora-frontend/src/commands/resourceRecovery.js"));
const { commandOutcome } = await import(path.join(clientRoot, "rora-frontend/src/commands/commandOutcome.js"));
const fx = (name) => JSON.parse(fs.readFileSync(path.join(fixtureDir, `${name}.json`), "utf8"));
const KEY = "4d2f7a1e-9c3b-4e8a-8f21-5b6c7d8e9f01";
const text = { operationId: KEY, keyed: true, action: "create", body: { resource_type: "text", title: "Pinned rules" } };
const image = { operationId: KEY, keyed: true, action: "create", body: { resource_type: "image", title: "Moodboard" } };
const held = { operationId: KEY, file: { name: "mood.png" } };
const err = (status, body) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data: body } });
const out = [];
const sends = [];
const finish = (result) => commandOutcome({ response: { status: result?.pending ? 202 : 200, data: result }, message: "Saved in the library." });
async function run(label, readBody, pending, heldFile, retry, sendAnswer) {
  sends.length = 0;
  const api = {
    getResourceOperation: async () => { if (readBody instanceof Error) throw readBody; return readBody; },
    createResource: async (...a) => { sends.push(["create", a[2]]); return sendAnswer; },
    uploadResource: async (...a) => { sends.push(["upload", a[2]]); return sendAnswer; },
  };
  let r, thrown = null;
  try { r = await recoverResourceAddition({ api, verseId: 61, pending, heldFile, retry }); } catch (e) { thrown = e; }
  const shown = thrown ? { outcomeState: "thrown", message: thrown.message } : r.state === "settled" ? finish(r.result) : { outcomeState: r.state, message: r.message };
  out.push({ label, recovery: thrown ? `throws (${thrown.message})` : r.state, shown: { outcomeState: shown.outcomeState, message: shown.message }, sends: sends.map((s) => s.join(":")) });
}
const op = (name) => fx(name).body;
await run("403 read (refused-permission)", err(403, fx("resources.operation.refused-permission").body), text, null, true);
await run("committed, placement not attached", op("resources.operation.committed-partial"), text, null, false);
await run("committed, held, check not queued, file held, no retry tap", op("resources.operation.not-queued"), image, held, false);
await run("committed, held, check not queued, file held, retry tap -> replay re-queues", op("resources.operation.not-queued"), image, held, true, fx("resources.create.replayed-requeued").body);
await run("committed, held, check not queued, file NOT held", op("resources.operation.not-queued"), image, null, true);
const withdrawn = structuredClone(op("resources.operation.not-queued")); withdrawn.operation.admission = { state: "withdrawn" }; withdrawn.operation.outcome = { state: "completed", applied: ["resource_created"], notApplied: [] };
await run("committed, held, withdrawn by the Verse", withdrawn, image, held, false);
const decided = structuredClone(withdrawn); decided.operation.admission = { state: "decided" }; decided.operation._moderation = { admission: { state: "refused", since: "t" }, review: { stage: "automated" } };
await run("committed, held, decided (refused)", decided, image, held, false);
const queuedHuman = structuredClone(fx("resources.create.replayed-requeued").body); queuedHuman._moderation = { admission: { state: "awaiting_review", since: "t" }, review: { stage: "human" } };
const queuedRead = { ok: true, operation: { id: KEY, state: "committed", resource: queuedHuman.resource, pending: true, _moderation: queuedHuman._moderation, admission: { state: "queued" }, links: [], changedScopes: [], outcome: { state: "completed", applied: ["resource_created"], notApplied: [] } } };
await run("committed, held, queued for HUMAN review (awaiting_review)", queuedRead, image, held, false);
await run("not_found, retry tap -> same key", op("resources.operation.not-found"), text, null, true, op("resources.create.text.confirmed"));
await run("404 read (Verse unavailable)", err(404, { code: "VERSE_NOT_FOUND" }), text, null, true);
const first = fx("resources.create.admission-unavailable");
const fo = commandOutcome({ error: err(first.status, first.body) });
out.push({ label: "first create 503 MEDIA_ADMISSION_UNAVAILABLE {committed, held}", shown: { outcomeState: fo.outcomeState, message: fo.message } });
const su = commandOutcome({ error: err(503, { error: "x", code: "MEDIA_ADMISSION_STATE_UNAVAILABLE", details: { committed: true, resourceId: "r", held: true } }) });
out.push({ label: "503 MEDIA_ADMISSION_STATE_UNAVAILABLE", shown: { outcomeState: su.outcomeState, message: su.message } });
const unknownPlacement = { ...fx("resources.create.replayed-partial").body, links: null, outcome: { state: "partially_applied", reason: "PLACEMENT_STATE_UNAVAILABLE", applied: ["resource_created"], notApplied: [], unknown: ["requested_placement_attached"] } };
const up = commandOutcome({ response: { status: 200, data: unknownPlacement } });
out.push({ label: "placement unknown (links:null, unknown[])", shown: { outcomeState: up.outcomeState, message: up.message } });
const pr = commandOutcome({ response: { status: 200, data: fx("resources.create.replayed-partial").body } });
out.push({ label: "replay partial", shown: { outcomeState: pr.outcomeState, message: pr.message } });
const u5 = commandOutcome({ error: err(500, { code: "SOMETHING_NEW" }) });
out.push({ label: "unknown 500", shown: { outcomeState: u5.outcomeState, message: u5.message } });
console.log(JSON.stringify(out, null, 2));
