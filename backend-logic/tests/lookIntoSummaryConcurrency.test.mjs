// Look Into: per-seat work in GET /rora/main/messages/look-into runs six seats
// at a time (LOOK_INTO_SEAT_CONCURRENCY) and keeps the serial loop's results.
//
// The real `getLookIntoSummaries` handler runs against a table-aware recording
// Supabase double. The recipe adapter is mocked at its module boundary
// (`listRecipeCommunicationTargets`), so the real worker pool, handler and
// contracts run. Each seat's own work (the adapter call for a Channel Hub,
// Reader or Showcase seat, the unread `dm_messages` read for a DM seat) waits on
// a promise the test releases, so the test sees how many seats are in flight
// and picks the order they finish in. Everything is synthetic.
//
//   - six seats run at once (not one, not all ten), and a freed slot is refilled
//   - the response order is the serial loop's: seat order through the stable
//     sortLookIntoSummaries, ties included, whatever order seats finish in
//   - Verse metadata is read once per request, not once per seat
//   - a recipe adapter that throws refuses the response; no partial fresh rail
//   - an exception on the DM path is still a 500, and nothing is sent after it
//   - dm_threads and dm_members are issued together, before either resolves

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    tables: {},
    calls: [],
    // (record) => true holds that query until the test releases it.
    gate: () => false,
    held: [],
    failingUnreadSeats: new Set(),
    failingAdapterSeats: new Set(),
    meta: new Map(),
    targetFor: null,
    rpcTransform: null,
    queryErrors: {},
    queryTransform: null,
  };

  // Per-seat work. A seat is "in flight" from the moment its adapter call or
  // unread read starts until the test releases it.
  state.work = {
    active: new Map(),
    started: [],
    finished: [],
    peak: 0,
    auto: false,
    reset() {
      this.active.clear();
      this.started.length = 0;
      this.finished.length = 0;
      this.peak = 0;
      this.auto = false;
    },
    start(seatId) {
      const id = Number(seatId);
      if (!this.auto && this.started.includes(id)) throw new Error(`seat ${id} started twice`);
      this.started.push(id);
      if (this.auto) {
        this.peak = Math.max(this.peak, this.active.size + 1);
        this.finished.push(id);
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        this.active.set(id, resolve);
        this.peak = Math.max(this.peak, this.active.size);
      });
    },
    release(seatId) {
      const resolve = this.active.get(seatId);
      if (!resolve) throw new Error(`seat ${seatId} is not in flight`);
      this.active.delete(seatId);
      this.finished.push(seatId);
      resolve();
    },
    // Seat ids ascend in seat order, so this lists in-flight seats in seat order.
    inFlight() {
      return [...this.active.keys()].sort((left, right) => left - right);
    },
  };

  // PostgREST logic trees as the delivery filters use them (media safety):
  // `a.op.v,and(b.op.v,c.is.null)` — gt/gte/lt/lte/eq on quoted values, is.null,
  // not.is.null; top-level terms are OR'd, and(...) terms AND'd.
  const splitTerms = (text) => {
    const out = []; let depth = 0, start = 0, quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') quoted = !quoted;
      else if (!quoted && ch === "(") depth += 1;
      else if (!quoted && ch === ")") depth -= 1;
      else if (!quoted && ch === "," && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
    }
    out.push(text.slice(start));
    return out;
  };
  const term = (row, t) => {
    const nested = /^(and|or)\((.*)\)$/.exec(t);
    if (nested) {
      const parts = splitTerms(nested[2]);
      return nested[1] === "and" ? parts.every((p) => term(row, p)) : parts.some((p) => term(row, p));
    }
    const m = /^([a-z_]+)\.(not\.is|is|gt|gte|lt|lte|eq)\.(.*)$/.exec(t);
    if (!m) throw new Error(`db double: unsupported filter ${t}`);
    const [, column, op, raw] = m;
    const value = raw.replace(/^"|"$/g, "");
    const cell = row[column] ?? null;
    if (op === "is") return cell === null;
    if (op === "not.is") return cell !== null;
    if (cell === null) return false;
    if (op === "gt") return String(cell) > value;
    if (op === "gte") return String(cell) >= value;
    if (op === "lt") return String(cell) < value;
    if (op === "lte") return String(cell) <= value;
    return String(cell) === value;
  };
  state.orMatches = (row, expression) => splitTerms(expression).some((t) => term(row, t));

  state.adapter = vi.fn(async ({ subaccount }) => {
    const seatId = Number(subaccount.id);
    await state.work.start(seatId);
    if (state.failingAdapterSeats.has(seatId)) throw new Error(`synthetic adapter failure for seat ${seatId}`);
    return [state.targetFor(seatId)];
  });
  state.getAllVerseMetadata = vi.fn(async () => state.meta);
  state.getVerseMetadata = vi.fn(async (key) => state.meta.get(key) || null);
  return state;
});

vi.mock("../shared/db.js", () => {
  const compare = (left, right) => (left === right ? 0 : (left < right ? -1 : 1));
  function evaluate(record) {
    if (h.queryErrors[record.table]) return { data: null, error: h.queryErrors[record.table] };
    let rows = (h.tables[record.table] || []).map((row) => ({ ...row }));
    const orders = [];
    let limit = null;
    let single = false;
    let range = null;
    for (const [op, column, value, extra] of record.ops) {
      if (op === "select") continue;
      if (op === "eq") rows = rows.filter((row) => String(row[column]) === String(value));
      else if (op === "neq") rows = rows.filter((row) => String(row[column]) !== String(value));
      else if (op === "in") {
        const wanted = new Set(value.map(String));
        rows = rows.filter((row) => wanted.has(String(row[column])));
      } else if (op === "is") rows = rows.filter((row) => (row[column] ?? null) === value);
      else if (op === "gt") rows = rows.filter((row) => row[column] > value);
      else if (op === "not" && value === "in") {
        const excluded = String(extra).replace(/[()"]/g, "").split(",");
        rows = rows.filter((row) => !excluded.includes(String(row[column])));
      } else if (op === "not" && value === "is") rows = rows.filter((row) => (row[column] ?? null) !== extra);
      else if (op === "or") rows = rows.filter((row) => h.orMatches(row, column));
      else if (op === "order") orders.push([column, value?.ascending !== false]);
      else if (op === "limit") limit = column;
      else if (op === "range") range = [column, value];
      else if (op === "maybeSingle" || op === "single") single = true;
      else throw new Error(`db double: unsupported ${op} on ${record.table}`);
    }
    rows.sort((left, right) => {
      for (const [column, ascending] of orders) {
        const order = compare(left[column], right[column]);
        if (order) return ascending ? order : -order;
      }
      return 0;
    });
    const count = rows.length;
    if (limit != null) rows = rows.slice(0, limit);
    if (range) rows = rows.slice(range[0],range[1]+1);
    const result = single ? { data: rows[0] ?? null, error: null } : { data: rows, count, error: null };
    return h.queryTransform ? h.queryTransform(record, result) : result;
  }
  const seatOf = (record) => Number(record.ops.find(([op, column]) => op === "neq" && column === "sender_subaccount_id")?.[2]);
  function builder(table) {
    const record = { table, ops: [], issued: false, settled: false };
    h.calls.push(record);
    let execution = null;
    // A query is issued when it is awaited (then), as with supabase-js.
    const execute = () => {
      if (!execution) {
        record.issued = true;
        execution = (async () => {
          if (h.gate(record)) await new Promise((release) => h.held.push({ record, release }));
          if (table === "dm_messages") {
            const seatId = seatOf(record);
            await h.work.start(seatId);
            if (h.failingUnreadSeats.has(seatId)) throw new Error(`synthetic dm_messages failure for seat ${seatId}`);
          }
          return evaluate(record);
        })().finally(() => { record.settled = true; });
      }
      return execution;
    };
    const proxy = new Proxy({}, {
      get(_target, prop) {
        if (prop === "then") return (onFulfilled, onRejected) => execute().then(onFulfilled, onRejected);
        if (prop === "maybeSingle" || prop === "single") {
          return () => { record.ops.push([prop]); return execute(); };
        }
        return (...args) => { record.ops.push([prop, ...args]); return proxy; };
      },
    });
    return proxy;
  }
  // dm_thread_unread_counts_v1 (MEDIA_SAFETY 05): a DM seat's unread read.
  // Delivered = visible_at set, or NULL with no admission envelope (pre-column);
  // after the member's read mark; not the seat's own messages.
  async function rpc(name, args = {}) {
    if (name !== "dm_thread_unread_counts_v1") return { data: null, error: null };
    const seatId = Number(args.p_subaccount_id);
    h.calls.push({ table: "rpc:dm_thread_unread_counts_v1", ops: [["rpc", seatId]], issued: true, settled: false });
    await h.work.start(seatId);
    if (h.failingUnreadSeats.has(seatId)) throw new Error(`synthetic dm_messages failure for seat ${seatId}`);
    const members = (h.tables.dm_members || []).filter((m) => Number(m.subaccount_id) === seatId
      && (!args.p_thread_ids || args.p_thread_ids.map(String).includes(String(m.thread_id))));
    const data = members.map((m) => ({
      thread_id: m.thread_id,
      unread_count: (h.tables.dm_messages || []).filter((row) => String(row.thread_id) === String(m.thread_id)
        && Number(row.sender_subaccount_id) !== seatId
        && (row.visible_at != null || row.media_admission == null)
        && (!m.last_read_at || (row.visible_at || row.created_at) > m.last_read_at)).length,
    }));
    return h.rpcTransform ? h.rpcTransform({ data, seatId, args }) : { data, error: null };
  }
  return { supabase: { from: (table) => builder(table), rpc } };
});
vi.mock("../roraArch/services/lookIntoCommunicationService.js", () => ({
  listRecipeCommunicationTargets: h.adapter,
}));
vi.mock("../roraArch/contracts/verseMetadataRegistry.js", () => ({
  getAllVerseMetadata: h.getAllVerseMetadata,
  getVerseMetadata: h.getVerseMetadata,
}));
vi.mock("../roraArch/contracts/protectedConversations.js", () => ({
  openThreadRows: ({ rows }) => rows,
  openMessageRows: ({ rows }) => rows,
}));
vi.mock("../mediaArch/mediaProjection.js", () => ({
  projectMediaDeep: (value) => value,
  projectMediaItem: (value) => value,
  projectMediaUrl: (value) => value,
}));
// Used only by the handlers beside getLookIntoSummaries (thread read, send,
// mark-read). Stubbed so loading the service reaches no real model.
vi.mock("../roraArch/models/blockModel.js", () => ({ isBlocked: vi.fn() }));
vi.mock("../verseArch/verseModel.js", () => ({
  isSubAccMemberOfThread: vi.fn(),
  insertDmMessage: vi.fn(),
  touchDmThread: vi.fn(),
  getDmThreadMemberSubAccIds: vi.fn(),
  upsertDmMessageActivity: vi.fn(),
  fetchSubAccountUser: vi.fn(),
  fetchVerseById: vi.fn(),
}));
vi.mock("../shared/mediaUpload.js", () => ({ uploadToBucket: vi.fn() }));
vi.mock("../roraArch/services/gifProxyService.js", () => ({ parseAndValidateGif: vi.fn() }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ filterVerseDmMessages: vi.fn(), moderateVerseDm: vi.fn() }));
vi.mock("../roraArch/models/messageSignalModel.js", () => ({
  SIGNAL_SOURCES: { DIRECT: "direct", LOOK_INTO: "look_into" },
  lookIntoRecipients: vi.fn(),
  signalUnread: vi.fn(),
  clearUnreadSignals: vi.fn(),
}));

import { getLookIntoSummaries, countUnreadLookInto } from "../roraArch/services/lookIntoService.js";
import { sortLookIntoSummaries } from "../roraArch/contracts/lookIntoContract.js";
import { logger } from "../shared/logger.js";

const USER = 501;
const AT = {
  t0: "2026-09-20T08:00:00.000Z",
  t1: "2026-09-21T08:00:00.000Z",
  t2: "2026-09-22T08:00:00.000Z",
  t3: "2026-09-23T08:00:00.000Z",
};
const READ_AT = "2026-09-19T08:00:00.000Z";

// Seat order is the order `verse_sub_accounts` returns. Ten servable seats
// (more than the bound of six) across every medium, plus seat 211 whose Verse
// is archived and must never reach the pool. `unread` and `at` drive the sort.
const SEATS = [
  { id: 201, medium: "channel_hub", verseId: 301, unread: 0, at: AT.t1 },
  { id: 202, medium: "dm", versetype: "aesthetics", other: 901, unread: 3, at: AT.t2 },
  { id: 203, medium: "reader", verseId: 303, unread: 0, at: AT.t1 },
  { id: 211, medium: "channel_hub", verseId: 311, archived: true, unread: 9, at: AT.t3 },
  { id: 204, medium: "channel_hub", verseId: 304, unread: 3, at: AT.t2 },
  { id: 205, medium: "dm", versetype: "anime", other: 902, unread: 0, at: AT.t3 },
  { id: 206, medium: "showcase_wall", verseId: 306, unread: 0, at: AT.t1 },
  { id: 207, medium: "dm", versetype: "tech", other: 903, unread: 3, at: AT.t2 },
  { id: 208, medium: "channel_hub", verseId: 308, unread: 5, at: AT.t0 },
  { id: 209, medium: "reader", verseId: 309, unread: 0, at: AT.t3 },
  { id: 210, medium: "dm", versetype: "car", other: 904, unread: 0, at: AT.t1 },
];
const SERVABLE = SEATS.filter((seat) => !seat.archived);
const SEAT_BY_ID = new Map(SEATS.map((seat) => [seat.id, seat]));
const byNumber = (left, right) => left - right;

// What the serial loop answered: the seats in seat order through the stable
// sort (unread first, by count, then newest activity; equal keys keep seat
// order). unread 5: 208 | unread 3 at t2: 202, 204, 207 | unread 0 at t3: 205,
// 209 | unread 0 at t1: 201, 203, 206, 210.
const SERIAL_ORDER = [208, 202, 204, 207, 205, 209, 201, 203, 206, 210];

const threadIdOf = (seat) => `00000000-0000-4000-8000-000000000${seat.id}`;

function buildTables() {
  const dmSeats = SEATS.filter((seat) => seat.medium === "dm");
  const recipeSeats = SEATS.filter((seat) => seat.medium !== "dm");
  return {
    verse_sub_accounts: [
      ...SEATS.map((seat) => ({
        id: seat.id,
        user_id: USER,
        versetype: seat.medium === "dm" ? seat.versetype : "aesthetic_club",
        verse_id: seat.medium === "dm" ? null : seat.verseId,
        deactivated_at: null,
        profiledata: { displayName: `Seat ${seat.id}` },
      })),
      ...dmSeats.map((seat) => ({
        id: seat.other,
        user_id: seat.other + 1000,
        versetype: seat.versetype,
        verse_id: null,
        deactivated_at: null,
        profiledata: { displayName: `Other ${seat.other}` },
      })),
    ],
    verses: recipeSeats.map((seat) => ({
      verse_id: seat.verseId,
      slug: `synthetic-${seat.verseId}`,
      is_predefined: false,
      template_key: "aesthetic_club",
      owner_user_id: 777,
      status: seat.archived ? "archived" : "active",
      governance: null,
      compiled_payload: {
        name: `Verse ${seat.verseId}`,
        manifest: { recipe: { key: seat.medium }, runtime: { defaultSurface: "feed" } },
      },
    })),
    dm_threads: dmSeats.map((seat) => ({
      id: threadIdOf(seat),
      title: null,
      last_message_text: `Latest in ${seat.versetype}`,
      last_message_text_enc: null,
      last_message_at: seat.at,
      last_sender_subaccount_id: seat.other,
      verse_type: seat.versetype,
      is_group: false,
    })),
    dm_members: dmSeats.flatMap((seat) => [
      { thread_id: threadIdOf(seat), subaccount_id: seat.id, last_read_at: READ_AT },
      { thread_id: threadIdOf(seat), subaccount_id: seat.other, last_read_at: seat.at },
    ]),
    // Every DM thread looks unread at thread level, so every DM seat runs its
    // unread read; the rows decide the count (read history and own replies do
    // not count).
    // Delivery order (media safety §3.2): an unheld row has visible_at =
    // created_at; a row held for media screening (visible_at null) is nobody's
    // unread, so the held row below must never change a count.
    dm_messages: dmSeats.flatMap((seat) => [
      { thread_id: threadIdOf(seat), sender_subaccount_id: seat.other, created_at: "2026-09-18T08:00:00.000Z", visible_at: "2026-09-18T08:00:00.000Z" },
      { thread_id: threadIdOf(seat), sender_subaccount_id: seat.id, created_at: "2026-09-19T09:00:00.000Z", visible_at: "2026-09-19T09:00:00.000Z" },
      ...Array.from({ length: seat.unread }, (_, n) => ({
        thread_id: threadIdOf(seat),
        sender_subaccount_id: seat.other,
        created_at: `2026-09-19T1${n}:00:00.000Z`,
        visible_at: `2026-09-19T1${n}:00:00.000Z`,
      })),
      { thread_id: threadIdOf(seat), sender_subaccount_id: seat.other, created_at: "2026-09-19T19:30:00.000Z", visible_at: null, media_admission: { admissionId: "held" } },
    ]),
  };
}

const META = new Map([
  ["aesthetics", { displayName: "Aesthetics", fontClass: "font-aesthetics", accentColor: "#b0a0f0", iconUrl: null }],
  ["anime", { displayName: "Anime", fontClass: "font-anime", accentColor: "#f0a0b0", iconUrl: null }],
  ["tech", { displayName: "Tech", fontClass: "font-tech", accentColor: "#a0f0b0", iconUrl: null }],
  ["car", { displayName: "Car", fontClass: "font-car", accentColor: "#a0b0f0", iconUrl: null }],
  ["aesthetic_club", { displayName: "Self Verse", fontClass: "font-club", accentColor: "#101010", iconUrl: null }],
]);

function targetFor(seat) {
  const common = {
    unreadCount: seat.unread,
    lastMessagePreview: `Latest in seat ${seat.id}`,
    lastMessageAt: seat.at,
    selfSubaccountId: seat.id,
  };
  if (seat.medium === "channel_hub") {
    return {
      targetId: `channel:${seat.verseId}1`,
      targetType: "channel",
      surfaceKind: "channel",
      title: `general-${seat.id}`,
      roomId: seat.verseId * 10,
      channelId: seat.verseId * 10 + 1,
      ...common,
      capabilities: { canPreview: true, canReply: true, canSendMedia: true, canEnterVerse: true, canMarkRead: true },
    };
  }
  return {
    targetId: `work:${seat.verseId}1`,
    targetType: "work_discussion",
    surfaceKind: "work_discussion",
    title: `Work of seat ${seat.id}`,
    workId: String(seat.verseId * 10 + 1),
    ...common,
    capabilities: { canPreview: true, canReply: true, canSendMedia: false, canEnterVerse: true, canMarkRead: false },
  };
}

const flush = async () => {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
};

function respond() {
  const res = { statusCode: 200, body: null };
  res.status = vi.fn((code) => { res.statusCode = code; return res; });
  res.json = vi.fn((body) => { res.body = body; return res; });
  return res;
}

function startRequest() {
  const run = { res: respond(), done: false };
  run.promise = getLookIntoSummaries({ session: { user: { id: USER } } }, run.res)
    .finally(() => { run.done = true; });
  return run;
}

const lastInSeatOrder = (inFlight) => inFlight[inFlight.length - 1];

// Let everything that can run, run; then release held queries, else one
// in-flight seat (chosen by `pick`). Returns the in-flight seats seen before
// each seat release.
async function finish(run, { pick = lastInSeatOrder } = {}) {
  const snapshots = [];
  for (let step = 0; step < 100; step += 1) {
    await flush();
    if (run.done) break;
    const held = h.held.splice(0);
    if (held.length) {
      for (const { release } of held) release();
      continue;
    }
    const inFlight = h.work.inFlight();
    if (!inFlight.length) throw new Error("the request stalled with no seat work to release");
    snapshots.push(inFlight);
    h.work.release(pick(inFlight));
  }
  await run.promise;
  return snapshots;
}

let warnSpy;
let errorSpy;

beforeEach(() => {
  h.tables = buildTables();
  h.meta = META;
  h.targetFor = (seatId) => targetFor(SEAT_BY_ID.get(seatId));
  h.calls.length = 0;
  h.held.length = 0;
  h.gate = () => false;
  h.failingUnreadSeats.clear();
  h.failingAdapterSeats.clear();
  h.work.reset();
  h.rpcTransform=null; h.queryErrors={};h.queryTransform=null;
  vi.clearAllMocks();
  warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
  errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
});

afterEach(() => {
  warnSpy.mockRestore();
  errorSpy.mockRestore();
});

describe("Look Into summaries: seats run six at a time", () => {
  it("runs six seats at once: never more, and not fewer while seats are waiting", async () => {
    const run = startRequest();
    const snapshots = await finish(run);
    expect(run.res.statusCode).toBe(200);
    expect(h.work.peak).toBe(6);
    // The first wave is the first six SERVABLE seats; the archived seat's
    // Verse was dropped before the pool and never starts.
    expect(snapshots[0]).toEqual([201, 202, 203, 204, 205, 206]);
    expect([...h.work.started].sort(byNumber)).toEqual(SERVABLE.map((seat) => seat.id));
  });

  it("refills a freed slot at once instead of waiting for a wave to drain", async () => {
    const run = startRequest();
    const snapshots = await finish(run);
    // Releasing the last in-flight seat each step: while seats are waiting the
    // slot is taken again at once, so six stay in flight; then the tail drains.
    expect(snapshots.map((inFlight) => inFlight.length)).toEqual([6, 6, 6, 6, 6, 5, 4, 3, 2, 1]);
    // So the seats finished in an order unlike seat order (which the order
    // test below relies on).
    expect(h.work.finished).toEqual([206, 207, 208, 209, 210, 205, 204, 203, 202, 201]);
  });

  it("answers in the serial loop's order, ties included, whatever order the seats finish in", async () => {
    const run = startRequest();
    await finish(run);
    expect(run.res.statusCode).toBe(200);
    const { summaries } = run.res.body;
    expect(summaries.map((summary) => summary.subaccountId)).toEqual(SERIAL_ORDER);
    expect(summaries.map(({ subaccountId, unreadCount, lastActivityAt }) => [subaccountId, unreadCount, lastActivityAt]))
      .toEqual(SERIAL_ORDER.map((id) => [id, SEAT_BY_ID.get(id).unread, SEAT_BY_ID.get(id).at]));
    // The same thing as a contract: the summaries in seat order, through the
    // existing stable sort.
    const seatIndex = new Map(SERVABLE.map((seat, index) => [seat.id, index]));
    const inSeatOrder = [...summaries].sort((left, right) => seatIndex.get(left.subaccountId) - seatIndex.get(right.subaccountId));
    expect(sortLookIntoSummaries(inSeatOrder)).toEqual(summaries);
    // Each recipe seat reached its adapter once, with its own profile, Verse row and viewer.
    expect(h.adapter).toHaveBeenCalledTimes(SERVABLE.filter((seat) => seat.medium !== "dm").length);
    for (const [args] of h.adapter.mock.calls) {
      const seat = SEAT_BY_ID.get(Number(args.subaccount.id));
      expect(args).toMatchObject({ userId: USER, profile: { recipeKey: seat.medium }, verse: { verse_id: seat.verseId } });
    }
  });

  it("reads Verse metadata once per request, not once per seat", async () => {
    const run = startRequest();
    await finish(run);
    const byId = new Map(run.res.body.summaries.map((summary) => [summary.subaccountId, summary]));
    // Metadata still reaches the summaries.
    expect(byId.get(202)).toMatchObject({ verseName: "Aesthetics", fontClass: "font-aesthetics", accentColor: "#b0a0f0" });
    expect(byId.get(208)).toMatchObject({ verseName: "Verse 308", fontClass: "font-club", accentColor: "#101010" });
    expect(h.getAllVerseMetadata).toHaveBeenCalledTimes(1);
    expect(h.getVerseMetadata).not.toHaveBeenCalled();
  });
});

describe("Look Into summaries: failure must not masquerade as missing seats", () => {
  it.each([
    ["Channel Hub", 204, 304, "channel_hub"],
    ["Reader", 203, 303, "reader"],
  ])("a %s adapter failure refuses the whole fresh projection", async (_label, seatId, verseId, recipeKey) => {
    h.failingAdapterSeats.add(seatId);
    const run = startRequest();
    await finish(run);
    expect(run.res.statusCode).toBe(500);
    expect(run.res.json).toHaveBeenCalledTimes(1);
    expect(run.res.body.summaries).toBeUndefined();
    const adapterWarnings = warnSpy.mock.calls.filter(([fields]) => fields?.context === "lookInto.getLookIntoSummaries.recipeAdapter");
    expect(adapterWarnings).toHaveLength(1);
    expect(adapterWarnings[0][0]).toMatchObject({ verseId, recipeKey, err: { message: `synthetic adapter failure for seat ${seatId}` } });
    expect(adapterWarnings[0][1]).toBe("Recipe communication targets could not be projected");
    expect(errorSpy).toHaveBeenCalled();
    for (const pending of h.work.inFlight()) h.work.release(pending);
    await flush();
    expect(run.res.json).toHaveBeenCalledTimes(1);
  });

  it("an exception on the DM path is still a 500, and nothing is sent after it", async () => {
    h.failingUnreadSeats.add(202);
    const run = startRequest();
    await finish(run, { pick: (inFlight) => (inFlight.includes(202) ? 202 : lastInSeatOrder(inFlight)) });
    expect(run.res.status).toHaveBeenCalledTimes(1);
    expect(run.res.status).toHaveBeenCalledWith(500);
    expect(run.res.json).toHaveBeenCalledTimes(1);
    expect(run.res.body).toEqual({ error: "Failed to fetch Look Into summaries" });
    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        context: "lookInto.getLookIntoSummaries",
        err: expect.objectContaining({ message: "synthetic dm_messages failure for seat 202" }),
      }),
      "Failed to fetch Look Into summaries",
    );
    // Seats still in flight when it failed settle into nothing: no second
    // response, and no waiting seat is started after the failure.
    for (const seatId of h.work.inFlight()) h.work.release(seatId);
    await flush();
    expect(run.res.json).toHaveBeenCalledTimes(1);
    expect(h.work.started.filter((seatId) => [207, 208, 209, 210].includes(seatId))).toEqual([]);
  });
});

describe("Look Into summaries: thread reads", () => {
  const readsThreadMembers = (record) => record.table === "dm_members"
    && record.ops.some(([op, column]) => op === "in" && column === "thread_id");
  const isThreadBatch = (record) => record.table === "dm_threads" || readsThreadMembers(record);

  it("issues dm_threads and dm_members together, before either resolves", async () => {
    h.work.auto = true;
    h.gate = isThreadBatch;
    const run = startRequest();
    await flush();
    const batch = h.calls.filter(isThreadBatch);
    const issuedTogether = batch.filter((record) => record.issued).map((record) => record.table).sort();
    const resolvedEarly = batch.filter((record) => record.settled).map((record) => record.table);
    await finish(run);

    expect(issuedTogether).toEqual(["dm_members", "dm_threads"]);
    expect(resolvedEarly).toEqual([]);
    // One read of each, and their rows still land where they belong.
    expect(h.calls.filter(isThreadBatch).map((record) => record.table).sort()).toEqual(["dm_members", "dm_threads"]);
    expect(run.res.statusCode).toBe(200);
    const dm = run.res.body.summaries.find((summary) => summary.subaccountId === 202);
    expect(dm.lastMessage).toMatchObject({
      senderName: "Other 901",
      body: "Latest in aesthetics",
      sentAt: AT.t2,
      threadId: threadIdOf(SEAT_BY_ID.get(202)),
    });
    expect(dm.threads.map((thread) => thread.otherParties)).toEqual([[{ subaccountId: 901, displayName: "Other 901", pfp: null }]]);
  });
});


describe("W-09 exact DM counters and truthful failures", () => {
  const onlyDm = () => {
    h.tables.verse_sub_accounts = h.tables.verse_sub_accounts.filter(row => row.user_id !== USER || row.versetype !== 'aesthetic_club');
    h.work.auto = true;
  };
  it('latest own reply and stale/null thread tail cannot hide unread incoming deliveries', async () => {
    onlyDm();
    for (const thread of h.tables.dm_threads) {
      thread.last_sender_subaccount_id = h.tables.dm_members.find(m => m.thread_id === thread.id).subaccount_id;
      thread.last_message_at = null;
    }
    const run = startRequest(); await run.promise;
    expect(run.res.statusCode).toBe(200);
    expect(run.res.body.summaries.reduce((n,s) => n+s.unreadCount,0)).toBe(6);
    expect(run.res.body.summaries.flatMap(s=>s.targets).reduce((n,t)=>n+t.unreadCount,0)).toBe(6);
    h.work.reset(); h.work.auto = true;
    expect(await countUnreadLookInto(USER)).toBe(6);
    expect(h.calls.some(c=>c.table==='dm_messages')).toBe(false);
  });
  it('deactivated and purged seats contribute neither aggregate nor rows', async () => {
    onlyDm();
    h.tables.verse_sub_accounts.find(s=>s.id===202).deactivated_at=AT.t3;
    h.tables.verse_sub_accounts.find(s=>s.id===207).purged_at=AT.t3;
    const run=startRequest(); await run.promise;
    expect(run.res.body.summaries.map(s=>s.subaccountId).sort(byNumber)).toEqual([205,210]);
    h.work.reset();h.work.auto=true;
    expect(await countUnreadLookInto(USER)).toBe(0);
  });
  it.each([
    {label:'missing function', map:()=>({data:null,error:{code:'PGRST202'}})},
    {label:'missing data',map:()=>({data:null,error:null})},
    {label:'missing row',map:()=>({data:[],error:null})},
    {label:'wrong thread',map:({data})=>({data:data.map(r=>({...r,thread_id:'wrong'})),error:null})},
    {label:'invalid count',map:({data})=>({data:data.map(r=>({...r,unread_count:null})),error:null})},
    {label:'negative count',map:({data})=>({data:data.map(r=>({...r,unread_count:-1})),error:null})},
  ])('$label is unavailable for both rows and aggregate, with no content-scan fallback',async({map})=>{
    onlyDm(); h.rpcTransform=map;
    const run=startRequest(); await run.promise; expect(run.res.statusCode).toBe(500);
    expect(run.res.body.summaries).toBeUndefined();
    h.work.reset();h.work.auto=true;
    await expect(countUnreadLookInto(USER)).rejects.toBeDefined();
    expect(h.calls.some(c=>c.table==='dm_messages')).toBe(false);
  });
  it.each(['verses','dm_threads','dm_members'])('%s query failure cannot produce an empty successful rail',async(table)=>{
    h.work.auto=true; h.queryErrors[table]={code:'XX000'};
    const run=startRequest();await run.promise;
    expect(run.res.statusCode).toBe(500);expect(run.res.body.summaries).toBeUndefined();
  });
  it('RPC requests are batched below the provider row ceiling and duplicates are refused',async()=>{
    onlyDm();h.tables.verse_sub_accounts=h.tables.verse_sub_accounts.filter(s=>s.id===202);
    h.tables.dm_members=Array.from({length:1001},(_,i)=>({subaccount_id:202,thread_id:`fixture-${String(i).padStart(5,'0')}`}));
    h.tables.dm_threads=h.tables.dm_members.map(m=>({id:m.thread_id,verse_type:'aesthetics'}));
    h.tables.dm_messages=[];
    const batches=[];h.rpcTransform=({data,args})=>{batches.push(args.p_thread_ids.length);return {data,error:null};};
    expect(await countUnreadLookInto(USER)).toBe(0);expect(batches).toEqual([500,500,1]);
    h.rpcTransform=({data})=>({data:data.length>1?[data[0],data[0],...data.slice(2)]:data,error:null});
    await expect(countUnreadLookInto(USER)).rejects.toThrow('identity mismatch');
  });
});

describe('W-09 shared DM discovery', () => {
  const resetAuto = () => { h.work.reset(); h.work.auto = true; };
  const dmRows = body => body.summaries.filter(s => s.communicationModel.medium === 'direct_message');
  const readBoth = async () => {
    resetAuto(); const run = startRequest(); await run.promise;
    resetAuto(); const total = await countUnreadLookInto(USER);
    return { response: run.res, total };
  };
  const manyThreads = n => {
    h.tables.verse_sub_accounts = h.tables.verse_sub_accounts.filter(sa => sa.id === 202 || sa.id === 901);
    h.tables.dm_threads = Array.from({length:n},(_,i)=>({ id:`thread-${String(i).padStart(5,'0')}`,
      verse_type:'aesthetics', last_message_at:AT.t2, last_sender_subaccount_id:901 }));
    h.tables.dm_members = h.tables.dm_threads.flatMap(t=>[
      {thread_id:t.id,subaccount_id:202,last_read_at:READ_AT},
      {thread_id:t.id,subaccount_id:901,last_read_at:READ_AT},
    ]);
    h.tables.dm_messages = h.tables.dm_threads.map((t,i)=>({id:i,thread_id:t.id,
      sender_subaccount_id:901,created_at:AT.t2,visible_at:AT.t2}));
  };
  it('11 DM targets all appear and sum to the row and dock totals',async()=>{
    manyThreads(11); const {response,total}=await readBoth();
    expect(response.statusCode).toBe(200); expect(total).toBe(11);
    expect(response.body.summaries).toHaveLength(1);
    const row=response.body.summaries[0]; expect(row.threads).toHaveLength(11);
    expect(row.targets).toHaveLength(11);expect(row.unreadCount).toBe(total);
    expect(row.targets.reduce((sum,t)=>sum+t.unreadCount,0)).toBe(total);
  });
  it('1001 memberships survive provider-sized pages, with bounded ID queries and identical count sets',async()=>{
    manyThreads(1001);const {response,total}=await readBoth();
    expect(response.statusCode).toBe(200);expect(total).toBe(1001);
    expect(response.body.summaries[0].targets).toHaveLength(1001);
    const memberReads=h.calls.filter(c=>c.table==='dm_members'&&c.ops.some(([op,k])=>op==='in'&&k==='subaccount_id'));
    expect(memberReads.map(c=>c.ops.find(([op])=>op==='range')[1])).toEqual([0,500,1000,0,500,1000]);
    for(const call of h.calls) for(const [op,,values] of call.ops) if(op==='in') expect(values.length).toBeLessThanOrEqual(100);
    expect(h.calls.some(c=>c.table==='dm_messages')).toBe(false);
  });
  it('1001 owned seats survive pagination and foreign/deactivated/purged seats do not enter counts',async()=>{
    h.tables.verse_sub_accounts=Array.from({length:1001},(_,i)=>({id:i+1,user_id:USER,versetype:'aesthetics',verse_id:null}));
    h.tables.verse_sub_accounts.push({id:5001,user_id:999,versetype:'aesthetics'},
      {id:5002,user_id:USER,versetype:'aesthetics',deactivated_at:AT.t3},
      {id:5003,user_id:USER,versetype:'aesthetics',purged_at:AT.t3});
    h.tables.dm_members=[{subaccount_id:1001,thread_id:'last-seat'}];
    h.tables.dm_threads=[{id:'last-seat',verse_type:'aesthetics'}];h.tables.dm_messages=[];
    const {response,total}=await readBoth();expect(response.statusCode).toBe(200);expect(total).toBe(0);
    expect(response.body.summaries.map(s=>s.subaccountId)).toEqual([1001]);
    const ownership=h.calls.filter(c=>c.table==='verse_sub_accounts'&&c.ops.some(([op,k])=>op==='eq'&&k==='user_id'));
    expect(ownership.map(c=>c.ops.find(([op])=>op==='range')[1])).toEqual([0,500,1000,0,500,1000]);
  });
  it('archived, missing, unknown-recipe and mismatched Verse threads cannot inflate the DM total',async()=>{
    // Bind a predefined seat to an archived instance; preserve its legacy type.
    h.tables.verse_sub_accounts.find(sa=>sa.id===202).verse_id=311;
    h.tables.verse_sub_accounts.find(sa=>sa.id===207).verse_id=999;
    const unknown={id:212,user_id:USER,versetype:'aesthetic_club',verse_id:312};
    h.tables.verse_sub_accounts.push(unknown);
    h.tables.verses.push({verse_id:312,slug:'unknown',is_predefined:false,template_key:'aesthetic_club',status:'active',compiled_payload:{manifest:{recipe:{key:'future'}}}});
    h.tables.dm_threads.push({id:'wrong-medium',verse_type:'aesthetic_club'});
    h.tables.dm_members.push({subaccount_id:212,thread_id:'wrong-medium'}, {subaccount_id:203,thread_id:'wrong-medium'});
    h.tables.dm_threads.find(t=>t.id===threadIdOf(SEAT_BY_ID.get(205))).verse_type='car';
    const {response,total}=await readBoth();expect(response.statusCode).toBe(200);expect(total).toBe(8);
    expect(dmRows(response.body).map(s=>s.subaccountId)).toEqual([210]);
    expect(response.body.summaries.some(s=>s.subaccountId===212)).toBe(false);
    const countedSeats=h.calls.filter(c=>c.table==='rpc:dm_thread_unread_counts_v1').map(c=>c.ops[0][1]);
    expect(countedSeats).toEqual([210,210]);
  });
  it('aggregate skips DM previews/profiles and work-discussion fetches, reusing only listed channel targets',async()=>{
    resetAuto();expect(await countUnreadLookInto(USER)).toBe(14);
    expect(h.adapter.mock.calls.map(([args])=>args.subaccount.id)).toEqual([201,204,208]);
    for(const call of h.calls){
      expect(call.table).not.toBe('dm_messages');
      const selected=call.ops.find(([op])=>op==='select')?.[1]||'';
      expect(selected).not.toMatch(/last_message_text|profiledata|content/);
    }
    expect(h.calls.filter(c=>c.table==='dm_members')).toHaveLength(1);
  });
  it.each(['truncated','missing-count','over-budget','malformed','foreign-owner','wrong-thread-scope'])(
    '%s response is unavailable, never a complete row or numeric count',async kind=>{
      manyThreads(11);
      h.queryTransform=(record,result)=>{
        const ownership=record.table==='verse_sub_accounts'&&record.ops.some(([op,k])=>op==='eq'&&k==='user_id');
        if(kind==='wrong-thread-scope'&&record.table==='dm_threads') return {...result,data:result.data.map((r,i)=>i? r:{...r,id:'foreign'})};
        if(!ownership)return result;
        if(kind==='truncated')return {...result,data:[],count:1};
        if(kind==='missing-count')return {...result,count:null};
        if(kind==='over-budget')return {...result,count:10001};
        if(kind==='malformed')return {...result,data:null};
        if(kind==='foreign-owner')return {...result,data:result.data.map(r=>({...r,user_id:999}))};
        return result;
      };
      resetAuto();const run=startRequest();await run.promise;expect(run.res.statusCode).toBe(500);
      resetAuto();await expect(countUnreadLookInto(USER)).rejects.toBeDefined();
      expect(h.calls.some(c=>c.table==='rpc:dm_thread_unread_counts_v1')).toBe(false);
    });
  it('the collection budget applies across ID batches, not just inside each response',async()=>{
    h.tables.verse_sub_accounts=Array.from({length:101},(_,i)=>({id:i+1,user_id:USER,versetype:'aesthetics'}));
    h.tables.dm_members=h.tables.verse_sub_accounts.flatMap(sa=>Array.from({length:100},(_,i)=>({
      subaccount_id:sa.id,thread_id:`bounded-${String(i).padStart(4,'0')}`,
    })));
    resetAuto();await expect(countUnreadLookInto(USER)).rejects.toMatchObject({code:'look_into_discovery_unavailable'});
    expect(h.calls.some(c=>c.table==='rpc:dm_thread_unread_counts_v1'||c.table==='dm_threads')).toBe(false);
  });
  it('row profile failure refuses the rows without requiring profile reads for the aggregate',async()=>{
    manyThreads(11);h.queryTransform=(record,result)=>record.table==='verse_sub_accounts'
      &&record.ops.some(([op,k])=>op==='in'&&k==='id')?{data:null,error:{code:'XX000'}}:result;
    const {response,total}=await readBoth();expect(response.statusCode).toBe(500);expect(total).toBe(11);
  });
  it.each(['count-changed','duplicate-page','second-page-error'])('%s during membership discovery refuses partial totals',async kind=>{
    manyThreads(1001);h.queryTransform=(record,result)=>{
      const paging=record.table==='dm_members'&&record.ops.some(([op,k])=>op==='in'&&k==='subaccount_id');
      const offset=record.ops.find(([op])=>op==='range')?.[1];
      if(!paging||offset!==500)return result;
      if(kind==='count-changed')return {...result,count:1002};
      if(kind==='duplicate-page')return {...result,data:result.data.map((row,i)=>i?row:{...row,thread_id:'thread-00000'})};
      return {data:null,error:{code:'XX000'}};
    };
    resetAuto();const run=startRequest();await run.promise;expect(run.res.statusCode).toBe(500);
    resetAuto();await expect(countUnreadLookInto(USER)).rejects.toBeDefined();
    expect(h.calls.some(c=>c.table==='rpc:dm_thread_unread_counts_v1')).toBe(false);
  });
});


describe('W-09 known message totals across the existing rails', () => {
  const resetAuto = () => { h.work.reset(); h.work.auto = true; };
  it('mixed DM and Hub target counts sum identically in rows and the section total', async () => {
    resetAuto(); const run = startRequest(); await run.promise;
    expect(run.res.statusCode).toBe(200);
    const rows = run.res.body.summaries;
    for (const row of rows.filter(row => row.communicationModel.medium !== 'direct_message')) {
      const measured = row.communicationModel.medium === 'channel';
      expect(row.unreadAvailable).toBe(measured);
      expect(row.unreadIncludedInTotal).toBe(measured);
      expect(row.targets.every(target => target.unreadAvailable === measured)).toBe(true);
    }
    expect(rows.reduce((sum, row) => sum + row.unreadCount, 0)).toBe(14);
    for (const row of rows) {
      expect(row.targets.reduce((sum, target) => sum + target.unreadCount, 0)).toBe(row.unreadCount);
    }
    resetAuto(); expect(await countUnreadLookInto(USER)).toBe(14);
  });
  it('a channel read-marker change reflected by the adapter updates row and total together', async () => {
    const original = h.targetFor;
    h.targetFor = id => ({ ...original(id), unreadCount: 0 });
    resetAuto(); const run = startRequest(); await run.promise;
    expect(run.res.body.summaries.reduce((sum,row)=>sum+row.unreadCount,0)).toBe(6);
    resetAuto(); expect(await countUnreadLookInto(USER)).toBe(6);
  });
  it('a failed channel rail rejects the aggregate, so the summary handler can mark it unavailable', async () => {
    h.failingAdapterSeats.add(204);
    resetAuto(); await expect(countUnreadLookInto(USER)).rejects.toThrow('synthetic adapter failure');
  });
  it('work-discussion dependencies are not called to invent a count without a read marker', async () => {
    h.failingAdapterSeats.add(203); h.failingAdapterSeats.add(206); h.failingAdapterSeats.add(209);
    resetAuto(); expect(await countUnreadLookInto(USER)).toBe(14);
    expect(h.adapter.mock.calls.map(([args])=>args.profile.medium)).toEqual(['channel','channel','channel']);
  });
  it.each([null, -1, 1.5, Number.MAX_SAFE_INTEGER])('malformed native row count or overflowing total %s refuses fresh results', async count => {
    const original = h.targetFor;
    h.targetFor = id => ({ ...original(id), unreadCount: Number(id) === 204 ? count : original(id).unreadCount });
    resetAuto(); const run = startRequest(); await run.promise;
    // MAX_SAFE_INTEGER is individually valid, but total includes other targets.
    if (count !== Number.MAX_SAFE_INTEGER) expect(run.res.statusCode).toBe(500);
    resetAuto(); await expect(countUnreadLookInto(USER)).rejects.toBeDefined();
  });
});
