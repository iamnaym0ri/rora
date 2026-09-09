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
 * The one background a Verse without a picture gets.
 *
 * A RADIAL BLACK-GREY, and deliberately the same for every such Verse. The
 * previous chain went image → the Verse's own palette → its accent → a slate
 * gradient, which meant the five orbit cards could be painted by four different
 * rules at once: one photograph, one purple, one hex the builder happened to
 * pick, one neutral. Read side by side that is not five Verses looking like
 * themselves, it is five cards looking unfinished in different ways.
 *
 * The palette token still arrives on the payload and is still what the Verse's
 * OWN surfaces use. Out here the card's job is to be legible next to four
 * others, so the picture is the only thing allowed to vary.
 */
export const NEUTRAL_HERO =
  "radial-gradient(120% 100% at 50% 0%, #2a2c31 0%, #17181c 46%, #0a0a0c 100%)";

/**
 * The background for a Verse's hero surface: its picture, or the neutral above.
 *
 * @param {object} identity  the membership payload's `identity` block
 * @param {object} [options]
 * @param {number} [options.scrim] 0..1 darkening over an image, for text contrast
 * @param {boolean} [options.fallbackToBackground] use the Verse background when no hero exists
 */
export function verseHeroStyle(identity, { scrim = 0.78, fallbackToBackground = true } = {}) {
  const heroUrl = String(identity?.heroImageUrl || "").trim();
  const backgroundUrl = fallbackToBackground
    ? String(identity?.backgroundImageUrl || "").trim()
    : "";
  const url = heroUrl || backgroundUrl;
  if (url) {
    return {
      backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.15), rgba(0,0,0,${scrim})), url(${JSON.stringify(url)}), ${NEUTRAL_HERO}`,
      backgroundSize: "cover",
      backgroundPosition: "center",
    };
  }
  return { background: NEUTRAL_HERO };
}

/** Whether this Verse has a picture of its own, as opposed to the neutral bed. */
export function hasHeroImage(identity) {
  return Boolean(String(identity?.heroImageUrl || identity?.backgroundImageUrl || "").trim());
}
