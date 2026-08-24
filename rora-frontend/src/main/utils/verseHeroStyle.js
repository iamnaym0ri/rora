// How a Verse paints itself in Rora Main.
//
// SHARED between the Overview's orbit cards and the membership widget, because
// both answer the same question — "which Verse is this?" — and answering it two
// ways is how five cards ended up showing one image.
//
// WHAT WAS WRONG. The orbit card's old resolver preferred the SUBACCOUNT's
// banner, then TEMPLATE metadata (identical for every Verse built from the same
// template), then the viewer's own MAIN ACCOUNT banner. Self-verse members
// rarely set a subaccount banner, so the chain fell through to the last step
// and every card rendered the user's own banner.
//
// The verse instance's hero now arrives on the membership payload, resolved
// server-side by the same chain the Verse preview page uses.

/** Named hero palettes, mirroring the invite and preview surfaces. */
export const HERO_PALETTES = Object.freeze({
  dusk: "linear-gradient(135deg, #2d1b69 0%, #1a3a5c 100%)",
  ember: "linear-gradient(135deg, #5c3a1a 0%, #3d2b1a 100%)",
  void: "linear-gradient(135deg, #111111 0%, #1a1a1a 100%)",
  bloom: "linear-gradient(135deg, #5c1a3a 0%, #3d1a2b 100%)",
  forest: "linear-gradient(135deg, #1a3d2b 0%, #1a3a3a 100%)",
  slate: "linear-gradient(135deg, #2a2e35 0%, #1e2a35 100%)",
  midnight: "linear-gradient(135deg, #0d0d2b 0%, #050510 100%)",
  ash: "linear-gradient(135deg, #2a2a2a 0%, #1e1e1e 100%)",
});

/**
 * The background for a Verse's hero surface.
 *
 * Image → the Verse's own palette → its accent → neutral. The palette branch is
 * NOT a rare fallback: measured live, only 5 of one account's 36 Verses carry a
 * hero image at all, so colour is what most cards actually show and it has to
 * look deliberate rather than like a missing asset.
 *
 * @param {object} identity  the membership payload's `identity` block
 * @param {object} [options]
 * @param {number} [options.scrim] 0..1 darkening over an image, for text contrast
 */
export function verseHeroStyle(identity, { scrim = 0.78 } = {}) {
  const url = String(identity?.heroImageUrl || identity?.backgroundImageUrl || "").trim();
  if (url) {
    return {
      backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.15), rgba(0,0,0,${scrim})), url(${url})`,
      backgroundSize: "cover",
      backgroundPosition: "center",
    };
  }
  const palette = identity?.heroPalette;
  if (palette?.kind === "hex") {
    return { background: `linear-gradient(135deg, ${palette.value} 0%, rgba(0,0,0,.72) 100%)` };
  }
  if (palette?.kind === "named" && HERO_PALETTES[palette.value]) {
    return { background: HERO_PALETTES[palette.value] };
  }
  const accent = String(identity?.accentColor || "").trim();
  if (accent) return { background: `linear-gradient(135deg, ${accent} 0%, rgba(0,0,0,.75) 100%)` };
  return { background: HERO_PALETTES.slate };
}
