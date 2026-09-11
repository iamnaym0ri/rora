// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only (Phase-8-owned dispatch bug)
// Policy: Self-verse identity strip with manage button. Predefined verses do not render this admin affordance.
// Phase 5 (manifest evolution): the block now reads `manifest.kind` and
//   `manifest.identity` from `useVerseManifest()` so its self-verse-only
//   guard is sourced from declared truth, not from prop heuristics. Manifest
//   absence falls back to legacy prop reads (preserves predefined behavior).
// Manage button: opens the unified Command Panel (OPEN_COMMAND_PANEL) focused
//   on the owner Insights overview. The legacy owner panel (OPEN_VERSE_ADMIN →
//   verseOwnerPanelBlock) was retired; its only unique surface (the owner
//   control overview) now lives as the Command Panel's Insights section.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
//      docs/self-verse-rebuild/phase-5/PHASE_5_REPRESENTATIVE_CONSUMER_PLAN.md

import { useMemo } from "react";
import { useVerse, useVerseManifest } from "../../verseContext.js";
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
  // PHASE-5: prefer the manifest's declared identity. The legacy ui props
  // remain the fallback so predefined rows that have no manifest keep
  // working unchanged.
  const manifest = useVerseManifest();
  const manifestIdentity = manifest?.identity || null;
  const isSelfVerseManifest = manifest?.kind === "self-verse";

  const verseId = ctx?.verseId || verseIdProp || data.verseId;
  const emitIntent = ctx?.emitIntent;
  const memberCount = ctx?.memberCount;

  const title = ui.title || manifestIdentity?.name || "Verse";
  const tagline = ui.tagline || "";
  const heroType = ui.heroType || "palette";
  const heroValue = ui.heroValue || "slate";
  const accentColor = ui.accentColor || null;

  // The manage affordance was already self-verse-only by virtue of the role
  // check, but the manifest gives a declarative answer for "is this even a
  // self-verse render at all". When manifest is present and reports
  // predefined, never render manage. When manifest is absent, fall back to
  // the role check alone (preserves predefined rendering).
  const manifestAllowsManage =
    manifest == null ? true : isSelfVerseManifest;
  const isOwner = ctx?.currentUserRole === "owner" && manifestAllowsManage;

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

        {/* Opens the unified Command Panel on the owner Insights overview.
            The runtime-resolved numeric `verseId` is carried so the panel and
            its admin reads target the canonical instance, not a legacy slug. */}
        {isOwner ? (
          <button
            type="button"
            className="v-identity-manage"
            onClick={() => emitIntent?.({ type: "OPEN_COMMAND_PANEL", from: "VerseIdentityBlock", payload: { verseId, initialSection: "insights" } })}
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
