import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  rows: new Map(),
  authorizedWorkIds: new Set(),
  tableReads: [],
  authorizationReads: [],
}));

function queryFor(table) {
  const filters = {};
  const builder = {
    select() { return builder; },
    eq(key, value) { filters[key] = value; return builder; },
    is() { return builder; },
    in() { return builder; },
    order() { return builder; },
    or() { return builder; },
    limit() {
      if (table === "rora_comments") return Promise.resolve({ data: [], error: null });
      return builder;
    },
    maybeSingle() {
      if (table === "verse_sub_accounts") {
        return Promise.resolve({
          data: {
            id: Number(filters.id),
            user_id: Number(filters.user_id),
            verse_id: Number(filters.verse_id),
            profiledata: {},
            deactivated_at: null,
            purged_at: null,
          },
          error: null,
        });
      }
      if (table === "rora_posts") {
        const row = harness.rows.get(Number(filters.id)) || null;
        const data = row && String(row.verse_id) === String(filters.verse_id) ? row : null;
        return Promise.resolve({ data, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
  };
  return builder;
}

vi.mock("../shared/db.js", () => ({
  supabase: {
    from(table) {
      harness.tableReads.push(table);
      return queryFor(table);
    },
    rpc: vi.fn(),
  },
}));

vi.mock("../shared/logger.js", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock("../moderationArch/moderationHooks.js", () => ({
  filterPosts: (rows) => rows,
  filterComments: (rows) => rows,
  moderateSharedContent: vi.fn(),
}));

vi.mock("../roraArch/models/blockModel.js", () => ({
  getBidirectionalBlockedIds: async () => [],
}));

vi.mock("../verseArch/verseModel.js", () => ({
  fetchVerseById: async (verseId) => ({
    id: Number(verseId),
    owner_user_id: 7,
    is_predefined: false,
    compiled_payload: { manifest: { recipe: { key: "reader" } } },
  }),
  fetchActiveMembership: async (verseId, userId) => ({
    id: 1,
    verse_id: Number(verseId),
    user_id: Number(userId),
    subaccount_id: 18,
    status: "active",
    role: "member",
  }),
  fetchSubaccountById: vi.fn(),
  updateProfileDataForSubAccId: vi.fn(),
}));

vi.mock("../verseArch/services/recipeInstanceService.js", () => ({
  getActiveRecipeInstanceForVerse: async () => ({
    id: 1,
    status: "active",
    recipe_key: "reader",
    archetype_key: "editorial_journal",
  }),
}));

vi.mock("../verseArch/resources/verseResourceService.js", () => ({
  commitProfileImageResourceChange: vi.fn(),
  createProfileImageResource: vi.fn(),
  discardProfileImageResource: vi.fn(),
  resolveProfileImageRenditions: vi.fn(),
  validateProfileImageResources: vi.fn(),
}));

vi.mock("../verseArch/shared/verseContentSubstrate.js", () => ({
  fetchAuthorizedSelfVersePost: async ({ verseId, postId }) => {
    harness.authorizationReads.push({ verseId: Number(verseId), postId: Number(postId) });
    return harness.authorizedWorkIds.has(Number(postId)) ? { id: Number(postId) } : null;
  },
}));

vi.mock("../verseArch/shared/selfVerseVisibilityPolicy.js", () => ({
  evaluateSelfVersePostVisibility: () => ({ canView: true }),
}));

import {
  listReaderDiscussion,
  projectReaderWork,
} from "../verseArch/recipes/readerRuntimeService.js";
import {
  normalizeReaderMetadata,
  projectReaderMetadata,
} from "../verseArch/recipes/readerMetadata.js";

const row = (id, reader, extra = {}) => ({
  id,
  user_id: 7,
  verse_id: 41,
  verse_subaccount_id: 17,
  text_content: "A persisted Reader work.",
  media: null,
  hashtags: [],
  visibility: "public",
  metadata: { reader },
  created_at: "2026-08-15T00:00:00.000Z",
  updated_at: "2026-08-15T00:00:00.000Z",
  ...extra,
});

describe("Reader discussion projection closure", () => {
  beforeEach(() => {
    harness.rows.clear();
    harness.authorizedWorkIds.clear();
    harness.tableReads.length = 0;
    harness.authorizationReads.length = 0;
  });

  it("carries raw enabled metadata through the shared work projection and real discussion service", async () => {
    const { reader, errors } = normalizeReaderMetadata(
      { title: "Projection closure proof", discussionEnabled: true },
      { mode: "create", nowIso: "2026-08-15T00:00:00.000Z" },
    );
    expect(errors).toEqual([]);

    const persisted = row(100, reader);
    harness.rows.set(100, persisted);
    harness.authorizedWorkIds.add(100);

    const safeMetadata = projectReaderMetadata(persisted.metadata);
    const projectedWork = projectReaderWork(persisted);
    expect(safeMetadata.discussionEnabled).toBe(true);
    expect(projectedWork.reader.discussionEnabled).toBe(true);
    expect(projectedWork.discussion).toEqual({ enabled: true, total: 0, preview: [] });

    await expect(listReaderDiscussion({ verseId: 41, userId: 8, workId: 100 }))
      .resolves.toEqual({ threads: [], nextCursor: null, capabilities: { canComment: true, canReply: true } });
    expect(harness.authorizationReads).toEqual([{ verseId: 41, postId: 100 }]);
    // VERSE-B6 SH-1: the discussion read also reads the viewer's own membership
    // metadata once, for the member mute that closes the composer.
    expect(harness.tableReads).toEqual(["verse_sub_accounts", "rora_posts", "rora_comments", "verse_memberships"]);
  });

  it("keeps existing discussion readable while issuing disabled write capabilities", async () => {
    harness.rows.set(100, row(100, { kind: "work", discussionEnabled: true },
      { metadata: { reader: { kind: "work", discussionEnabled: true }, allowComments: false } }));
    harness.authorizedWorkIds.add(100);
    await expect(listReaderDiscussion({ verseId: 41, userId: 8, workId: 100 }))
      .resolves.toMatchObject({ capabilities: { canComment: false, canReply: false } });
  });

  it.each([
    ["disabled", false],
    ["absent", undefined],
    ["malformed string", "true"],
    ["malformed number", 1],
    ["malformed object", {}],
  ])("keeps %s durable metadata disabled and loads no comments", async (_label, discussionEnabled) => {
    const reader = { kind: "work", title: "Closed discussion" };
    if (discussionEnabled !== undefined) reader.discussionEnabled = discussionEnabled;
    const persisted = row(101, reader);
    harness.rows.set(101, persisted);
    harness.authorizedWorkIds.add(101);

    expect(projectReaderMetadata(persisted.metadata).discussionEnabled).toBe(false);
    expect(projectReaderWork(persisted).discussion.enabled).toBe(false);
    await expect(listReaderDiscussion({ verseId: 41, userId: 8, workId: 101 }))
      .rejects.toMatchObject({ code: "READER_DISCUSSION_NOT_FOUND", httpStatus: 404 });
    expect(harness.tableReads).toEqual(["verse_sub_accounts", "rora_posts"]);
  });

  it.each([
    ["archived", 104],
    ["private unauthorized", 105],
    ["cross-Verse", 200],
  ])("keeps %s work indistinguishably denied before discussion metadata is read", async (_label, workId) => {
    harness.rows.set(workId, row(workId, {
      kind: "work",
      title: "Protected discussion",
      discussionEnabled: true,
      ...(workId === 104 ? { archivedAt: "2026-08-15T01:00:00.000Z" } : {}),
    }, workId === 200 ? { verse_id: 42 } : workId === 105 ? { visibility: "private" } : {}));

    await expect(listReaderDiscussion({ verseId: 41, userId: 8, workId }))
      .rejects.toMatchObject({ code: "READER_WORK_NOT_FOUND", httpStatus: 404 });
    expect(harness.authorizationReads).toEqual([{ verseId: 41, postId: workId }]);
    expect(harness.tableReads).toEqual(["verse_sub_accounts"]);
  });
});
