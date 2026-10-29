// PS-AGE-API-031 / 903 (Round 2, §9.3): the age-signal endpoint's service and
// the push time-zone write. Fixture proof (in-memory double); mock signals
// only, never a real minor.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/ageSignalService.test.mjs

import { describe, expect, test } from "vitest";
import { recordAgeSignal, readEffectiveAgeStatus } from "../roraArch/services/accountAgeSignalService.js";
import { recordInstallationTimeZone } from "../pushArch/pushInstallationModel.js";
import { storeAgeSignalSchema } from "../roraArch/contracts/storeAgeSignal.js";
import { pushRegisterSchema } from "../roraArch/schemas/pushSchemas.js";
import { flattenManifest } from "../roraArch/contracts/accountDeletion.js";

function fakeDb({ account = { birth_date: "1990-01-01" }, failUpsert = false, signalReadError = null } = {}) {
  const state = { signals: [], updates: [] };
  return {
    state,
    from(table) {
      const filters = [];
      const q = {
        select: () => q,
        eq: (c, v) => { filters.push([c, v]); return q; },
        maybeSingle: async () => ({ data: table === "rora" ? account : null, error: null }),
        upsert: async (row, opts) => {
          if (failUpsert) return { error: { message: "down" } };
          expect(opts).toEqual({ onConflict: "user_id,platform" });
          state.signals = state.signals.filter((s) => !(s.user_id === row.user_id && s.platform === row.platform)).concat(row);
          return { error: null };
        },
        update: (patch) => { state.updates.push({ table, patch, filters }); return q; },
        then: (resolve, reject) => {
          if (table === "account_age_signals" && signalReadError) return Promise.resolve({ data: null, error: signalReadError }).then(resolve, reject);
          if (table === "account_age_signals") return Promise.resolve({ data: state.signals.filter((s) => filters.every(([c, v]) => s[c] === v)), error: null }).then(resolve, reject);
          return Promise.resolve({ data: null, error: null }).then(resolve, reject);
        },
      };
      return q;
    },
  };
}
const NOW = new Date("2026-10-29T12:00:00Z");
const sig = (over = {}) => storeAgeSignalSchema.parse({ platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17, observedAt: "2026-10-29T11:00:00Z", ...over });

describe("POST /account/age-signal service", () => {
  test("an adult birthday with a store 16-17 signal answers minor mode (lowest age wins); the row is upserted per platform", async () => {
    const db = fakeDb();
    const result = await recordAgeSignal({ userId: 30, signal: sig() }, { db, now: NOW });
    expect(result.ageStatus).toEqual({ band: "16_17", minorMode: true, restricted: false, refused: false, consentRevoked: false });
    await recordAgeSignal({ userId: 30, signal: sig({ status: "declined", lowerBound: null, upperBound: null }) }, { db, now: NOW });
    expect(db.state.signals).toHaveLength(1);
    expect(db.state.signals[0]).toMatchObject({ user_id: 30, platform: "ios", status: "declined", lower_bound: null });
  });
  test("a declined signal never makes the account adult: the birthday decides", async () => {
    const db = fakeDb({ account: { birth_date: "2009-06-01" } }); // 17 on 29 Oct 2026
    const result = await recordAgeSignal({ userId: 31, signal: sig({ status: "declined", lowerBound: null, upperBound: null }) }, { db, now: NOW });
    expect(result.ageStatus).toMatchObject({ band: "16_17", minorMode: true });
  });
  test("a revoked consent restricts; a store under-16 refuses", async () => {
    const db = fakeDb();
    expect((await recordAgeSignal({ userId: 32, signal: sig({ consentStatus: "revoked" }) }, { db, now: NOW })).ageStatus).toMatchObject({ restricted: true, consentRevoked: true });
    expect((await recordAgeSignal({ userId: 33, signal: sig({ lowerBound: null, upperBound: 15 }) }, { db, now: NOW })).ageStatus).toMatchObject({ band: "under_16", refused: true, restricted: true });
  });
  test("a failed write is 503 and nothing is claimed; an unknown account is 404", async () => {
    await expect(recordAgeSignal({ userId: 34, signal: sig() }, { db: fakeDb({ failUpsert: true }), now: NOW })).rejects.toMatchObject({ status: 503, code: "age_signal_unavailable" });
    await expect(readEffectiveAgeStatus(35, { db: fakeDb({ account: null }), now: NOW })).rejects.toMatchObject({ status: 404 });
  });
  test("before migration 07 (no signal table) the birthday alone decides; any other signal read failure is 503", async () => {
    const missing = { code: "PGRST205", message: "Could not find the table 'public.account_age_signals' in the schema cache" };
    expect(await readEffectiveAgeStatus(36, { db: fakeDb({ signalReadError: missing }), now: NOW })).toMatchObject({ band: "adult", minorMode: false });
    expect(await readEffectiveAgeStatus(36, { db: fakeDb({ account: { birth_date: "2009-06-01" }, signalReadError: { code: "42P01", message: 'relation "account_age_signals" does not exist' } }), now: NOW })).toMatchObject({ band: "16_17", minorMode: true });
    for (const error of [{ code: "57014", message: "canceling statement due to statement timeout" }, { code: "PGRST205", message: "Could not find the table 'public.other_table'" }]) {
      await expect(readEffectiveAgeStatus(36, { db: fakeDb({ signalReadError: error }), now: NOW })).rejects.toMatchObject({ status: 503, code: "age_status_unavailable" });
    }
  });
  test("the purge manifest classifies the new foreign key (purge guard: unclassified_account_reference otherwise)", () => {
    expect(flattenManifest().some((e) => e.table === "account_age_signals" && e.column === "user_id" && e.disposition === "purge")).toBe(true);
  });
});

describe("push time zone (903)", () => {
  test("registration accepts timeZone forgivingly: a malformed value is dropped, never a failed registration", () => {
    const base = { platform: "ios", token: "a".repeat(64) };
    expect(pushRegisterSchema.parse({ ...base, timeZone: "America/Los_Angeles" }).timeZone).toBe("America/Los_Angeles");
    expect(pushRegisterSchema.safeParse({ ...base, timeZone: 42 }).success).toBe(true);
    expect(pushRegisterSchema.parse({ ...base, timeZone: "x".repeat(65) }).timeZone).toBeUndefined();
  });
  test("a valid zone is stored on the account's own installation; an invalid one is stored as unknown", async () => {
    const db = fakeDb();
    expect(await recordInstallationTimeZone({ installationId: "i-1", userId: 30, timeZone: "Europe/Berlin" }, db)).toBe("Europe/Berlin");
    expect(await recordInstallationTimeZone({ installationId: "i-1", userId: 30, timeZone: "Mars/Olympus" }, db)).toBeNull();
    expect(db.state.updates.map((u) => [u.table, u.patch.time_zone, u.filters])).toEqual([
      ["push_installations", "Europe/Berlin", [["installation_id", "i-1"], ["user_id", 30]]],
      ["push_installations", null, [["installation_id", "i-1"], ["user_id", 30]]],
    ]);
  });
});
