// THE PROPOSED READ-ECHO PROTOCOL, as test variants (not shipped code).
//
// Server ("ring"): every Main thread doorbell carries `data.ring`, an opaque
// random id in one shape for every kind of change. A read may post
// `{ echo: <id> }`; the one doorbell that read itself rings carries that id as
// its ring. Nothing else changes: frames stay content-free, and a ring tells
// another participant nothing about who did what (every frame has one).
//
// Client ("proposed"): the adapter passes `ring` to onUpdate; ownReadEcho.js
// mints an id per read and folds only the doorbell whose ring matches; the read
// credit effect posts the id. Fixtures: tests/fixtures/readEchoProposal/.

import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const FIXTURES = new URL("../fixtures/readEchoProposal/", import.meta.url);
export const ECHO_ID = /^[A-Za-z0-9_-]{16,64}$/;

export async function installRingServer({ mock, readStore }) {
  const emitUrl = new URL("../../realtimeArch/realtimeEmit.js", import.meta.url).href;
  const realEmit = await import(`${emitUrl}?proof-real`);
  const { emit } = await import(new URL("../../realtimeArch/realtimeBus.js", import.meta.url).href);
  const { EVENT, TOPIC, buildTopic, realtimeEnabled } = await import(new URL("../../realtimeArch/realtimeContract.js", import.meta.url).href);
  const ringDoorbell = ({ threadId }) => {
    if (!threadId || !realtimeEnabled()) return 0;
    const store = readStore.getStore();
    // Only the read's own doorbell takes the caller's id, and only once.
    const ring = store && !store.rang && ECHO_ID.test(String(store.echo || "")) ? store.echo : randomBytes(16).toString("base64url");
    if (store) store.rang = ring;
    const topic = buildTopic(TOPIC.MESSAGES_THREAD, threadId);
    return topic ? emit({ topic, event: EVENT.MESSAGES_THREAD_CHANGED, data: { ring } }) : 0;
  };
  mock.module(emitUrl, { namedExports: { ...realEmit, emitMainThreadChanged: ringDoorbell, emitMainThreadMessage: ringDoorbell } });
}

export function proposedClientOverrides() {
  return {
    "rora-frontend/src/platform/ownReadEcho.js": readFileSync(new URL("ownReadEcho.js", FIXTURES), "utf8"),
    "rora-frontend/src/main/lib/roraRealtimeAdapter.js": readFileSync(new URL("roraRealtimeAdapter.js", FIXTURES), "utf8"),
  };
}

/**
 * MessagesSection's read credit effect and doorbell handling, as proposed
 * (see MessagesSection.readEcho.diff in the fixtures): every credit mints an
 * echo id and posts it; nothing settles; the echo is not fetched.
 */
export function proposedGlue() {
  return {
    name: "proposed",
    echoFetch: false,
    credit({ threadKey, newest, fold, http, note, readCreditRef, track }) {
      const echo = fold.expect(threadKey);
      note("expect", { threadKey });
      note("read_post", { credit: newest, armed: true });
      track(http.post(`/rora/main/messages/threads/${threadKey}/read`, { echo }).then((res) => {
        note("read_answer", { changed: res?.data?.changed ?? null, reread: false });
      }).catch(() => {
        fold.cancel(threadKey, echo);
        note("read_failed", { reread: false });
        if (readCreditRef.current.get(threadKey) === newest) readCreditRef.current.delete(threadKey);
      }));
    },
    classify(fold, key, eventType, event, ownReadEcho) {
      return ownReadEcho.classifyThreadEvent(fold, key, eventType, event?.ring ?? null);
    },
  };
}
