/**
 * Release 2.2.19 (owner, 14 Nov 2026): "data is collected and used by default to improve the users experience and if
 * they switch off it simply stays there, no new data collected or used ... if its on it simply does what it does, both
 * taste and co occurence for everyone".
 *   - ordering: an account's own Personalization or Taste Learning switch, not only the minor-mode rule, decides
 *     whether its learned taste orders what it sees (the data stays either way);
 *   - co-occurrence: served from the database's window function (migration 56), cached, nothing before it exists;
 *   - the app's Data & Learning text says what happens, that nothing is deleted, and encourages keeping it on.
 * (The tracker's locked suggestions while learning is off: release2219TrackerLearningLately.test.mjs.)
 * Run: npx vitest run tests/release2219LearningOffKeeps.test.mjs
 */
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { personalOrderingFor, settingsAllowOrdering, ORDERING_OFF } = await import("../roraArch/services/personalOrdering.js");
const { ADULT_RULES, MINOR_DEFAULT_RULES } = await import("../roraArch/services/minorModeRules.js");
const { getPairStatsByWindow, resetPairStatsCache } = await import("../roraArch/models/verseEventModel.js");
const { VERSE_SYSTEM_GROUPS } = await import("../../rora-frontend/src/main/verseSettings/verseSettingsRegistry.js");

const doc = (data) => ({ settings: { verseSystem: { data } } });

describe("ordering by learned taste follows the account's own switches too", () => {
  test("an adult: on by default; off when Personalization or Taste Learning is off; unreadable is off", async () => {
    expect(await personalOrderingFor(1, { rules: ADULT_RULES, readSettings: async () => null })).toEqual({ personalization: true, reason: null });
    expect(await personalOrderingFor(1, { rules: ADULT_RULES, readSettings: async () => doc({ allowPersonalization: false }) })).toEqual({ personalization: false, reason: ORDERING_OFF.SETTINGS });
    expect(await personalOrderingFor(1, { rules: ADULT_RULES, readSettings: async () => doc({ allowTasteLearning: false }) })).toEqual({ personalization: false, reason: ORDERING_OFF.SETTINGS });
    expect(await personalOrderingFor(1, { rules: ADULT_RULES, readSettings: async () => { throw new Error("down"); } })).toEqual({ personalization: false, reason: ORDERING_OFF.UNREADABLE });
    // Co-occurrence off leaves taste ordering alone (it only leaves the person out of the shared counts).
    expect(settingsAllowOrdering(doc({ allowCooccurrenceLearning: false }).settings)).toBe(true);
  });
  test("minor mode: still not personalised, whatever the switches say", async () => {
    expect(await personalOrderingFor(1, { rules: MINOR_DEFAULT_RULES, readSettings: async () => doc({ allowPersonalization: true }) })).toEqual({ personalization: false, reason: ORDERING_OFF.MINOR_MODE });
  });
});

describe("co-occurrence for everyone (migration 56)", () => {
  test("served from the window function, the days clamped, cached for minutes", async () => {
    resetPairStatsCache();
    const calls = [];
    const db = { rpc: async (name, args) => { calls.push([name, args]); return { data: [{ verse_key_a: "aesthetics", verse_key_b: "tech", co_enter: 2, co_join: 0, co_like: 1 }, { verse_key_a: null }], error: null }; } };
    const rows = await getPairStatsByWindow(30, { db, now: 1_000 });
    expect(calls).toEqual([["verse_pair_stats_window_v1", { p_days: 30 }]]);
    expect(rows).toEqual([{ verse_key_a: "aesthetics", verse_key_b: "tech", co_enter: 2, co_join: 0, co_like: 1 }]);
    expect(await getPairStatsByWindow(30, { db, now: 1_000 + 60_000 })).toBe(rows);
    expect(calls).toHaveLength(1);
    await getPairStatsByWindow(500, { db, now: 1_000 });
    expect(calls.at(-1)).toEqual(["verse_pair_stats_window_v1", { p_days: 90 }]);
  });
  test("before migration 56 (no function) it answers nothing, as before", async () => {
    resetPairStatsCache();
    const db = { rpc: async () => ({ data: null, error: { code: "PGRST202", message: "function not found" } }) };
    expect(await getPairStatsByWindow(30, { db })).toEqual([]);
  });
});

describe("the app's Data & Learning text", () => {
  const group = VERSE_SYSTEM_GROUPS.find((g) => g.key === "data");
  const field = (key) => group.fields.find((f) => f.key === key).description;
  test("says what happens, that nothing is deleted, and encourages keeping it on", () => {
    expect(group.description).toMatch(/keeping it on gives you the best experience/);
    expect(group.description).toMatch(/stops collecting new activity and stops using what it learned/);
    expect(group.description).toMatch(/Nothing is deleted/);
    expect(group.description).toMatch(/picks up where it left off/);
    expect(group.description).not.toMatch(/Re-enabling starts fresh|queues removal/);
    expect(field("allowTasteLearning")).toMatch(/pauses learning from your activity/);
    expect(field("allowCooccurrenceLearning")).toMatch(/never shown as yours/);
  });
});
