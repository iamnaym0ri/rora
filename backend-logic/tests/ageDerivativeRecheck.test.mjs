// AGE DERIVATIVE RECHECK — the planner and the run, with synthetic keys and a
// stub client. A sealed seventeen-year-old who has turned eighteen is moved to
// adult with a freshly sealed copy of the SAME date; nothing is written for a
// row that is still right; readable dates are refreshed without opening
// anything; adults are visited one partition a day; a race is not overwritten.

import { beforeAll, describe, expect, test, vi } from "vitest";

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";

const env = { RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(), RORA_PROTECTED_FIELDS: "sealed" };
let recheck; let fields;
beforeAll(async () => {
  resetKeyringCache();
  fields = await import("../roraArch/contracts/protectedFields.js");
  recheck = await import("../roraArch/services/ageDerivativeRecheck.js");
});

const day = (iso) => new Date(`${iso}T12:00:00Z`);

describe("planRecheck", () => {
  test("a sealed minor who has turned eighteen becomes an adult with a fresh envelope of the same date", () => {
    const birth = "2008-09-01";
    const sealed = fields.sealBirthday({ id: 7, birthDate: birth, env });
    const plan = recheck.planRecheck({ id: 7, birth_date: null, birth_date_enc: sealed, age_band: "16_17", is_minor: true }, { now: day("2026-09-13"), env });
    expect(plan.kind).toBe("minor_to_adult");
    expect(plan.patch.age_band).toBe("18_24"); expect(plan.patch.is_minor).toBe(false);
    expect(plan.patch.birth_date_enc).not.toBe(sealed);
    expect(fields.openBirthday({ id: 7, sealed: plan.patch.birth_date_enc, env })).toBe(birth);
  });

  test("nothing is written for a row that is still right, or one with no birthday", () => {
    const sealed = fields.sealBirthday({ id: 8, birthDate: "2009-12-31", env });
    expect(recheck.planRecheck({ id: 8, birth_date: null, birth_date_enc: sealed, age_band: "16_17", is_minor: true }, { now: day("2026-09-13"), env })).toBeNull();
    expect(recheck.planRecheck({ id: 9, birth_date: null, birth_date_enc: null, age_band: null, is_minor: null }, { now: day("2026-09-13"), env })).toBeNull();
  });

  test("a readable date is refreshed without opening anything", () => {
    const plan = recheck.planRecheck({ id: 10, birth_date: "2008-09-01", birth_date_enc: "v1.birthday.k1.not-opened", age_band: "16_17", is_minor: true }, { now: day("2026-09-13"), env });
    expect(plan).toEqual({ kind: "refresh_readable", patch: { age_band: "18_24", is_minor: false } });
  });

  test("the day before the birthday it stays a minor", () => {
    const sealed = fields.sealBirthday({ id: 11, birthDate: "2008-09-14", env });
    expect(recheck.planRecheck({ id: 11, birth_date: null, birth_date_enc: sealed, age_band: "16_17", is_minor: true }, { now: day("2026-09-13"), env })).toBeNull();
  });
});

describe("runAgeDerivativeRecheck", () => {
  function stubClient(rows, { raceIds = [] } = {}) {
    const writes = [];
    const client = {
      from() {
        const state = { filters: [], patch: null };
        const builder = {
          select() { return builder; },
          update(patch) { state.patch = patch; return builder; },
          eq(column, value) { state.filters.push(["eq", column, value]); return builder; },
          is(column, value) { state.filters.push(["is", column, value]); return builder; },
          order() { return builder; },
          range(from, to) {
            const flag = state.filters.find((f) => f[1] === "is_minor");
            const data = rows.filter((r) => r.is_minor === flag[2]).slice(from, to + 1);
            return Promise.resolve({ data, error: null });
          },
          then(resolve) {
            const id = state.filters.find((f) => f[1] === "id")[2];
            writes.push({ id, patch: state.patch, filters: state.filters });
            resolve({ data: raceIds.includes(id) ? [] : [{ id }], error: null });
          },
        };
        return builder;
      },
    };
    return { client, writes };
  }

  test("minors are checked every run, adults one partition a day, and a race is counted, not overwritten", async () => {
    const now = day("2026-09-13");
    const partition = recheck.adultPartition(now);
    const adultInPartition = 7 * 10 + partition; const adultOutside = 7 * 10 + ((partition + 1) % 7);
    const rows = [
      { id: 1, birth_date: null, birth_date_enc: fields.sealBirthday({ id: 1, birthDate: "2008-09-01", env }), age_band: "16_17", is_minor: true },
      { id: 2, birth_date: null, birth_date_enc: fields.sealBirthday({ id: 2, birthDate: "2008-09-02", env }), age_band: "16_17", is_minor: true },
      { id: adultInPartition, birth_date: null, birth_date_enc: fields.sealBirthday({ id: adultInPartition, birthDate: "2001-09-01", env }), age_band: "18_24", is_minor: false },
      { id: adultOutside, birth_date: null, birth_date_enc: fields.sealBirthday({ id: adultOutside, birthDate: "2001-09-01", env }), age_band: "18_24", is_minor: false },
    ];
    const { client, writes } = stubClient(rows, { raceIds: [2] });
    const stats = await recheck.runAgeDerivativeRecheck({ client, now, env });
    expect(stats).toMatchObject({ checked: 3, changed: 2, minorToAdult: 1, raced: 1, failed: 0, partition });
    expect(writes.map((w) => w.id).sort((a, b) => a - b)).toEqual([1, 2, adultInPartition].sort((a, b) => a - b));
    const adultWrite = writes.find((w) => w.id === adultInPartition);
    expect(adultWrite.patch.age_band).toBe("25_34");
    expect(adultWrite.filters).toContainEqual(["eq", "birth_date_enc", rows[2].birth_date_enc]);
  });

  test("does nothing while protected fields are off", async () => {
    const stats = await recheck.runAgeDerivativeRecheck({ client: {}, env: { ...env, RORA_PROTECTED_FIELDS: "off" } });
    expect(stats.skipped).toBe("protected_fields_off");
  });
});
