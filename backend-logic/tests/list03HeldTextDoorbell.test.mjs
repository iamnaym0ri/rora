// REFINEMENT List 03 part 2: held.text.changed, so GET /rora/main/held-text need not be polled.
// Every moderation outcome for a held text (released, refused, release_failed, expired, unresolved) reaches the sender
// through heldTextService.notifySender; that is where the doorbell rings, to the sender only:
//   held.text.changed on the self-scoped topic `held.text`: { heldId, state }.
// Real: notifySender, the emitter, the bus, the hub and the topic authorizer. Faked: the inbox writer and the table.
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;
const { EVENT, TOPIC, FRAME, HELD_TEXT_STATE, parseTopic } = await import("../realtimeArch/realtimeContract.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const topics = await import("../realtimeArch/realtimeTopics.js");
const { notifySender } = await import("../moderationArch/textSafety/heldTextService.js");

const db = { from: () => { const q = { update: () => q, eq: () => q, is: () => Promise.resolve({ error: null }) }; return q; } };
async function subscriber(userId) {
  const written = [];
  const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
  const verdict = await hub.setSubscriptions(connection.id, [TOPIC.HELD_TEXT]);
  return { verdict, events: () => written.filter(([f, d]) => f === FRAME.EVENT && d.topic === TOPIC.HELD_TEXT).map(([, d]) => d) };
}
beforeEach(() => hub.__test.reset());
afterEach(() => hub.__test.reset());

it("held.text is self-scoped; held.text.changed names the item and its decided state", () => {
  expect(TOPIC.HELD_TEXT).toBe("held.text");
  expect(EVENT.HELD_TEXT_CHANGED).toBe("held.text.changed");
  expect(Object.values(HELD_TEXT_STATE)).toEqual(["released", "refused", "release_failed", "expired", "unresolved"]);
  expect(parseTopic("held.text")).toMatchObject({ flow: "held.text", params: [] });
  expect(topics.isSelfScopedTopic("held.text")).toBe(true);
});

it("a decision rings the sender once, and nobody else", async () => {
  const sender = await subscriber(28); const other = await subscriber(30);
  expect(sender.verdict.topics).toEqual(["held.text"]);
  const heldId = "4b1f7c2e-9a3d-4e8b-a1c2-3d4e5f607182";
  for (const state of ["released", "refused"]) {
    const out = await notifySender({ id: heldId, user_id: 28, state, surface: "main_dm", target_type: "thread", target_id: "2" },
      { db, createEvent: async () => {} });
    expect(out).toBe("sent");
  }
  console.log("L03 held ->", JSON.stringify(sender.events().map((e) => e.data)), "other", other.events().length);
  expect(sender.events().map((e) => e.data)).toEqual([{ heldId, state: "released" }, { heldId, state: "refused" }]);
  expect(sender.events()[0].event).toBe("held.text.changed");
  expect(other.events()).toHaveLength(0);
});

it("a notice that cannot be written still rings (the decision is already recorded; the job re-sends the notice)", async () => {
  const sender = await subscriber(28);
  const out = await notifySender({ id: "5c2f7c2e-9a3d-4e8b-a1c2-3d4e5f607183", user_id: 28, state: "expired", surface: "main_dm" },
    { db, createEvent: async () => { throw new Error("inbox down"); } });
  expect(out).toBe("pending");
  expect(sender.events().map((e) => e.data.state)).toEqual(["expired"]);
});
