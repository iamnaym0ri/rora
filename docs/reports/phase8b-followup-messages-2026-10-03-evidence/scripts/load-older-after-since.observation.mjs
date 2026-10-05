/**
 * OBSERVATION (shared client, not fixed here): after any since load, the open
 * conversation's "Load older" disappears. MessagesSection.jsx 867-868 merges a
 * since answer's pagination ({ hasMore, nextSince, limit }) into the state that
 * loadOlderMessages (2345-2351) and the button (4039) read, so the since page's
 * `hasMore` (newer rows) overwrites the full page's `hasMore` (older rows).
 *
 *   cd backend-logic && sg docker -c "RORA_PROOF_STATE=/abs/state.json node --experimental-test-module-mocks --test ../docs/reports/phase8b-followup-messages-2026-10-03-evidence/scripts/load-older-after-since.observation.mjs"
 */
import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
const H = new URL("../../../../backend-logic/tests/helpers/", import.meta.url);
const { startMessagesProofStack } = await import(new URL("messagesProofStack.mjs", H));
const { mockRequireAuth, proofEnvironment, proofPeople, startMessagesApp } = await import(new URL("messagesProofApp.mjs", H));
const { loadSharedClient, forgetDevices } = await import(new URL("sharedClient.mjs", H));
const { openMainConversation } = await import(new URL("mainConversationHarness.mjs", H));

let stack, app, client, people;
before(async () => {
  stack = await startMessagesProofStack({ state: process.env.RORA_PROOF_STATE, database: "msg_load_older" });
  await proofEnvironment(stack);
  mockRequireAuth(mock);
  app = await startMessagesApp();
  people = proofPeople(stack, { firstPerson: 9_460_001, firstThread: 9_460_001 });
  client = await loadSharedClient({ commit: process.env.RORA_SHARED_CLIENT || "9324bdf2", label: "load-older" });
});
after(async () => { forgetDevices(); app?.close(); await stack?.stop(); if (client?.dir) rmSync(client.dir, { recursive: true, force: true }); });

test("a since load hides 'Load older' in a conversation longer than one page", async () => {
  const [V, P] = [await people.person("lo-v"), await people.person("lo-p")];
  const t = await people.thread("dm", [V, P]);
  for (let i = 0; i < 45; i += 1) {
    await stack.query("INSERT INTO main_messages(thread_id, sender_id, body, created_at) VALUES ($1, $2, $3, now() - make_interval(secs => $4))", [t, P, `old ${i}`, 600 - i]);
  }
  const phone = await client.device("lo-v", { base: app.base, userId: V });
  await phone.login();
  const view = openMainConversation(phone, { threadId: t });
  await view.opened;
  await view.idle();
  const afterOpen = { hasMore: view.pagination.hasMore, nextBefore: view.pagination.nextBefore };
  phone.holdFrames();
  const peer = await client.device("lo-p", { base: app.base, userId: P });
  await peer.login();
  await peer.http.post("/rora/main/messages/send", { threadId: t, text: "new one" }, { headers: { "Idempotency-Key": randomUUID() } });
  await view.poll();
  const afterSince = { hasMore: view.pagination.hasMore, nextBefore: view.pagination.nextBefore };
  phone.discardFrames();
  view.close();
  console.log(JSON.stringify({ afterOpen, afterSince }));
  assert.equal(afterOpen.hasMore, true, "a 46-message conversation opens with older pages");
  assert.equal(afterSince.hasMore, false, "observation: the since page's hasMore replaced it");
});
