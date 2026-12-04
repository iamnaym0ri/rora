// #2962 (owner, 4 Dec 2026): verse_feed_events is in the account-deletion contract as a persona-keyed purge, and never
// as a manifest entry (those run as `<column> = <user id>`). The database behaviour itself is proven on a disposable
// Postgres against the production bodies: tests/verseFeedEventsErasure.pgproof.mjs.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { DISPOSITION, PERSONA_KEYED_PURGE, flattenManifest, getDisposition } from "../roraArch/contracts/accountDeletion.js";

const live = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("verse_feed_events is purged with the account and cleared by the learning reset", () => {
  expect(PERSONA_KEYED_PURGE).toContainEqual({ table: "verse_feed_events", column: "subaccount_id", disposition: DISPOSITION.PURGE, learningReset: true });
  expect(Object.isFrozen(PERSONA_KEYED_PURGE) && PERSONA_KEYED_PURGE.every(Object.isFrozen)).toBe(true);
});

test("a persona-keyed table never enters the user-keyed manifest the purge and the system check execute", () => {
  for (const { table, column } of PERSONA_KEYED_PURGE) {
    expect(getDisposition(table, column)).toBe(null);
    expect(flattenManifest().some((entry) => entry.table === table)).toBe(false);
  }
});

test("the production bodies captured on 4 Dec delete every persona-keyed table in the purge and the resets", () => {
  const purge = live("purgeAccountDatabaseLive-2026-12-04.sql");
  const reset = live("learningResetLive-2026-12-04.sql");
  for (const { table, column, learningReset } of PERSONA_KEYED_PURGE) {
    expect(purge).toContain(`DELETE FROM ${table} WHERE ${column}=ANY(subs);`);
    if (learningReset) {
      expect(reset).toContain(`DELETE FROM ${table} WHERE ${column}=ANY(subs);`);
      expect(reset).toContain(`DELETE FROM ${table} WHERE ${column}=NEW.id;`);
    }
  }
});
