// COLLECTION ATLAS — the ENTRY LEDGER: the dossier / catalogue record for one
// entry (replaces the generic social post focus). Enlarged plate on the left, a
// provenance record on the right, an attached-sources safe list, owner controls,
// and related entries from the same region.
//
// RESOURCE SAFETY: attached sources are only the resources Resource Core returned
// for THIS viewer (`attachedResources`). If the entry references more resource ids
// than the viewer can see, we show a neutral count — never a title, thumbnail, or
// signed URL for material the viewer can't access.

import { Ico, Stamp, Vis, resolveMediaUrl } from "./atlasKit.jsx";
import AtlasPlate from "./AtlasPlate.jsx";
import { ATLAS_SOURCE_META, formatCaptured } from "./collectionAtlasEntry.js";

function resType(r) {
  return String(r?.resource_type || r?.resourceType || "file").toLowerCase();
}
function resIcon(r) {
  const t = resType(r);
  if (t === "text") return "type";
  if (t === "link") return "link";
  if (t === "pdf") return "pdf";
  if (t === "image") return "image";
  return "file";
}

export default function AtlasEntryLedger({
  entry, region = {}, owner = false, canShare = false,
  attachedResources = [], related = [], regionFor,
  onBack, onOpen, onEdit, onTogglePin, onToggleFeature, onShare, onOpenSource,
}) {
  if (!entry) return null;
  const src = ATLAS_SOURCE_META[entry.sourceType] || ATLAS_SOURCE_META.other;
  const hasImg = entry.kind === "image" && !!entry.coverUrl;
  const isReference = entry.kind === "reference";
  const isVoice = entry.kind === "note" || entry.kind === "reference";
  const hiddenCount = Math.max(entry.resourceCount - attachedResources.length, 0);

  const record = [];
  record.push(["Region", (
    <span className="lnk" style={{ color: region.color }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: region.color, display: "inline-block" }} />
      {region.label || entry.sectionLabel}{region.band && region.band !== "—" ? ` · Band ${region.band}` : ""}
    </span>
  )]);
  record.push(["Source", <span><Stamp type={entry.sourceType} label={entry.sourceLabel || src.label} /></span>]);
  if (entry.sourceUrl) {
    record.push(["URL", (
      <a href={entry.sourceUrl} target="_blank" rel="noopener noreferrer">
        <Ico name="external" size={13} />{entry.sourceUrl.replace(/^https?:\/\//, "")}
      </a>
    )]);
  }
  if (entry.credit) record.push(["Credit", <span style={{ fontFamily: "var(--serif)", fontStyle: "italic" }}>{entry.credit}</span>]);
  if (entry.capturedAt) record.push(["Captured", <span style={{ fontFamily: "var(--mono)", fontSize: 12 }}>{formatCaptured(entry.capturedAt)}</span>]);
  if (entry.gridRef) record.push(["Grid", <span style={{ fontFamily: "var(--mono)", fontSize: 12 }}>{entry.gridRef}</span>]);
  if ((entry.tags || []).length) record.push(["Tags", <span>{entry.tags.map((t) => <span className="tag" key={t}>#{t}</span>)}</span>]);
  if (owner) record.push(["Visibility", <Vis kind={entry.visibility} />]);

  return (
    <div className="ca-ledger" data-role="entry-ledger">
      <div className="ca-lbar">
        <button type="button" className="ca-back" onClick={onBack}><Ico name="arrowL" size={15} />Back to atlas</button>
        <span style={{ flex: 1 }} />
        {owner ? (
          <>
            <button type="button" className="ca-ghostbtn" onClick={() => onEdit && onEdit(entry)}><Ico name="edit" size={13} />Edit</button>
            <button type="button" className={`ca-ghostbtn ${entry.pinned ? "on" : ""}`} onClick={() => onTogglePin && onTogglePin(entry)}><Ico name="pin" size={13} />{entry.pinned ? "Pinned" : "Pin"}</button>
            <button type="button" className={`ca-ghostbtn ${entry.featured ? "on" : ""}`} onClick={() => onToggleFeature && onToggleFeature(entry)}><Ico name="star" size={13} />{entry.featured ? "Featured" : "Feature"}</button>
          </>
        ) : null}
        {canShare ? <button type="button" className="ca-ghostbtn" onClick={() => onShare && onShare(entry)}><Ico name="share" size={13} />Share</button> : null}
      </div>

      <div className="ca-lgrid">
        <div className="ca-lplate" style={{ "--regc": region.color }}>
          {entry.pinned ? <span className="ca-pin" aria-hidden="true"><Ico name="pin" size={17} /></span> : null}
          {hasImg ? (
            <div className="lwell"><img className="art" src={resolveMediaUrl(entry.coverUrl)} alt={entry.title} /></div>
          ) : isReference ? (
            <div className="lnote big" style={{ fontStyle: "italic" }}>“{entry.title}”</div>
          ) : entry.note ? (
            <div className="lnote big">{entry.note}</div>
          ) : (
            <div className="lnote big" style={{ color: "var(--inkDim)" }}>{entry.title}</div>
          )}
          <div className="lstamp">
            <Stamp type={entry.sourceType} label={entry.sourceLabel || src.label} />
            {entry.resourceCount > 0 ? <span className="ca-inkbtn" style={{ cursor: "default" }}><Ico name="paperclip" size={12} />{entry.resourceCount} attached</span> : null}
          </div>
        </div>

        <div className="ca-lside">
          <span className="sect"><Ico name="mapPin" size={12} />{region.label || entry.sectionLabel}</span>
          <h1>{entry.title}</h1>
          {entry.note && !isVoice ? <p className="lnote-r">{entry.note}</p> : null}
          {isReference && entry.note ? <p className="lnote-r">{entry.note}</p> : null}

          <div className="ca-record">
            {record.map((r, i) => (
              <div className="ca-rrow" key={i}><div className="k">{r[0]}</div><div className="v">{r[1]}</div></div>
            ))}
          </div>

          {(attachedResources.length > 0 || hiddenCount > 0) ? (
            <div className="ca-lattach">
              <div className="h">Attached sources · {entry.resourceCount}</div>
              {attachedResources.map((r) => (
                <button type="button" key={r.id} className="ca-src" style={{ background: "var(--panel)" }} onClick={() => onOpenSource && onOpenSource(r)}>
                  <span className={`ic ${resType(r) === "text" ? "note" : resType(r)}`}><Ico name={resIcon(r)} size={15} /></span>
                  <div className="info">
                    <div className="t">{String(r.title || r.label || "Source").trim()}</div>
                    <div className="m"><span>{resType(r).toUpperCase()}</span></div>
                  </div>
                </button>
              ))}
              {hiddenCount > 0 ? (
                <div className="ca-src static locked">
                  <span className="ic"><Ico name="lock" size={15} /></span>
                  <div className="info">
                    <div className="t" style={{ color: "var(--dim)" }}>{hiddenCount} more source{hiddenCount === 1 ? "" : "s"}</div>
                    <div className="m">Available to people with access</div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="ca-lacts">
            {canShare ? (
              <button type="button" className="ca-btn primary sm" onClick={() => onShare && onShare(entry)}><Ico name="share" size={14} />Share entry</button>
            ) : (
              <span className="ca-btn sm" style={{ opacity: 0.7 }}><Ico name="lock" size={13} />Not publicly shareable</span>
            )}
            {entry.sourceUrl ? (
              <a className="ca-btn sm" href={entry.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}><Ico name="external" size={13} />Open source</a>
            ) : null}
          </div>
        </div>
      </div>

      {related.length > 0 ? (
        <div className="ca-related">
          <div className="h"><Ico name="route" size={13} />More from {region.label || entry.sectionLabel}</div>
          <div className="ca-relrail">
            {related.map((r) => <AtlasPlate key={r.id} entry={r} region={regionFor ? regionFor(r) : region} onOpen={onOpen} inLane />)}
          </div>
        </div>
      ) : null}
    </div>
  );
}
