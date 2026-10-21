// SHOWCASE — Materials / Press Kit shelf over verse.library (Phase 3).
//
// Renders the Verse Resource Library (scope_type=verse, scope_id=null) as the
// wall's materials shelf — press notes, lookbook files, portfolio links, credit
// notes. Access stays with Resource Core: this component only shows
// title/type/visibility and calls `onOpenResource(resource)`; the parent fetches
// a fresh signed/public access link at open time (getResourceAccess). No signed
// URL is ever rendered here, so a private/member material can never leak to an
// unauthorized visitor through the shelf. Owner add/manage routes to the
// existing Command Panel Resources section (the canonical resource UI).
//
// PHASE 0 WATCH ITEM: the scope is verse.library — scope_type="verse" with a
// NULL scope_id. The resource client is given { scope_type: "verse" } only (no
// scope_id key at all), so the shared helper never serializes a null scope_id as
// the string "null". See ShowcaseWallBlock.fetchResources.

import { useMemo, useState } from "react";
import {
  FileText, File, Link2, Newspaper, Image as ImageIcon, Plus, Lock, Users,
  FolderOpen, ExternalLink, ChevronRight,
} from "lucide-react";

const TYPE_ICON = { pdf: FileText, file: File, link: Link2, text: Newspaper, image: ImageIcon };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "files", label: "Files & PDFs", types: ["pdf", "file", "image"] },
  { key: "links", label: "Links", types: ["link"] },
  { key: "notes", label: "Notes", types: ["text"] },
];

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

function VisibilityTag({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "owner_only" || v === "private") {
    return <span className="sw-vis private"><Lock size={12} strokeWidth={1.8} /> Private</span>;
  }
  if (v === "members" || v === "followers") {
    return <span className="sw-vis members"><Users size={12} strokeWidth={1.8} /> Members</span>;
  }
  return null;
}

function matchesFilter(resource, filterKey) {
  if (filterKey === "all") return true;
  const f = FILTERS.find((x) => x.key === filterKey);
  if (!f || !f.types) return true;
  return f.types.includes(resourceType(resource));
}

function MaterialRow({ resource, onOpen, locked }) {
  const type = resourceType(resource);
  const Icon = TYPE_ICON[type] || File;
  const title = String(resource?.title || resource?.label || "Material").trim();
  const desc = String(resource?.description || "").trim();
  return (
    <button type="button" className={`sw-mat${locked ? " locked" : ""}`} onClick={() => onOpen && onOpen(resource)}>
      <span className={`ic ${type}`}><Icon size={18} strokeWidth={1.7} /></span>
      <span className="info">
        <span className="t">{title} <VisibilityTag visibility={resource?.visibility} /></span>
        <span className="d">{desc || type.toUpperCase()}</span>
      </span>
      <span className="act">
        <ExternalLink size={14} strokeWidth={1.7} style={{ color: "var(--faint)" }} />
      </span>
    </button>
  );
}

// Compact rail preview — a few materials + a "view all" affordance (used on the
// wall home rail).
export function MaterialsRailPreview({ resources = [], label = "Materials", onOpen, onViewAll, limit = 4 }) {
  const shown = resources.slice(0, limit);
  return (
    <div data-role="materials-rail">
      <div className="sw-sec">
        <h2>{label}</h2>
        {resources.length > limit ? (
          <button type="button" className="more sw-material-utility" aria-label={`View all materials (${resources.length})`} onClick={() => onViewAll && onViewAll()}>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {shown.length === 0 ? (
        <div className="sw-state">No materials yet.</div>
      ) : (
        shown.map((r) => {
          const type = resourceType(r);
          const Icon = TYPE_ICON[type] || File;
          return (
            <button key={r.id} type="button" className="sw-railmat" onClick={() => onOpen && onOpen(r)}>
              <span className={`ic ${type}`}><Icon size={15} strokeWidth={1.7} /></span>
              <span className="info">
                <span className="t">{String(r.title || r.label || "Material").trim()}</span>
                <span className="ty">{type}</span>
              </span>
            </button>
          );
        })
      )}
    </div>
  );
}

export default function ShowcaseMaterialsShelf({
  resources = [],
  loading = false,
  canManage = false,
  label = "Materials",
  onOpenResource,
  onAddMaterial,
}) {
  const [filter, setFilter] = useState("all");
  const filtered = useMemo(
    () => resources.filter((r) => matchesFilter(r, filter)),
    [resources, filter]
  );

  return (
    <section className="sw-block" data-role="materials-shelf">
      <div className="sw-sec">
        <h2>{label}</h2>
        {canManage ? (
          <button type="button" className="more sw-material-utility" aria-label="Add material" onClick={() => onAddMaterial && onAddMaterial()}>
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="sw-shelf-tabs" role="tablist" aria-label="Material filters">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            className={`sw-shelf-tab${filter === f.key ? " on" : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading && resources.length === 0 ? (
        <div className="sw-state">Loading {label.toLowerCase()}…</div>
      ) : filtered.length === 0 ? (
        <div className="sw-empty">
          <div className="ei"><FolderOpen size={22} strokeWidth={1.6} /></div>
          {resources.length === 0 ? (
            <>
              <h3>{canManage ? "No materials yet" : "No public materials"}</h3>
              <p>
                {canManage
                  ? "Add a statement, press kit, process note, PDF, link, or credit file."
                  : "No public materials have been added yet."}
              </p>
              {canManage ? (
                <div className="acts">
                  <button type="button" className="sw-btn primary sw-material-utility" aria-label="Add material" onClick={() => onAddMaterial && onAddMaterial()}>
                    <Plus size={20} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <h3>Nothing in this filter</h3>
              <p>No materials match this category yet.</p>
            </>
          )}
        </div>
      ) : (
        filtered.map((r) => <MaterialRow key={r.id} resource={r} onOpen={onOpenResource} />)
      )}
    </section>
  );
}
