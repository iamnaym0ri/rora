// Deterministic, transport-free Showcase specimen. Invented copy and abstract
// colour fields only: no account, Resource, comment, Work, URL or production id.
import { SHOWCASE_CANONICAL_BASE } from "../../core/recipes/showcase/showcasePresetCatalog.mjs";
import { projectShowcaseTokens } from "../../core/recipes/showcase/showcaseTokenProjection.mjs";

const MONO = '"JetBrains Mono", ui-monospace, monospace';

function read(surfaces) {
  try {
    return projectShowcaseTokens(surfaces || {}, SHOWCASE_CANONICAL_BASE);
  } catch {
    return projectShowcaseTokens(SHOWCASE_CANONICAL_BASE, SHOWCASE_CANONICAL_BASE);
  }
}

function Frame({ name, focus, children, style }) {
  return (
    <section data-showcase-preview-surface={name} style={{
      outline: focus === name ? "2px solid #E55B34" : "none",
      outlineOffset: focus === name ? 2 : 0,
      minWidth: 0,
      ...style,
    }}>{children}</section>
  );
}

function Plate({ label, color, tall = false }) {
  return <div style={{
    minHeight: tall ? 104 : 68,
    padding: 10,
    display: "flex",
    alignItems: "flex-end",
    borderRadius: 7,
    background: color,
    color: "#FFFFFF",
    fontFamily: MONO,
    fontSize: 9,
    letterSpacing: ".12em",
    textTransform: "uppercase",
  }}>{label}</div>;
}

export function ShowcasePreview({ surfaces, frame, state, focusSurface = "composition" }) {
  const t = read(surfaces);
  const narrow = ["phone_390", "phone_320", "zoom_200"].includes(frame);
  const wall = t["--swz-wall-bg"];
  const wallInk = t["--swz-wall-ink"] || "#ECEBE6";
  const wallDim = t["--swz-wall-dim"] || "rgba(236,235,230,.70)";
  const wallLine = t["--swz-wall-line"] || "rgba(255,255,255,.08)";
  const rail = t["--swz-rail-bg"];
  const railInk = t["--swz-rail-ink"] || "#ECEBE6";
  const railDim = t["--swz-rail-dim"] || "rgba(236,235,230,.70)";
  const section = t["--swz-section-bg"];
  const sectionLine = t["--swz-section-line"] || "rgba(255,255,255,.08)";
  const interfaceFont = t["--swz-interface-font"];
  const destinations = ["Wall", "Works", "Series", "Studio Materials", "Artist / About"];

  return (
    <div data-specimen="showcase_composition" data-state={state || "default"} style={{
      display: "grid",
      gridTemplateColumns: narrow ? "1fr" : "minmax(150px, .38fr) minmax(0, 1fr)",
      minHeight: 450,
      borderRadius: 12,
      overflow: "hidden",
      border: `1px solid ${wallLine}`,
      background: wall,
      color: wallInk,
      fontFamily: interfaceFont,
    }}>
      <Frame name="home_rail" focus={focusSurface} style={{
        background: rail,
        borderRight: narrow ? "none" : `1px solid ${sectionLine}`,
        borderBottom: narrow ? `1px solid ${sectionLine}` : "none",
        padding: narrow ? 12 : 14,
      }}>
        <h2 style={{
          margin: "0 0 12px",
          color: railInk,
          fontFamily: t["--swz-rail-title-font"],
          fontSize: narrow ? 20 : 24,
          fontWeight: 600,
        }}>Home Rail</h2>
        <Frame name="rail_sections" focus={focusSurface} style={{ display: "grid", gap: 7 }}>
          {destinations.map((label, index) => <div key={label} style={{
            padding: "9px 10px",
            borderRadius: 6,
            border: `1px solid ${sectionLine}`,
            background: section,
            color: t["--swz-section-title-color"],
            fontFamily: t["--swz-section-title-font"],
            fontSize: 11,
            fontWeight: index === 0 ? 700 : 600,
          }}>{label}</div>)}
        </Frame>
        <div style={{ color: railDim, fontFamily: MONO, fontSize: 8, marginTop: 12 }}>SYNTHETIC GALLERY · OPEN</div>
      </Frame>

      <Frame name="wall_canvas" focus={focusSurface} style={{ padding: narrow ? 14 : 20, background: wall }}>
        <Frame name="showcase_shell" focus={focusSurface} style={{ color: wallInk, fontFamily: interfaceFont }}>
          <Frame name="verse_identity" focus={focusSurface} style={{ borderBottom: `1px solid ${wallLine}`, paddingBottom: 12 }}>
            <div style={{ color: wallDim, fontFamily: MONO, fontSize: 8, letterSpacing: ".16em" }}>SHOWCASE · WALL</div>
            <h1 style={{
              margin: "4px 0 0",
              color: t["--swz-verse-title-color"],
              fontFamily: t["--swz-verse-title-font"],
              fontSize: narrow ? 27 : 36,
              lineHeight: 1.05,
            }}>Lumen Studies</h1>
          </Frame>

          <Frame name="featuring_heading" focus={focusSurface} style={{ marginTop: 16 }}>
            <h2 style={{
              color: t["--swz-featuring-title-color"],
              fontFamily: t["--swz-featuring-title-font"],
              fontSize: 20,
              margin: "0 0 8px",
            }}>Featuring</h2>
          </Frame>
          <Frame name="work_plate" focus={focusSurface}>
            <Plate label="Study in amber · synthetic plate" color="#81482F" tall />
          </Frame>

          <Frame name="works_heading" focus={focusSurface} style={{ marginTop: 18 }}>
            <h2 style={{
              color: t["--swz-works-title-color"],
              fontFamily: t["--swz-works-title-font"],
              fontSize: 20,
              margin: "0 0 8px",
            }}>Works</h2>
          </Frame>
          <div style={{ display: "grid", gridTemplateColumns: narrow ? "1fr 1fr" : "repeat(3, 1fr)", gap: 8 }}>
            <Plate label="Field I" color="#4B6570" />
            <Plate label="Field II" color="#775B74" />
            <Plate label="Field III" color="#59634A" />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: 8, marginTop: 18 }}>
            <Frame name="work_detail_story" focus={focusSurface} style={{ padding: 10, border: `1px solid ${wallLine}`, borderRadius: 7 }}>
              <strong>Work detail &amp; Story</strong><p style={{ color: wallDim, margin: "5px 0 0", fontFamily: '"Newsreader", serif' }}>A fixed reading surface inherits the wall without exposing its prose face.</p>
            </Frame>
            <Frame name="series" focus={focusSurface} style={{ padding: 10, border: `1px solid ${wallLine}`, borderRadius: 7 }}><strong>Series</strong><div style={{ color: wallDim }}>Three studies</div></Frame>
            <Frame name="artist" focus={focusSurface} style={{ padding: 10, border: `1px solid ${wallLine}`, borderRadius: 7 }}><strong>Artist / About</strong><div style={{ color: wallDim }}>Synthetic profile copy</div></Frame>
            <Frame name="studio_materials" focus={focusSurface} style={{ padding: 10, border: `1px solid ${wallLine}`, borderRadius: 7 }}><strong>Studio Materials</strong><div style={{ color: wallDim }}>Reference · Process</div></Frame>
            <Frame name="composer" focus={focusSurface} style={{ padding: 10, border: `1px solid ${wallLine}`, borderRadius: 7 }}><label style={{ display: "block", color: wallDim, fontSize: 10 }}>COMPOSER</label><button type="button" tabIndex={-1} style={{ marginTop: 6, font: "inherit" }}>Add a Work</button></Frame>
            <Frame name="work_discussion" focus={focusSurface} style={{ padding: 10, border: `1px solid ${wallLine}`, borderRadius: 7 }}><strong>Work discussion</strong><div style={{ color: wallDim }}>{state === "discussionEmpty" ? "No discussion yet" : "A synthetic comment specimen"}</div></Frame>
          </div>
        </Frame>
      </Frame>
    </div>
  );
}
