import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = {
    rows: new Map(),
    upserts: [],
  };

  class Query {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.payload = null;
    }

    select() {
      return this;
    }

    eq(column, value) {
      this.filters.push({ column, value });
      return this;
    }

    upsert(payload) {
      this.payload = payload;
      return this;
    }

    maybeSingle() {
      if (this.payload) {
        state.rows.set(this.payload.key, {
          key: this.payload.key,
          value: this.payload.value,
          updated_by: this.payload.updated_by,
          updated_at: this.payload.updated_at,
        });
        state.upserts.push(this.payload);
        return Promise.resolve({ data: this.payload, error: null });
      }

      const keyFilter = this.filters.find((filter) => filter.column === "key");
      const row = keyFilter ? state.rows.get(keyFilter.value) : null;
      return Promise.resolve({ data: row ? { value: row.value } : null, error: null });
    }
  }

  return {
    state,
    supabase: {
      from(table) {
        expect(table).toBe("system_settings");
        return new Query(table);
      },
    },
  };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../shared/logger.js", () => ({
  logger: {
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

const {
  getSetting,
  resolveSignupMode,
  resolveWaitlistUrl,
  setSignupMode,
} = await import("../roraArch/contracts/systemSettings.js");

describe("system settings realtime DB contract", () => {
  beforeEach(() => {
    mocks.state.rows = new Map();
    mocks.state.upserts = [];
    delete process.env.RORA_SIGNUP_MODE;
    delete process.env.RORA_WAITLIST_URL;
  });

  test("reads the database on every call so admin changes are visible on the next request", async () => {
    mocks.state.rows.set("signup_mode", { key: "signup_mode", value: "waitlist_only" });
    expect(await resolveSignupMode()).toBe("waitlist_only");

    mocks.state.rows.set("signup_mode", { key: "signup_mode", value: "public" });
    expect(await resolveSignupMode()).toBe("public");
  });

  test("database values take precedence over env fallbacks", async () => {
    process.env.RORA_SIGNUP_MODE = "waitlist_only";
    mocks.state.rows.set("signup_mode", { key: "signup_mode", value: "public" });

    expect(await resolveSignupMode()).toBe("public");
  });

  test("falls back to env only when no database override exists", async () => {
    process.env.RORA_WAITLIST_URL = "https://env.example/waitlist";

    expect(await resolveWaitlistUrl()).toBe("https://env.example/waitlist");
  });

  test("writes normalized values into system_settings with the privileged actor id", async () => {
    await setSignupMode("public", { updatedBy: "11111111-1111-4111-8111-111111111111" });

    expect(await getSetting("signup_mode")).toBe("public");
    expect(mocks.state.upserts[0]).toEqual(expect.objectContaining({
      key: "signup_mode",
      value: "public",
      updated_by: "11111111-1111-4111-8111-111111111111",
    }));
  });
});
