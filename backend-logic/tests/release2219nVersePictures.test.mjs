// Release 2.2.19n: the Verse's own pictures and facts.
//   S8 (N4): the hub's joined rows carry the Verse's showcase pictures, as /verses/mine's do.
//   S9 (N24): a profile's banner and background are projected as its picture is, not passed raw.
//   S10 (N26): the preview names a Verse by its compiled recipe, never by the aesthetic_club template.
import { describe, expect, test, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "https://api.rorasocial.com";

const { joinedVerseVisuals } = await import("../roraArch/models/verseHubModel.js");
const { previewRecipeKey } = await import("../verseArch/verseService.js");
const { resolveProfileVisual } = await import("../roraArch/contracts/profileDefaults.js");

describe("S8: joined cards show their heroes", () => {
  test("a user-made Verse: showcase hero and background, hero type and value, as /verses/mine", async () => {
    const visualsOf = await joinedVerseVisuals();
    const verse = {
      verse_id: 341, is_predefined: false, template_key: "aesthetic_club",
      builder_config: { name: "Blacksite", showcase: { heroImageUrl: "https://images.pexels.com/photos/1/a.jpeg", backgroundImageUrl: "https://images.pexels.com/photos/2/b.jpeg" }, hero: { type: "image", value: "https://images.pexels.com/photos/1/a.jpeg" } },
      compiled_payload: { name: "Blacksite", manifest: { recipe: { key: "showcase_wall" } } },
    };
    const out = visualsOf(verse);
    expect(out.showcase).toMatchObject({ heroImageUrl: "https://images.pexels.com/photos/1/a.jpeg", backgroundImageUrl: "https://images.pexels.com/photos/2/b.jpeg" });
    expect(out.hero_type).toBe("image");
    expect(out.hero_value).toBe("https://images.pexels.com/photos/1/a.jpeg");
  });
  test("the compiled hero feature fills a missing stored field; a built-in Verse or none gives nothing", async () => {
    const visualsOf = await joinedVerseVisuals();
    const compiledOnly = {
      verse_id: 400, is_predefined: false, builder_config: {},
      compiled_payload: { routes: { feed: { features: [{ props: { ui: { heroImageUrl: "https://images.pexels.com/photos/3/c.jpeg", heroType: "image" } } }] } } },
    };
    expect(visualsOf(compiledOnly).showcase).toMatchObject({ heroImageUrl: "https://images.pexels.com/photos/3/c.jpeg" });
    expect(visualsOf({ verse_id: 1, is_predefined: true, builder_config: { showcase: { heroImageUrl: "https://x/y.jpg" } } })).toEqual({});
    expect(visualsOf({ verse_id: 401, is_predefined: false, builder_config: {} })).toEqual({});
    expect(visualsOf(null)).toEqual({});
  });
});

describe("S10: the preview's recipe", () => {
  test("from the compiled recipe; the built-in Aesthetic Verse is 'aesthetic'; never the aesthetic_club template", () => {
    expect(previewRecipeKey({ template_key: "aesthetic_club", compiled_payload: { manifest: { recipe: { key: "showcase_wall" } } } }, false)).toBe("showcase_wall");
    expect(previewRecipeKey({ template_key: "aesthetic_club", compiled_payload: { manifest: { recipe: { key: "Reader" } } } }, false)).toBe("reader");
    expect(previewRecipeKey({ template_key: "aesthetic_club", compiled_payload: { manifest: {} } }, false)).toBeNull();
    expect(previewRecipeKey({ template_key: "aesthetic", is_predefined: true }, true)).toBe("aesthetic");
    expect(previewRecipeKey({ template_key: "aesthetics", is_predefined: true }, true)).toBe("aesthetic");
    expect(previewRecipeKey({ template_key: null, is_predefined: true }, true)).toBeNull();
  });
});

describe("S9: the profile banner", () => {
  test("a stored banner is projected (no default when absent), like the picture", () => {
    expect(resolveProfileVisual(null)).toBeNull();
    expect(resolveProfileVisual("")).toBeNull();
    expect(resolveProfileVisual("null")).toBeNull();
    const provider = "https://images.pexels.com/photos/9/banner.jpeg";
    expect(resolveProfileVisual(provider)).toBe(provider);
  });
});
