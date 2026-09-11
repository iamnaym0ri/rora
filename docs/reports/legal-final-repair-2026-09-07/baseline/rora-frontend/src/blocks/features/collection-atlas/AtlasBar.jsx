// COLLECTION ATLAS — the top ATLAS BAR: masthead (identity) + a view legend
// (Atlas · Sections · Sources · Setup). The legend reads as a cartographic key,
// not a tab strip.

import { Ico } from "./atlasKit.jsx";

export default function AtlasBar({
  title, recipeLabel = "Collection Atlas", variantLabel, ownerName,
  view, setView, owner = false, canManage = false, canSeeSources = true,
  sectionCount = 0, sourceCount = 0, updatedLabel, onCompose, onShare,
}) {
  const views = [
    { k: "atlas", label: "Atlas", ico: "map" },
    { k: "sections", label: "Sections", ico: "grid", ct: sectionCount },
  ];
  if (canSeeSources) views.push({ k: "sources", label: "Sources", ico: "drawer", ct: sourceCount });
  if (owner || canManage) views.push({ k: "setup", label: "Setup", ico: "compass" });

  return (
    <header className="ca-atlasbar" data-role="atlas-bar">
      <div className="ca-abrow">
        <span className="mk"><Ico name="compass" size={17} /></span>
        <div className="id">
          <div className="nm">{title}</div>
          <div className="rl">
            <span>{recipeLabel}</span>
            {variantLabel ? <><span>·</span><span>{variantLabel}</span></> : null}
            {ownerName ? <><span>·</span><span>by {ownerName}</span></> : null}
          </div>
        </div>
        <div className="abacts">
          {canManage ? (
            <button type="button" className="ca-btn primary sm" onClick={onCompose} aria-label="Add entry" title="Add entry"><Ico name="plus" size={14} /><span className="lab">Add entry</span></button>
          ) : null}
          <button type="button" className="ca-ghostbtn" onClick={onShare} aria-label="Share atlas" title="Share atlas"><Ico name="share" size={13} /><span className="lab">Share atlas</span></button>
        </div>
      </div>
      <div className="ca-legend">
        {views.map((v) => (
          <button key={v.k} type="button" className={view === v.k ? "on" : ""} onClick={() => setView(v.k)}>
            <Ico name={v.ico} size={14} />{v.label}{v.ct ? <span className="ct">{v.ct}</span> : null}
          </button>
        ))}
        <span className="sp">
          <span className="compass"><Ico name="crosshair" size={12} style={{ color: "var(--atlas)" }} />N{updatedLabel ? ` · ${updatedLabel}` : ""}</span>
        </span>
      </div>
    </header>
  );
}
