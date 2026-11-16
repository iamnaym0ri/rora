// Release 2.2.19g (owner brief B7, Verse 318's background): a Command Panel design image is installed by its
// registered alias (the URL the byte authority binds), a refused apply is recorded and shown as "not applied",
// and the Move control recognises one image in any of its forms.
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.PUBLIC_API_URL = "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET = "release-2219g-test-secret";

const h = vi.hoisted(() => ({ admitted: [], latest: new Map(), outbox: [], logs: [] }));
vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../roraArch/models/mediaAdmissionModel.js", () => ({
  admitSlotMedia: async (input) => { h.admitted.push(input); return { id: "adm-1", state: "checking", admitted_at: "2026-11-16T00:00:00Z" }; },
  latestAdmissions: async () => h.latest,
}));

const { admitVerseVisual, pendingVerseVisuals, VERSE_VISUAL_NOT_APPLIED_EFFECT } = await import("../verseArch/services/verseSlotMediaAdmission.js");
const { createVerseReleaseEffects } = await import("../verseArch/services/mediaReleaseEffects.js");

const ALIAS = "https://api.rora.test/media/v1/o/MXxtfHZlcnNlLzMxOC9kZXNpZ24vYmFja2dyb3VuZC94LmpwZw.tag.jpg";
const outboxDb = () => ({
  from: (table) => ({
    select: () => ({
      in: async (_column, ids) => (table === "media_safety_release_outbox"
        ? { data: h.outbox.filter((row) => ids.includes(row.admission_id)), error: null }
        : { data: [], error: null }),
      eq: () => ({ maybeSingle: async () => ({ data: { state: "released", pending_target: h.target }, error: null }) }),
    }),
  }),
});

beforeEach(() => {
  h.admitted.length = 0;
  h.latest = new Map();
  h.outbox = [];
  h.logs.length = 0;
});

describe("release 2.2.19g: Verse design images", () => {
  test("an uploaded design image is installed by its registered alias, never the private storage form", async () => {
    await admitVerseVisual({
      verseId: 318, ownerUserId: 900007, slot: "background", field: "backgroundImageUrl",
      positionField: "backgroundImagePosition", position: "52.0% 57.5%",
      uploaded: { publicUrl: ALIAS, bucket: "rora-media", objectKey: "verse/318/design/background/x.jpg",
        objectId: "o-1", sha256: "a".repeat(64), size: 10, mimetype: "image/jpeg" },
      mode: "enforced",
    });
    expect(h.admitted).toHaveLength(1);
    expect(h.admitted[0].pendingTarget.value).toBe(ALIAS);
    expect(JSON.stringify(h.admitted[0].pendingTarget)).not.toMatch(/storage\/v1\/object|railway\.internal/);
  });

  test("a released image the Verse could not take reads not_applied; a released image that was applied reads live", async () => {
    h.latest = new Map([
      ["318:backgroundImageUrl", { id: "adm-refused", subject_id: "318:backgroundImageUrl", state: "released", released_at: "2026-11-16T02:45:21Z" }],
      ["318:heroImageUrl", { id: "adm-applied", subject_id: "318:heroImageUrl", state: "released", released_at: "2026-11-16T02:45:21Z" }],
    ]);
    h.outbox = [
      { admission_id: "adm-refused", effects: { verse_visual_apply: "t", [VERSE_VISUAL_NOT_APPLIED_EFFECT]: "t" } },
      { admission_id: "adm-applied", effects: { verse_visual_apply: "t" } },
    ];
    const view = await pendingVerseVisuals(318, { background: "backgroundImageUrl", hero: "heroImageUrl" }, { db: outboxDb() });
    expect(view.background?.admission?.state).toBe("not_applied");
    expect(view.hero).toBeNull();
  });

  test("a refused apply is recorded as its own effect and logged as an error; a changed slot is not a failure", async () => {
    const recorded = [];
    const once = async (name, effect) => { await effect(); recorded.push(name); };
    const logger = { info() {}, warn() {}, error: (fields, message) => h.logs.push({ fields, message }) };
    h.target = { table: "verses", key: { verse_id: 318 }, path: ["showcase", "backgroundImageUrl"], value: ALIAS };
    const refused = createVerseReleaseEffects({ db: outboxDb(), logger, dispatchMediaInvalidation: async () => {},
      emitVerseConfigInvalidated: async () => {}, applyReleasedVerseDesignVisual: async () => ({ applied: false, status: 400 }) });
    const out = await refused({ admissionId: "adm-x", subjectType: "verse_visual", subjectId: "318:backgroundImageUrl", once });
    expect(recorded).toContain(VERSE_VISUAL_NOT_APPLIED_EFFECT);
    expect(out.effects).toContain(VERSE_VISUAL_NOT_APPLIED_EFFECT);
    expect(h.logs).toEqual([expect.objectContaining({ message: "A released Verse image could not be applied" })]);

    recorded.length = 0;
    h.logs.length = 0;
    const changed = createVerseReleaseEffects({ db: outboxDb(), logger, dispatchMediaInvalidation: async () => {},
      emitVerseConfigInvalidated: async () => {}, applyReleasedVerseDesignVisual: async () => ({ applied: false, reason: "slot_changed" }) });
    await changed({ admissionId: "adm-y", subjectType: "verse_visual", subjectId: "318:backgroundImageUrl", once });
    expect(recorded).not.toContain(VERSE_VISUAL_NOT_APPLIED_EFFECT);
    expect(h.logs).toHaveLength(0);
  });

  test("a write conflict is retried on a later lease, not recorded as refused", async () => {
    const once = async (name, effect) => { await effect(); };
    h.target = { table: "verses", key: { verse_id: 318 }, path: ["showcase", "backgroundImageUrl"], value: ALIAS };
    const conflicted = createVerseReleaseEffects({ db: outboxDb(), logger: { info() {}, warn() {}, error() {} },
      dispatchMediaInvalidation: async () => {}, emitVerseConfigInvalidated: async () => {},
      applyReleasedVerseDesignVisual: async () => ({ applied: false, status: 409 }) });
    await expect(conflicted({ admissionId: "adm-z", subjectType: "verse_visual", subjectId: "318:backgroundImageUrl", once }))
      .rejects.toMatchObject({ code: "verse_visual_apply_deferred" });
  });
});
