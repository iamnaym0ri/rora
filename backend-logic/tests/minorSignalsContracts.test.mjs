// PS-AGE-API-031 and 903 (owner §4, 29 Oct): the published contracts' fixtures
// are exactly what the server rules decide. Mock signals only; no real minor.
//
//   npx vitest run tests/minorSignalsContracts.test.mjs

import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { effectiveAgeStatus, storeAgeSignalSchema, bandFromSignal } from "../roraArch/contracts/storeAgeSignal.js";
import { quietHoursActive, isValidTimeZone, MINOR_QUIET_HOURS_POLICY } from "../roraArch/contracts/minorQuietHours.js";

const contract = (name) => JSON.parse(readFileSync(new URL(`../../docs/reports/platform-sweep-2026-10/server/contracts/${name}`, import.meta.url), "utf8"));
const BIRTHDAY = { adult: { known: true, valid: true, isMinor: false }, minor: { known: true, valid: true, isMinor: true }, null: null };

describe("031: store age signal", () => {
  const age = contract("age-signal-contract.json");
  test.each(age.cases)("$name", (c) => {
    for (const s of c.signals) expect(storeAgeSignalSchema.safeParse(s).success, JSON.stringify(s)).toBe(true);
    expect(effectiveAgeStatus({ birthdayStatus: BIRTHDAY[String(c.birthday)], signals: c.signals })).toMatchObject(c.expect);
  });
  test("the schema refuses mismatched platforms, bounds on a non-shared signal, inverted bounds and extra fields", () => {
    const base = { platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17, observedAt: "2026-10-29T12:00:00Z" };
    expect(storeAgeSignalSchema.safeParse({ ...base, source: "google_play_age_signals" }).success).toBe(false);
    expect(storeAgeSignalSchema.safeParse({ ...base, status: "declined" }).success).toBe(false);
    expect(storeAgeSignalSchema.safeParse({ ...base, lowerBound: 18, upperBound: 16 }).success).toBe(false);
    expect(storeAgeSignalSchema.safeParse({ ...base, isAdult: true }).success).toBe(false);
  });
  test("no non-shared status can ever produce a band, so none can make an account adult", () => {
    for (const status of ["declined", "unavailable", "error"]) expect(bandFromSignal({ status, lowerBound: 30 })).toBeNull();
    expect(effectiveAgeStatus({ birthdayStatus: null, signals: [{ status: "error" }] }).band).toBe("unknown");
  });
  test("a birthday under the minimum is under_16 whatever the store says", () => {
    const status = effectiveAgeStatus({ birthdayStatus: { known: true, valid: false, code: "age_requirement_not_met" },
      signals: [{ platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: 18, observedAt: "2026-10-29T12:00:00Z" }] });
    expect(status).toMatchObject({ band: "under_16", refused: true, restricted: true });
  });
});

describe("903: minor push quiet hours", () => {
  const quiet = contract("quiet-hours-contract.json");
  test.each(quiet.cases)("$name", (c) => {
    expect(quietHoursActive({ now: new Date(c.now), timeZone: c.timeZone })).toMatchObject(c.expect);
  });
  test("the windows' boundaries: 05:59 quiet, 06:00 allowed, 14:59 quiet, 15:00 allowed (Los Angeles, a Tuesday in October)", () => {
    const at = (iso) => quietHoursActive({ now: new Date(iso), timeZone: "America/Los_Angeles" }).quiet;
    expect(at("2026-10-27T12:59:00Z")).toBe(true);   // 05:59 PDT
    expect(at("2026-10-27T13:00:00Z")).toBe(false);  // 06:00 PDT
    expect(at("2026-10-27T21:59:00Z")).toBe(true);   // 14:59 PDT
    expect(at("2026-10-27T22:00:00Z")).toBe(false);  // 15:00 PDT
  });
  test("the published windows are the policy object's", () => {
    expect(quiet.version).toBe(MINOR_QUIET_HOURS_POLICY.version);
    expect(isValidTimeZone("Europe/Berlin")).toBe(true);
    expect(isValidTimeZone("")).toBe(false);
  });
});
