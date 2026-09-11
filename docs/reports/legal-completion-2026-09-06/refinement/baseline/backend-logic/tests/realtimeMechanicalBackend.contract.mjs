import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(resolve(ROOT, relative), "utf8");

const friend = read("roraArch/models/friendActivityModel.js");
const verseActivity = read("roraArch/models/verseActivityModel.js");
const messaging = read("roraArch/models/messagingModel.js");
const verseService = read("verseArch/verseService.js");
const reliableSend = read("verseArch/channelHub/send/reliableSendService.js");
const containment = read("verseSupportArch/verseAccessRegistry.js");
const containmentTest = read("tests/verseContainmentCoverage.contract.mjs");

const checks = [];
function check(name, fn) {
  fn();
  checks.push(name);
}
function sliceBetween(source, start, end) {
  const startAt = source.indexOf(start);
  assert.ok(startAt >= 0, `missing start marker: ${start}`);
  const endAt = source.indexOf(end, startAt + start.length);
  assert.ok(endAt > startAt, `missing end marker: ${end}`);
  return source.slice(startAt, endAt);
}

check("friend activity emits once per durable recipient row", () => {
  const section = sliceBetween(friend, "export async function insertFanout", "export async function getRecentForViewer");
  assert.match(section, /await supabase[\s\S]*\.insert\(mapped\)/);
  assert.match(section, /if \(error\)[\s\S]*return;[\s\S]*for \(const row of mapped\)[\s\S]*emitProfileActivityChanged\(row\.friend_user_id\)/);
  assert.ok(section.indexOf(".insert(mapped)") < section.indexOf("emitProfileActivityChanged"));
});

check("verse activity addresses the acting user after its durable write", () => {
  const section = sliceBetween(verseActivity, "export async function insertEvent", "export async function getRecentEvents");
  assert.match(section, /\.insert\([\s\S]*user_id: userId/);
  assert.match(section, /if \(error\)[\s\S]*throw error;[\s\S]*emitProfileActivityChanged\(userId\)/);
});

check("Main message edit/delete outcomes emit only changed doorbells", () => {
  const section = sliceBetween(messaging, "export async function mutateOwnedMessage", "async function markThreadReadInDb");
  assert.match(section, /mutation\?\.outcome === "updated" \|\| mutation\?\.outcome === "deleted"/);
  assert.match(section, /emitMainThreadChanged\(\{ threadId: args\?\.threadId \}\)/);
  assert.ok(section.indexOf("mutation = await") < section.indexOf("emitMainThreadChanged"));
});

check("Main read markers emit only after a durable marker exists", () => {
  const section = sliceBetween(messaging, "export async function markThreadRead", "/**\n * Total unread DMs");
  assert.match(section, /marker = await markThreadRead(?:InFile|InDb)/);
  assert.match(section, /marker\?\.last_read_at \|\| marker\?\.lastReadAt/);
  assert.match(section, /emitMainThreadChanged\(\{ threadId \}\)/);
});

check("presence lane exposes only authority-resolved numeric coordinates", () => {
  const section = sliceBetween(verseService, "async function resolveAuthorizedPresenceLane", "function channelSlugFromChannelKey");
  assert.match(section, /verseId: target\.verseId/);
  assert.match(section, /roomId: target\.room\.id/);
  assert.match(section, /channelId: target\.channel\?\.id \?\? null/);
  assert.match(section, /verseId,[\s\S]*roomId: null,[\s\S]*channelId: null/);
});

check("legacy Verse chat emits after its durable send", () => {
  const section = sliceBetween(verseService, "export async function sendChatMessage", "async function resolveOwnedChatMutationTarget");
  assert.ok(section.indexOf("await verseModel.sendRoomMessage") >= 0);
  assert.ok(section.indexOf("emitVerseChatChanged") > section.indexOf("await verseModel.sendRoomMessage"));
  assert.match(section, /verseId: sendVerseRow\?\.id \?\? sendVerseId[\s\S]*roomId: resolvedRoomId[\s\S]*channelId: resolvedChannelId/);
});

check("Verse presence emits after the durable heartbeat from the resolved lane", () => {
  const section = sliceBetween(verseService, "export async function heartbeatChatPresence", "export async function getChatSummary");
  assert.ok(section.indexOf("await verseModel.upsertChatPresence") < section.indexOf("emitVersePresenceChanged"));
  assert.match(section, /verseId: lane\.verseId[\s\S]*roomId: lane\.roomId[\s\S]*channelId: lane\.channelId/);
});

check("reliable Channel Hub sends remain replay-safe", () => {
  assert.match(reliableSend, /if \(!committed\.replayed\) \{[\s\S]*emitVerseChatChanged\(/);
});

check("the realtime mount is registered in containment inventory and coverage", () => {
  assert.match(containment, /surface: "realtime_gateway"[\s\S]*mount: "\/rora\/realtime"[\s\S]*gate: GATE_MECHANISM\.NO_VERSE_SURFACE/);
  assert.match(containmentTest, /mount: "\/rora\/realtime", file: "realtimeArch\/realtimeRoutes\.js"/);
});

console.log(`Realtime mechanical backend contract — ${checks.length}/${checks.length} checks passed`);
