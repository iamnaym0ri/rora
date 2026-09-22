import assert from "node:assert/strict";
import vm from "node:vm";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const frontendRoot = join(repoRoot, "rora-frontend");
const frontendSourceRoot = join(frontendRoot, "src");

function source(path) {
  return readFileSync(join(repoRoot, path), "utf8");
}

function sourceFiles(directory) {
  const out = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (entry.isFile() && /\.(?:js|jsx|mjs)$/.test(entry.name)) out.push(path);
  }
  return out;
}

let passed = 0;
const failures = [];
function check(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}

const flows = Object.freeze([
  "inbox",
  "messages-unread",
  "main-thread",
  "look-into-thread",
  "friend-activity",
  "connector-activity",
  "verse-activity",
  "verse-chat",
  "verse-presence",
  "verse-config",
]);

check("§1 the parity matrix names exactly ten product flows", () => {
  assert.equal(flows.length, 10);
  assert.equal(new Set(flows).size, 10);
});

check("§2 the frozen adapter surface remains complete", () => {
  const adapter = source("rora-frontend/src/main/lib/roraRealtimeAdapter.js");
  for (const name of [
    "subscribeToInbox",
    "subscribeToMessageSignals",
    "subscribeToProfileActivity",
    "subscribeToThreadInserts",
    "subscribeToVerseChat",
    "subscribeToVersePresence",
    "subscribeToVerseConfig",
    "closeRealtime",
  ]) {
    assert.ok(adapter.includes(name), `missing frozen export ${name}`);
  }
});

check("§3 every migrated consumer imports only the frozen adapter", () => {
  const expected = new Map([
    ["rora-frontend/src/main/inbox/useMainInbox.js", "subscribeToInbox"],
    ["rora-frontend/src/main/messages/useMessagesUnread.js", "subscribeToMessageSignals"],
    ["rora-frontend/src/main/messages/MessagesSection.jsx", "subscribeToThreadInserts"],
    ["rora-frontend/src/main/profileActivity/hooks/useProfileActivityRealtime.js", "subscribeToProfileActivity"],
    ["rora-frontend/src/blocks/features/chatBlock.jsx", "subscribeToVerseChat"],
    ["rora-frontend/src/blocks/features/chatroomMembersBlock.jsx", "subscribeToVersePresence"],
    ["rora-frontend/src/verses/configInvalidation/verseConfigInvalidationAdapter.js", "subscribeToVerseConfig"],
    ["rora-frontend/src/Auth.jsx", "closeRealtime"],
  ]);
  for (const [file, symbol] of expected) {
    const src = source(file);
    assert.ok(src.includes(symbol), `${file} does not use ${symbol}`);
    assert.match(src, /main\/lib\/roraRealtimeAdapter\.js|\.\.\/lib\/roraRealtimeAdapter\.js|\.\.\/\.\.\/lib\/roraRealtimeAdapter\.js/,
      `${file} bypasses the frozen adapter`);
  }

  for (const file of sourceFiles(frontendSourceRoot)) {
    if (file.endsWith("/main/lib/roraRealtimeAdapter.js")) continue;
    assert.equal(readFileSync(file, "utf8").includes("roraRealtimeClient.js"), false,
      `${relative(repoRoot, file)} imports the frozen client directly`);
  }
});

check("§4 browser provider realtime code, clients, env reads and packages are absent", () => {
  for (const file of sourceFiles(frontendSourceRoot)) {
    const src = readFileSync(file, "utf8");
    for (const marker of ["@supabase/supabase-js", "VITE_SUPABASE_", "postgres_changes", "getSupabaseClient"]) {
      assert.equal(src.includes(marker), false, `${relative(repoRoot, file)} contains ${marker}`);
    }
  }
  for (const retired of [
    "rora-frontend/src/main/lib/supabaseClient.js",
    "rora-frontend/src/main/messages/lib/realtimeAdapter.js",
    "rora-frontend/src/main/profileActivity/lib/realtimeProfileAdapter.js",
  ]) {
    assert.equal(existsSync(join(repoRoot, retired)), false, `${retired} still exists`);
  }
  assert.equal(source("rora-frontend/package.json").includes("@supabase/"), false);
  assert.equal(source("rora-frontend/package-lock.json").includes("node_modules/@supabase/"), false);
});

check("§5 badge, thread and profile doorbells retain authoritative rereads and polling floors", () => {
  const inbox = source("rora-frontend/src/main/inbox/useMainInbox.js");
  assert.ok(inbox.includes("/rora/main/inbox/unread-count") && inbox.includes("BADGE_POLL_MS"));

  const unread = source("rora-frontend/src/main/messages/useMessagesUnread.js");
  assert.ok(unread.includes("/rora/main/messages/unread-summary") && unread.includes("POLL_MS"));

  const messages = source("rora-frontend/src/main/messages/MessagesSection.jsx");
  assert.ok(messages.includes("loadThread(threadId, { silent: true })"));
  assert.ok(messages.includes("loadLookIntoThread(target, { silent: true })"));
  assert.ok(messages.includes("ACTIVE_POLL_MS") && messages.includes("LIST_POLL_MS") && messages.includes("BG_POLL_MS"));

  const profile = source("rora-frontend/src/main/profileActivity/ProfileActivityBar.jsx");
  assert.ok(profile.includes("/activity`)"));
  assert.ok(profile.includes("refreshConnectorActivity()"));
  // Execute the actual interval callback under a controlled clock. The
  // adaptive polling floor moved its duration into named constants.
  const callback = profile.match(/window\.setInterval\(\(\) => \{([\s\S]*?)\}, ACTIVITY_TICK_MS\)/)?.[1];
  assert.ok(callback, 'missing activity sweep');
  for (const scenario of [
    { isSelf: false, status: 'open', topic: '', elapsed: 30000, expected: 2 },
    { isSelf: true, status: 'closed', topic: '', elapsed: 30000, expected: 2 },
    { isSelf: true, status: 'open', topic: 'CHANNEL_ERROR', elapsed: 30000, expected: 2 },
    { isSelf: true, status: 'open', topic: '', elapsed: 30000, expected: 0 },
    { isSelf: true, status: 'open', topic: '', elapsed: 300000, expected: 2 },
  ]) {
    let calls = 0;
    const context = { isSelf: scenario.isSelf, realtimeStatusRef: {current: scenario.topic},
      realtimeStatus: () => ({status: scenario.status}), lastSweepAtRef: {current: 1000},
      Date: {now: () => 1000 + scenario.elapsed}, ACTIVITY_POLL_MS: 30000, REALTIME_FLOOR_POLL_MS: 300000,
      refreshProfileActivity: () => {calls++;}, refreshConnectorActivity: () => {calls++;}, Promise };
    vm.runInNewContext(`(() => {${callback}})()`, context);
    assert.equal(calls, scenario.expected);
  }
  assert.match(profile, /clearInterval\(timer\)/);
  assert.ok(profile.includes("30_000"));
});

check("§6 Verse chat and presence remain scoped and keep their HTTP degradation paths", () => {
  const chat = source("rora-frontend/src/blocks/features/chatBlock.jsx");
  assert.match(chat, /kind === "room"[\s\S]*\(channelId \|\| topicRoomId\)/);
  assert.ok(chat.includes("setInterval") && chat.includes("loadMessages()"));
  assert.ok(chat.includes("roomId: topicRoomId") && chat.includes("channelId,"));

  const presence = source("rora-frontend/src/blocks/features/chatroomMembersBlock.jsx");
  assert.ok(presence.includes('axios.get("/verses/chat/active"'));
  assert.ok(presence.includes('axios.post("/verses/chat/presence/heartbeat"'));
  assert.ok(presence.includes("(channelId || roomId)"));
  assert.ok(presence.includes("windowSec"));
});

check("§7 config invalidation uses gateway authority but retains revision-safe HTTP rereads", () => {
  const hook = source("rora-frontend/src/verses/configInvalidation/useVerseConfigInvalidation.js");
  assert.ok(hook.includes("channel: String(verseId)"));
  assert.equal(hook.includes("fetchCapability: () => fetchInvalidationCapability(verseId)"), false,
    "subscription setup still fetches the legacy browser capability");
  assert.ok(hook.includes("fetchCapability: fetchInvalidationCapability"),
    "post-reload authoritative revision read was removed");

  const controller = source("rora-frontend/src/verses/configInvalidation/configInvalidationController.js");
  assert.ok(controller.includes("incoming <= retainedRevision"));
  assert.ok(controller.includes('doRefetch("reconnect")') || controller.includes('const reason = subscribedOnce ? "reconnect"'));
});

check("§8 logout and account changes close the stream before session teardown", () => {
  const auth = source("rora-frontend/src/Auth.jsx");
  const logout = auth.slice(auth.indexOf("const logout = async"), auth.indexOf("//refresh"));
  assert.ok(logout.indexOf("closeRealtime()") < logout.indexOf('axios.post("/rora/main/logout"'));
  assert.match(auth, /if \(!nextUser \|\| typeof nextUser !== "object"\) \{[\s\S]*closeRealtime\(\)/);
  assert.ok(auth.includes("nextAccountId !== realtimeAccountIdRef.current"));
});

check("§9 the retired product token and provider config broadcast paths are absent", () => {
  assert.equal(existsSync(join(repoRoot, "backend-logic/roraArch/services/realtimeTokenService.js")), false);
  assert.equal(source("backend-logic/roraArch/mainController.js").includes('/realtime/token"'), false);
  const invalidation = source("backend-logic/verseArch/configCore/invalidationBroadcast.js");
  assert.equal(invalidation.includes("supabaseBroadcast"), false);
  assert.equal(invalidation.includes("/realtime/v1/api/broadcast"), false);
  assert.ok(invalidation.includes('transport: "rora_gateway"'));
});

check("§10 zero-listener config invalidation is accepted for durable worker progress", () => {
  const invalidation = source("backend-logic/verseArch/configCore/invalidationBroadcast.js");
  assert.match(invalidation, /emitted:\s*true/);
  assert.equal(/emitted:\s*delivered\s*>\s*0/.test(invalidation), false);
});

const total = passed + failures.length;
console.log(`Realtime mechanical frontend contract — ${passed}/${total} checks passed`);
if (failures.length > 0) {
  console.error(failures.map((failure) => `\n  ✗ ${failure}`).join(""));
  process.exit(1);
}
