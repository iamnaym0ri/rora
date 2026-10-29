// PS-AGE-API-031 / 903 (Round 2, §9.3): the age-signal endpoint's service and
// the push time-zone write. Fixture proof (in-memory double); mock signals
// only, never a real minor.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/ageSignalService.test.mjs

import { describe, expect, test } from "vitest";
import { recordAgeSignal, readEffectiveAgeStatus, installAccountsForRevocation, applyPlayRevocations, holdReason } from "../roraArch/services/accountAgeSignalService.js";
import { recordInstallationTimeZone } from "../pushArch/pushInstallationModel.js";
import { storeAgeSignalSchema, playAgeSignalsToWire, effectiveAgeStatus } from "../roraArch/contracts/storeAgeSignal.js";
import { pushRegisterSchema } from "../roraArch/schemas/pushSchemas.js";
import { flattenManifest } from "../roraArch/contracts/accountDeletion.js";

function fakeDb({ account = { birth_date: "1990-01-01" }, failUpsert = false, signalReadError = null, failHold = null } = {}) {
  const state = { signals: [], updates: [], selects: [], holds: [] };
  return {
    state,
    async rpc(name, args) {
      if (name !== "hold_account_eligibility_v1") throw new Error(`unexpected rpc ${name}`);
      if (failHold && failHold(args)) return { data: null, error: { message: "invalid_eligibility_reason" } };
      state.holds.push([args.p_user_id, args.p_reason]);
      return { data: "ref", error: null };
    },
    from(table) {
      const filters = [];
      const q = {
        select: (cols) => { state.selects.push({ table, cols }); return q; },
        eq: (c, v) => { filters.push([c, v]); return q; },
        in: (c, vs) => { filters.push([c, (row) => vs.includes(row[c])]); return q; },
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
          if (table === "account_age_signals") return Promise.resolve({ data: state.signals.filter((s) => filters.every(([c, v]) => (typeof v === "function" ? v(s) : s[c] === v))), error: null }).then(resolve, reject);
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
    expect(result.ageStatus).toEqual({ band: "16_17", minorMode: true, restricted: false, refused: false, consentRevoked: false, verificationRequired: false });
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

// The iMac's review of bd51af75: Google Play Age Signals 0.0.4 (read 29 Oct
// 2026). Mock signals only; synthetic installIds.
describe("031: Play Age Signals 0.0.4 wire mapping and the revocation correlation", () => {
  const OBS = "2026-10-29T11:00:00Z";
  const play = (over) => storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: OBS, ...over }));

  test("the native outcomes map without collapsing a status into an age", () => {
    expect(play({ accessStatus: "SHARED", result: { ageLower: 13, ageUpper: 15, ageRangeSource: "TIER_B", installId: "inst-synthetic-1" } }))
      .toMatchObject({ status: "shared", lowerBound: 13, upperBound: 15, ageRangeSource: "TIER_B", provenance: "guardian_declared", installId: "inst-synthetic-1" });
    expect(play({ accessStatus: "SHARED", result: { ageLower: 18, ageUpper: null, ageRangeSource: "TIER_D" } })).toMatchObject({ status: "shared", lowerBound: 18, upperBound: null, provenance: "verified" });
    expect(play({ accessStatus: "SHARED", result: { ageLower: null, ageUpper: null, ageRangeSource: null } })).toMatchObject({ status: "shared", lowerBound: null, upperBound: null });
    expect(play({ accessStatus: "SHARED", result: { ageLower: 16, ageUpper: 17, ageRangeSource: "TIER_B", significantChangeStatus: "PENDING", significantChangeApprovalDate: "2026-10-01" } }))
      .toMatchObject({ significantChangeStatus: "pending", significantChangeApprovalDate: "2026-10-01" });
    expect(play({ accessStatus: "NOT_SHARED" })).toEqual({ platform: "android", source: "google_play_age_signals", observedAt: OBS, status: "declined" });
    expect(play({ accessStatus: "VERIFICATION_REQUIRED" }).status).toBe("verification_required");
    expect(play({ error: new Error("AgeSignalsException") }).status).toBe("error");
    expect(play({ accessStatus: null }).status).toBe("unavailable");
    for (const tier of ["TIER_A", "TIER_B", "TIER_C", "TIER_D"]) expect(play({ accessStatus: "SHARED", result: { ageLower: 18, ageRangeSource: tier } }).provenance).toBeTruthy();
  });

  test("the schema keeps Play fields android-only, bounds the installId and refuses a provenance that contradicts the tier", () => {
    const android = { platform: "android", source: "google_play_age_signals", status: "shared", lowerBound: 16, upperBound: 17, observedAt: OBS };
    expect(storeAgeSignalSchema.safeParse({ ...android, installId: "inst-synthetic-1" }).success).toBe(true);
    for (const bad of [
      { ...android, installId: "has space" }, { ...android, installId: "x".repeat(129) }, { ...android, installId: "" },
      { ...android, ageRangeSource: "TIER_E" }, { ...android, ageRangeSource: "TIER_A", provenance: "verified" },
      { ...android, significantChangeStatus: "APPROVED" }, { ...android, significantChangeApprovalDate: "29/10/2026" },
      { platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17, observedAt: OBS, installId: "inst-synthetic-1" },
      { platform: "ios", source: "apple_declared_age_range", status: "declined", observedAt: OBS, significantChangeStatus: "pending" },
    ]) expect(storeAgeSignalSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  test("VERIFICATION_REQUIRED keeps minor protections over an adult birthday; a pending/declined significant change is carried, not an age", () => {
    const adult = { known: true, valid: true, isMinor: false };
    const vr = effectiveAgeStatus({ birthdayStatus: adult, signals: [{ source: "google_play_age_signals", status: "verification_required" }] });
    expect(vr).toMatchObject({ band: "adult", minorMode: true, verificationRequired: true, refused: false });
    const change = effectiveAgeStatus({ birthdayStatus: adult, signals: [{ source: "google_play_age_signals", status: "shared", lowerBound: 18, significantChangeStatus: "declined" }] });
    expect(change).toMatchObject({ band: "adult", minorMode: false, significantChangeBlocked: true });
  });

  test("the installId is stored on the account's Android row, replaced by the next signal, never on the rule's read path; ids correlate back to accounts", async () => {
    const db = fakeDb();
    const first = play({ accessStatus: "SHARED", result: { ageLower: 16, ageUpper: 17, ageRangeSource: "TIER_B", installId: "inst-synthetic-1" } });
    const result = await recordAgeSignal({ userId: 40, signal: first }, { db, now: NOW });
    expect(JSON.stringify(result)).not.toContain("inst-synthetic-1");
    expect(db.state.signals[0]).toMatchObject({ user_id: 40, platform: "android", provider_install_id: "inst-synthetic-1", age_range_source: "TIER_B" });
    expect(db.state.selects.filter((x) => x.table === "account_age_signals").every((x) => !String(x.cols).includes("provider_install_id"))).toBe(true);
    expect(await installAccountsForRevocation(["inst-synthetic-1", "unknown-id", "bad id"], { db })).toEqual([40]);
    await recordAgeSignal({ userId: 40, signal: play({ accessStatus: "SHARED", result: { ageLower: 16, ageUpper: 17, installId: "inst-synthetic-2" } }) }, { db, now: NOW });
    expect(await installAccountsForRevocation(["inst-synthetic-1"], { db })).toEqual([]);
    expect(await installAccountsForRevocation(["inst-synthetic-2"], { db })).toEqual([40]);
    expect(await installAccountsForRevocation([], { db })).toEqual([]);
  });
});

// PS-AGE-API-031 part 2b: a restricted status binds through the legal
// eligibility hold (migration 09's reasons). Mock signals only.
describe("031: the restricted state holds the account", () => {
  const ios = (over) => sig(over);
  test("a store under-16 holds as store_signal_under_16; a revoked consent as store_consent_revoked; nothing else holds", async () => {
    let db = fakeDb();
    await recordAgeSignal({ userId: 50, signal: ios({ lowerBound: null, upperBound: 15 }) }, { db, now: NOW });
    expect(db.state.holds).toEqual([[50, "store_signal_under_16"]]);
    db = fakeDb({ account: { birth_date: "2009-06-01" } });
    await recordAgeSignal({ userId: 51, signal: ios({ consentStatus: "revoked" }) }, { db, now: NOW });
    expect(db.state.holds).toEqual([[51, "store_consent_revoked"]]);
    db = fakeDb();
    for (const over of [{}, { status: "declined", lowerBound: null, upperBound: null }, { lowerBound: 18, upperBound: null }]) {
      await recordAgeSignal({ userId: 52, signal: ios(over) }, { db, now: NOW });
    }
    expect(db.state.holds).toEqual([]);
  });
  test("an under-16 birthday that decides is held under its own birthday reason", () => {
    expect(holdReason({ refused: true, decidedBy: "birthday" })).toBe("self_declared_under_16");
    expect(holdReason({ refused: true, decidedBy: "google_play_age_signals" })).toBe("store_signal_under_16");
    expect(holdReason({ refused: false, consentRevoked: true })).toBe("store_consent_revoked");
  });
  test("a hold that fails is 503 age_hold_unavailable (the signal is stored; never a false success)", async () => {
    const db = fakeDb({ failHold: () => true });
    await expect(recordAgeSignal({ userId: 53, signal: ios({ lowerBound: null, upperBound: 15 }) }, { db, now: NOW }))
      .rejects.toMatchObject({ status: 503, code: "age_hold_unavailable" });
    expect(db.state.signals).toHaveLength(1);
  });
  test("Play revocations: matched Android signals marked revoked and each account held; counts only; a failed hold fails the run with counts", async () => {
    const db = fakeDb();
    const android = (installId) => storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: "2026-10-29T11:00:00Z", accessStatus: "SHARED", result: { ageLower: 16, ageUpper: 17, ageRangeSource: "TIER_B", installId } }));
    await recordAgeSignal({ userId: 60, signal: android("inst-synthetic-60") }, { db, now: NOW });
    await recordAgeSignal({ userId: 61, signal: android("inst-synthetic-61") }, { db, now: NOW });
    const result = await applyPlayRevocations(["inst-synthetic-60", "inst-synthetic-61", "inst-unknown", "bad id", "inst-synthetic-60"], { db });
    expect(result).toEqual({ submitted: 3, matched: 2, held: 2 });
    expect(JSON.stringify(result)).not.toContain("inst-synthetic");
    expect(db.state.holds).toEqual([[60, "store_consent_revoked"], [61, "store_consent_revoked"]]);
    const update = db.state.updates.find((u) => u.table === "account_age_signals");
    expect(update.patch).toEqual({ consent_status: "revoked" });
    expect(await applyPlayRevocations(["inst-unknown"], { db })).toEqual({ submitted: 1, matched: 0, held: 0 });
    const failing = fakeDb({ failHold: (a) => a.p_user_id === 71 });
    await recordAgeSignal({ userId: 70, signal: android("inst-synthetic-70") }, { db: failing, now: NOW });
    await recordAgeSignal({ userId: 71, signal: android("inst-synthetic-71") }, { db: failing, now: NOW });
    await expect(applyPlayRevocations(["inst-synthetic-70", "inst-synthetic-71"], { db: failing }))
      .rejects.toMatchObject({ code: "revocation_hold_incomplete", matched: 2, held: 1 });
  });
});
