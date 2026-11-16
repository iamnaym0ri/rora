// Release 2.2.19g (owner, 16 Nov): "why the hero image is not showing in owned verses" and "in overview, the panel
// shows the gif instead of the hero image (the panel is supposed to show the hero image, then the verse banner shows
// above)".
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const { ownedVisuals } = await import("../verseArch/verseService.js");

const canonical = (ui, showcase = {}) => ({
  verse_id: 1,
  builder_config: { showcase: { heroImageUrl: "" } },
  compiled_payload: {
    manifest: { configAuthority: "canonical", builderSurface: { showcase } },
    routes: { feed: { features: [{ props: { ui } }] } },
  },
});

describe("Owned cards read the Verse's live pictures", () => {
  it("a recipe-assembled Verse with a frozen, empty builder_config shows its creation hero, background and banner", () => {
    const out = ownedVisuals(canonical({
      heroImageUrl: "/verses/1/resources/9/content", backgroundImageUrl: "/verses/1/resources/10/content",
      browseAnimationUrl: "/verses/1/resources/11/content", heroImagePosition: "40% 60%",
    }));
    expect(out.showcase.heroImageUrl).toBe("/verses/1/resources/9/content");
    expect(out.showcase.backgroundImageUrl).toBe("/verses/1/resources/10/content");
    expect(out.showcase.browseAnimationUrl).toBe("/verses/1/resources/11/content");
    expect(out.showcase.heroImagePosition).toBe("40% 60%");
  });

  it("the effective surface wins where it has a value; the compiled copy only fills gaps", () => {
    const out = ownedVisuals(canonical({ heroImageUrl: "/compiled.jpg" }, { heroImageUrl: "/surface.jpg", title: "Salt" }));
    expect(out.showcase.heroImageUrl).toBe("/surface.jpg");
    expect(out.showcase.title).toBe("Salt");
  });

  it("a legacy Verse keeps its own stored showcase", () => {
    const out = ownedVisuals({ builder_config: { showcase: { heroImageUrl: "/legacy.jpg" } }, compiled_payload: null });
    expect(out.showcase.heroImageUrl).toBe("/legacy.jpg");
  });

  it("a Verse with no pictures anywhere leaves the RPC's row untouched", () => {
    expect(ownedVisuals({ builder_config: null, compiled_payload: null })).toEqual({});
  });
});

describe("Overview: the selected Verse's panel gets its own hero", () => {
  it("the membership payload carries panelHeroUrl from the Verse's own hero (never template art) beside the card descriptor", () => {
    const source = readFileSync(new URL("../roraArch/services/verseMembershipPayloadService.js", import.meta.url), "utf8");
    expect(source).toMatch(/carouselBackground: \{ kind: browseAnimationUrl \? "banner"/);
    expect(source).toMatch(/panelHeroUrl: carouselHero \|\| null,/);
  });
});
