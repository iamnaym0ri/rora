// COLLECTION ATLAS — the INDEX PLATE, the signature object of the world.
//
// A cream vellum card on the dark felt table. It branches by entry KIND so text /
// link / file / reference entries look INTENTIONAL, never a broken image well — the
// distinctiveness test: the plate still reads with every image removed.

import { Ico, GridRef, Stamp, resolveMediaUrl } from "./atlasKit.jsx";
import { ATLAS_SOURCE_META } from "./collectionAtlasEntry.js";

function CornerBadge({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "private" || v === "owner_only") {
    return <span className="ca-corner private"><Ico name="lock" size={9} />Private</span>;
  }
  if (v === "members" || v === "followers") {
    return <span className="ca-corner members"><Ico name="users" size={9} />Members</span>;
  }
  return null;
}

export default function AtlasPlate({ entry, region = {}, owner = false, inLane = false, onOpen }) {
  if (!entry) return null;
  const src = ATLAS_SOURCE_META[entry.sourceType] || ATLAS_SOURCE_META.other;
  const stampLabel = entry.sourceLabel || src.label;
  const hasImg = entry.kind === "image" && !!entry.coverUrl;
  const isReference = entry.kind === "reference";
  const regionColor = region.color || "var(--atlasPaper)";

  return (
    <button
      type="button"
      className={`ca-plate ${hasImg ? "" : "noimg"} ${entry.pinned ? "pinned" : ""}`}
      style={{ "--regc": regionColor }}
      onClick={() => onOpen && onOpen(entry)}
    >
      {entry.pinned ? <span className="ca-pin" aria-hidden="true"><Ico name="pin" size={17} /></span> : null}
      {entry.featured && !inLane ? <span className="ca-key"><Ico name="star" size={9} />Keystone</span> : null}

      {hasImg ? (
        <div className="well">
          <img className="art" src={resolveMediaUrl(entry.coverUrl)} alt={entry.title} loading="lazy" />
          <div className="cnr">
            <Stamp type={entry.sourceType} label={stampLabel} />
          </div>
          {owner && entry.visibility !== "public" ? (
            <div style={{ position: "absolute", top: 7, right: 7 }}>
              <CornerBadge visibility={entry.visibility} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="pb">
        <div className="prow">
          <span className="sect">
            <span className="dotc" style={{ background: regionColor }} />
            {region.label || entry.sectionLabel}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "none" }}>
            {owner && !hasImg && entry.visibility !== "public" ? (
              <span className={`ca-vis ${entry.visibility === "private" || entry.visibility === "owner_only" ? "private" : "members"}`}>
                <Ico name={entry.visibility === "private" || entry.visibility === "owner_only" ? "lock" : "users"} size={10} />
              </span>
            ) : null}
            <GridRef>{entry.gridRef}</GridRef>
          </div>
        </div>

        {isReference ? <div className="quotemk">“{entry.title}”</div> : <div className="t">{entry.title}</div>}
        {entry.note ? <p className="note" style={isReference ? { marginTop: 9 } : undefined}>{entry.note}</p> : null}

        <div className="pmeta">
          {!hasImg ? <Stamp type={entry.sourceType} label={stampLabel} /> : null}
          {entry.kind === "link" && entry.sourceUrl ? (
            <span className="tag" style={{ borderBottom: "none", color: "var(--slate)", display: "inline-flex", alignItems: "center" }}>
              <Ico name="external" size={10} />
            </span>
          ) : null}
          {(entry.tags || []).length ? (
            <div className="taglist">
              {(entry.tags || []).slice(0, 3).map((t) => <span className="tag" key={t}>#{t}</span>)}
            </div>
          ) : null}
        </div>

        {entry.credit || entry.resourceCount > 0 ? (
          <div className="pfoot">
            {entry.credit ? <span className="credit">{entry.credit}</span> : null}
            <span style={{ flex: 1 }} />
            {entry.resourceCount > 0 ? (
              <span className="attach"><Ico name="paperclip" size={11} />{entry.resourceCount}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </button>
  );
}
