// COLLECTION ATLAS — the SECTION MAP (regions as an atlas legend, not filter
// chips) plus the sub-filter band, the mobile region switcher, the featured
// KEYSTONE, the PINNED lane, and the worktable grid of index plates.

import AtlasPlate from "./AtlasPlate.jsx";
import { Ico, GridRef, Stamp, resolveMediaUrl } from "./atlasKit.jsx";
import { ATLAS_SOURCE_META } from "./collectionAtlasEntry.js";

// desktop legend — regions read across the top as a cartographic key
export function SectionMap({ regions, active, onPick, owner, onManage }) {
  const list = Array.isArray(regions) ? regions : [];
  return (
    <div className="ca-mapwrap">
      <div className="ca-maphead">
        <span className="t">Section map</span>
        <span className="sub">/ {Math.max(list.length - 1, 0)} region{list.length - 1 === 1 ? "" : "s"} · a legend, not a filter</span>
        {owner ? <button type="button" className="manage" onClick={onManage}><Ico name="edit" size={12} />Manage sections</button> : null}
      </div>
      <div className="ca-map">
        {list.map((r) => (
          <button
            key={r.key}
            type="button"
            className={`ca-region ${active === r.key ? "on" : ""} ${r.key === "all" ? "all" : ""}`}
            style={{ "--regc": r.color }}
            onClick={() => onPick && onPick(r.key)}
          >
            <div className="rr"><span>BAND {r.band}</span><span>{r.key === "all" ? "ATLAS" : "REGION"}</span></div>
            <div className="rn">{r.label}</div>
            <div className="rc">{r.count} {r.count === 1 ? "entry" : "entries"}</div>
            <span className="glyph"><Ico name={r.glyph} size={20} /></span>
          </button>
        ))}
      </div>
    </div>
  );
}

// sub-filters within a region (All / Pinned / Featured + tags)
export function SubFilter({ sub, onSub, tag, onTag, tags = [] }) {
  return (
    <div className="ca-subfilter">
      {["All", "Pinned", "Featured"].map((s) => (
        <button key={s} type="button" className={`ca-fchip ${sub === s ? "on" : ""}`} onClick={() => onSub(s)}>
          {s === "Pinned" ? <Ico name="pin" size={11} /> : null}
          {s === "Featured" ? <Ico name="star" size={11} /> : null}
          {s}
        </button>
      ))}
      {tags.length ? (
        <>
          <span className="divx" />
          <span className="tglabel">Tags</span>
          {tags.slice(0, 12).map((t) => (
            <button
              key={t.tag}
              type="button"
              className={`ca-fchip tag ${tag === t.tag ? "on" : ""}`}
              onClick={() => onTag(tag === t.tag ? null : t.tag)}
            >
              #{t.tag}<span className="ct">{t.count}</span>
            </button>
          ))}
        </>
      ) : null}
    </div>
  );
}

// phone: regions as a scrollable chip band (sticky section switcher)
export function MobileSections({ regions, active, onPick }) {
  return (
    <div className="ca-subfilter" style={{ marginBottom: 16 }}>
      {(regions || []).map((r) => (
        <button key={r.key} type="button" className={`ca-fchip ${active === r.key ? "on" : ""}`} onClick={() => onPick(r.key)}>
          {r.key !== "all" ? <span style={{ width: 7, height: 7, borderRadius: "50%", background: r.color, display: "inline-block", flex: "none" }} /> : null}
          {r.label}<span className="ct">{r.count}</span>
        </button>
      ))}
    </div>
  );
}

// the featured KEYSTONE — a large plate heading the atlas
export function Keystone({ entry, region = {}, onOpen, onShare, canShare }) {
  if (!entry) return null;
  const src = ATLAS_SOURCE_META[entry.sourceType] || ATLAS_SOURCE_META.other;
  const hasImg = entry.kind === "image" && !!entry.coverUrl;
  return (
    <div
      className="ca-keystone"
      role="button"
      tabIndex={0}
      style={{ "--regc": region.color }}
      onClick={() => onOpen && onOpen(entry)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen && onOpen(entry); } }}
    >
      <div className="pic">
        {hasImg ? (
          <div className="art" style={{ backgroundImage: `url(${resolveMediaUrl(entry.coverUrl)})` }} />
        ) : (
          <div className="noart"><Ico name={src.icon} size={40} /></div>
        )}
        <div className="well-cnr"><Stamp type={entry.sourceType} label={entry.sourceLabel || src.label} /></div>
      </div>
      <div className="kb">
        <span className="kmk"><Ico name="star" size={11} />Keystone entry · the atlas opens here</span>
        <h3>{entry.title}</h3>
        {entry.note ? <p className="note">{entry.note}</p> : null}
        <div className="kmeta">
          <span className="sect"><span className="dotc" style={{ background: region.color }} /> {region.label || entry.sectionLabel}</span>
          <GridRef>{entry.gridRef}</GridRef>
          {entry.credit ? <span className="credit">{entry.credit}</span> : null}
        </div>
        <div className="acts">
          <span className="ca-btn primary sm"><Ico name="maximize" size={14} />Open entry</span>
          {canShare && onShare ? (
            <span
              className="ca-inkbtn"
              role="button"
              tabIndex={0}
              onClick={(e) => { e.stopPropagation(); onShare(entry); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onShare(entry); } }}
            >
              <Ico name="share" size={13} />Share
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// the pinned evidence lane — a horizontal rail of pinned plates
export function PinnedLane({ entries, regionFor, onOpen }) {
  const items = Array.isArray(entries) ? entries : [];
  if (!items.length) return null;
  return (
    <div className="ca-lane">
      <div className="lh">
        <span className="t"><Ico name="pin" size={12} />Pinned evidence</span>
        <span className="c">{items.length} held to the top</span>
      </div>
      <div className="ca-lanerail">
        {items.map((e) => <AtlasPlate key={e.id} entry={e} region={regionFor(e)} onOpen={onOpen} inLane />)}
      </div>
    </div>
  );
}

// the worktable grid (CSS columns masonry)
export function Worktable({ entries, regionFor, owner, onOpen }) {
  return (
    <div className="ca-worktable">
      {(entries || []).map((e) => <AtlasPlate key={e.id} entry={e} region={regionFor(e)} owner={owner} onOpen={onOpen} />)}
    </div>
  );
}
