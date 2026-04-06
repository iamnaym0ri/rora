import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

const PALETTES = {
  dusk:     "linear-gradient(135deg, #2d1b69 0%, #1a3a5c 100%)",
  ember:    "linear-gradient(135deg, #5c3a1a 0%, #3d2b1a 100%)",
  void:     "linear-gradient(135deg, #111111 0%, #1a1a1a 100%)",
  bloom:    "linear-gradient(135deg, #5c1a3a 0%, #3d1a2b 100%)",
  forest:   "linear-gradient(135deg, #1a3d2b 0%, #1a3a3a 100%)",
  slate:    "linear-gradient(135deg, #2a2e35 0%, #1e2a35 100%)",
  midnight: "linear-gradient(135deg, #0d0d2b 0%, #050510 100%)",
  ash:      "linear-gradient(135deg, #2a2a2a 0%, #1e1e1e 100%)",
};

export default function VerseIdentityBlock({ verseId: verseIdProp, ui = {}, data = {} }) {
  const ctx = useVerse();
  const verseId = verseIdProp || data.verseId || ctx?.verseId;
  const emitIntent = ctx?.emitIntent;
  const memberCount = ctx?.memberCount;

  const title = ui.title || "Verse";
  const tagline = ui.tagline || "";
  const heroType = ui.heroType || "palette";
  const heroValue = ui.heroValue || "slate";
  const accentColor = ui.accentColor || null;

  const isOwner = ctx?.currentUserRole === "owner";

  const heroStyle = useMemo(() => {
    if (heroType === "image" && heroValue) {
      return {
        backgroundImage: `url(${heroValue})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      };
    }
    return {
      background: PALETTES[heroValue] || PALETTES.slate,
    };
  }, [heroType, heroValue]);

  const titleStyle = accentColor ? { color: accentColor } : undefined;

  return (
    <div className="v-identity">
      <div className="v-identity-hero" style={heroStyle}>
        <div className="v-identity-heroOverlay" />

        <div className="v-identity-content">
          <h1 className="v-identity-title" style={titleStyle}>{title}</h1>
          {tagline ? <p className="v-identity-tagline">{tagline}</p> : null}
          {memberCount != null ? <p className="v-identity-members">{memberCount} {memberCount === 1 ? "member" : "members"}</p> : null}
        </div>

        {isOwner ? (
          <button
            type="button"
            className="v-identity-manage"
            onClick={() => emitIntent?.({ type: "OPEN_VERSE_ADMIN", from: "VerseIdentityBlock", payload: { verseId } })}
            aria-label="Manage verse"
            title="Manage"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M13.5 4.5l-2-2L4 10v2h2l7.5-7.5z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        ) : null}
      </div>
    </div>
  );
}
