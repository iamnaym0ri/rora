/**
 * A reliable (Idempotency-Key) comment on a name-keyed predefined Verse post no
 * longer fails with a 500: the authority does not ask the int `verses.verse_id`
 * for a label. Numeric Verse posts are still re-resolved.
 *
 * Run: npx vitest run tests/reliableCommentNameKeyed.test.mjs
 */
import { expect, test, vi } from "vitest";
vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
const { reliableCommentAccess } = await import("../roraArch/reliability/reliableCommentAccess.js");

test("a name-keyed predefined post needs nothing from this authority", async () => {
  const db = { from: () => { throw new Error("no query expected for a name label"); } };
  for (const label of ["aesthetics", "grunge"]) {
    expect(await reliableCommentAccess({}, { id: 5, verse_type: "aesthetics", verse_id: label, user_id: 2 }, 3, { db })).toBe(null);
  }
});

test("a numeric Verse post is still re-resolved, and a missing Verse is refused", async () => {
  const asked = [];
  const db = { from: (table) => ({ select() { return this; }, eq(column, value) { asked.push([table, column, value]); return this; }, maybeSingle: async () => ({ data: null, error: null }) }) };
  await expect(reliableCommentAccess({}, { id: 5, verse_type: "self_verse", verse_id: "42", user_id: 2 }, 3, { db })).rejects.toMatchObject({ status: 403, code: "operation_target_unavailable" });
  expect(asked[0]).toEqual(["verses", "verse_id", "42"]);
});

test("a Main post is not this authority's business", async () => {
  expect(await reliableCommentAccess({}, { id: 5, verse_type: null }, 3, { db: {} })).toBe(null);
});

// Release 2.2.17 (owner item 20): "You can no longer send to this discussion" when a new account commented from the
// joined Verse feed on an Aesthetic post keyed "1". The post had been made by another new account (the composer
// sends verseId=1); every Aesthetic persona created since 26 May keeps verse_id NULL, and this authority asked for a
// persona with verse_id = 1, so the keyed write was refused with 403 operation_target_unavailable.
function tables(data) {
  const query = (rows) => {
    let out = [...rows];
    const q = {
      select() { return q; },
      eq(column, value) { out = out.filter((row) => String(row[column]) === String(value)); return q; },
      is(column, value) { out = out.filter((row) => (row[column] ?? null) === value); return q; },
      in(column, values) { out = out.filter((row) => values.map(String).includes(String(row[column]))); return q; },
      or() { out = []; return q; }, // user_blocks: no block rows in these fixtures
      order() { return q; }, limit() { return q; },
      maybeSingle: async () => ({ data: out[0] ?? null, error: null }),
      then(resolve, reject) { return Promise.resolve({ data: out, error: null }).then(resolve, reject); },
    };
    return q;
  };
  return { from: (table) => query(data[table] || []) };
}
const AESTHETIC = { verse_id: 1, owner_user_id: null, status: "active", is_predefined: true, template_key: "aesthetics", compiled_payload: null };
const adult = (id) => ({ id, birth_date: "1990-01-01", birth_date_enc: null, age_band: null, is_minor: null, eligibility_review_required: false });
const fixture = (viewerPersonas, memberships = []) => tables({
  verses: [AESTHETIC], rora: [adult(2), adult(3)], account_deletion_requests: [], moderation_subject_state: [], user_blocks: [],
  verse_memberships: memberships, verse_user_settings: [],
  verse_sub_accounts: [{ id: 20, user_id: 2, verse_id: null, versetype: "aesthetics", deactivated_at: null, purged_at: null, acc_settings: {} }, ...viewerPersonas],
});
const POST = { id: 5, verse_type: "aesthetics", verse_id: "1", user_id: 2, verse_subaccount_id: 20, visibility: "public" };
const persona = (extra) => ({ id: 30, user_id: 3, versetype: "aesthetics", deactivated_at: null, purged_at: null, acc_settings: {}, ...extra });

test("2.2.17 item 20: a numeric Aesthetic post accepts the viewer's unscoped (new account) or scoped persona, membership or not", async () => {
  for (const [label, db] of [
    ["unscoped persona, linked membership (account made after 12 Nov)", fixture([persona({ verse_id: null })], [{ id: 1, verse_id: 1, user_id: 3, status: "active", subaccount_id: 30 }])],
    ["unscoped persona, no membership (made 26 May - 12 Nov)", fixture([persona({ verse_id: null })])],
    ["scoped persona (older account)", fixture([persona({ verse_id: 1 })], [{ id: 1, verse_id: 1, user_id: 3, status: "active", subaccount_id: 30 }])],
  ]) expect(await reliableCommentAccess({}, POST, 3, { db }), label).toEqual({ subaccountId: 30 });
});

test("2.2.17 item 20: still refused without an active persona of the template, or one scoped to another Verse", async () => {
  for (const [label, personas] of [
    ["no persona", []],
    ["deactivated", [persona({ verse_id: null, deactivated_at: "2026-11-01T00:00:00Z" })]],
    ["purged", [persona({ verse_id: null, purged_at: "2026-11-01T00:00:00Z" })]],
    ["another template", [persona({ verse_id: null, versetype: "anime" })]],
    ["scoped to another Verse", [persona({ verse_id: 7 })]],
  ]) await expect(reliableCommentAccess({}, POST, 3, { db: fixture(personas) }), label).rejects.toMatchObject({ status: 403, code: "operation_target_unavailable" });
  // A self-Verse keeps its membership rule.
  const selfVerse = tables({ verses: [{ ...AESTHETIC, verse_id: 42, is_predefined: false, owner_user_id: 9, template_key: null }], rora: [adult(2), adult(3)],
    account_deletion_requests: [], moderation_subject_state: [], user_blocks: [], verse_memberships: [], verse_user_settings: [],
    verse_sub_accounts: [persona({ verse_id: 42 })] });
  await expect(reliableCommentAccess({}, { ...POST, verse_type: "self_verse", verse_id: "42" }, 3, { db: selfVerse, compatibility: false })).rejects.toMatchObject({ code: "operation_target_unavailable" });
});
