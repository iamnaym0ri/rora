// DISCOVERY LOOP — the MEDIA DETAIL view. Opens from a tile click or a
// focusPostId share landing. A two-pane framed view: the media STAGE on the
// left (or a text-first screen card), a metadata PANEL on the right with author,
// caption, prompt/drop, tags, source/credit, visible signal counts, the safe
// share/report actions, and the RESOURCE SHELF (Resource Core, IDs-only, opened
// through gated access at click time — never a signed URL rendered from
// metadata).

import { useState } from "react";
import { DL_SOURCE_META, formatCaptured, relativeAge } from "./discoveryLoopPost.js";
import { Ico, MediaBadge, SourceMark, Vis, Signals, resolveMediaUrl } from "./discoveryLoopKit.jsx";

function resType(r) { return String(r?.resource_type || r?.resourceType || "file").toLowerCase(); }
function resIcon(type) {
  switch (type) {
    case "link": return "link";
    case "text": return "type";
    case "image": return "image";
    case "pdf": return "pdf";
    default: return "file";
  }
}

export default function DiscoveryLoopDetail({
  signal,
  owner = false,
  attachedResources = [],
  resourceIdsCount = 0,
  related = [],
  onBack,
  onOpen,
  onEdit,
  onTogglePin,
  onToggleFeature,
  onShare,
  onReport,
  onOpenResource,
  onLike,
  onSave,
  onHide,
  onNotInterested,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  if (!signal) return null;
  const s = signal;
  const cover = s.coverUrl ? resolveMediaUrl(s.coverUrl) : "";
  const showImg = s.hasMedia && cover && !imgFailed;
  const isVideo = s.mediaType === "video";
  const canShare = String(s.visibility || "public").toLowerCase() === "public";
  const age = relativeAge(s.capturedAt || s.createdAt);
  // How many attached resources the backend actually released to this viewer vs.
  // how many the post references — the gap is private/unavailable material.
  const shownCount = attachedResources.length;
  const hiddenCount = Math.max(resourceIdsCount - shownCount, 0);

  return (
    <div className="dl-detail" data-role="dl-detail">
      <div className={`stage ${showImg ? "" : "textfirst"}`}>
        {showImg ? (
          <>
            <img src={cover} alt={s.title || s.caption || "Media"} loading="eager" onError={() => setImgFailed(true)} />
            {isVideo ? <div className="dl-play"><Ico name="play" size={22} /></div> : null}
          </>
        ) : (
          <div className="q">{s.caption || s.title || "Untitled signal"}</div>
        )}
      </div>

      <div className="panel">
        <button type="button" className="dl-dback" onClick={onBack}>
          <Ico name="arrowL" size={15} /> Back to loop
        </button>

        <div className="dl-drow">
          <MediaBadge type={s.mediaType} />
          {s.featured ? <span className="dl-featmark"><Ico name="star" size={11} />Featured</span> : null}
          {s.pinned ? <span className="dl-featmark pin"><Ico name="pin" size={11} />Pinned</span> : null}
          {owner ? <Vis kind={s.visibility} /> : null}
        </div>

        {s.title ? <div className="dt">{s.title}</div> : null}

        <div className="dauthor">
          <span className="av">
            {s.author?.avatar ? <img className="av" src={resolveMediaUrl(s.author.avatar)} alt="" /> : <Ico name="radio" size={15} />}
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="an">{s.author?.name || "Loop member"}</div>
            {s.author?.handle ? <div className="ah">@{s.author.handle}</div> : null}
          </div>
          {age ? <span className="ah" style={{ marginLeft: "auto" }}>{age} ago</span> : null}
        </div>

        {(s.promptLabel || s.dropLabel) ? (
          <div className="dl-drow">
            <span className="dl-tprompt"><Ico name="radar" size={11} /><span className="lbl">{s.promptLabel || s.dropLabel}</span></span>
          </div>
        ) : null}

        {s.caption ? <div className="dcap">{s.caption}</div> : null}

        {(s.tags.length || s.interestTags.length || s.moodTags.length) ? (
          <div className="dl-tags">
            {s.interestTags.map((t) => <span key={`i${t}`} className="dl-tag">#{t}</span>)}
            {s.tags.map((t) => <span key={`t${t}`} className="dl-tag">#{t}</span>)}
            {s.moodTags.map((t) => <span key={`m${t}`} className="dl-tag mood">{t}</span>)}
          </div>
        ) : null}

        <div className="dl-sigbar" style={{ borderRadius: 10, marginTop: 16, borderTop: "1px solid var(--line)" }}>
          <Signals counts={s.counts} size={13} />
        </div>

        <div className="dl-dacts">
          {onLike ? (
            <button type="button" className="dl-btn sm" onClick={() => onLike(s)}>
              <Ico name="heart" size={14} /> Save signal
            </button>
          ) : null}
          {onSave ? (
            <button type="button" className="dl-btn sm" onClick={() => onSave(s)}>
              <Ico name="bookmark" size={14} /> Save
            </button>
          ) : null}
          {onShare ? (
            <button type="button" className="dl-btn sm" onClick={() => onShare(s)} disabled={!canShare} title={canShare ? "" : "Only public posts can be shared"}>
              <Ico name="share" size={14} /> Share
            </button>
          ) : null}
          {onReport ? (
            <button type="button" className="dl-btn sm ghost" onClick={() => onReport(s)}>
              <Ico name="flag" size={14} /> Report
            </button>
          ) : null}
        </div>

        {/* Viewer-scoped controls (Phase 4A): hide this post FOR THIS VIEWER
            ONLY — plain copy, no learning/personalization claim, never
            affects what anyone else sees. */}
        {(onHide || onNotInterested) ? (
          <div className="dl-dacts">
            {onHide ? (
              <button type="button" className="dl-btn sm ghost" onClick={() => onHide(s)}>
                <Ico name="eyeOff" size={14} /> Hide
              </button>
            ) : null}
            {onNotInterested ? (
              <button type="button" className="dl-btn sm ghost" onClick={() => onNotInterested(s)}>
                <Ico name="x" size={14} /> Not interested
              </button>
            ) : null}
          </div>
        ) : null}

        {owner ? (
          <div className="dl-dacts">
            <button type="button" className={`dl-ochip ${s.featured ? "on" : ""}`} onClick={() => onToggleFeature && onToggleFeature(s)}>
              <Ico name="star" size={12} />{s.featured ? "Featured" : "Feature"}
            </button>
            <button type="button" className={`dl-ochip pin ${s.pinned ? "on" : ""}`} onClick={() => onTogglePin && onTogglePin(s)}>
              <Ico name="pin" size={12} />{s.pinned ? "Pinned" : "Pin"}
            </button>
            {onEdit ? (
              <button type="button" className="dl-ochip" onClick={() => onEdit(s)}>
                <Ico name="settings" size={12} />Edit
              </button>
            ) : null}
          </div>
        ) : null}

        {(s.sourceType && s.sourceType !== "original") || s.sourceLabel || s.sourceUrl || s.credit || s.capturedAt ? (
          <div className="dl-dmeta">
            {(s.sourceType || s.sourceLabel) ? (
              <div className="mr">
                <span className="mk">Source</span>
                <span className="mv">
                  {(DL_SOURCE_META[s.sourceType] || DL_SOURCE_META.other).label}
                  {s.sourceLabel ? ` · ${s.sourceLabel}` : ""}
                </span>
              </div>
            ) : null}
            {s.sourceUrl ? (
              <div className="mr">
                <span className="mk">Link</span>
                <span className="mv"><a href={s.sourceUrl} target="_blank" rel="noopener noreferrer">{s.sourceUrl}</a></span>
              </div>
            ) : null}
            {s.credit ? (
              <div className="mr"><span className="mk">Credit</span><span className="mv">{s.credit}</span></div>
            ) : null}
            {s.capturedAt ? (
              <div className="mr"><span className="mk">Captured</span><span className="mv">{formatCaptured(s.capturedAt)}</span></div>
            ) : null}
          </div>
        ) : null}

        {/* RESOURCE SHELF — IDs only; each opens through a fresh gated access
            fetch. Private/unavailable attachments show a neutral placeholder. */}
        {(shownCount > 0 || hiddenCount > 0) ? (
          <div className="dl-shelf">
            <div className="sh"><Ico name="paperclip" size={12} /> Attached references</div>
            {attachedResources.map((r) => {
              const type = resType(r);
              return (
                <button type="button" key={r.id} className="dl-res" onClick={() => onOpenResource && onOpenResource(r)}>
                  <span className="ri"><Ico name={resIcon(type)} size={15} /></span>
                  <span className="rt">
                    <span className="rn">{String(r.title || r.label || type)}</span>
                    <span className="rk">{type}</span>
                  </span>
                  <Ico name={type === "link" ? "external" : "maximize"} size={14} />
                </button>
              );
            })}
            {hiddenCount > 0 ? (
              <div className="dl-res locked">
                <span className="ri"><Ico name="lock" size={15} /></span>
                <span className="rt">
                  <span className="rn">{hiddenCount} private {hiddenCount === 1 ? "reference" : "references"}</span>
                  <span className="rk">members only</span>
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {related.length ? (
          <div className="dl-shelf">
            <div className="sh"><Ico name="waves" size={12} /> More in this loop</div>
            {related.map((r) => (
              <button type="button" key={r.id} className="dl-res" onClick={() => onOpen && onOpen(r)}>
                <span className="ri">
                  {r.hasMedia && r.coverUrl
                    ? <img src={resolveMediaUrl(r.coverUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 7 }} />
                    : <Ico name="type" size={15} />}
                </span>
                <span className="rt">
                  <span className="rn">{r.title || r.caption || "Untitled signal"}</span>
                  <span className="rk">{r.promptLabel || r.mediaType}</span>
                </span>
                <Ico name="chevR" size={14} />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
