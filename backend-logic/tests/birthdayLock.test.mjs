// PS-AGE-API-902 (owner 16-5): the birthday is locked after sign-up. The real
// model (saveBirthDateIfMissing) over in-memory tables: it writes only when no
// birthday exists and reports "existing" otherwise. Synthetic ids only.
//   npx vitest run tests/birthdayLock.test.mjs
import { beforeEach, describe, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ memory: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { saveBirthDateIfMissing } = await import("../roraArch/models/authOnboardingModel.js");

beforeEach(() => {
  mocks.memory = createMemoryTables({ rora: [
    { id: 1, birth_date: null, birth_date_enc: null, eligibility_review_required: false },
    { id: 2, birth_date: "1990-01-01", birth_date_enc: null, eligibility_review_required: false },
    { id: 3, birth_date: null, birth_date_enc: null, eligibility_review_required: true },
  ] });
});

describe("902: saveBirthDateIfMissing", () => {
  test("a missing birthday is saved once; the second submission (any date) is 'existing' and changes nothing", async () => {
    expect(await saveBirthDateIfMissing(1, "2000-02-29")).toBe("saved");
    expect(await saveBirthDateIfMissing(1, "1980-01-01")).toBe("existing");
    expect(mocks.memory.tables.rora.find((r) => r.id === 1).birth_date).toBe("2000-02-29");
  });
  test("an existing birthday is never overwritten", async () => {
    expect(await saveBirthDateIfMissing(2, "2005-05-05")).toBe("existing");
    expect(mocks.memory.tables.rora.find((r) => r.id === 2).birth_date).toBe("1990-01-01");
  });
  test("an account under eligibility review is neither saved nor 'existing'", async () => {
    expect(await saveBirthDateIfMissing(3, "2000-02-29")).toBeNull();
    expect(mocks.memory.tables.rora.find((r) => r.id === 3).birth_date).toBeNull();
  });
});
