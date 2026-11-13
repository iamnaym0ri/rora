// PS-AGE-API-031 / 903 (Round 2, §9.3): the age-signal endpoint's service and
// the push time-zone write. Fixture proof (in-memory double); mock signals
// only, never a real minor.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/ageSignalService.test.mjs

import { describe, expect, test } from "vitest";
import { recordAgeSignal, readEffectiveAgeStatus, installAccountsForRevocation, applyPlayRevocations, holdReason, MAX_INSTALLS_PER_ACCOUNT, UNRECORDED_SIGNAL_REASON } from "../roraArch/services/accountAgeSignalService.js";
import { recordInstallationTimeZone, currentInstallationTimeZone, registrationStamp, stampMicros } from "../pushArch/pushInstallationModel.js";
import { storeAgeSignalSchema, playAgeSignalsToWire, effectiveAgeStatus, mergeAgeSignal, signalAddsProtection } from "../roraArch/contracts/storeAgeSignal.js";
import { pushRegisterSchema } from "../roraArch/schemas/pushSchemas.js";
import { flattenManifest } from "../roraArch/contracts/accountDeletion.js";
import { createMemoryTables } from "./helpers/memoryTables.mjs";

// The in-memory double: the account row (eligibility columns included), the
// retained record with its (user_id, platform) key, the installIds, and the
// two hold functions as migration 09 defines them.
const PROTECTED_REASONS = ["confirmed_under_13", "confirmed_under_16"];
function fakeDb({ account = { birth_date: "1990-01-01" }, accounts = null, failures = {}, failHold = null, failRelease = false } = {}) {
  const rora = accounts || [{ id: "*", ...account }];
  const state = { holds: [], releases: [] };
  const mem = createMemoryTables({ rora: account === null ? [] : rora, account_age_signals: [], account_age_install_ids: [] }, {
    failures,
    triggers: {
      account_age_signals: (row, tables) => (tables.account_age_signals.filter((r) => String(r.user_id) === String(row.user_id) && r.platform === row.platform).length > 1
        ? { code: "23505", message: "duplicate key value violates unique constraint \"account_age_signals_pkey\"" } : null),
    },
    rpc: {
      hold_account_eligibility_v1: (args, tables) => {
        if (failHold && failHold(args)) throw { message: "invalid_eligibility_reason" };
        state.holds.push([args.p_user_id, args.p_reason]);
        const row = accountRow(tables, args.p_user_id);
        row.eligibility_review_reason = row.eligibility_review_required && PROTECTED_REASONS.includes(row.eligibility_review_reason) && args.p_reason !== "confirmed_under_13"
          ? row.eligibility_review_reason : args.p_reason;
        row.eligibility_review_required = true;
        return "ref";
      },
      release_store_signal_unrecorded_hold_v1: (args, tables) => {
        if (failRelease) throw { message: "down" };
        state.releases.push(args.p_user_id);
        const row = accountRow(tables, args.p_user_id);
        if (!(row.eligibility_review_required && row.eligibility_review_reason === "store_signal_unrecorded")) return false;
        Object.assign(row, { eligibility_review_required: false, eligibility_review_reason: null });
        return true;
      },
    },
  });
  // One account row answers every id unless the test seeds several.
  function accountRow(tables, id) {
    let row = tables.rora.find((r) => String(r.id) === String(id));
    if (!row) { const template = tables.rora.find((r) => r.id === "*"); row = { ...template, id }; tables.rora.push(row); }
    return row;
  }
  const client = {
    ...mem.client,
    from(table) {
      if (table === "rora" && mem.tables.rora.some((r) => r.id === "*")) {
        const builder = mem.client.from(table);
        const eq = builder.eq;
        builder.eq = (column, value) => { if (column === "id") accountRow(mem.tables, value); return eq(column, value); };
        return builder;
      }
      return mem.client.from(table);
    },
  };
  return { ...client, state, tables: mem.tables, writes: mem.writes };
}
const NOW = new Date("2026-10-29T12:00:00Z");
const at = (iso) => new Date(iso);
const sig = (over = {}) => storeAgeSignalSchema.parse({ platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17, observedAt: "2026-10-29T11:00:00Z", ...over });
const noEvidence = (status, over = {}) => sig({ status, lowerBound: null, upperBound: null, ...over });
const record = (db, userId) => db.tables.account_age_signals.filter((r) => String(r.user_id) === String(userId));
// The hold a sign-up account is CREATED with (authOnboardingModel.insertUser, ageHoldReason).
async function createdHeld(db, userId, reason = UNRECORDED_SIGNAL_REASON) {
  await readEffectiveAgeStatus(userId, { db, now: NOW }); // materialise the account row
  Object.assign(db.tables.rora.find((r) => String(r.id) === String(userId)), { eligibility_review_required: true, eligibility_review_reason: reason });
}

describe("POST /account/age-signal service", () => {
  test("an adult birthday with a store 16-17 signal answers minor mode (lowest age wins); one record per platform, revised by each report", async () => {
    const db = fakeDb();
    const result = await recordAgeSignal({ userId: 30, signal: sig() }, { db, now: NOW });
    expect(result.ageStatus).toEqual({ band: "16_17", minorMode: true, restricted: false, refused: false, consentRevoked: false, verificationRequired: false });
    await recordAgeSignal({ userId: 30, signal: noEvidence("declined") }, { db, now: NOW });
    expect(record(db, 30)).toHaveLength(1);
    expect(record(db, 30)[0]).toMatchObject({ platform: "ios", status: "shared", lower_bound: 16, last_report_status: "declined", revision: 2 });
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
    for (const failures of [{ "account_age_signals:insert": { message: "down" } }, { "account_age_signals:select": { message: "down" } }]) {
      await expect(recordAgeSignal({ userId: 34, signal: sig() }, { db: fakeDb({ failures }), now: NOW })).rejects.toMatchObject({ status: 503, code: "age_signal_unavailable" });
    }
    await expect(readEffectiveAgeStatus(35, { db: fakeDb({ account: null }), now: NOW })).rejects.toMatchObject({ status: 404 });
  });
  test("before migration 07 (no signal table) the birthday alone decides; any other signal read failure is 503", async () => {
    const missing = { code: "PGRST205", message: "Could not find the table 'public.account_age_signals' in the schema cache" };
    const readFailing = (error, account) => fakeDb({ account, failures: { "account_age_signals:select": error } });
    expect(await readEffectiveAgeStatus(36, { db: readFailing(missing), now: NOW })).toMatchObject({ band: "adult", minorMode: false });
    expect(await readEffectiveAgeStatus(36, { db: readFailing({ code: "42P01", message: 'relation "account_age_signals" does not exist' }, { birth_date: "2009-06-01" }), now: NOW })).toMatchObject({ band: "16_17", minorMode: true });
    for (const error of [{ code: "57014", message: "canceling statement due to statement timeout" }, { code: "PGRST205", message: "Could not find the table 'public.other_table'" }]) {
      await expect(readEffectiveAgeStatus(36, { db: readFailing(error), now: NOW })).rejects.toMatchObject({ status: 503, code: "age_status_unavailable" });
    }
  });
  test("the purge manifest classifies both new foreign keys (purge guard: unclassified_account_reference otherwise)", () => {
    for (const table of ["account_age_signals", "account_age_install_ids"]) {
      expect(flattenManifest().some((e) => e.table === table && e.column === "user_id" && e.disposition === "purge"), table).toBe(true);
    }
  });
});

describe("push time zone (903)", () => {
  test("registration accepts timeZone forgivingly: a malformed value is an explicit unknown (null), never a failed registration", () => {
    const base = { platform: "ios", token: "a".repeat(64) };
    expect(pushRegisterSchema.parse({ ...base, timeZone: "America/Los_Angeles" }).timeZone).toBe("America/Los_Angeles");
    expect(pushRegisterSchema.parse({ ...base, timeZone: 42 }).timeZone).toBeNull();
    expect(pushRegisterSchema.parse({ ...base, timeZone: "x".repeat(65) }).timeZone).toBeNull();
    expect(pushRegisterSchema.parse(base).timeZone).toBeUndefined();
  });
  test("a zone is stored on the account's own installation for its registration's generation; an invalid one as unknown", async () => {
    const db = fakeDb();
    const G1 = "2026-10-29T12:00:00.000Z", G2 = "2026-10-29T12:01:00.000Z";
    db.tables.push_installations = [{ installation_id: "i-1", user_id: 30, time_zone: "Asia/Tokyo", last_seen_at: G1 }, { installation_id: "i-1", user_id: 31, time_zone: "Asia/Tokyo", last_seen_at: G1 }];
    expect(await recordInstallationTimeZone({ installationId: "i-1", userId: 30, timeZone: "Europe/Berlin", generation: G1 }, db)).toEqual({ zone: "Europe/Berlin", recorded: true });
    expect(db.tables.push_installations[0]).toMatchObject({ time_zone: "Europe/Berlin", time_zone_reported_at: G1 });
    db.tables.push_installations[0].last_seen_at = G2;
    expect(await recordInstallationTimeZone({ installationId: "i-1", userId: 30, timeZone: "Mars/Olympus", generation: G2 }, db)).toEqual({ zone: null, recorded: true });
    expect(db.tables.push_installations[0]).toMatchObject({ time_zone: null, time_zone_reported_at: G2 });
    expect(db.tables.push_installations[1].time_zone).toBe("Asia/Tokyo");
    expect(await recordInstallationTimeZone({ installationId: "i-1", userId: 30, timeZone: "Asia/Tokyo" }, db)).toEqual({ zone: "Asia/Tokyo", recorded: false });
  });
  // The iMac's review of 7d5d944b (D), reviewerPushRace: registration A carries
  // Tokyo; the newer B refreshes the row and carries Los Angeles but its write
  // fails; A's delayed write then arrives. It matches nothing.
  test("a delayed write from an older registration neither overwrites nor validates the newer registration's zone", async () => {
    const db = fakeDb();
    const A = "2026-10-29T11:59:59.000Z", B = "2026-10-29T12:00:00.000Z";
    db.tables.push_installations = [{ installation_id: "i-1", user_id: 30, time_zone: null, time_zone_reported_at: null, last_seen_at: B }];
    expect(await recordInstallationTimeZone({ installationId: "i-1", userId: 30, timeZone: "Asia/Tokyo", generation: A }, db)).toEqual({ zone: "Asia/Tokyo", recorded: false });
    expect(db.tables.push_installations[0]).toMatchObject({ time_zone: null, time_zone_reported_at: null });
    expect(currentInstallationTimeZone(db.tables.push_installations[0])).toBeNull();
    // An earlier recorded zone is not revived by it either.
    Object.assign(db.tables.push_installations[0], { time_zone: "Asia/Tokyo", time_zone_reported_at: A });
    await recordInstallationTimeZone({ installationId: "i-1", userId: 30, timeZone: "Asia/Tokyo", generation: A }, db);
    expect(currentInstallationTimeZone(db.tables.push_installations[0])).toBeNull();
  });
  test("two registrations inside one millisecond still get distinct, ordered generations; the zone check compares microseconds", () => {
    const ms = Date.parse("2026-10-29T12:00:00.123Z");
    const a = registrationStamp(ms), b = registrationStamp(ms), c = registrationStamp(ms - 1);
    expect(new Set([a, b, c]).size).toBe(3);
    expect(stampMicros(a) < stampMicros(b) && stampMicros(b) < stampMicros(c)).toBe(true);
    // As PostgREST reads them back (offset form, trailing zeros kept or trimmed).
    expect(stampMicros("2026-10-29T12:00:00.1+00:00")).toBe(stampMicros("2026-10-29T12:00:00.100000Z"));
    expect(stampMicros("2026-10-29T14:00:00.000001+02:00")).toBe(stampMicros("2026-10-29T12:00:00.000001Z"));
    // A's zone, B refreshed in the same millisecond without recording one: unknown.
    expect(currentInstallationTimeZone({ time_zone: "Asia/Tokyo", time_zone_reported_at: a, last_seen_at: b })).toBeNull();
    expect(currentInstallationTimeZone({ time_zone: "Asia/Tokyo", time_zone_reported_at: b, last_seen_at: b })).toBe("Asia/Tokyo");
  });
  // The iMac's review of 65d3093d (D).
  test("a zone counts only while no later registration refreshed the installation without recording one", () => {
    const row = { time_zone: "Asia/Tokyo", time_zone_reported_at: "2026-10-29T12:00:00.500Z", last_seen_at: "2026-10-29T12:00:00.100Z" };
    expect(currentInstallationTimeZone(row)).toBe("Asia/Tokyo");
    expect(currentInstallationTimeZone({ ...row, last_seen_at: "2026-10-29T12:00:00.500Z" })).toBe("Asia/Tokyo");
    expect(currentInstallationTimeZone({ ...row, last_seen_at: "2026-10-30T08:00:00.000Z" })).toBeNull();
    expect(currentInstallationTimeZone({ ...row, time_zone_reported_at: null })).toBeNull();
    expect(currentInstallationTimeZone({ ...row, time_zone: null })).toBeNull();
    expect(currentInstallationTimeZone({ ...row, time_zone_reported_at: "garbage" })).toBeNull();
    expect(currentInstallationTimeZone(null)).toBeNull();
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

  // Release 2.2.17a (owner decision 13 Nov 2026, Privacy Policy r13): VERIFICATION_REQUIRED gives no age, so an adult
  // birthday decides (it used to keep minor mode on). An unknown birthday stays protected; a lower shared age still wins.
  test("VERIFICATION_REQUIRED gives no age: an adult birthday decides; unknown stays protected; a lower shared age wins; a significant change is carried, not an age", () => {
    const adult = { known: true, valid: true, isMinor: false };
    const vr = effectiveAgeStatus({ birthdayStatus: adult, signals: [{ source: "google_play_age_signals", status: "verification_required" }] });
    expect(vr).toMatchObject({ band: "adult", minorMode: false, verificationRequired: true, refused: false, restricted: false });
    expect(effectiveAgeStatus({ birthdayStatus: null, signals: [{ source: "google_play_age_signals", status: "verification_required" }] }))
      .toMatchObject({ band: "unknown", minorMode: true, verificationRequired: true });
    expect(effectiveAgeStatus({ birthdayStatus: adult, signals: [{ source: "google_play_age_signals", status: "verification_required" }, { source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17 }] }))
      .toMatchObject({ band: "16_17", minorMode: true });
    expect(effectiveAgeStatus({ birthdayStatus: { known: true, valid: true, isMinor: true }, signals: [{ source: "google_play_age_signals", status: "verification_required" }] }))
      .toMatchObject({ band: "16_17", minorMode: true });
    const change = effectiveAgeStatus({ birthdayStatus: adult, signals: [{ source: "google_play_age_signals", status: "shared", lowerBound: 18, significantChangeStatus: "declined" }] });
    expect(change).toMatchObject({ band: "adult", minorMode: false, significantChangeBlocked: true });
  });

  test("the installId is kept per account and installation, never on the record or in a response; ids correlate back to accounts", async () => {
    const db = fakeDb();
    const first = play({ accessStatus: "SHARED", result: { ageLower: 16, ageUpper: 17, ageRangeSource: "TIER_B", installId: "inst-synthetic-1" } });
    const result = await recordAgeSignal({ userId: 40, signal: first }, { db, now: NOW });
    expect(JSON.stringify(result)).not.toContain("inst-synthetic-1");
    expect(record(db, 40)[0]).toMatchObject({ platform: "android", age_range_source: "TIER_B" });
    expect(JSON.stringify(record(db, 40))).not.toContain("inst-synthetic-1");
    expect(db.tables.account_age_install_ids).toEqual([expect.objectContaining({ user_id: 40, provider_install_id: "inst-synthetic-1", last_seen_at: NOW.toISOString() })]);
    expect(await installAccountsForRevocation(["inst-synthetic-1", "unknown-id", "bad id"], { db })).toEqual([40]);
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
    for (const over of [{}, { status: "declined", lowerBound: null, upperBound: null }, { lowerBound: 18, upperBound: null, observedAt: "2026-10-29T11:30:00Z" }]) {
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
    expect(record(db, 53)).toHaveLength(1);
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
    expect(db.tables.account_age_signals.map((r) => [Number(r.user_id), r.consent_status])).toEqual([[60, "revoked"], [61, "revoked"]]);
    expect(await applyPlayRevocations(["inst-unknown"], { db })).toEqual({ submitted: 1, matched: 0, held: 0 });
    const failing = fakeDb({ failHold: (a) => a.p_user_id === 71 });
    await recordAgeSignal({ userId: 70, signal: android("inst-synthetic-70") }, { db: failing, now: NOW });
    await recordAgeSignal({ userId: 71, signal: android("inst-synthetic-71") }, { db: failing, now: NOW });
    await expect(applyPlayRevocations(["inst-synthetic-70", "inst-synthetic-71"], { db: failing }))
      .rejects.toMatchObject({ code: "revocation_hold_incomplete", matched: 2, held: 1 });
  });
});

// The iMac's review of 65d3093d: sequences, not single signals. Each case
// below is one of the reviewer's reproductions (reviewerAgePersistence) with
// the protective outcome now required. Synthetic ids; mock signals only.
describe("031 review A: protection is retained across repeated reports", () => {
  const T = (h) => `2026-10-29T${String(h).padStart(2, "0")}:00:00Z`;
  for (const status of ["declined", "unavailable", "error"]) {
    test(`a known minor stays a minor after a later ${status}`, async () => {
      const db = fakeDb();
      expect((await recordAgeSignal({ userId: 930001, signal: sig() }, { db, now: NOW })).ageStatus.minorMode).toBe(true);
      const after = await recordAgeSignal({ userId: 930001, signal: noEvidence(status, { observedAt: T(12) }) }, { db, now: NOW });
      expect(after.ageStatus).toMatchObject({ band: "16_17", minorMode: true, restricted: false });
      expect(await readEffectiveAgeStatus(930001, { db, now: NOW })).toMatchObject({ band: "16_17", minorMode: true });
    });
  }
  test("verification_required stays on the record after a later no-evidence report (2.2.17a: the adult birthday decides minor mode)", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930002, signal: storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: T(10), accessStatus: "VERIFICATION_REQUIRED" })) }, { db, now: NOW });
    const after = await recordAgeSignal({ userId: 930002, signal: storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: T(11), error: new Error("x") })) }, { db, now: NOW });
    expect(after.ageStatus).toMatchObject({ band: "adult", minorMode: false, verificationRequired: true });
  });
  test("a revoked consent stays revoked (and held) through a later routine minor report", async () => {
    const db = fakeDb();
    expect((await recordAgeSignal({ userId: 930003, signal: sig({ consentStatus: "revoked" }) }, { db, now: NOW })).ageStatus).toMatchObject({ restricted: true, consentRevoked: true });
    const after = await recordAgeSignal({ userId: 930003, signal: sig({ observedAt: T(12) }) }, { db, now: NOW });
    expect(after.ageStatus).toMatchObject({ restricted: true, consentRevoked: true });
    expect(record(db, 930003)[0].consent_status).toBe("revoked");
    for (const consent of ["granted", "not_required"]) {
      expect((await recordAgeSignal({ userId: 930003, signal: sig({ consentStatus: consent, observedAt: T(12) }) }, { db, now: NOW })).ageStatus.consentRevoked).toBe(true);
    }
  });
  test("an older adult report never replaces a newer minor one; an equally old one neither", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930004, signal: sig({ observedAt: T(11) }) }, { db, now: NOW });
    for (const observedAt of [T(9), T(11)]) {
      expect((await recordAgeSignal({ userId: 930004, signal: sig({ lowerBound: 18, upperBound: null, observedAt }) }, { db, now: NOW })).ageStatus.minorMode).toBe(true);
    }
  });
  test("the permitted transition to adulthood: strictly newer store evidence of 18+ replaces a 16-17 record", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930005, signal: sig({ observedAt: T(9) }) }, { db, now: NOW });
    const adult = await recordAgeSignal({ userId: 930005, signal: sig({ lowerBound: 18, upperBound: null, observedAt: T(11) }) }, { db, now: NOW });
    expect(adult.ageStatus).toMatchObject({ band: "adult", minorMode: false });
    // ...and a stale minor report afterwards still restricts again (restrict-only direction).
    expect((await recordAgeSignal({ userId: 930005, signal: sig({ observedAt: T(8) }) }, { db, now: NOW })).ageStatus.minorMode).toBe(true);
    // A 16-17 BIRTHDAY keeps minor mode whatever the store says (lowest-age rule).
    const minorBirthday = fakeDb({ account: { birth_date: "2009-06-01" } });
    await recordAgeSignal({ userId: 930006, signal: sig({ observedAt: T(9) }) }, { db: minorBirthday, now: NOW });
    expect((await recordAgeSignal({ userId: 930006, signal: sig({ lowerBound: 18, upperBound: null, observedAt: T(11) }) }, { db: minorBirthday, now: NOW })).ageStatus.minorMode).toBe(true);
  });
  test("an under-16 record is never lifted by a report, however new", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930007, signal: sig({ lowerBound: 13, upperBound: 15, observedAt: T(9) }) }, { db, now: NOW });
    for (const over of [{ lowerBound: 16, upperBound: 17 }, { lowerBound: 18, upperBound: null }]) {
      expect((await recordAgeSignal({ userId: 930007, signal: sig({ ...over, observedAt: T(11) }) }, { db, now: NOW })).ageStatus).toMatchObject({ band: "under_16", refused: true, restricted: true });
    }
  });
  test("a future-dated report is ordered at its receipt: it cannot block later refinements or the transition", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930008, signal: sig({ observedAt: "2027-01-01T00:00:00Z" }) }, { db, now: NOW });
    expect(record(db, 930008)[0].observed_at).toBe(NOW.toISOString());
    const later = new Date("2026-10-29T13:00:00Z");
    expect((await recordAgeSignal({ userId: 930008, signal: sig({ lowerBound: 18, upperBound: null, observedAt: "2026-10-29T12:30:00Z" }) }, { db, now: later })).ageStatus.minorMode).toBe(false);
  });
  test("mergeAgeSignal: received_at, last_report_status and app_version describe the latest report; evidence the retained one", () => {
    const first = mergeAgeSignal(null, sig({ appVersion: "1.0" }), NOW.toISOString());
    const next = mergeAgeSignal({ ...first, revision: 1 }, noEvidence("error", { observedAt: T(12), appVersion: "1.1" }), "2026-10-29T12:05:00Z");
    expect(next).toMatchObject({ status: "shared", lower_bound: 16, upper_bound: 17, observed_at: "2026-10-29T11:00:00.000Z", last_report_status: "error", received_at: "2026-10-29T12:05:00.000Z", app_version: "1.1" });
  });
  test("two concurrent reports both apply: the one that loses the revision race re-merges and cannot weaken the winner", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930009, signal: sig({ lowerBound: 18, upperBound: null, observedAt: T(8) }) }, { db, now: NOW });
    // Report X (adult, newer) reads the adult record; before X writes, report Y (minor) lands.
    let interleaved = false;
    const racing = {
      ...db,
      from(table) {
        const builder = db.from(table);
        if (table !== "account_age_signals") return builder;
        const update = builder.update;
        builder.update = (patch) => {
          const q = update(patch);
          const then = q.then;
          q.then = async (resolve, reject) => {
            if (!interleaved) { interleaved = true; await recordAgeSignal({ userId: 930009, signal: sig({ observedAt: T(9) }) }, { db, now: NOW }); }
            return then.call(q, resolve, reject);
          };
          return q;
        };
        return builder;
      },
    };
    const x = await recordAgeSignal({ userId: 930009, signal: sig({ lowerBound: 18, upperBound: null, observedAt: T(10) }) }, { db: racing, now: NOW });
    // X re-merged against Y's minor record (rev 2) and, being strictly newer
    // adult evidence, is the permitted transition; Y was NOT silently lost:
    expect(record(db, 930009)[0].revision).toBe(3);
    expect(x.ageStatus.minorMode).toBe(false);
    // The same race with X OLDER than Y keeps Y's minor record.
    const db2 = fakeDb();
    await recordAgeSignal({ userId: 930010, signal: sig({ lowerBound: 18, upperBound: null, observedAt: T(8) }) }, { db: db2, now: NOW });
    let fired = false;
    const racing2 = { ...db2, from(table) {
      const b = db2.from(table); if (table !== "account_age_signals") return b;
      const update = b.update; b.update = (patch) => { const q = update(patch); const then = q.then; q.then = async (res, rej) => { if (!fired) { fired = true; await recordAgeSignal({ userId: 930010, signal: sig({ observedAt: T(11) }) }, { db: db2, now: NOW }); } return then.call(q, res, rej); }; return q; };
      return b;
    } };
    expect((await recordAgeSignal({ userId: 930010, signal: sig({ lowerBound: 18, upperBound: null, observedAt: T(10) }) }, { db: racing2, now: NOW })).ageStatus.minorMode).toBe(true);
    expect(record(db2, 930010)[0]).toMatchObject({ lower_bound: 16, revision: 3 });
  });
  test("two concurrent FIRST reports: the second insert hits the key and merges into the first", async () => {
    const db = fakeDb();
    let fired = false;
    const racing = { ...db, from(table) {
      const b = db.from(table); if (table !== "account_age_signals") return b;
      const insert = b.insert; b.insert = (rows) => { const q = insert(rows); const then = q.then; q.then = async (res, rej) => { if (!fired) { fired = true; await recordAgeSignal({ userId: 930011, signal: sig() }, { db, now: NOW }); } return then.call(q, res, rej); }; return q; };
      return b;
    } };
    const result = await recordAgeSignal({ userId: 930011, signal: sig({ lowerBound: 18, upperBound: null, observedAt: "2026-10-29T10:00:00Z" }) }, { db: racing, now: NOW });
    expect(record(db, 930011)).toHaveLength(1);
    expect(result.ageStatus.minorMode).toBe(true);
  });
  test("a record that keeps moving answers 503 after the bounded attempts (never a write that skipped the merge)", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930012, signal: sig() }, { db, now: NOW });
    const moving = { ...db, from(table) {
      const b = db.from(table); if (table !== "account_age_signals") return b;
      const update = b.update; b.update = (patch) => { const q = update(patch); const then = q.then; q.then = async (res, rej) => { record(db, 930012)[0].revision += 1; return then.call(q, res, rej); }; return q; };
      return b;
    } };
    await expect(recordAgeSignal({ userId: 930012, signal: noEvidence("error") }, { db: moving, now: NOW })).rejects.toMatchObject({ status: 503, code: "age_signal_unavailable" });
  });
});

describe("031 review B: every active installation stays correlated for revocation", () => {
  const play = (installId, over = {}) => storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: "2026-10-29T11:00:00Z", accessStatus: "SHARED", result: { ageLower: 16, ageUpper: 17, ageRangeSource: "TIER_B", installId }, ...over }));
  test("a transient Play error without an installId keeps the known installation's correlation", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930101, signal: play("synthetic-install-A") }, { db, now: NOW });
    await recordAgeSignal({ userId: 930101, signal: storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: "2026-10-29T11:30:00Z", error: new Error("x") })) }, { db, now: NOW });
    expect(await installAccountsForRevocation(["synthetic-install-A"], { db })).toEqual([930101]);
  });
  test("device B reporting keeps device A correlated; a revocation for A holds the account", async () => {
    const db = fakeDb();
    for (const id of ["synthetic-install-A", "synthetic-install-B"]) await recordAgeSignal({ userId: 930102, signal: play(id) }, { db, now: NOW });
    expect(await installAccountsForRevocation(["synthetic-install-A"], { db })).toEqual([930102]);
    expect(await installAccountsForRevocation(["synthetic-install-B"], { db })).toEqual([930102]);
    expect(await applyPlayRevocations(["synthetic-install-A"], { db })).toEqual({ submitted: 1, matched: 1, held: 1 });
    // A later ordinary report from device B cannot clear it.
    expect((await recordAgeSignal({ userId: 930102, signal: play("synthetic-install-B", { observedAt: "2026-10-29T11:45:00Z" }) }, { db, now: NOW })).ageStatus).toMatchObject({ consentRevoked: true, restricted: true });
  });
  test("one installation used by two accounts correlates to both", async () => {
    const db = fakeDb();
    for (const userId of [930103, 930104]) await recordAgeSignal({ userId, signal: play("synthetic-install-shared") }, { db, now: NOW });
    expect((await installAccountsForRevocation(["synthetic-install-shared"], { db })).sort()).toEqual([930103, 930104]);
  });
  test(`retirement: beyond the ${MAX_INSTALLS_PER_ACCOUNT} most recently seen installations, the oldest is retired; a repeat report refreshes`, async () => {
    const db = fakeDb();
    for (let i = 0; i <= MAX_INSTALLS_PER_ACCOUNT; i += 1) {
      await recordAgeSignal({ userId: 930105, signal: play(`synthetic-install-${i}`) }, { db, now: new Date(Date.parse("2026-10-29T12:00:00Z") + i * 1000) });
    }
    expect(db.tables.account_age_install_ids.filter((r) => r.user_id === 930105)).toHaveLength(MAX_INSTALLS_PER_ACCOUNT);
    expect(await installAccountsForRevocation(["synthetic-install-0"], { db })).toEqual([]);
    expect(await installAccountsForRevocation([`synthetic-install-${MAX_INSTALLS_PER_ACCOUNT}`, "synthetic-install-1"], { db })).toEqual([930105]);
  });
  test("a failed association write is 503 (the app re-sends; the merge is idempotent)", async () => {
    const db = fakeDb({ failures: { "account_age_install_ids:upsert": { message: "down" } } });
    await expect(recordAgeSignal({ userId: 930106, signal: play("synthetic-install-A") }, { db, now: NOW })).rejects.toMatchObject({ status: 503, code: "age_signal_unavailable" });
  });
});

describe("031 review C: a sign-up created held for its protective signal", () => {
  const adultBirthday = { known: true, valid: true, isMinor: false };
  // Release 2.2.17a: verification-required gives no age, so over an adult birthday it no longer adds protection.
  test("signalAddsProtection: minor and revoked signals add protection over an adult birthday; adult, verification-required and no-evidence ones do not", () => {
    for (const s of [sig(), sig({ consentStatus: "revoked", lowerBound: 18, upperBound: null })]) {
      expect(signalAddsProtection({ birthdayStatus: adultBirthday, signal: s }), JSON.stringify(s)).toBe(true);
    }
    for (const s of [sig({ lowerBound: 18, upperBound: null }), noEvidence("declined"), noEvidence("error"),
      storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: "2026-10-29T11:00:00Z", accessStatus: "VERIFICATION_REQUIRED" }))]) {
      expect(signalAddsProtection({ birthdayStatus: adultBirthday, signal: s }), JSON.stringify(s)).toBe(false);
    }
    expect(signalAddsProtection({ birthdayStatus: { known: true, valid: true, isMinor: true }, signal: sig() })).toBe(false);
  });
  test("the creation hold: no-evidence reports keep it; a stored protective store answer releases it into minor mode", async () => {
    const db = fakeDb();
    await createdHeld(db, 930201);
    const unanswered = await recordAgeSignal({ userId: 930201, signal: noEvidence("unavailable") }, { db, now: NOW });
    expect(unanswered.ageStatus.restricted).toBe(true);
    expect(db.state.releases).toEqual([]);
    const answered = await recordAgeSignal({ userId: 930201, signal: sig({ observedAt: "2026-10-29T11:30:00Z" }) }, { db, now: NOW });
    expect(answered.ageStatus).toMatchObject({ band: "16_17", minorMode: true, restricted: false });
    expect(db.state.releases).toEqual([930201]);
    expect((await readEffectiveAgeStatus(930201, { db, now: NOW })).held).toBe(false);
  });
  test("an ADULT store answer does not release the creation hold (the operator's review does)", async () => {
    const db = fakeDb();
    await createdHeld(db, 930205);
    const adult = await recordAgeSignal({ userId: 930205, signal: sig({ lowerBound: 18, upperBound: null }) }, { db, now: NOW });
    expect(adult.ageStatus).toMatchObject({ band: "adult", minorMode: false, restricted: true });
    expect(db.state.releases).toEqual([]);
  });
  test("an account created held for a REVOKED consent stays held: no later report releases store_consent_revoked", async () => {
    const db = fakeDb();
    await createdHeld(db, 930202, "store_consent_revoked");
    expect((await recordAgeSignal({ userId: 930202, signal: sig() }, { db, now: NOW })).ageStatus.restricted).toBe(true);
    expect(db.state.releases).toEqual([]);
  });
  test("a later restriction replaces the unrecorded reason instead of releasing it", async () => {
    const db = fakeDb();
    await createdHeld(db, 930203);
    expect((await recordAgeSignal({ userId: 930203, signal: sig({ lowerBound: 13, upperBound: 15 }) }, { db, now: NOW })).ageStatus.restricted).toBe(true);
    expect(db.state.holds.at(-1)).toEqual([930203, "store_signal_under_16"]);
    expect(db.state.releases).toEqual([]);
  });
  test("a failed release keeps the hold and answers 503 (the signal is stored; the next report releases it)", async () => {
    const db = fakeDb({ failRelease: true });
    await createdHeld(db, 930204);
    await expect(recordAgeSignal({ userId: 930204, signal: sig() }, { db, now: NOW })).rejects.toMatchObject({ status: 503, code: "age_hold_unavailable" });
    expect(record(db, 930204)).toHaveLength(1);
  });
});

// The iMac's review of 7d5d944b (A), reviewerAgeRaces: the Play importer and a
// routine report that read the record BEFORE the import.
describe("031 review A (2): the revocation importer takes part in the revision check", () => {
  const play = (installId, over = {}) => storeAgeSignalSchema.parse(playAgeSignalsToWire({ observedAt: "2026-10-29T11:00:00Z", accessStatus: "SHARED", result: { ageLower: 16, ageUpper: 17, ageRangeSource: "TIER_B", installId }, ...over }));
  function racingImport(db, ids, { onImport } = {}) {
    let fired = false;
    return { ...db, from(table) {
      const b = db.from(table); if (table !== "account_age_signals") return b;
      const update = b.update; b.update = (patch) => { const q = update(patch); const then = q.then;
        q.then = async (res, rej) => { if (!fired && !("consent_status" in patch && patch.consent_status === "revoked" && Object.keys(patch).length === 2)) { fired = true; await (onImport ? onImport() : applyPlayRevocations(ids, { db })); } return then.call(q, res, rej); }; return q; };
      return b;
    } };
  }
  test("a report that read the record before a successful import re-merges: revocation and hold both stay", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930301, signal: play("synthetic-install-A") }, { db, now: NOW });
    const racing = racingImport(db, ["synthetic-install-A"]);
    const result = await recordAgeSignal({ userId: 930301, signal: play("synthetic-install-A", { observedAt: "2026-10-29T11:30:00Z" }) }, { db: racing, now: NOW });
    expect(result.ageStatus).toMatchObject({ consentRevoked: true, restricted: true });
    expect(record(db, 930301)[0]).toMatchObject({ consent_status: "revoked", revision: 3 });
    // The report's first write (under the revision it read) matched nothing: the interleave really happened.
    expect(db.writes.filter((w) => w.table === "account_age_signals" && w.op === "update" && w.rows.length === 0)).toHaveLength(1);
    expect(db.state.holds).toContainEqual([930301, "store_consent_revoked"]);
  });
  test("with the import's hold FAILING, the revocation survives the racing report, and that report re-establishes the hold", async () => {
    const db = fakeDb();
    await recordAgeSignal({ userId: 930302, signal: play("synthetic-install-B") }, { db, now: NOW });
    let holdFails = true;
    const failingDb = { ...db, rpc: async (name, args) => (name === "hold_account_eligibility_v1" && holdFails ? { data: null, error: { message: "fixture hold failure" } } : db.rpc(name, args)) };
    const racing = racingImport(db, null, { onImport: async () => {
      await expect(applyPlayRevocations(["synthetic-install-B"], { db: failingDb })).rejects.toMatchObject({ code: "revocation_hold_incomplete", matched: 1, held: 0 });
      holdFails = false;
    } });
    const result = await recordAgeSignal({ userId: 930302, signal: play("synthetic-install-B", { observedAt: "2026-10-29T11:30:00Z" }) }, { db: racing, now: NOW });
    expect(record(db, 930302)[0].consent_status).toBe("revoked");
    expect(db.writes.filter((w) => w.table === "account_age_signals" && w.op === "update" && w.rows.length === 0)).toHaveLength(1);
    expect(result.ageStatus).toMatchObject({ consentRevoked: true, restricted: true });
    expect(db.state.holds.at(-1)).toEqual([930302, "store_consent_revoked"]);
  });
  test("an account with a kept installation but no Android record gets one holding only the revocation", async () => {
    const db = fakeDb();
    db.tables.account_age_install_ids.push({ user_id: 930303, provider_install_id: "synthetic-install-C", last_seen_at: NOW.toISOString() });
    expect(await applyPlayRevocations(["synthetic-install-C"], { db })).toEqual({ submitted: 1, matched: 1, held: 1 });
    expect(record(db, 930303)[0]).toMatchObject({ platform: "android", status: "unavailable", consent_status: "revoked", revision: 1 });
  });
});
