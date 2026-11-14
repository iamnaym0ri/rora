/**
 * Release 2.2.18 (owner item 3, optional): a Verse shared in a DM carries the profile post's own audience
 * (`publication`), so the DM card's audience line is the post's. Not for a reader the Verse is anonymous to.
 * REAL: verseShareCard.projectVerseShareCard. Run: npx vitest run tests/release2218VerseShareCard.test.mjs
 */
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { projectVerseShareCard } = await import("../roraArch/services/verseShareCard.js");

const card = (extra = {}) => ({
  verseId: 11, recipeKey: "reader", inviteOnly: false, isRora: false, anonymous: false, author: { id: 7, username: "owner" },
  isOwner: false, activeMember: false, publication: { verse_id: 11, audience: "friends", status: "published", follows_verse_visibility: false },
  verse: { verse_id: 11, slug: "v-11", visibility: "public", template_key: "aesthetic_club", compiled_payload: { name: "V" }, builder_config: {} },
  ...extra,
});

describe("the share card's publication", () => {
  test("the post's own audience, in the profile library's shape", () => {
    expect(projectVerseShareCard(card()).publication).toEqual({ audience: "friends", followsVerseVisibility: false, status: "published" });
    expect(projectVerseShareCard(card({ publication: { audience: "public", status: "published" } })).publication)
      .toEqual({ audience: "public", followsVerseVisibility: true, status: "published" });
  });
  test("left out when the Verse is anonymous to the reader, or the post is not published", () => {
    expect(projectVerseShareCard(card({ anonymous: true, author: null }))).not.toHaveProperty("publication");
    expect(projectVerseShareCard(card({ publication: { audience: "public", status: "withdrawn" } }))).not.toHaveProperty("publication");
    expect(projectVerseShareCard(card({ publication: null }))).not.toHaveProperty("publication");
  });
});
