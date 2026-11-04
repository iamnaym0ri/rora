import PageHeading from "../components/PageHeading.jsx";
import QuarantineControls, { reviewPath } from "../components/QuarantineControls.jsx";
import { revealApplies, revealScopeKey } from "../lib/revealScope.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import JsonBlock from "../components/JsonBlock.jsx";
import { RESTRICTED_GUARD_MESSAGE, admissionStageOf, holdReasonOf, isChildSafetyRestricted } from "../lib/mediaSafety.js";
import ModerationActionBar from "../components/ModerationActionBar.jsx";
import HeldMediaDecisionPanel from "../components/HeldMediaDecisionPanel.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { NOTIFICATION_TYPES } from "../lib/constants.js";
import { buildPortalUrl } from "../lib/runtime.js";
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

// The enforced classification, weakest to strongest (contentEligibility.js).
const CLASSIFICATIONS = ["general", "mature", "prohibited"];
const CLASSIFICATION_RANK = { general: 0, mature: 1, prohibited: 2 };

// Why held media is not shown, in the operator's words.
const MEDIA_REVIEW_REASONS = {
  no_open_review: "This subject has no open review item, so its held media is not available.",
  assigned_elsewhere: "This item is assigned to another operator.",
  appeal_not_yours: "The open appeal is on another moderator's decision.",
  child_safety_bytes_withheld: "Child-safety material is never shown in the portal. Use the case workflow.",
  review_unavailable: "Review access could not be checked. Reload to try again.",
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
  const [searchParams] = useSearchParams();
  // Opened from the held-media list: the admission being decided. A slot
  // admission (profile picture, board cover, Verse visual, Resource, group
  // avatar) has no queue item, so it can be the only thing on this screen.
  const admissionId = searchParams.get("admission") || "";
  const [held, setHeld] = useState(null);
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
  const [classificationDraft, setClassificationDraft] = useState({ value: "", note: "" });
  const [classificationBusy, setClassificationBusy] = useState(false);

  async function loadItem() {
    setLoading(true);
    setError("");
    setNotice("");
    setActiveMediaIndex(-1);
    setRevealedFor(null);

    const subjectPath = `/queue/item/${encodeURIComponent(subjectType)}/${encodeURIComponent(subjectId)}`;
    const [subjectResult, heldResult] = await Promise.allSettled([
      api.get(subjectPath),
      admissionId ? api.get(`/held-media/${encodeURIComponent(admissionId)}`) : Promise.resolve(null),
    ]);
    const nextHeld = heldResult.status === "fulfilled" ? heldResult.value : null;
    setHeld(nextHeld);
    if (subjectResult.status === "fulfilled") {
      setPayload(subjectResult.value);
    } else {
      setPayload(null);
      // A slot admission has no queue item; that is not an error when the held item loaded.
      const notFound = subjectResult.reason?.status === 404;
      if (!(notFound && nextHeld)) setError(subjectResult.reason?.message || "Unable to load the moderation subject.");
    }
    if (admissionId && heldResult.status === "rejected") {
      setError(heldResult.reason?.message || "Unable to load the held media.");
    }
    setLoading(false);
  }

  useEffect(() => {
    loadItem();
  }, [subjectId, subjectType, admissionId]);

  const reports = payload?.reports || [];
  const modState = payload?.modState || null;
  const rawContent = payload?.rawContent || null;
  const metadataSnapshot = rawContent?.metadata_snapshot || {};
  const isSeedAsset = subjectType === "seed_asset";
  const topConfidence = getTopConfidence(modState?.confidence_scores);
  const highlightedReport = location.state?.report || null;
  // Main stores `{ visualMedia: [...] }`; every other subject an array.
  const mediaEntries = Array.isArray(rawContent?.media_payload)
    ? rawContent.media_payload
    : Array.isArray(rawContent?.media_payload?.visualMedia) ? rawContent.media_payload.visualMedia : [];
  const mediaReview = payload?.mediaReview || null;
  const reviewItems = mediaReview?.available && Array.isArray(mediaReview.items) ? mediaReview.items : [];
  // Owner B1: the server serves quarantined nudity blurred; root may reveal (audited).
  const [revealedFor, setRevealedFor] = useState(null);
  const revealKey = revealScopeKey({ subjectType, subjectId, admissionId, revision: held?.item?.revision });
  const nudityRevealed = revealApplies(revealedFor, revealKey);
  const classification = payload?.classification || null;
  const backTarget = location.state?.from || null;
  const backLabel = String(location.state?.fromLabel || "").trim() || "Back";
  const auditTrail = useMemo(
    () => [...(payload?.auditTrail || [])].sort((left, right) => new Date(left.created_at) - new Date(right.created_at)),
    [payload?.auditTrail],
  );
  // While this operator has open review work on the subject, its media comes
  // through the private review path (session-bound, no-store, audited); the
  // public gateway refuses held, quarantined and removed bytes to everyone.
  const resolvedMediaEntries = useMemo(
    () => (reviewItems.length
      ? reviewItems.map((item) => ({
        entry: item,
        index: item.index,
        mediaUrl: buildPortalUrl(reviewPath(item.path, nudityRevealed)).toString(),
        kind: item.kind,
        review: true,
      }))
      : mediaEntries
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
        .filter(Boolean)),
    [nudityRevealed, mediaEntries, reviewItems],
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
      expectedReviewVersion: payload?.reviewVersion,
      reasonCodes,
      note,
    });
    await loadItem();
  }

  async function handleClassify() {
    const value = classificationDraft.value;
    if (!CLASSIFICATIONS.includes(value)) return;
    setClassificationBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api.post("/actions/classify", {
        subjectType,
        subjectId,
        classification: value,
        expectedReviewVersion: payload?.reviewVersion,
        note: classificationDraft.note.trim() || undefined,
      });
      setNotice(result?.changed
        ? `Enforced classification set to ${value}. Readers now get ${result.effective}.`
        : `Enforced classification was already ${value}.`);
      setClassificationDraft({ value: "", note: "" });
      await loadItem();
    } catch (actionError) {
      setError(actionError?.message || "Unable to set the classification.");
    } finally {
      setClassificationBusy(false);
    }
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

  if (!payload && held?.item) {
    return (
      <section className="screen-panel">
        <PageHeading title={`${formatSubjectType(subjectType)} ${subjectId}`}>
          <button type="button" className="button button--ghost" onClick={loadItem}>Reload</button>
          <button type="button" className="button button--ghost" onClick={handleBack}>{backLabel}</button>
        </PageHeading>
        {error ? <div className="inline-error" role="alert">{error}</div> : null}
        <div className="detail-layout">
          <div className="detail-panel">
            <HeldMediaDecisionPanel item={held.item} mediaReview={held.mediaReview} can={can} onDecided={loadItem} />
          </div>
        </div>
      </section>
    );
  }

  if (!payload) {
    return (
      <section className="screen-panel">
        <div className="inline-error" role="alert">{error || "Subject not found."}</div>
        <button type="button" className="button button--ghost" onClick={loadItem}>Reload content</button>
      </section>
    );
  }

  return (
    <section className="screen-panel">
      <PageHeading title={`${formatSubjectType(subjectType)} ${subjectId}`}>
        <button type="button" className="button button--ghost" onClick={loadItem}>Reload content</button>
        <button type="button" className="button button--ghost" onClick={handleBack}>
          {backLabel}
        </button>
      </PageHeading>

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="detail-layout">
        <div className="detail-panel">
          {held?.item ? (
            <HeldMediaDecisionPanel item={held.item} mediaReview={held.mediaReview} can={can} onDecided={loadItem} />
          ) : null}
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
            {reviewItems.length ? (
              <p className="muted">
                Private review copy, shown because this is open review work ({mediaReview.basis}). Each view is recorded in the audit log.
                {mediaReview.withheld ? ` ${mediaReview.withheld} object(s) withheld: erased, being removed or not Rora-owned.` : ""}
              </p>
            ) : null}
            <QuarantineControls mediaReview={mediaReview} subjectType={subjectType} subjectId={subjectId}
              revealed={nudityRevealed} onReveal={() => setRevealedFor(revealKey)} can={can} onEscalated={loadItem} />
            {!reviewItems.length && mediaReview && !mediaReview.available && modState.visibility_state !== "visible" && MEDIA_REVIEW_REASONS[mediaReview.reason] ? (
              <p className="muted">{MEDIA_REVIEW_REASONS[mediaReview.reason]}</p>
            ) : null}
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
                        preload="metadata"
                        className="media-grid__item media-grid__item--video"
                      />
                    );
                  }

                  if (kind === "audio") {
                    return <audio key={`${mediaUrl}-${index}`} src={mediaUrl} controls preload="metadata" className="media-grid__item" />;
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
                <StatusBadge key={reasonCode} tone={reasonCode === "csam_suspected_derived" ? "warning" : "neutral"}>
                  {formatReasonCode(reasonCode)}
                </StatusBadge>
              ))}
            </div>
            {isChildSafetyRestricted(modState) ? (
              <p className="screen-note screen-note--warning" role="note">{RESTRICTED_GUARD_MESSAGE}</p>
            ) : null}
          </div>

          {admissionStageOf(modState) ? (
            <div className="detail-panel__section" data-admission-stage={admissionStageOf(modState)}>
              <h2>Media admission</h2>
              <p>
                {holdReasonOf(modState)}
                {modState?.metadata?.publicationGate?.holdReason === "awaiting_attached_file"
                  ? ". Each attached file must clear its own media review before this work can be released."
                  : admissionStageOf(modState) === "checking"
                  ? ". The automated check has not answered yet; nothing has been found. Recipients see nothing until it is released."
                  : ". A person decides this item. Clearing it releases it to its recipients through the media release path."}
              </p>
            </div>
          ) : null}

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

          {classification && can("classify_content") ? (
            <div className="detail-panel__section">
              <h2>Classification</h2>
              <div className="detail-meta-grid">
                <div>
                  <span className="detail-meta-grid__label">Author&apos;s warning</span>
                  <span>{classification.authorWarning ? "Marked by the author" : "Not marked"}</span>
                </div>
                <div>
                  <span className="detail-meta-grid__label">Enforced (moderation)</span>
                  <span className="mono">{classification.enforced || "not assessed"}</span>
                </div>
                <div>
                  <span className="detail-meta-grid__label">Readers get</span>
                  <span className="mono">{classification.effective}</span>
                </div>
              </div>
              <p className="muted">
                The stronger of the author&apos;s warning and the enforced value applies. Mature reaches known adults only; prohibited reaches nobody.
              </p>
              <div className="form-panel form-panel--compact">
                <label className="field">
                  <span>Set enforced classification</span>
                  <select
                    value={classificationDraft.value}
                    onChange={(event) => setClassificationDraft((current) => ({ ...current, value: event.target.value }))}
                  >
                    <option value="">Choose…</option>
                    {CLASSIFICATIONS.map((value) => (
                      <option key={value} value={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Note (optional)</span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={classificationDraft.note}
                    onChange={(event) => setClassificationDraft((current) => ({ ...current, note: event.target.value }))}
                  />
                </label>
                {(() => {
                  const lowering = Boolean(classification.enforced && classificationDraft.value
                    && CLASSIFICATION_RANK[classificationDraft.value] < CLASSIFICATION_RANK[classification.enforced]);
                  const blocked = lowering && !can("declassify_content");
                  return (
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="button button--warning"
                        onClick={handleClassify}
                        disabled={classificationBusy || !classificationDraft.value || blocked}
                      >
                        {classificationBusy ? "Saving…" : "Apply classification"}
                      </button>
                      {blocked ? <span className="muted">Lowering an enforced classification needs an admin.</span> : null}
                    </div>
                  );
                })()}
              </div>
            </div>
          ) : null}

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
                {activeMedia.review ? null : (
                  <a
                    className="button button--ghost"
                    href={activeMedia.mediaUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open source
                  </a>
                )}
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
