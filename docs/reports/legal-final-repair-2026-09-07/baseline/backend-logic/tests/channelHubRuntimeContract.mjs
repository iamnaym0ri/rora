/**
 * Channel Hub Phase 1 runtime contract — pure contract tests.
 *
 * Phase 1 of the channel_hub recipe repair restores the live runtime
 * contract: rooms[].channels[] reach the frontend with live IDs, chat
 * fetch/send carry channel_id, messages persist channel-scoped, and the
 * sibling-channel isolation holds.
 *
 * This file proves the serialization slice that previously dropped the
 * `channels` field on every room serialized out to the wire. That single
 * bug forced the frontend onto the manifest-baked starter channels
 * (which carry no IDs), which then collapsed activeChannelId → null and
 * messaging → room-level.
 *
 * Run with `node tests/channelHubRuntimeContract.mjs`.
 *
 * Scope:
 *   - _serializeRoom carries `channels` when the model attaches them
 *   - _serializeRoom emits an empty array when no channels exist
 *   - _serializeChannel preserves the live `verse_chat_channels.id` and
 *     policy fields the runtime depends on (write_policy, read_policy,
 *     posting_mode, slow_mode_seconds)
 *   - sibling channels under the same room each surface their own id
 *     so the frontend can route messages to the right one
 *   - channel rows are pruned to `null` if malformed so the serializer
 *     can never claim a fake channel is live
 *
 * DB-touching paths are NOT covered here (live integration tests live
 * in docs/.../channel_hub_phase1_runtime_contract_report.md §7). This
 * file proves the pure contract surface that produces the API shape.
 */

// Dummy env so verseService.js can import shared/db.js without throwing
// at module load. The Supabase client is never actually called from these
// pure contract checks.
process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const { __test } = await import("../verseArch/verseService.js");
const { _serializeRoom, _serializeChannel } = __test;

const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}

function check(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
    failed++;
  }
}

const liveChannel = {
  id: 4242,
  room_id: 71,
  verse_id: 9,
  slug: "announcements",
  name: "announcements",
  kind: "announcements",
  topic: "owner posts only",
  write_policy: "owner",
  read_policy: "members",
  posting_mode: "announcements",
  sort_index: 0,
  status: "active",
  // H12 — deliberately still present on the ROW fixture: the column exists and
  // may hold a value. What the contract now asserts is that serialization does
  // not publish it.
  slow_mode_seconds: 5,
  pinned_message_ids: ["msg-1", "msg-2"],
  created_by: 1,
  created_at: "2026-05-12T00:00:00.000Z",
  updated_at: "2026-05-12T00:00:00.000Z",
};

const siblingChannel = {
  id: 4243,
  room_id: 71,
  verse_id: 9,
  slug: "general",
  name: "general",
  kind: "text",
  write_policy: "members",
  read_policy: "members",
  posting_mode: "free",
  sort_index: 1,
  status: "active",
};

check("_serializeChannel preserves live id and policy fields", () => {
  const out = _serializeChannel(liveChannel);
  assert(out !== null, "serialized channel should not be null");
  assert(Number(out.id) === 4242, "live id must round-trip");
  assert(out.write_policy === "owner", "write_policy preserved");
  assert(out.read_policy === "members", "read_policy preserved");
  assert(out.posting_mode === "announcements", "posting_mode preserved");
  // H12 — CORRECTED IN PHASE 0. This assertion certified that a control which
  // does nothing was faithfully published. `slow_mode_seconds` has no write
  // path anywhere — not in the channel create handler, not in
  // `patchVerseChannelHandler`'s field map, not in any schema — and no frontend
  // file reads it, so the value could only ever be the column default. The
  // Channel Hub acceptance matrix already classifies slow mode as
  // HONESTLY_UNAVAILABLE ("no end-to-end enforcement", fixture omitted), which
  // this assertion contradicted.
  //
  // The contract is now the inverse: the runtime must NOT advertise a
  // restriction nothing enforces. When Phase 6 builds the control and the
  // enforcement together, this flips back — deliberately, and with a write path
  // behind it.
  assert(out.slow_mode_seconds === undefined,
    "slow_mode_seconds is NOT published — no write path reads or sets it (H12)");
  assert(Array.isArray(out.pinned_message_ids) && out.pinned_message_ids.length === 2,
    "pinned_message_ids preserved as array");
});

check("_serializeChannel defaults safe values for missing fields", () => {
  const out = _serializeChannel({ id: 1, room_id: 2, verse_id: 3, slug: "x" });
  assert(out.name === "x", "name falls back to slug");
  assert(out.kind === "text", "kind defaults to text");
  assert(out.write_policy === "members", "write_policy defaults to members");
  assert(out.read_policy === "members", "read_policy defaults to members");
  assert(out.posting_mode === "free", "posting_mode defaults to free");
  assert(out.slow_mode_seconds === undefined,
    "slow_mode_seconds is absent rather than defaulting to a meaningless 0 (H12)");
  assert(Array.isArray(out.pinned_message_ids) && out.pinned_message_ids.length === 0,
    "pinned_message_ids defaults to []");
});

check("_serializeRoom carries channels when present", () => {
  const room = {
    id: 71,
    verse_id: 9,
    name: "welcome",
    topic: "",
    is_private: false,
    sort_index: 0,
    status: "active",
    created_by: 1,
    created_at: "2026-05-12T00:00:00.000Z",
    channels: [liveChannel, siblingChannel],
  };
  const out = _serializeRoom(room);
  assert(out !== null, "serialized room not null");
  assert(Array.isArray(out.channels), "channels is array");
  assert(out.channels.length === 2, "both channels included");
  assert(Number(out.channels[0].id) === 4242, "first channel id round-trips");
  assert(Number(out.channels[1].id) === 4243, "sibling channel id round-trips");
});

check("_serializeRoom emits empty channels array when none attached", () => {
  const room = {
    id: 71,
    verse_id: 9,
    name: "empty",
    is_private: false,
    sort_index: 0,
    status: "active",
  };
  const out = _serializeRoom(room);
  assert(Array.isArray(out.channels), "channels is array even when room.channels is undefined");
  assert(out.channels.length === 0, "channels array is empty");
});

check("sibling channels in the same room each carry their own live id", () => {
  const room = {
    id: 71,
    verse_id: 9,
    name: "welcome",
    is_private: false,
    sort_index: 0,
    status: "active",
    channels: [liveChannel, siblingChannel],
  };
  const out = _serializeRoom(room);
  const ids = out.channels.map((c) => Number(c.id));
  assert(new Set(ids).size === ids.length, "channel ids are unique");
  assert(ids.includes(4242) && ids.includes(4243), "both sibling ids reach the wire");
});

check("_serializeRoom drops malformed channel rows", () => {
  const room = {
    id: 71,
    verse_id: 9,
    name: "welcome",
    is_private: false,
    sort_index: 0,
    status: "active",
    channels: [null, undefined, liveChannel],
  };
  const out = _serializeRoom(room);
  // _serializeChannel returns null for falsy rows; .filter(Boolean) drops them.
  assert(out.channels.length === 1, "only the well-formed channel survives");
  assert(Number(out.channels[0].id) === 4242, "the surviving channel keeps its id");
});

check("_serializeRoom returns null for falsy input", () => {
  assert(_serializeRoom(null) === null, "null in → null out");
  assert(_serializeRoom(undefined) === null, "undefined in → null out");
});

// ── Report ───────────────────────────────────────────────────────────
const total = passed + failed;
console.log(`\nChannel Hub runtime contract — ${passed}/${total} passed\n`);
for (const r of results) {
  if (r.status === "PASS") {
    console.log(`  ✓ ${r.name}`);
  } else {
    console.log(`  ✗ ${r.name}\n    ${r.error}`);
  }
}
process.exit(failed === 0 ? 0 : 1);
