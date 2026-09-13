// VERSE INVITE LOOKUP — the model's query shape: hash first, plaintext only
// while the legacy fallback is on. Synthetic stub client; no database.

import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

const calls = vi.hoisted(() => ({ list: [], answers: [] }));

vi.mock("../shared/db.js", () => {
  function chain(table) {
    const record = { table, filters: [] };
    const builder = {
      select() { return builder; },
      eq(column, value) { record.filters.push([column, value]); return builder; },
      maybeSingle() {
        calls.list.push(record);
        const next = calls.answers.shift() ?? { data: null, error: null };
        return Promise.resolve(next);
      },
    };
    return builder;
  }
  return { supabase: { from: (table) => chain(table) } };
});
vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

let verseModel; let inviteTokenHash;
beforeAll(async () => {
  process.env.SUPABASE_URL ||= "http://127.0.0.1:1/stub";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "stub";
  ({ inviteTokenHash } = await import("../roraArch/contracts/inviteToken.js"));
  verseModel = await import("../verseArch/verseModel.js");
});
afterEach(() => { calls.list = []; calls.answers = []; delete process.env.RORA_INVITE_LEGACY_LOOKUP; });

describe("fetchInviteByToken", () => {
  test("resolves by hash without touching the plaintext column", async () => {
    calls.answers = [{ data: { id: 1, token_hash: inviteTokenHash("tok") }, error: null }];
    const row = await verseModel.fetchInviteByToken("tok");
    expect(row.id).toBe(1);
    expect(calls.list).toHaveLength(1);
    expect(calls.list[0].filters).toEqual([["token_hash", inviteTokenHash("tok")]]);
  });

  test("falls back to the plaintext column for a row minted by older code, while the fallback is on", async () => {
    calls.answers = [{ data: null, error: null }, { data: { id: 2, token: "tok" }, error: null }];
    const row = await verseModel.fetchInviteByToken("tok");
    expect(row.id).toBe(2);
    expect(calls.list.map((c) => c.filters[0][0])).toEqual(["token_hash", "token"]);
  });

  test("with the fallback retired, an unhashed row is invisible", async () => {
    process.env.RORA_INVITE_LEGACY_LOOKUP = "false";
    calls.answers = [{ data: null, error: null }, { data: { id: 2, token: "tok" }, error: null }];
    expect(await verseModel.fetchInviteByToken("tok")).toBeNull();
    expect(calls.list).toHaveLength(1);
  });

  test("an empty token is null without a query; a read error propagates", async () => {
    expect(await verseModel.fetchInviteByToken("")).toBeNull();
    expect(calls.list).toHaveLength(0);
    calls.answers = [{ data: null, error: new Error("boom") }];
    await expect(verseModel.fetchInviteByToken("tok")).rejects.toThrow("boom");
  });
});
