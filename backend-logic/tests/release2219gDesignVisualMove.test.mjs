// Release 2.2.19g (owner brief B7): the Command Panel's Move control recognises one live image whether it is
// stored as an alias (every upload from 2.2.19g on, and every Resource) or in its canonical storage form, and
// whichever form the panel sends back.
import { describe, expect, test } from "vitest";

process.env.PUBLIC_API_URL ||= "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET ||= "release-2219g-move-secret";

const { planVerseDesignVisualPosition } = await import("../verseArch/verseService.js");
const { projectMediaUrl } = await import("../mediaArch/mediaProjection.js");

const canonical = `${process.env.SUPABASE_URL}/storage/v1/object/public/rora-media/verse/318/design/background/x.jpg`;
const alias = projectMediaUrl(canonical);

describe("release 2.2.19g: Move compares images canonically on both sides", () => {
  test("the projected form is an alias distinct from the stored canonical form", () => {
    expect(alias).not.toBe(canonical);
    expect(alias).toMatch(/\/media\/v1\/o\//);
  });

  for (const [stored, sent] of [[alias, alias], [alias, canonical], [canonical, alias], [canonical, canonical]]) {
    test(`live ${stored === alias ? "alias" : "canonical"}, panel sends ${sent === alias ? "alias" : "canonical"}: positioned`, () => {
      const plan = planVerseDesignVisualPosition({ slotKey: "background", imagePosition: "20% 80%", expectedUrl: sent,
        currentShowcase: { backgroundImageUrl: stored, backgroundImagePosition: "50% 50%" } });
      expect(plan.ok).toBe(true);
      expect(plan.position).toBe("20.0% 80.0%");
    });
  }

  test("another image is still refused with 409", () => {
    const plan = planVerseDesignVisualPosition({ slotKey: "background", imagePosition: "20% 80%",
      expectedUrl: canonical.replace("/x.jpg", "/y.jpg"), currentShowcase: { backgroundImageUrl: alias } });
    expect(plan).toMatchObject({ ok: false, status: 409, code: "VISUAL_SLOT_CHANGED" });
  });
});
