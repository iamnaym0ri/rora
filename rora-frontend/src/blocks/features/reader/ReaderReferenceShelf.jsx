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
  Library, ExternalLink, Loader2, TriangleAlert, RotateCcw,
} from "lucide-react";
// Track A / A2a — outreach draft preview mode (null outside a preview).
import { useDraftPreview } from "../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../draftPreview/DraftPlaceholder.jsx";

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

// Title and description are separate block roles with their own wrapping
// policy, and the button carries the complete accessible name even when the
// visible title is clamped, so a long label can neither collide nor be lost.
function ResourceRow({ resource, onOpen }) {
  const type = resourceType(resource);
  const Icon = TYPE_ICON[type] || File;
  const title = String(resource?.title || resource?.label || "Reference").trim();
  const desc = String(resource?.description || "").trim();
  return (
    <button type="button" className="rd-ref" aria-label={desc ? `${title} — ${desc}` : title}
      onClick={() => onOpen && onOpen(resource)}>
      <span className={`ic ${type}`} aria-hidden="true"><Icon size={18} strokeWidth={1.7} /></span>
      <span className="info">
        <span className="t">{title}</span>
        <span className="d">{desc || type.toUpperCase()}</span>
      </span>
      <span className="act">
        <VisibilityTag visibility={resource?.visibility} />
        <ExternalLink size={14} strokeWidth={1.7} aria-hidden="true" />
      </span>
    </button>
  );
}

function ShelfFailure({ message, onRetry, retrying, stale = false }) {
  return (
    <div className="rd-scoped-error" role="group"
      aria-label={stale ? "Showing the references loaded earlier" : "References could not be loaded"}>
      <span className="ic" aria-hidden="true"><TriangleAlert size={16} strokeWidth={1.9} /></span>
      <div className="tx">
        <b>{stale ? "Showing the references loaded earlier" : "References could not be loaded"}</b>
        <p>{message}</p>
      </div>
      {onRetry ? (
        <button type="button" className="rd-btn sm" onClick={onRetry} disabled={retrying} aria-busy={retrying || undefined}>
          {retrying ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : <RotateCcw size={18} className="rd-phone-icon" aria-hidden="true" />}
          <span className="rd-utility-label">{retrying ? "Retrying…" : "Try again"}</span>
        </button>
      ) : null}
    </div>
  );
}

// Compact rail preview — a few resources + a "view all" affordance.
export function ReferenceRailPreview({
  resources = [], state = "ready", errorMessage = "", onRetry, retrying = false,
  onOpen, onViewAll, limit = 4,
}) {
  const shown = resources.slice(0, limit);
  const known = state !== "loading" && state !== "failed";
  const preview = useDraftPreview();
  if (preview) {
    return (
      <div data-role="reference-rail" data-state="preview">
        <div className="rd-sec"><h2>References</h2></div>
        <DraftPlaceholder kind="reader-references" compact>{preview.copy.references}</DraftPlaceholder>
      </div>
    );
  }
  return (
    <div data-role="reference-rail" data-state={state}>
      <div className="rd-sec">
        <h2>References</h2>
        {known && resources.length > limit ? (
          <button type="button" className="more" onClick={() => onViewAll && onViewAll()}>
            View all ({resources.length})
          </button>
        ) : null}
      </div>
      {state === "loading" ? (
        <div className="rd-railskel" aria-hidden="true">
          <div className="rd-skel line md" /><div className="rd-skel line sm" /><div className="rd-skel line md" />
        </div>
      ) : state === "failed" ? (
        <ShelfFailure message={errorMessage} onRetry={onRetry} retrying={retrying} />
      ) : (
        <>
          {state === "stale" || state === "stale-empty" ? (
            <ShelfFailure message={errorMessage} onRetry={onRetry} retrying={retrying} stale />
          ) : null}
          {shown.length === 0 ? (
            <p className="rd-state">No references have been added yet.</p>
          ) : (
            shown.map((r) => {
              const type = resourceType(r);
              const Icon = TYPE_ICON[type] || File;
              const title = String(r.title || r.label || "Reference").trim();
              return (
                <button key={r.id} type="button" className="rd-railref" aria-label={`${title} — ${type}`}
                  onClick={() => onOpen && onOpen(r)}>
                  <span className={`ic ${type}`} aria-hidden="true"><Icon size={15} strokeWidth={1.7} /></span>
                  <span className="info">
                    <span className="t">{title}</span>
                    <span className="ty">{type}</span>
                  </span>
                </button>
              );
            })
          )}
        </>
      )}
    </div>
  );
}

export default function ReaderReferenceShelf({
  resources = [],
  state = "ready",
  errorMessage = "",
  onRetry,
  retrying = false,
  canManage = false,
  onOpenResource,
  onAddReference,
}) {
  const [filter, setFilter] = useState("all");
  const filtered = useMemo(
    () => resources.filter((r) => matchesFilter(r, filter)),
    [resources, filter]
  );
  const preview = useDraftPreview();
  if (preview) {
    // The shelf's own structure — its heading and its kinds — with the
    // references themselves as a placeholder.
    return (
      <section className="rd-block" data-role="reference-shelf" data-state="preview">
        <div className="rd-sec"><h2>Reference Shelf</h2></div>
        <div className="rd-shelf-tabs" role="group" aria-label="Kinds of reference">
          {FILTERS.map((f) => (
            <span key={f.key} className={`rd-shelf-tab${f.key === "all" ? " on" : ""}`}>{f.label}</span>
          ))}
        </div>
        <DraftPlaceholder kind="reader-references">{preview.copy.references}</DraftPlaceholder>
      </section>
    );
  }

  return (
    <section className="rd-block" data-role="reference-shelf" data-state={state}>
      <div className="rd-sec">
        <h2>Reference Shelf</h2>
        {canManage ? (
          <button type="button" className="more" onClick={() => onAddReference && onAddReference()}>
            <Plus size={13} strokeWidth={2} aria-hidden="true" /><span className="rd-utility-label">Add reference</span>
          </button>
        ) : null}
      </div>

      {/* A filter group, not a tab set: there is one list and no tabpanel, so
          toggle-button semantics describe what these controls actually do. */}
      <div className="rd-shelf-tabs" role="group" aria-label="Filter references by kind">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            className={`rd-shelf-tab${filter === f.key ? " on" : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {state === "loading" ? (
        <div className="rd-shelfskel" aria-hidden="true">
          <div className="rd-skel row" /><div className="rd-skel row" /><div className="rd-skel row" />
        </div>
      ) : state === "failed" ? (
        <ShelfFailure message={errorMessage} onRetry={onRetry} retrying={retrying} />
      ) : filtered.length === 0 ? (
        <div className="rd-empty">
          {state === "stale" || state === "stale-empty" ? (
            <ShelfFailure message={errorMessage} onRetry={onRetry} retrying={retrying} stale />
          ) : null}
          <div className="ei" aria-hidden="true"><Library size={22} strokeWidth={1.6} /></div>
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
                    <Plus size={15} strokeWidth={2} /><span className="rd-utility-label">Add reference</span>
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
        <>
          {state === "stale" ? (
            <ShelfFailure message={errorMessage} onRetry={onRetry} retrying={retrying} stale />
          ) : null}
          {filtered.map((r) => <ResourceRow key={r.id} resource={r} onOpen={onOpenResource} />)}
        </>
      )}
    </section>
  );
}
