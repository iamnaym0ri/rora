// 2.2.19y: `admittedVerseIdOf(row)` hands the Joined feed the Verse the read rule resolved each admitted post to, so a
// built-in Verse's post (verse_id `aesthetics`, or a legacy alias such as `grunge`) carries the predefined row's id as
// `packet.verse.statsVerseId`. Real: visiblePostReferences and the read rule (versePostReadRule.js). Faked: the
// database rows (by table), the Main audience and the containment gate; moderation passes every row.
import { describe, expect, it, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../roraArch/contracts/mainPostAudience.js", () => ({
  mainPostAudience: async (viewerId) => ({ viewerId: Number(viewerId) || null }),
  canReadMainPost: () => false,
}));
vi.mock("../verseSupportArch/verseContainmentGate.js", () => ({ containedVerseIds: async () => new Set() }));

const { visiblePostReferences, admittedVerseIdOf, versePostParticipation } = await import("../roraArch/services/mainPostAccess.js");

const VIEWER = 28;
const tables = {
  rora_posts: [
    { id: 5440, user_id: 54, verse_id: "aesthetics", verse_type: "aesthetics", verse_subaccount_id: 22, visibility: "public", metadata: {} },
    { id: 5001, user_id: 55, verse_id: "grunge", verse_type: "aesthetics", verse_subaccount_id: 23, visibility: "public", metadata: {} },
    { id: 5264, user_id: 28, verse_id: "340", verse_type: "self_verse", verse_subaccount_id: 459, visibility: "public", metadata: {} },
    { id: 4000, user_id: 56, verse_id: "1", verse_type: "aesthetics", verse_subaccount_id: 24, visibility: "public", metadata: {} },
    { id: 6000, user_id: 57, verse_id: "aesthetics", verse_type: "aesthetics", verse_subaccount_id: 25, visibility: "public", metadata: {} },
  ],
  verse_sub_accounts: [
    { id: 22, user_id: 54, verse_id: 1, versetype: "aesthetics", deactivated_at: null, purged_at: null, acc_settings: {} },
    { id: 23, user_id: 55, verse_id: null, versetype: "aesthetics", deactivated_at: null, purged_at: null, acc_settings: {} },
    { id: 24, user_id: 56, verse_id: null, versetype: "aesthetic", deactivated_at: null, purged_at: null, acc_settings: {} },
    // 6000's author persona was deactivated: the post resolves to no Verse and is not admitted.
    { id: 25, user_id: 57, verse_id: null, versetype: "aesthetics", deactivated_at: "2026-11-01", purged_at: null, acc_settings: {} },
    // The viewer's own seats: an unscoped Aesthetic one and their user Verse 340.
    { id: 1, user_id: VIEWER, verse_id: null, versetype: "aesthetics", deactivated_at: null, purged_at: null, acc_settings: {} },
    { id: 459, user_id: VIEWER, verse_id: 340, versetype: "aesthetic_club", deactivated_at: null, purged_at: null, acc_settings: {} },
  ],
  verses: [
    { verse_id: 1, owner_user_id: null, status: "active", visibility: "public", is_predefined: true, template_key: "aesthetics" },
    { verse_id: 2, owner_user_id: null, status: "active", visibility: "public", is_predefined: true, template_key: "tech" },
    { verse_id: 340, owner_user_id: 28, status: "active", visibility: "public", is_predefined: false, template_key: "aesthetic_club" },
  ],
  media_legacy_context_aliases: [{ context_label: "grunge", verse_type: "aesthetics" }],
  verse_memberships: [{ verse_id: 340, subaccount_id: 459, role: "owner", status: "active" }],
  moderation_subject_state: [],
  verse_user_settings: [],
};
const database = {
  from(table) {
    const q = {};
    for (const op of ["select", "in", "eq", "or", "is", "not", "neq", "limit", "order"]) q[op] = () => q;
    q.maybeSingle = async () => ({ data: (tables[table] || [])[0] || null, error: null });
    q.then = (resolve, reject) => Promise.resolve({ data: tables[table] || [], error: null }).then(resolve, reject);
    return q;
  },
  rpc: async () => ({ data: false, error: null }),
};
const adult = { anonymous: false, ageKnown: true, isAdult: true, mayViewMature: true, reason: null };

describe("admittedVerseIdOf", () => {
  it("a built-in Verse's post (key or legacy alias) carries the predefined row's id; a user Verse's its own", async () => {
    const rows = await visiblePostReferences([5440, 5001, 5264, 4000, 6000], VIEWER, { database, moderate: async (r) => r, eligibility: adult });
    expect([...rows.keys()].sort()).toEqual(["4000", "5001", "5264", "5440"]);
    expect(admittedVerseIdOf(rows.get("5440"))).toBe("1");
    expect(admittedVerseIdOf(rows.get("5001"))).toBe("1");
    expect(admittedVerseIdOf(rows.get("4000"))).toBe("1");
    expect(admittedVerseIdOf(rows.get("5264"))).toBe("340");
    // The seat the feed needs is unchanged by the extra field.
    expect(await versePostParticipation(rows.get("5440"), VIEWER)).toEqual({ participant: true, subaccountId: 1 });
  });

  it("null for anything the access rule did not admit (a copy, a plain object, nothing)", async () => {
    const rows = await visiblePostReferences([5440], VIEWER, { database, moderate: async (r) => r, eligibility: adult });
    expect(admittedVerseIdOf({ ...rows.get("5440") })).toBe(null);
    expect(admittedVerseIdOf(structuredClone(tables.rora_posts[0]))).toBe(null);
    expect(admittedVerseIdOf(null)).toBe(null);
  });
});
