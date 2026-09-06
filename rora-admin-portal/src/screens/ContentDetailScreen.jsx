import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import JsonBlock from "../components/JsonBlock.jsx";
import ModerationActionBar from "../components/ModerationActionBar.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { NOTIFICATION_TYPES } from "../lib/constants.js";
import {
  formatDateTime,
  formatOrigin,
  formatReasonCode,
  formatScore,
  formatSubjectType,
  getTopConfidence,
} from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

const ACTION_ENDPOINTS = {
  clear: "/actions/clear",
  "soft-hide": "/actions/soft-hide",
  quarantine: "/actions/quarantine",
  remove: "/actions/remove",
  restore: "/actions/restore",
};

function resolveMediaUrl(entry) {
  if (typeof entry === "string") return entry;
  if (entry?.url) return entry.url;
  if (entry?.src) return entry.src;
  if (entry?.mediaUrl) return entry.mediaUrl;
  return "";
}

function resolveMediaKind(entry, mediaUrl) {
  const declared = String(entry?.type || entry?.mediaType || "").trim().toLowerCase();
  if (declared.startsWith("video")) return "video";
  if (declared.startsWith("image")) return "image";

  const url = String(mediaUrl || "").trim().toLowerCase();
  if (/\.(mp4|mov|webm|ogg)(\?|$)/.test(url)) return "video";
  return "image";
}

function extractAuditNote(event) {
  const candidates = [
    event?.new_state?.note,
    event?.previous_state?.note,
    event?.notes,
  ];

  for (const candidate of candidates) {
    const text = String(candidate || "").trim();
    if (text) return text;
  }

  return "";
}

export default function ContentDetailScreen() {
  const { subjectType, subjectId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = usePortal();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyDraft, setNotifyDraft] = useState({
    notificationType: "removed",
    customMessage: "",
  });
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [activeMediaIndex, setActiveMediaIndex] = useState(-1);

  async function loadItem() {
    setLoading(true);
    setError("");
    setNotice("");
    setActiveMediaIndex(-1);

    try {
      const nextPayload = await api.get(`/queue/item/${subjectType}/${subjectId}`);
      setPayload(nextPayload);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load the moderation subject.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadItem();
  }, [subjectId, subjectType]);

  const reports = payload?.reports || [];
  const modState = payload?.modState || null;
  const rawContent = payload?.rawContent || null;
  const metadataSnapshot = rawContent?.metadata_snapshot || {};
  const isSeedAsset = subjectType === "seed_asset";
  const topConfidence = getTopConfidence(modState?.confidence_scores);
  const highlightedReport = location.state?.report || null;
  const mediaEntries = Array.isArray(rawContent?.media_payload) ? rawContent.media_payload : [];
  const backTarget = location.state?.from || null;
  const backLabel = String(location.state?.fromLabel || "").trim() || "Back";
  const auditTrail = useMemo(
    () => [...(payload?.auditTrail || [])].sort((left, right) => new Date(left.created_at) - new Date(right.created_at)),
    [payload?.auditTrail],
  );
  const resolvedMediaEntries = useMemo(
    () => mediaEntries
      .map((entry, index) => {
        const mediaUrl = resolveMediaUrl(entry);
        if (!mediaUrl) return null;
        return {
          entry,
          index,
          mediaUrl,
          kind: resolveMediaKind(entry, mediaUrl),
        };
      })
      .filter(Boolean),
    [mediaEntries],
  );
  const imageEntries = useMemo(
    () => resolvedMediaEntries.filter((entry) => entry.kind === "image"),
    [resolvedMediaEntries],
  );
  const latestModerationNote = useMemo(
    () => [...auditTrail].reverse().map(extractAuditNote).find(Boolean) || "",
    [auditTrail],
  );
  const activeMedia = activeMediaIndex >= 0 ? imageEntries[activeMediaIndex] || null : null;
  const handleBack = useCallback(() => {
    if (backTarget?.pathname) {
      navigate(`${backTarget.pathname}${backTarget.search || ""}`);
      return;
    }

    navigate("/queue");
  }, [backTarget?.pathname, backTarget?.search, navigate]);
  const showPreviousImage = useCallback(() => {
    setActiveMediaIndex((current) => {
      if (!imageEntries.length) return -1;
      if (current <= 0) return imageEntries.length - 1;
      return current - 1;
    });
  }, [imageEntries.length]);
  const showNextImage = useCallback(() => {
    setActiveMediaIndex((current) => {
      if (!imageEntries.length) return -1;
      if (current >= imageEntries.length - 1) return 0;
      return current + 1;
    });
  }, [imageEntries.length]);

  async function handleAction(actionKey, { reasonCodes, note } = {}) {
    await api.post(ACTION_ENDPOINTS[actionKey], {
      subjectType,
      subjectId,
      reasonCodes,
      note,
    });
    await loadItem();
  }

  async function handleNotifyOwner() {
    setNotifyBusy(true);
    setError("");
    setNotice("");

    try {
      await api.post("/actions/notify-owner", {
        subjectType,
        subjectId,
        notificationType: notifyDraft.notificationType,
        customMessage: notifyDraft.customMessage || undefined,
      });
      setNotice("Owner notification sent.");
      setNotifyOpen(false);
      setNotifyDraft({
        notificationType: "removed",
        customMessage: "",
      });
      await loadItem();
    } catch (actionError) {
      setError(actionError?.message || "Unable to notify the owner.");
    } finally {
      setNotifyBusy(false);
    }
  }

  useEffect(() => {
    if (!activeMedia) return undefined;

    function onKeyDown(event) {
      if (event.key === "Escape") {
        setActiveMediaIndex(-1);
        return;
      }
      if (event.key === "ArrowLeft") {
        showPreviousImage();
        return;
      }
      if (event.key === "ArrowRight") {
        showNextImage();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeMedia, showNextImage, showPreviousImage]);

  if (loading) {
    return (
      <section className="screen-panel">
        <div className="empty-state">Loading content detail…</div>
      </section>
    );
  }

  if (error || !payload) {
    return (
      <section className="screen-panel">
        <div className="inline-error" role="alert">{error || "Subject not found."}</div>
      </section>
    );
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Subject detail</p>
          <h1>{formatSubjectType(subjectType)}</h1>
        </div>
        <div className="inline-actions inline-actions--wrap">
          <button type="button" className="button button--ghost" onClick={handleBack}>
            {backLabel}
          </button>
        </div>
      </div>

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="detail-layout">
        <div className="detail-panel">
          <div className="detail-panel__section">
            <div className="stacked-cell">
              <span className="mono">{subjectId}</span>
              <span className="muted">{formatOrigin(modState.origin_architecture, modState.verse_type)}</span>
            </div>
            <div className="tag-list">
              <StatusBadge tone={modState.visibility_state === "visible" ? "accent" : modState.visibility_state === "removed" ? "danger" : "warning"}>
                {modState.visibility_state}
              </StatusBadge>
              <StatusBadge tone="neutral">{modState.decision_state}</StatusBadge>
            </div>
          </div>

          <div className="detail-panel__section">
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Created</span>
                <span>{formatDateTime(rawContent?.created_at || modState.created_at)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">{isSeedAsset ? "Owner" : "Author User ID"}</span>
                <span className="mono">{isSeedAsset ? "System-owned" : (rawContent?.user_id ?? modState.owner_user_id ?? "Unknown")}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Confidence</span>
                <span>{formatScore(topConfidence.value)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Top classifier</span>
                <span>{topConfidence.code ? formatReasonCode(topConfidence.code) : "No score"}</span>
              </div>
              {isSeedAsset ? (
                <div>
                  <span className="detail-meta-grid__label">Source platform</span>
                  <span>{metadataSnapshot.source_platform || "—"}</span>
                </div>
              ) : null}
              {isSeedAsset ? (
                <div>
                  <span className="detail-meta-grid__label">Asset state</span>
                  <span className="mono">
                    {metadataSnapshot.status || "unknown"} / {metadataSnapshot.moderation_status || "unknown"} / {metadataSnapshot.feed_eligible ? "feed eligible" : "not feed eligible"}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="detail-panel__section">
            <h2>Raw content</h2>
            {rawContent?.text_payload ? <div className="content-preview">{rawContent.text_payload}</div> : <div className="empty-state empty-state--compact">No text payload.</div>}
            {resolvedMediaEntries.length ? (
              <div className="media-grid">
                {resolvedMediaEntries.map(({ entry, index, mediaUrl, kind }) => {
                  if (!mediaUrl) {
                    return <JsonBlock key={index} value={entry} emptyLabel="Unsupported media payload" />;
                  }

                  if (kind === "video") {
                    return (
                      <video
                        key={`${mediaUrl}-${index}`}
                        src={mediaUrl}
                        controls
                        className="media-grid__item media-grid__item--video"
                      />
                    );
                  }

                  const imageIndex = imageEntries.findIndex((candidate) => candidate.index === index);
                  return (
                    <button
                      key={`${mediaUrl}-${index}`}
                      type="button"
                      className="media-grid__button"
                      onClick={() => setActiveMediaIndex(imageIndex)}
                    >
                      <img src={mediaUrl} alt={`Subject media ${index + 1}`} className="media-grid__item" />
                      <span className="media-grid__label">View image</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className="detail-panel__section">
            <h2>Reason codes</h2>
            <div className="tag-list">
              {(modState.reason_codes || []).map((reasonCode) => (
                <StatusBadge key={reasonCode} tone="neutral">
                  {formatReasonCode(reasonCode)}
                </StatusBadge>
              ))}
            </div>
          </div>

          {latestModerationNote ? (
            <div className="detail-panel__section">
              <h2>Latest moderation note</h2>
              <div className="content-preview">{latestModerationNote}</div>
            </div>
          ) : null}

          <div className="detail-panel__section">
            <h2>Metadata snapshot</h2>
            <JsonBlock value={rawContent?.metadata_snapshot} emptyLabel="No metadata snapshot." />
          </div>

          <ModerationActionBar item={modState} can={can} allowRestore fullWidth onAction={handleAction} />

          {!isSeedAsset && can("restore_content_any") ? (
            <div className="detail-panel__section">
              <div className="panel-header panel-header--compact">
                <div>
                  <h2>Notify owner</h2>
                  <p>Send the owner a moderation status notice from the privileged portal.</p>
                </div>
                <button type="button" className="button button--ghost" onClick={() => setNotifyOpen((current) => !current)}>
                  {notifyOpen ? "Hide" : "Notify owner"}
                </button>
              </div>

              {notifyOpen ? (
                <div className="form-panel form-panel--compact">
                  <label className="field">
                    <span>Notification type</span>
                    <select
                      value={notifyDraft.notificationType}
                      onChange={(event) => setNotifyDraft((current) => ({ ...current, notificationType: event.target.value }))}
                    >
                      {NOTIFICATION_TYPES.map((notificationType) => (
                        <option key={notificationType} value={notificationType}>
                          {notificationType}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    <span>Optional custom message</span>
                    <textarea
                      rows={4}
                      value={notifyDraft.customMessage}
                      onChange={(event) => setNotifyDraft((current) => ({ ...current, customMessage: event.target.value }))}
                    />
                  </label>

                  <div className="inline-actions">
                    <button type="button" className="button button--accent" onClick={handleNotifyOwner} disabled={notifyBusy}>
                      {notifyBusy ? "Sending…" : "Send notice"}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="detail-panel detail-panel--rail">
          {highlightedReport ? (
            <div className="detail-panel__section detail-panel__section--highlight">
              <h2>Linked report context</h2>
              <p><strong>{formatReasonCode(highlightedReport.reason_code)}</strong></p>
              {highlightedReport.details ? <p>{highlightedReport.details}</p> : null}
            </div>
          ) : null}

          <div className="detail-panel__section">
            <h2>Reports</h2>
            {!reports.length ? <div className="empty-state empty-state--compact">No reports attached to this subject.</div> : null}
            <div className="list-column">
              {reports.map((report) => (
                <div key={report.id} className="list-card">
                  <div className="list-card__header">
                    <StatusBadge tone="neutral">{formatReasonCode(report.reason_code)}</StatusBadge>
                    <StatusBadge tone="warning">{report.status}</StatusBadge>
                  </div>
                  {report.details && highlightedReport?.id !== report.id ? <p>{report.details}</p> : null}
                  <span className="mono">{formatDateTime(report.created_at)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="detail-panel__section">
            <h2>Audit trail</h2>
            {!auditTrail.length ? <div className="empty-state empty-state--compact">No moderation events recorded.</div> : null}
            <div className="list-column">
              {auditTrail.map((event) => (
                <div key={event.id} className="list-card">
                  <div className="list-card__header">
                    <StatusBadge tone="neutral">{event.event_type}</StatusBadge>
                    <span className="mono">{formatDateTime(event.created_at)}</span>
                  </div>
                  <p className="muted">{event.actor_type}{event.actor_id ? ` / ${event.actor_id}` : ""}</p>
                  {extractAuditNote(event) ? <p className="list-card__note">{extractAuditNote(event)}</p> : null}
                  <div className="tag-list">
                    {(event.reason_codes || []).map((reasonCode) => (
                      <StatusBadge key={reasonCode} tone="neutral">
                        {formatReasonCode(reasonCode)}
                      </StatusBadge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {activeMedia ? (
        <div
          className="overlay-shell overlay-shell--media"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setActiveMediaIndex(-1)}
        >
          <div className="overlay-panel overlay-panel--media" onClick={(event) => event.stopPropagation()}>
            <div className="panel-header panel-header--compact">
              <div>
                <p className="eyebrow">Image preview</p>
                <h2>{activeMediaIndex + 1} of {imageEntries.length}</h2>
              </div>
              <div className="inline-actions inline-actions--wrap">
                {imageEntries.length > 1 ? (
                  <>
                    <button type="button" className="button button--ghost" onClick={showPreviousImage}>
                      Previous
                    </button>
                    <button type="button" className="button button--ghost" onClick={showNextImage}>
                      Next
                    </button>
                  </>
                ) : null}
                <a
                  className="button button--ghost"
                  href={activeMedia.mediaUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open source
                </a>
                <button type="button" className="button button--accent" onClick={() => setActiveMediaIndex(-1)}>
                  Close
                </button>
              </div>
            </div>

            <div className="media-lightbox">
              <img
                src={activeMedia.mediaUrl}
                alt={`Subject media ${activeMedia.index + 1}`}
                className="media-lightbox__image"
              />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
