// Variant Layer — Design Studio — real Reader preview specimens.
//
// The recipe's own preview primitives. They receive a safe, already-resolved
// preview view model — surface values, a frame key, a state key and
// deterministic public-safe sample content — and render a specimen from it.
//
// They import no transport, no auth, no Supabase or Axios client, no Command
// handler, no Config Core writer, no realtime channel, no account model, no
// Resource URL and no real member data. Structured paint reaches CSS only
// through the recipe-owned token projection, which is the single place a paint
// value is ever serialized.
//
// They also render through the SAME derivation the real renderer uses: the text
// ladder, the curator card's derived button beds and the topic rail's derived
// chip roles all come from `readerTokenProjection.mjs`, so a specimen cannot
// show a contrast relationship the shipped archive would not produce.

import {
  READER_FONT_STACKS,
  deriveCuratorSurface,
  deriveReaderChrome,
  deriveTopicRail,
  paintToCss,
} from "../../core/recipes/reader/readerTokenProjection.mjs";
import {
  READER_CANONICAL_BASE_V2,
} from "../../core/recipes/reader/readerPresetCatalogV2.mjs";

// Fixed recipe identity — never a coordinate, so a specimen hardcodes it
// exactly as the stylesheet does.
export const MONO = '"JetBrains Mono", ui-monospace, monospace';
export const SERIF = '"Spectral", Georgia, "Times New Roman", serif';

const NARROW_FRAMES = new Set(["phone_390", "phone_320", "zoom_200"]);

export function isNarrowFrame(frame) {
  return NARROW_FRAMES.has(frame);
}

export function fontStack(key) {
  return READER_FONT_STACKS[key] || READER_FONT_STACKS.inter;
}

/**
 * The one place a specimen reads the resolved model. Everything absent falls
 * back to the recipe's own accepted literal — exactly what the real renderer
 * does for an unbound archive.
 */
export function readSurfaces(surfaces, frame) {
  const shell = surfaces?.reader_shell || {};
  const mast = surfaces?.top_mast || {};
  const identity = surfaces?.archive_identity || {};
  const rail = surfaces?.topic_rail || {};
  const curator = surfaces?.curator_card || {};
  const works = surfaces?.works || {};
  const discussion = surfaces?.discussion || {};
  const base = READER_CANONICAL_BASE_V2;

  const bg = shell.readerBackground || base.reader_shell.readerBackground;
  const railBed = rail.railBackground || base.topic_rail.railBackground;
  const curatorPaint = curator.cardBackground || base.curator_card.cardBackground;
  const discussionBed = discussion.discussionBackground
    || base.discussion.discussionBackground;

  const chrome = deriveReaderChrome(bg);
  const curatorSurface = deriveCuratorSurface(curatorPaint);
  const railRoles = deriveTopicRail(railBed);
  const discussionRoles = deriveReaderChrome(discussionBed);

  // The size relationship is the renderer's, not the specimen's: the archive
  // display name is a bounded multiple of the ONE Verse-title ramp, so a
  // preview can never show it outgrowing the Verse title either.
  const narrow = isNarrowFrame(frame);
  const verseTitleSize = narrow ? 20 : 29;
  const scale = Number(identity.displayNameScale ?? base.archive_identity.displayNameScale);

  return {
    narrow,
    bg,
    chrome,
    mastBed: mast.mastBackground || base.top_mast.mastBackground,
    verseTitleColor: mast.verseTitleColor || base.top_mast.verseTitleColor,
    verseTitleSize,
    archiveNameFont: fontStack(identity.displayNameFontFamily || base.archive_identity.displayNameFontFamily),
    archiveNameColor: identity.displayNameColor || base.archive_identity.displayNameColor,
    archiveNameSize: Math.round(verseTitleSize * scale * 10) / 10,
    railBed,
    railRoles,
    curatorBed: paintToCss(curatorPaint),
    curatorSurface,
    curatorNameFont: fontStack(curator.curatorNameFontFamily || base.curator_card.curatorNameFontFamily),
    workTitleFont: fontStack(works.workTitleFontFamily || base.works.workTitleFontFamily),
    uiFont: fontStack(shell.interfaceFontFamily || base.reader_shell.interfaceFontFamily),
    discussionBed,
    discussionRoles,
  };
}

// ── Deterministic public-safe specimen content ──────────────────────────────
// Invented names and titles. No production archive, work, curator or member is
// represented here, and nothing is read from any live source.
export const SPECIMEN = Object.freeze({
  verseTitle: "The Ink Archive",
  archiveName: "Marginalia",
  longArchiveName: "Provisional Marginalia Working Archive",
  description: "A quiet archive of essays, papers and the sources behind them.",
  curatorName: "E. Marchetti",
  curatorRole: "Curator",
  curatorBio: "Archivist of quiet systems, working notes and the sources behind them.",
  curatorLinks: ["Working notes", "Index"],
  topics: ["All", "Essays", "Papers", "Notes", "Sources", "Correspondence", "Marginalia"],
  works: [
    { title: "Open Methods in Quiet Systems", topic: "Papers", minutes: 7 },
    { title: "Marginalia as Method", topic: "Essays", minutes: 4 },
    { title: "Notes Toward a Reference Shelf", topic: "Notes", minutes: 3 },
  ],
  featured: {
    title: "Open Methods in Quiet Systems",
    excerpt: "A short abstract introducing the working paper and its sources.",
    preview: "Every archive keeps two kinds of memory: the record it publishes and the sources it can still point at. The second is the harder one to keep.",
  },
  discussion: [
    {
      author: "M. Rowan",
      body: "The distinction between a record and its sources feels useful here.",
      reply: "That is the hinge of the essay for me too.",
    },
    {
      author: "A. Vale",
      body: "I would like to see the archive method applied to correspondence next.",
      reply: null,
    },
  ],
  stats: [["12", "Works"], ["5", "Topics"], ["9", "References"], ["2", "Featured"]],
});

function box(view, extra = {}) {
  return {
    background: view.bg,
    color: view.chrome.tx,
    fontFamily: view.uiFont,
    borderRadius: 12,
    overflow: "hidden",
    ...extra,
  };
}

// ── Specimens ───────────────────────────────────────────────────────────────

export function RdShell({ view, state, children }) {
  return (
    <div data-specimen="reader_shell" style={box(view, { padding: 0 })}>
      <RdMast view={view} state={state} />
      <div style={{ padding: view.narrow ? "14px 12px" : "20px 22px", display: "grid", gap: 14 }}>
        {children ?? (
          <>
            <RdIdentity view={view} state={state} />
            <RdRail view={view} state={state} />
          </>
        )}
      </div>
    </div>
  );
}

export function RdMast({ view, state }) {
  const pill = {
    fontSize: 12.5,
    padding: "8px 14px",
    borderRadius: 999,
    border: `1px solid ${view.chrome.lineStrong}`,
    color: view.chrome.dim,
    whiteSpace: "nowrap",
  };
  const selected = {
    ...pill,
    color: view.mastBed,
    background: view.verseTitleColor,
    borderColor: view.verseTitleColor,
    fontWeight: 600,
  };
  return (
    <div
      data-specimen="top_mast"
      style={{
        display: "grid",
        gridTemplateColumns: view.narrow ? "minmax(0,1fr) auto" : "minmax(0,1fr) auto minmax(0,1fr)",
        gridTemplateAreas: view.narrow ? '"title actions" "nav nav"' : undefined,
        alignItems: "center",
        gap: view.narrow ? "10px 8px" : 14,
        padding: view.narrow ? "10px 14px" : "14px 22px",
        background: view.mastBed,
        borderBottom: `1px solid ${view.chrome.line}`,
      }}
    >
      <span style={{
        gridArea: view.narrow ? "title" : undefined,
        fontFamily: '"Cormorant Garamond", Georgia, serif',
        fontStyle: "italic", fontWeight: 600,
        fontSize: view.verseTitleSize, lineHeight: 1.1,
        color: view.verseTitleColor,
        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
      }}>{SPECIMEN.verseTitle}</span>
      <div style={{
        gridArea: view.narrow ? "nav" : undefined,
        display: "flex", gap: 8, justifySelf: "center",
        overflow: "hidden",
      }}>
        {["Archive", "References", "Curator"].map((label) => (
          <span key={label} style={label === "Archive" ? selected : pill}>{label}</span>
        ))}
      </div>
      <div style={{
        gridArea: view.narrow ? "actions" : undefined,
        display: "flex", gap: 8, justifySelf: "end",
      }}>
        <span style={{ ...selected }}>New work</span>
        {state === "empty" ? null : <span style={pill}>Share</span>}
      </div>
    </div>
  );
}

export function RdIdentity({ view, state }) {
  const name = state === "longTitle" ? SPECIMEN.longArchiveName : SPECIMEN.archiveName;
  return (
    <div data-specimen="archive_identity" style={{
      borderBottom: `1px solid ${view.chrome.line}`, paddingBottom: 16,
    }}>
      <div style={{
        fontFamily: MONO, fontSize: 10, letterSpacing: ".2em",
        textTransform: "uppercase", color: view.chrome.faint, marginBottom: 10,
      }}>Reader · Archive</div>
      <div style={{
        fontFamily: view.archiveNameFont, fontStyle: "italic", fontWeight: 600,
        fontSize: view.archiveNameSize, lineHeight: 1.08,
        color: view.archiveNameColor, marginBottom: 8,
        overflowWrap: "anywhere",
      }}>{name}</div>
      <p style={{
        fontFamily: SERIF, fontSize: 14.5, lineHeight: 1.5, fontWeight: 300,
        color: view.chrome.dim, margin: 0, maxWidth: "60ch",
      }}>{SPECIMEN.description}</p>
    </div>
  );
}

export function RdRail({ view, state }) {
  const roles = view.railRoles;
  const topics = state === "longTopics"
    ? [...SPECIMEN.topics, "Working Papers and Correspondence", "Unfiled"]
    : SPECIMEN.topics;
  const selectedIndex = state === "selected" ? 2 : 0;
  return (
    <div data-specimen="topic_rail" style={{
      display: "flex", gap: 8, alignItems: "center",
      padding: "7px 10px", borderRadius: 999,
      border: `1px solid ${view.chrome.line}`,
      background: view.railBed,
      overflow: "hidden",
    }}>
      {topics.map((topic, index) => {
        const on = index === selectedIndex;
        return (
          <span key={topic} style={{
            fontSize: 12.5, padding: "7px 14px", borderRadius: 999,
            whiteSpace: "nowrap", flex: "none",
            display: "inline-flex", alignItems: "center", gap: 6,
            border: `1px solid ${on ? roles.selected : roles.line}`,
            background: on ? roles.selected : roles.chip,
            color: on ? roles.selectedInk : roles.dim,
            fontWeight: on ? 600 : 400,
          }}>
            {/* Selection carries a shape signal as well as a bed colour. */}
            {on ? <span aria-hidden="true">✓</span> : null}
            {topic}
          </span>
        );
      })}
    </div>
  );
}

export function RdCurator({ view, state }) {
  const surface = view.curatorSurface;
  const empty = state === "curatorEmpty";
  const pill = {
    fontSize: 12.5, padding: "8px 15px", borderRadius: 999,
    border: `1px solid ${surface.line}`,
    background: surface.buttonBed,
    color: surface.ink,
    whiteSpace: "nowrap",
  };
  return (
    <div data-specimen="curator_card" style={{
      display: "grid",
      gridTemplateColumns: view.narrow ? "minmax(0,1fr)" : "auto minmax(0,1fr)",
      gap: view.narrow ? 14 : "18px 22px",
      padding: view.narrow ? "18px 16px" : "24px 26px",
      borderRadius: 18,
      border: `1px solid ${view.chrome.line}`,
      background: view.curatorBed,
      color: surface.ink,
    }}>
      <span aria-hidden="true" style={{
        width: view.narrow ? 68 : 88, height: view.narrow ? 68 : 88,
        borderRadius: "50%", display: "grid", placeItems: "center",
        background: surface.avatarBed,
        border: `1px solid ${surface.line}`,
        color: surface.ink,
        fontFamily: '"Cormorant Garamond", Georgia, serif',
        fontStyle: "italic", fontWeight: 600, fontSize: view.narrow ? 28 : 36,
      }}>E</span>
      <div style={{ minWidth: 0 }}>
        <div style={{
          fontFamily: MONO, fontSize: 10, letterSpacing: ".2em",
          textTransform: "uppercase", color: surface.dim,
        }}>{SPECIMEN.curatorRole}</div>
        <div style={{
          fontFamily: view.curatorNameFont, fontStyle: "italic", fontWeight: 600,
          fontSize: view.narrow ? 26 : 32, lineHeight: 1.06,
          margin: "6px 0 10px", color: surface.ink,
        }}>{SPECIMEN.curatorName}</div>
        <p style={{
          fontFamily: SERIF, fontSize: 14.5, lineHeight: 1.6, fontWeight: 300,
          color: surface.dim, margin: "0 0 14px", maxWidth: "62ch",
          fontStyle: empty ? "italic" : "normal",
        }}>
          {empty ? "This curator has not written a biography yet." : SPECIMEN.curatorBio}
        </p>
        <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
          <span style={pill}>Share archive</span>
          <span style={pill}>Edit archive identity</span>
          {state === "curatorLinks"
            ? SPECIMEN.curatorLinks.map((label) => <span key={label} style={pill}>{label}</span>)
            : null}
        </div>
      </div>
      <div style={{
        gridColumn: "1 / -1", display: "flex",
        border: `1px solid ${surface.line}`, borderRadius: 13,
        background: surface.buttonBed, overflow: "hidden",
      }}>
        {SPECIMEN.stats.map(([value, label], index) => (
          <div key={label} style={{
            flex: 1, padding: "13px 12px",
            borderLeft: index === 0 ? "none" : `1px solid ${surface.line}`,
          }}>
            <div style={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontStyle: "italic", fontWeight: 600, fontSize: 23, lineHeight: 1,
              color: surface.ink,
            }}>{value}</div>
            <div style={{
              fontFamily: MONO, fontSize: 9, letterSpacing: ".12em",
              textTransform: "uppercase", color: surface.dim, marginTop: 5,
            }}>{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RdFeatured({ view, state }) {
  const work = SPECIMEN.featured;
  return (
    <div data-specimen="featured_work" style={{
      padding: view.narrow ? "18px 18px 16px" : "24px 26px 22px",
      borderRadius: 18,
      border: `1px solid ${view.chrome.line}`,
      background: `linear-gradient(180deg, ${view.chrome.elev}, ${view.chrome.panel})`,
      display: "flex", flexDirection: "column", gap: 11,
    }}>
      <span style={{
        fontFamily: MONO, fontSize: 10, letterSpacing: ".14em",
        textTransform: "uppercase", color: view.chrome.faint,
      }}>★ Featured</span>
      <span style={{
        fontFamily: view.workTitleFont, fontStyle: "italic", fontWeight: 600,
        fontSize: view.narrow ? 24 : 31, lineHeight: 1.08, color: view.chrome.tx,
      }}>{work.title}</span>
      <span style={{
        fontFamily: SERIF, fontSize: 14.5, lineHeight: 1.55, fontWeight: 300,
        color: view.chrome.dim, maxWidth: "58ch",
      }}>{work.excerpt}</span>
      {state === "empty" ? null : (
        <span style={{
          position: "relative", display: "block",
          fontFamily: SERIF, fontSize: 14, lineHeight: 1.6, fontWeight: 300,
          color: view.chrome.faint, maxWidth: "62ch",
          maxHeight: "3.2em", overflow: "hidden",
        }}>{work.preview}</span>
      )}
      <span style={{
        fontSize: 11.5, color: view.chrome.faint, display: "flex", gap: 9,
        marginTop: 2,
      }}>Papers · 20 Jun 2026 · 7 min</span>
    </div>
  );
}

export function RdWorks({ view, state }) {
  return (
    <div data-specimen="works">
      <div style={{
        fontFamily: '"Cormorant Garamond", Georgia, serif',
        fontStyle: "italic", fontWeight: 600,
        fontSize: view.narrow ? 27 : 38, lineHeight: 1.05,
        color: view.chrome.tx, marginBottom: 16,
      }}>Works</div>
      {state === "empty" ? (
        <p style={{
          fontFamily: SERIF, fontSize: 14.5, color: view.chrome.dim,
          margin: 0, fontWeight: 300,
        }}>No works published yet.</p>
      ) : SPECIMEN.works.map((work, index) => (
        <div key={work.title} style={{
          padding: "16px 0",
          borderTop: index === 0 ? "none" : `1px solid ${view.chrome.line}`,
          display: "grid", gap: 7,
        }}>
          <div style={{
            fontFamily: MONO, fontSize: 10, letterSpacing: ".1em",
            textTransform: "uppercase", color: view.chrome.faint,
          }}>{work.topic} · 20 Jun 2026</div>
          <div style={{
            fontFamily: view.workTitleFont, fontStyle: "italic", fontWeight: 600,
            fontSize: view.narrow ? 21 : 24, lineHeight: 1.08, color: view.chrome.tx,
          }}>{work.title}</div>
          <div style={{
            fontSize: 11.5, color: view.chrome.faint,
          }}>{SPECIMEN.curatorName} · {work.minutes} min</div>
        </div>
      ))}
    </div>
  );
}

export function RdDiscussion({ view, state }) {
  const roles = view.discussionRoles;
  const empty = state === "empty" || state === "discussionEmpty";
  return (
    <div data-specimen="discussion" style={{
      border: `1px solid ${roles.lineStrong}`,
      borderRadius: 18,
      padding: view.narrow ? 16 : 24,
      background: view.discussionBed,
      color: roles.tx,
      display: "grid",
      gap: 16,
    }}>
      <div style={{
        display: "flex", justifyContent: "space-between", gap: 12,
        alignItems: "baseline",
      }}>
        <strong style={{
          fontFamily: view.workTitleFont, fontStyle: "italic",
          fontSize: view.narrow ? 23 : 28,
        }}>Discussion</strong>
        <span style={{ fontFamily: MONO, fontSize: 10, color: roles.faint }}>
          {empty ? "0 responses" : "2 threads"}
        </span>
      </div>
      <div style={{
        border: `1px solid ${roles.line}`,
        borderRadius: 12,
        padding: "12px 14px",
        color: roles.dim,
        fontFamily: SERIF,
        fontSize: 14,
      }}>Add a thoughtful response…</div>
      {empty ? (
        <span style={{ color: roles.dim, fontFamily: SERIF, fontStyle: "italic" }}>
          No responses yet.
        </span>
      ) : SPECIMEN.discussion.map((comment) => (
        <div key={comment.author} style={{
          borderTop: `1px solid ${roles.line}`, paddingTop: 14,
        }}>
          <div style={{ fontFamily: MONO, fontSize: 10, color: roles.faint }}>
            {comment.author} · recently
          </div>
          <p style={{ fontFamily: SERIF, fontSize: 14, lineHeight: 1.6, margin: "7px 0" }}>
            {comment.body}
          </p>
          {comment.reply ? (
            <div style={{
              marginLeft: 22, borderLeft: `2px solid ${roles.lineStrong}`,
              padding: "7px 12px", color: roles.dim, fontFamily: SERIF,
            }}>{comment.reply}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
