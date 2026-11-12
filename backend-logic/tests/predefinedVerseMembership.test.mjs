// Owner report 12 Nov 2026: a new account opens the Aesthetic Verse and is told "No subaccount found".
//
// Every new account is placed in Aesthetic (verse 1, predefined) at sign-up by starterVerseService, which calls
// subAccCreation(user, "aesthetics", 1). Since 26 May (c3ecdf427) a predefined Verse drops the verseId there and takes
// the legacy create_sub_account path: ONE persona per (user, versetype), verse_id NULL, and NO verse_memberships row.
// But every Verse request the client makes after entry carries verseId=1 (feed, settings, explore, DM threads,
// tracker, users/subacc …), and fetchSubAccountUser Mode 2 resolves the persona ONLY through an active membership and
// its subaccount_id (the Phase 10B fence, 4 May). No membership → null → 404 "No subaccount found for verseType".
// Accounts from before June carry the membership (28 of them live); every account made since does not.
//
// The fix keeps the single legacy persona (no second row, the reason for c3ecdf427) and gives it the membership
// link Mode 2 reads: at creation when the Verse id is known (sign-up, Hub join, invite/inbox accept), and on entry for
// an account that is already stuck. A left or banned membership is never reactivated as a side effect.
//   npx vitest run tests/predefinedVerseMembership.test.mjs
import { beforeEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";

const w = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/predefined-membership.env";
  process.env.SUPABASE_URL = "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
  return { db: null, rpcCalls: [] };
});
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) }, query: () => { throw Error("unexpected SQL"); } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { createMemoryTables } from "./helpers/memoryTables.mjs";
import { ensureStarterVerseMemberships } from "../roraArch/services/starterVerseService.js";
import * as identityModel from "../roraArch/models/identityModel.js";
import { fetchSubAccountUser } from "../verseArch/verseModel.js";

const USER = { id: 9001, username: "fixture", name: "Fixture" };
const AESTHETIC = { verse_id: 1, slug: "aesthetics", template_key: "aesthetics", is_predefined: true, status: "active", visibility: "public", owner_user_id: null, compiled_payload: {} };
const SELF = { verse_id: 500, slug: "club", template_key: "aesthetic_club", is_predefined: false, status: "active", visibility: "public", owner_user_id: 7, compiled_payload: {} };

let nextSub = 70_000;
function database({ subs = [], memberships = [] } = {}) {
  w.rpcCalls = [];
  return createMemoryTables({ verses: [AESTHETIC, SELF], verse_sub_accounts: subs, verse_memberships: memberships, verse_recipe_instances: [] }, {
    rpc: {
      // Live definition (12 Nov): a plain INSERT; the legacy unique index (user_id, versetype) WHERE verse_id IS NULL
      // turns a second call into 23505.
      create_sub_account: (args, tables) => {
        w.rpcCalls.push("create_sub_account");
        if (tables.verse_sub_accounts.some((r) => r.user_id === args.p_user_id && r.versetype === args.p_versetype && r.verse_id == null)) {
          throw Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
        }
        const row = { id: (nextSub += 1), user_id: args.p_user_id, versetype: args.p_versetype, verse_id: null, profiledata: args.p_profiledata,
          acc_settings: args.p_acc_settings, deactivated_at: null, purge_after: null, purged_at: null, leave_reason: null };
        tables.verse_sub_accounts.push(row);
        return [{ id: row.id, user_id: row.user_id, versetype: row.versetype, profiledata: row.profiledata, acc_settings: row.acc_settings }];
      },
      ensure_self_verse_identity_v1: (args, tables) => {
        w.rpcCalls.push("ensure_self_verse_identity_v1");
        const row = { id: (nextSub += 1), user_id: args.p_user_id, versetype: args.p_verse_type, verse_id: args.p_verse_id, profiledata: {}, acc_settings: {} };
        tables.verse_sub_accounts.push(row);
        tables.verse_memberships.push({ id: row.id, verse_id: args.p_verse_id, user_id: args.p_user_id, role: args.p_role, subaccount_id: row.id, status: "active" });
        return row;
      },
    },
  });
}
const memberships = () => w.db.tables.verse_memberships.filter((m) => m.verse_id === 1 && m.user_id === USER.id);
const personas = () => w.db.tables.verse_sub_accounts.filter((s) => s.user_id === USER.id && s.versetype === "aesthetics");

beforeEach(() => { w.db = database(); });

test("a new account's starter Aesthetic persona is found by the verseId-scoped reads (no 'No subaccount found')", async () => {
  const placed = await ensureStarterVerseMemberships(USER);
  expect(placed.map((v) => v.verseId)).toEqual([1]);

  // What /verses/feed, /verses/settings, /verses/dm/threads … resolve with verseId=1 (Mode 2).
  const persona = await fetchSubAccountUser(USER.id, "aesthetics", 1);
  expect(persona).not.toBeNull();
  expect(persona.id).toBe(personas()[0].id);
  expect(persona.membership).toMatchObject({ status: "active", role: "member", subaccount_id: personas()[0].id });

  // Still ONE legacy persona (verse_id NULL), so the legacy unique index keeps guarding duplicates.
  expect(personas()).toHaveLength(1);
  expect(personas()[0].verse_id).toBeNull();
  expect(memberships()).toHaveLength(1);
});

test("placing or joining again creates no second persona and no second membership", async () => {
  await ensureStarterVerseMemberships(USER);
  await identityModel.subAccCreation(USER, "aesthetics", 1, "member"); // Hub join with the Verse id
  await ensureStarterVerseMemberships(USER);
  expect(personas()).toHaveLength(1);
  expect(memberships()).toHaveLength(1);
  expect(await fetchSubAccountUser(USER.id, "aesthetics", 1)).not.toBeNull();
});

test("an account already stuck (persona, no membership) is repaired by a Hub join and by entering the Verse", async () => {
  const stuck = { id: 61_001, user_id: USER.id, versetype: "aesthetics", verse_id: null, profiledata: {}, acc_settings: {}, deactivated_at: null, purged_at: null };
  w.db = database({ subs: [stuck] });
  expect(await fetchSubAccountUser(USER.id, "aesthetics", 1)).toBeNull(); // the live symptom

  await identityModel.subAccCreation(USER, "aesthetics", 1, "member");
  expect(personas()).toHaveLength(1);
  expect((await fetchSubAccountUser(USER.id, "aesthetics", 1))?.id).toBe(stuck.id);

  // Entry (GET /verses/:verseId) resolves the persona by versetype and then links it.
  w.db = database({ subs: [{ ...stuck }] });
  expect(await identityModel.ensurePredefinedMembership({ userId: USER.id, verseId: 1, subaccountId: stuck.id })).toBe("created");
  expect(await identityModel.ensurePredefinedMembership({ userId: USER.id, verseId: 1, subaccountId: stuck.id })).toBe("kept");
  expect((await fetchSubAccountUser(USER.id, "aesthetics", 1))?.id).toBe(stuck.id);
  expect(memberships()).toHaveLength(1);
});

test("an active membership that lost its subaccount link is linked to the one predefined persona", async () => {
  const persona = { id: 61_002, user_id: USER.id, versetype: "aesthetics", verse_id: null, profiledata: {}, acc_settings: {}, deactivated_at: null, purged_at: null };
  w.db = database({ subs: [persona], memberships: [{ id: 5, verse_id: 1, user_id: USER.id, role: "member", subaccount_id: null, status: "active" }] });
  expect(await identityModel.ensurePredefinedMembership({ userId: USER.id, verseId: 1, subaccountId: persona.id })).toBe("linked");
  expect(memberships()[0].subaccount_id).toBe(persona.id);
});

test("a left or banned membership is never reactivated by the side effect", async () => {
  for (const status of ["left", "banned"]) {
    w.db = database({ memberships: [{ id: 6, verse_id: 1, user_id: USER.id, role: "member", subaccount_id: null, status }] });
    await ensureStarterVerseMemberships(USER);
    expect(memberships()).toEqual([expect.objectContaining({ status, subaccount_id: null })]);
    expect(await fetchSubAccountUser(USER.id, "aesthetics", 1)).toBeNull();
  }
});

test("a deactivated or purged predefined persona gets no membership from these helpers", async () => {
  const purged = { id: 61_003, user_id: USER.id, versetype: "aesthetics", verse_id: null, profiledata: {}, acc_settings: {}, deactivated_at: "2026-11-01T00:00:00Z", purged_at: "2026-11-02T00:00:00Z" };
  w.db = database({ subs: [purged] });
  await identityModel.subAccCreation(USER, "aesthetics", 1, "member");
  expect(memberships()).toHaveLength(0);
});

test("a self-Verse still goes through the instance identity RPC (unchanged)", async () => {
  await identityModel.subAccCreation(USER, "aesthetic_club", 500, "member");
  expect(w.rpcCalls).toEqual(["ensure_self_verse_identity_v1"]);
});

test("Verse entry links a stuck predefined persona (GET /verses/:verseId wiring)", () => {
  const source = readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
  const entry = source.slice(source.indexOf("export async function verse(req, res)"), source.indexOf("// STEP 8: Tracker init"));
  expect(entry).toMatch(/verseRow\.is_predefined === true[\s\S]{0,200}ensurePredefinedMembership\(\{\s*userId,\s*verseId: Number\(verseId\),\s*subaccountId: subAcc\.id/);
});
