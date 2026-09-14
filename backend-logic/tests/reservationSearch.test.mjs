// ADMIN RESERVATION SEARCH — part-address matching survives sealing.
//
// Off and dual keep the database substring match on the readable column (dual
// beside the keyed index). Sealed has no readable column: the first
// RESERVATION_ADDRESS_SCAN_LIMIT reservations that pass the other filters are
// opened and matched in process, a complete address also reaches rows beyond
// that bound through the index, and the response says when a part-address
// match was partial. The database is an in-memory stand-in; `shared/db.js` is
// mocked, so no environment file is read and nothing connects.

import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";

const state = vi.hoisted(() => ({ rows: [], countOverride: null, pageCap: null, calls: [] }));

function query(table) {
  const filters = []; let range = null; let wantCount = false;
  const q = {
    select(_cols, options) { wantCount = Boolean(options?.count); return q; },
    order() { return q; },
    range(a, b) { range = [a, b]; return q; },
    ilike(col, pattern) { filters.push((row) => new RegExp(`^${String(pattern).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`, "i").test(String(row[col] ?? ""))); state.calls.push(["ilike", col]); return q; },
    eq(col, value) { filters.push((row) => row[col] === value); return q; },
    in(col, values) { filters.push((row) => values.includes(row[col])); state.calls.push(["in", col]); return q; },
    or(expr) {
      state.calls.push(["or", expr]);
      const tokens = /reserved_for_email_bidx\.in\.\((.*?)\),/.exec(expr)?.[1]?.split(",").map((t) => JSON.parse(t)) || [];
      const pattern = JSON.parse(/reserved_for_email\.ilike\.(".*")$/.exec(expr)?.[1] || '""').replace(/%/g, "");
      filters.push((row) => tokens.includes(row.reserved_for_email_bidx) || String(row.reserved_for_email || "").toLowerCase().includes(pattern.toLowerCase()));
      return q;
    },
    then(resolve) {
      const matched = state.rows.filter((row) => filters.every((f) => f(row)));
      let page = range ? matched.slice(range[0], range[1] + 1) : matched;
      if (state.pageCap != null) page = page.slice(0, state.pageCap);
      return Promise.resolve({ data: page, count: wantCount ? (state.countOverride ?? matched.length) : null, error: null }).then(resolve);
    },
  };
  if (table !== "username_reservations") throw new Error(`unexpected table ${table}`);
  return q;
}

vi.mock("../shared/db.js", () => ({ supabase: { from: (table) => query(table) } }));
vi.mock("../shared/rateLimit.js", () => ({ getRateLimitHealth: () => ({}) }));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => ({ getIpAllowlistCapability: () => ({}) }));

let admin; let codec;
beforeAll(async () => {
  process.env.RORA_DATA_KEY_ACTIVE = "k1"; process.env.RORA_DATA_KEY_K1 = generateKeyMaterial();
  process.env.RORA_INDEX_KEY_ACTIVE = "k1"; process.env.RORA_INDEX_KEY_K1 = generateKeyMaterial();
  resetKeyringCache();
  codec = await import("../roraArch/contracts/reservationEmail.js");
  admin = await import("../roraArch/services/adminOpsService.js");
});

function seed(mode) {
  process.env.RORA_PROTECTED_FIELDS = mode;
  const make = (id, email, status = "reserved") => ({ id, username: `u${id}`, status, source: "kickstarter", reward_tier: "username_priority", reserved_at: null, ...codec.reservationEmailColumns(email, { mode }) });
  state.rows = [make(3, "Backer.One@Example.com"), make(2, "two@elsewhere.org", "claimed"), make(1, "backer.three@example.com")];
}

beforeEach(() => { state.calls = []; state.countOverride = null; state.pageCap = null; });

describe("reservation search by address", () => {
  test("sealed: any part of the address, any case, matched in process; no sealed column leaves", async () => {
    seed("sealed");
    const res = await admin.searchReservations({ email: "EXAMPLE.com" });
    expect(res.items.map((r) => r.id)).toEqual([3, 1]);
    expect(res.total).toBe(2);
    expect(res.emailMatch).toBe("substring");
    expect(res.emailSearch).toEqual({ scanned: 3, scanLimit: 2000, complete: true, completeAddressSearchedEverywhere: false });
    expect(state.calls.some(([op, col]) => op === "ilike" && col === "reserved_for_email")).toBe(false);
    for (const row of res.items) { expect(row).not.toHaveProperty("reserved_for_email_enc"); expect(row).not.toHaveProperty("reserved_for_email_bidx"); }
    expect((await admin.searchReservations({ email: "backer", status: "reserved", limit: 1, offset: 1 })).items.map((r) => r.id)).toEqual([1]);
  });

  test("sealed beyond the scan bound: a complete address still finds its row; a fragment says it was partial", async () => {
    seed("sealed");
    state.countOverride = 2500; state.pageCap = 2; // the scan sees ids 3 and 2 of 2,500
    const full = await admin.searchReservations({ email: "backer.three@example.com" });
    expect(full.items.map((r) => r.id)).toEqual([1]);
    expect(full.emailSearch).toMatchObject({ complete: false, completeAddressSearchedEverywhere: true });
    expect(state.calls.some(([op, col]) => op === "in" && col === "reserved_for_email_bidx")).toBe(true);
    const part = await admin.searchReservations({ email: "three" });
    expect(part.items).toEqual([]);
    expect(part.emailSearch).toMatchObject({ scanned: 2, complete: false, completeAddressSearchedEverywhere: false });
  });

  test("dual and off keep the database substring match", async () => {
    seed("dual");
    const dual = await admin.searchReservations({ email: "example" });
    expect(dual.items.map((r) => r.id)).toEqual([3, 1]);
    expect(state.calls[0][0]).toBe("or");
    seed("off");
    state.calls = [];
    const off = await admin.searchReservations({ email: "ELSEWHERE" });
    expect(off.items.map((r) => r.id)).toEqual([2]);
    expect(state.calls).toEqual([["ilike", "reserved_for_email"]]);
  });
});
