// READER — Reference Shelf over verse.library (editorial_journal.reader, P3).
//
// Renders the Verse Resource Library (scope_type=verse, scope_id=null) as a
// calm reference shelf. Access stays with Resource Core: this component only
// shows title/type/visibility and calls `onOpenResource(resource)` — the parent
// fetches a fresh signed/public access link at open time (getResourceAccess).
// No signed URL is ever rendered here, so a private/member resource can never
// leak to an unauthorized visitor through the shelf. Owner add/manage is routed
// to the existing Command Panel Resources section (the canonical resource UI).

import { useMemo, useState } from "react";
import {
  FileText, File, Link2, Newspaper, Image as ImageIcon, Plus, Lock, Users,
  Library, ExternalLink,
} from "lucide-react";

const TYPE_ICON = { pdf: FileText, file: File, link: Link2, text: Newspaper, image: ImageIcon };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "files", label: "PDFs & Files", types: ["pdf", "file", "image"] },
  { key: "links", label: "Source Links", types: ["link"] },
  { key: "notes", label: "Notes", types: ["text"] },
];

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

function VisibilityTag({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "owner_only" || v === "private") {
    return <span className="rd-vis private"><Lock size={12} strokeWidth={1.8} /> Private</span>;
  }
  if (v === "members" || v === "followers") {
    return <span className="rd-vis members"><Users size={12} strokeWidth={1.8} /> Members</span>;
  }
  return null;
}

function matchesFilter(resource, filterKey) {
  if (filterKey === "all") return true;
  const f = FILTERS.find((x) => x.key === filterKey);
  if (!f || !f.types) return true;
  return f.types.includes(resourceType(resource));
}

function ResourceRow({ resource, onOpen }) {
  const type = resourceType(resource);
  const Icon = TYPE_ICON[type] || File;
  const title = String(resource?.title || resource?.label || "Reference").trim();
  const desc = String(resource?.description || "").trim();
  return (
    <button type="button" className="rd-ref" onClick={() => onOpen && onOpen(resource)}>
      <span className={`ic ${type}`}><Icon size={18} strokeWidth={1.7} /></span>
      <span className="info">
        <span className="t">{title}</span>
        <span className="d">{desc || type.toUpperCase()}</span>
      </span>
      <span className="act">
        <VisibilityTag visibility={resource?.visibility} />
        <ExternalLink size={14} strokeWidth={1.7} style={{ color: "var(--rd-faint)" }} />
      </span>
    </button>
  );
}

// Compact rail preview — a few resources + a "view all" affordance.
export function ReferenceRailPreview({ resources = [], onOpen, onViewAll, limit = 4 }) {
  const shown = resources.slice(0, limit);
  return (
    <div data-role="reference-rail">
      <div className="rd-sec">
        <h2>References</h2>
        {resources.length > limit ? (
          <button type="button" className="more" onClick={() => onViewAll && onViewAll()}>
            View all ({resources.length})
          </button>
        ) : null}
      </div>
      {shown.length === 0 ? (
        <div className="rd-state">No references yet.</div>
      ) : (
        shown.map((r) => {
          const type = resourceType(r);
          const Icon = TYPE_ICON[type] || File;
          return (
            <button key={r.id} type="button" className="rd-railref" onClick={() => onOpen && onOpen(r)}>
              <span className={`ic ${type}`} style={{ color: "var(--rd-brass)" }}>
                <Icon size={15} strokeWidth={1.7} />
              </span>
              <span className="info">
                <span className="t">{String(r.title || r.label || "Reference").trim()}</span>
                <span className="ty">{type}</span>
              </span>
            </button>
          );
        })
      )}
    </div>
  );
}

export default function ReaderReferenceShelf({
  resources = [],
  loading = false,
  canManage = false,
  onOpenResource,
  onAddReference,
}) {
  const [filter, setFilter] = useState("all");
  const filtered = useMemo(
    () => resources.filter((r) => matchesFilter(r, filter)),
    [resources, filter]
  );

  return (
    <section className="rd-block" data-role="reference-shelf">
      <div className="rd-sec">
        <h2>Reference Shelf</h2>
        {canManage ? (
          <button type="button" className="more" onClick={() => onAddReference && onAddReference()}>
            <Plus size={13} strokeWidth={2} /> Add reference
          </button>
        ) : null}
      </div>

      <div className="rd-shelf-tabs" role="tablist" aria-label="Reference filters">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            className={`rd-shelf-tab${filter === f.key ? " on" : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading && resources.length === 0 ? (
        <div className="rd-state">Loading references…</div>
      ) : filtered.length === 0 ? (
        <div className="rd-empty">
          <div className="ei"><Library size={22} strokeWidth={1.6} /></div>
          {resources.length === 0 ? (
            <>
              <h3>{canManage ? "No references yet" : "No public references"}</h3>
              <p>
                {canManage
                  ? "Add PDFs, links, source files, or notes that support this archive."
                  : "No public references have been added yet."}
              </p>
              {canManage ? (
                <div className="acts">
                  <button type="button" className="rd-btn primary" onClick={() => onAddReference && onAddReference()}>
                    <Plus size={15} strokeWidth={2} /> Add reference
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <h3>Nothing in this filter</h3>
              <p>No references match this category yet.</p>
            </>
          )}
        </div>
      ) : (
        filtered.map((r) => <ResourceRow key={r.id} resource={r} onOpen={onOpenResource} />)
      )}
    </section>
  );
}
