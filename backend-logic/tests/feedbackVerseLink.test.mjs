// Track A / A2c, R2 — feedback tied to a Verse: the id is proved, never
// trusted; the recipe is stamped at submission; the global path is untouched;
// and nothing here can reach the read that marks a submission viewed.

import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  verses: new Map(),
  memberships: new Map(),      // `${verseId}:${userId}` -> membership row
  instances: new Map(),         // verseId -> recipe instance row
  inserted: [],
  insertError: null,
}));

vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (table) => {
      if (table !== "feedback_submissions") throw new Error(`unexpected table ${table}`);
      return {
        insert: (row) => {
          state.inserted.push(row);
          return {
            select: () => ({
              single: async () => (state.insertError
                ? { data: null, error: state.insertError }
                : { data: { id: "fb-1", ...row }, error: null }),
            }),
          };
        },
      };
    },
  },
}));
vi.mock("../verseArch/verseModel.js", () => ({
  fetchVerseById: async (id) => state.verses.get(Number(id)) || null,
  fetchActiveMembership: async (verseId, userId) => state.memberships.get(`${verseId}:${userId}`) || null,
}));
vi.mock("../verseArch/services/recipeInstanceService.js", () => ({
  getActiveRecipeInstanceForVerse: async (id) => state.instances.get(Number(id)) || null,
}));

const { submitFeedback } = await import("../moderationArch/feedback/feedbackService.js");
const { VERSE_CONTEXT_ERROR, resolveFeedbackVerseContext } = await import("../moderationArch/feedback/feedbackVerseContext.js");
const { feedbackSchema } = await import("../roraArch/schemas/feedbackSchema.js");
const { FEEDBACK_STATUSES, FEEDBACK_CATEGORIES } = await import("../moderationArch/shared/contracts.js");

const OWNER = 5;
const MEMBER = 6;
const OUTSIDER = 7;
const VERSE_ID = 42;

beforeEach(() => {
  state.verses = new Map([[VERSE_ID, {
    verse_id: VERSE_ID, owner_user_id: OWNER, status: "active", visibility: "invite_only", slug: "salt-line",
  }]]);
  state.memberships = new Map([[`${VERSE_ID}:${MEMBER}`, { id: 1, role: "member", status: "active" }]]);
  state.instances = new Map([[VERSE_ID, { id: "inst-uuid-1", recipe_key: "editorial_journal.reader" }]]);
  state.inserted = [];
  state.insertError = null;
});

describe("the schema", () => {
  it("declares verse_id, so it is no longer stripped before the handler", () => {
    const parsed = feedbackSchema.parse({
      category: "feature_request", subject: "s", body: "b", verse_id: 42,
    });
    expect(parsed.verse_id).toBe(42);
    expect(feedbackSchema.parse({ category: "praise", subject: "s", body: "b", verse_id: "42" }).verse_id).toBe("42");
  });

  it("still strips anything it does not declare, and still accepts the global shape", () => {
    const parsed = feedbackSchema.parse({
      category: "praise", subject: "s", body: "b", recipe_key: "forged", recipe_instance_id: "forged",
    });
    expect(parsed.recipe_key).toBeUndefined();
    expect(parsed.recipe_instance_id).toBeUndefined();
    expect(parsed.verse_id).toBeUndefined();
  });

  it("refuses a verse_id that is not a positive whole number", () => {
    for (const bad of [0, -1, 1.5, "abc", "1; drop", true, {}]) {
      expect(() => feedbackSchema.parse({ category: "praise", subject: "s", body: "b", verse_id: bad })).toThrow();
    }
  });
});

describe("proving access before attaching a Verse", () => {
  it("accepts the owner and an active member, and stamps the recipe from the DATABASE", async () => {
    for (const userId of [OWNER, MEMBER]) {
      const resolved = await resolveFeedbackVerseContext({ verseId: VERSE_ID, userId });
      expect(resolved.ok).toBe(true);
      expect(resolved.context).toEqual({
        verseId: VERSE_ID,
        recipeKey: "editorial_journal.reader",
        recipeInstanceId: "inst-uuid-1",
      });
    }
  });

  it("REFUSES someone who is not in the Verse", async () => {
    const resolved = await resolveFeedbackVerseContext({ verseId: VERSE_ID, userId: OUTSIDER });
    expect(resolved.ok).toBe(false);
    expect(resolved.code).toBe(VERSE_CONTEXT_ERROR.UNREACHABLE);
  });

  it("refuses an unknown Verse, a terminal Verse and a malformed id", async () => {
    expect((await resolveFeedbackVerseContext({ verseId: 9999, userId: OWNER })).code)
      .toBe(VERSE_CONTEXT_ERROR.UNREACHABLE);
    state.verses.set(VERSE_ID, { ...state.verses.get(VERSE_ID), status: "discarded" });
    expect((await resolveFeedbackVerseContext({ verseId: VERSE_ID, userId: OWNER })).code)
      .toBe(VERSE_CONTEXT_ERROR.UNREACHABLE);
    for (const bad of [0, -3, "abc", null, undefined]) {
      expect((await resolveFeedbackVerseContext({ verseId: bad, userId: OWNER })).code)
        .toBe(VERSE_CONTEXT_ERROR.INVALID);
    }
  });

  it("lets a public Verse through for a signed-in outsider, as the preview contract does", async () => {
    state.verses.set(VERSE_ID, { ...state.verses.get(VERSE_ID), visibility: "public" });
    expect((await resolveFeedbackVerseContext({ verseId: VERSE_ID, userId: OUTSIDER })).ok).toBe(true);
  });

  it("still attaches the Verse when the recipe cannot be read, rather than refusing the feedback", async () => {
    const resolved = await resolveFeedbackVerseContext({
      verseId: VERSE_ID,
      userId: OWNER,
      deps: {
        fetchVerseById: async (id) => state.verses.get(Number(id)),
        fetchActiveMembership: async () => null,
        getActiveRecipeInstanceForVerse: async () => { throw new Error("recipe service down"); },
      },
    });
    expect(resolved.ok).toBe(true);
    expect(resolved.context).toMatchObject({ verseId: VERSE_ID, recipeKey: null, recipeInstanceId: null });
  });
});

describe("the write", () => {
  it("stores the Verse and its recipe snapshot", async () => {
    await submitFeedback({
      reporterUserId: MEMBER,
      category: FEEDBACK_CATEGORIES.FEATURE_REQUEST,
      subject: "A calmer archive",
      body: "Could topics collapse?",
      verseId: VERSE_ID,
      recipeKey: "editorial_journal.reader",
      recipeInstanceId: "inst-uuid-1",
    });
    expect(state.inserted[0]).toMatchObject({
      reporter_user_id: MEMBER,
      verse_id: VERSE_ID,
      recipe_key: "editorial_journal.reader",
      recipe_instance_id: "inst-uuid-1",
    });
  });

  it("THE GLOBAL PATH IS UNCHANGED: no Verse, no recipe, same columns as before", async () => {
    await submitFeedback({
      reporterUserId: MEMBER, category: "praise", subject: "s", body: "b",
      verseType: "aesthetic_club", originArchitecture: "main",
    });
    expect(state.inserted[0]).toMatchObject({
      verse_type: "aesthetic_club", origin_architecture: "main",
      verse_id: null, recipe_key: null, recipe_instance_id: null,
    });
  });

  it("leaves the lifecycle caller working, which passes no Verse at all", async () => {
    await expect(submitFeedback({
      reporterUserId: null, category: "deletion_event", subject: "Account deleted", body: "reason",
      originArchitecture: "main",
    })).resolves.toMatchObject({ id: "fb-1" });
    expect(state.inserted[0].verse_id).toBeNull();
  });

  it("keeps refusing an unknown category", async () => {
    await expect(submitFeedback({
      reporterUserId: MEMBER, category: "not_a_category", subject: "s", body: "b", verseId: VERSE_ID,
    })).rejects.toMatchObject({ status: 400 });
    expect(state.inserted).toHaveLength(0);
  });
});

describe("what this must not touch", () => {
  it("does not change the status vocabulary", () => {
    expect(Object.values(FEEDBACK_STATUSES).sort()).toEqual(["closed", "open", "responded", "under_review"]);
  });

  it("never reaches the read that marks a submission viewed", async () => {
    const { readFileSync } = await import("node:fs");
    const mine = [
      "moderationArch/feedback/feedbackVerseContext.js",
      "roraArch/schemas/feedbackSchema.js",
    ].map((file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8")).join("\n");
    expect(mine).not.toContain("markFeedbackViewed");
    expect(mine).not.toContain("getFeedbackDetail");
    expect(mine).not.toContain("first_viewed_at");
  });

  it("never takes a recipe or an instance id from a request", async () => {
    const { readFileSync } = await import("node:fs");
    const controller = readFileSync(new URL("../moderationArch/moderationController.js", import.meta.url), "utf8");
    // The controller reads a verse id from the body and nothing else about the
    // Verse; the recipe pair comes from the resolver.
    expect(controller).not.toMatch(/req\.body[^\n]*recipe/i);
    expect(controller).toContain("resolveFeedbackVerseContext");
  });
});
