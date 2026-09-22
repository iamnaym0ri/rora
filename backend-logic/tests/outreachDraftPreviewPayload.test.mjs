// Track A / A2a (R5) — the preview payload carries structure and design only.
//
// No content, no people, no activity: no works/posts/messages, no owner,
// curator, artist or member identity, no counts, presence, unread numbers or
// timestamps, and no internal id. Reader scaffold containers contribute their
// topic LABEL only; Channel Hub rooms and channels are the member-visible
// structure, renumbered, in the wall contract's shape.

import { describe, expect, it, vi } from "vitest";

vi.mock("../shared/db.js", () => ({ supabase: { from: () => { throw new Error("no default db in this test"); } } }));

const {
  PREVIEW_VERSE_ID, buildDraftPreviewPayload, loadChannelHubRooms, loadReaderTopics,
  projectReaderIdentity, projectSurface,
} = await import("../verseArch/outreach/outreachDraftPreviewPayload.js");

function fakeDb(tables) {
  return {
    from(table) {
      const rows = tables[table] || [];
      const filters = [];
      const chain = {
        select() { return chain; },
        eq(column, value) { filters.push((row) => String(row[column]) === String(value)); return chain; },
        order() { return chain; },
        limit() { return chain; },
        then(resolve) { return Promise.resolve({ data: rows.filter((row) => filters.every((f) => f(row))), error: null }).then(resolve); },
      };
      return chain;
    },
  };
}

const VERSE = {
  verse_id: 4242,
  slug: "d-bcdfghjk",
  owner_user_id: 7,
  compiled_payload: {
    name: "Salt Line Writers",
    tagline: "Long-form essays from the coast",
    tone: "quiet",
    manifest: {
      runtime: {
        archetype: "editorial_journal", styleProfile: "ink", defaultSurface: "feed",
        regionPolicy: { shape: "one_region" },
        designTokens: { accent: "#c9a26b", bgBase: "#0a0908", secretToken: "x", fontDisplay: "Fraunces" },
      },
      recipe: { starterStructure: { readerTopics: ["Essays", "Letters"] } },
    },
    features: [
      { type: "verseIdentity", props: { ui: { accentColor: "#c9a26b" } } },
      { type: "readerArchive", props: { ui: { archiveDisplayName: "The Salt Line", subtitle: "Essays about erosion." } } },
    ],
  },
};

describe("Reader structure", () => {
  it("reads topic LABELS from the owner's bodiless private scaffold rows only", async () => {
    const db = fakeDb({
      rora_posts: [
        { id: 1, verse_id: "4242", user_id: 7, visibility: "private", text_content: "", metadata: { reader: { kind: "work", topic: "Field Notes", title: "Field Notes" } } },
        { id: 2, verse_id: "4242", user_id: 7, visibility: "private", text_content: null, metadata: { reader: { kind: "work", topic: "Survey Data" } } },
        { id: 3, verse_id: "4242", user_id: 7, visibility: "private", text_content: "A real essay body.", metadata: { reader: { kind: "work", topic: "Secret Draft Topic" } } },
        { id: 4, verse_id: "4242", user_id: 7, visibility: "private", text_content: "", metadata: { reader: { kind: "reference", topic: "Not A Work" } } },
        { id: 5, verse_id: "4242", user_id: 9, visibility: "private", text_content: "", metadata: { reader: { kind: "work", topic: "Someone Else" } } },
        { id: 6, verse_id: "4242", user_id: 7, visibility: "public", text_content: "", metadata: { reader: { kind: "work", topic: "Public One" } } },
        { id: 7, verse_id: "4242", user_id: 7, visibility: "private", text_content: "", metadata: { reader: { kind: "work", topic: "field notes" } } },
      ],
    });
    expect(await loadReaderTopics(VERSE, { db })).toEqual(["Field Notes", "Survey Data"]);
  });

  it("falls back to the compiled topic presets when the draft has no scaffold", async () => {
    expect(await loadReaderTopics(VERSE, { db: fakeDb({ rora_posts: [] }) })).toEqual(["Essays", "Letters"]);
  });

  it("projects the archive identity from configuration", () => {
    expect(projectReaderIdentity(VERSE)).toEqual({
      verseTitle: "Salt Line Writers", title: "The Salt Line", description: "Essays about erosion.",
      recipeLabel: "Reader", surfaceLabel: "Archive",
    });
  });
});

describe("Channel Hub structure", () => {
  it("is the member-visible structure, renumbered, with no activity fields", async () => {
    const db = fakeDb({
      verse_chat_rooms: [
        { id: 900, verse_id: 4242, name: "Start here", is_private: false, status: "active" },
        { id: 901, verse_id: 4242, name: "Mod room", is_private: true, status: "active" },
        { id: 902, verse_id: 4242, name: "Workshop", is_private: false, status: "active" },
      ],
      verse_chat_channels: [
        { id: 5001, room_id: 900, verse_id: 4242, slug: "announcements", name: "announcements", kind: "text", topic: "News from the editors", write_policy: "owner", read_policy: "members", status: "active" },
        { id: 5002, room_id: 900, verse_id: 4242, slug: "mods", name: "mods", kind: "text", topic: null, write_policy: "mod", read_policy: "mod", status: "active" },
        { id: 5003, room_id: 901, verse_id: 4242, slug: "hidden", name: "hidden", kind: "text", write_policy: "members", read_policy: "members", status: "active" },
        { id: 5004, room_id: 902, verse_id: 4242, slug: "critique", name: "critique", kind: "text", topic: "", write_policy: "members", read_policy: "members", status: "active" },
      ],
    });
    const rooms = await loadChannelHubRooms(VERSE, { db });
    expect(rooms).toEqual([
      {
        id: 1, name: "Start here", channels: [
          { access: "readable", id: 1, roomId: 1, slug: "announcements", name: "announcements", kind: "text",
            readPolicy: "members", postingState: "read_only", postingRestriction: "channel_policy", topic: "News from the editors" },
          { access: "locked", id: 2, roomId: 1 },
        ],
      },
      {
        id: 2, name: "Workshop", channels: [
          { access: "readable", id: 3, roomId: 2, slug: "critique", name: "critique", kind: "text", readPolicy: "members", postingState: "enabled" },
        ],
      },
    ]);
    const serialized = JSON.stringify(rooms);
    for (const field of ["latest", "recent", "unreadCount", "presence", "activityAt", "mediaPreview", "5001", "900"]) {
      expect(serialized).not.toContain(field);
    }
  });
});

describe("the whole payload", () => {
  it("carries design and structure, and nothing about people, activity or internal ids", async () => {
    const draft = {
      community_public_name: "Salt Line Writers", recipe_key: "editorial_journal.reader",
      expires_at: "2026-10-21T12:00:00.000Z",
    };
    const payload = await buildDraftPreviewPayload({ draft, verse: VERSE }, {
      presentation: async () => ({ layoutKey: "reader.layout.reading_room.v1", presentationKey: null, surfaces: { reader: { canvas: "#0a0908" } } }),
      readerTopics: async () => ["Field Notes", "Survey Data"],
    });
    expect(payload).toEqual({
      draft: { communityName: "Salt Line Writers", recipeKey: "editorial_journal.reader", recipeLabel: "Reader", expiresAt: "2026-10-21T12:00:00.000Z" },
      verse: { id: PREVIEW_VERSE_ID, name: "Salt Line Writers", tagline: "Long-form essays from the coast" },
      surface: {
        tone: "quiet", archetype: "editorial_journal", styleProfile: "ink", defaultSurface: "feed",
        regionPolicyShape: "one_region", navigationSkin: null, accentColor: "#c9a26b",
        designTokens: { accent: "#c9a26b", bgBase: "#0a0908", fontDisplay: "Fraunces" },
      },
      presentation: { layoutKey: "reader.layout.reading_room.v1", presentationKey: null, surfaces: { reader: { canvas: "#0a0908" } } },
      structure: {
        verseTitle: "Salt Line Writers", title: "The Salt Line", description: "Essays about erosion.",
        recipeLabel: "Reader", surfaceLabel: "Archive", topics: ["Field Notes", "Survey Data"],
      },
    });
    const serialized = JSON.stringify(payload);
    for (const forbidden of ["4242", "owner", "curator", "member", "count", "d-bcdfghjk", "secretToken"]) {
      expect(serialized.toLowerCase()).not.toContain(forbidden.toLowerCase());
    }
  });

  it("allowlists the surface tokens the shell stamps", () => {
    expect(Object.keys(projectSurface(VERSE).designTokens).sort()).toEqual(["accent", "bgBase", "fontDisplay"]);
  });
});
