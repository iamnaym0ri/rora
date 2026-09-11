// COLLECTION ATLAS — the SOURCE CABINET: verse.library (Resource Core) rendered
// as a card-catalogue drawer. Right rail on desktop, full view on the Sources
// tab, bottom sheet on phone. NEVER a file manager — a quiet source cabinet.
//
// RESOURCE SAFETY: this component only ever shows title / type / visibility that
// Resource Core already returned for the current viewer. It renders NO signed
// URL, storage key, or private body. Opening is delegated to the parent
// (onOpen → getResourceAccess re-fetched fresh at click). If Resource Core did
// not return a private resource for this viewer, it simply isn't in `resources`,
// so there is no gap to leak.

import { useMemo, useState } from "react";
import { Ico } from "./atlasKit.jsx";

const TABS = [
  { key: "All", types: null },
  { key: "Notes", types: ["text"] },
  { key: "Links", types: ["link"] },
  { key: "Files", types: ["file", "pdf"] },
  { key: "Images", types: ["image"] },
];

function resType(r) {
  return String(r?.resource_type || r?.resourceType || "file").toLowerCase();
}
function resIconName(r) {
  const t = resType(r);
  if (t === "text") return "type";
  if (t === "link") return "link";
  if (t === "pdf") return "pdf";
  if (t === "image") return "image";
  return "file";
}
function typeLabel(r) {
  const t = resType(r);
  return { text: "Note", link: "Link", pdf: "PDF", image: "Image", file: "File" }[t] || "Source";
}
function VisMark({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "owner_only" || v === "private") return <span className="lockmk"><Ico name="lock" size={12} /></span>;
  if (v === "members") return <span className="lockmk" style={{ color: "var(--members)" }}><Ico name="users" size={12} /></span>;
  return null;
}

function SourceRow({ resource, onOpen }) {
  const t = resType(resource);
  const title = String(resource?.title || resource?.label || "Source").trim();
  const desc = String(resource?.description || "").trim();
  return (
    <button type="button" className="ca-src" onClick={() => onOpen && onOpen(resource)}>
      <span className={`ic ${t === "text" ? "note" : t}`}><Ico name={resIconName(resource)} size={15} /></span>
      <div className="info">
        <div className="t">{title}</div>
        <div className="m">
          <span>{typeLabel(resource)}</span>
          {desc ? <><span>·</span><span>{desc.slice(0, 60)}</span></> : null}
        </div>
      </div>
      <VisMark visibility={resource?.visibility} />
    </button>
  );
}

function filterResources(resources, tabKey) {
  const tab = TABS.find((x) => x.key === tabKey);
  if (!tab || !tab.types) return resources;
  return resources.filter((r) => tab.types.includes(resType(r)));
}

export default function AtlasSourceCabinet({
  resources = [], loading = false, error = "", owner = false, libraryLabel = "Sources",
  expanded = false, onOpen, onAdd,
}) {
  const [tab, setTab] = useState("All");
  const list = useMemo(() => filterResources(resources, tab), [resources, tab]);

  return (
    <aside className={`ca-drawer ${expanded ? "" : "rail"}`} style={expanded ? { width: "100%", border: "1px solid var(--line)", borderRadius: 14 } : undefined}>
      <div className="dh">
        <div className="t">
          <Ico name="drawer" size={13} />{libraryLabel}
          {owner ? <button type="button" className="add" onClick={onAdd} aria-label="Add source"><Ico name="plus" size={14} /></button> : null}
        </div>
        <div className="sub">Supporting material — opened safely through Resource Core.</div>
      </div>
      <div className="dtabs">
        {TABS.map((t) => <button key={t.key} type="button" className={`dtab ${tab === t.key ? "on" : ""}`} onClick={() => setTab(t.key)}>{t.key}</button>)}
      </div>
      <div className="dlist">
        {loading && resources.length === 0 ? (
          <div className="dempty">Opening the source cabinet…</div>
        ) : error ? (
          <div className="dempty">{error}</div>
        ) : list.length === 0 ? (
          <div className="dempty">{resources.length === 0 ? (owner ? "No sources yet. Add a note, link, or file to back the atlas." : "No shared sources yet.") : "Nothing in this drawer."}</div>
        ) : (
          list.map((r) => <SourceRow key={r.id} resource={r} onOpen={onOpen} />)
        )}
      </div>
      {owner ? (
        <div className="dfoot">
          <Ico name="shield" size={13} style={{ color: "var(--atlas)", flex: "none" }} />
          <span>Signed URLs are never shown here. Files open only through gated access.</span>
        </div>
      ) : null}
    </aside>
  );
}
