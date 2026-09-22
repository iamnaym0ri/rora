import useDismissLayer from "../../platform/useDismissLayer.js";
import InfoLink from "../../pages/legal/InfoLink.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ShieldCheck, X } from "lucide-react";
import axios from "../../axios.jsx";
import { REPORT_REASONS, REPORT_SUBJECT_TYPES, describeReportSubject, findReportReason } from "./reportCatalog.js";
import { MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import useMobileViewport from "../mobile/useMobileViewport.js";

const DETAIL_MAX = 2000;
const MOBILE_SHEET_EXIT_MS = 270;

/**
 * Report — one modal for every reportable thing on the platform.
 *
 * The subject is supplied by the caller as a `(subjectType, subjectId)` pair
 * that the backend validates, so this component never guesses what is being
 * reported. Reports land in the admin portal's review queue; the hard-policy
 * reasons additionally quarantine the subject on submission rather than
 * waiting for a report threshold to be crossed.
 */
export default function ReportUserModal({ subject, onClose, onResolved }) {
  const subjectType = subject?.subjectType || REPORT_SUBJECT_TYPES.USER;
  const subjectLabel = describeReportSubject(subjectType, subject?.displayName || subject?.username);

  const [reasonCode, setReasonCode] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(true);
  const closeTimerRef = useRef(null);
  const { isPhone } = useMobileViewport();

  const requestClose = useCallback(() => {
    if (!isPhone) {
      onClose?.();
      return;
    }
    setMobileSheetOpen(false);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => onClose?.(), MOBILE_SHEET_EXIT_MS);
  }, [isPhone, onClose]);
  // The phone sheet registers itself; the centred dialog registers here.
  useDismissLayer(!isPhone, () => onClose?.());

  useEffect(() => {
    setMobileSheetOpen(true);
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, [subject?.subjectId, subject?.subjectType]);

  const reason = findReportReason(reasonCode);
  // "Something else" carries no meaning on its own, so it is the one reason
  // that requires the reviewer be told what actually happened.
  const detailsRequired = reasonCode === "other";
  const canSubmit = !!reasonCode && (!detailsRequired || String(details).trim().length >= 4);

  const submit = async () => {
    if (!canSubmit || busy) return;
    const subjectId = subject?.subjectId;
    if (subjectId == null || String(subjectId).trim() === "") {
      setError("There's nothing to report here.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await axios.post("/rora/main/moderation/report", {
        subject_type: subjectType,
        subject_id: String(subjectId),
        origin_architecture: subject?.originArchitecture || "main",
        verse_type: subject?.verseType || null,
        reason_code: reasonCode,
        details: String(details).trim() || null,
        subaccount_id: subject?.subaccountId || null,
      });
      setDone(true);
      onResolved?.({ action: "reported", reasonCode, subjectType, subjectId });
    } catch (err) {
      const status = Number(err?.response?.status || 0);
      // 409 is "you already reported this". It is not a failure — the report
      // the user is trying to file already exists — so it reads as success.
      if (status === 409) {
        setDone(true);
        onResolved?.({ action: "already_reported", reasonCode, subjectType, subjectId });
      } else {
        setError(err?.response?.data?.error || err?.response?.data?.message || "That report didn't send. Try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  const card = (
      <div className="rora-mod-card is-report" onMouseDown={(event) => event.stopPropagation()}>
        <header className="rora-mod-head">
          <div className="rora-mod-head-copy">
            <h3>{done ? "Report received" : "Report"}</h3>
            <p>{subjectLabel}</p>
          </div>
          <button type="button" className="rora-mod-close" onClick={requestClose} aria-label="Close" disabled={busy}>
            <X size={16} />
          </button>
        </header>

        {done ? (
          <>
            <div className="rora-mod-body">
              <p className="rora-mod-done">
                <ShieldCheck size={18} aria-hidden="true" />
                <span>
                  Thanks — a reviewer will look at this. You won't be told who handled it,
                  and {subjectLabel} isn't told you reported them.
                </span>
              </p>
              {subject?.userId ? (
                <p className="rora-mod-note">
                  <AlertTriangle size={13} aria-hidden="true" />
                  <span>If you'd rather not hear from them again, you can block or restrict them.</span>
                </p>
              ) : null}
            </div>
            <footer className="rora-mod-foot">
              <button type="button" className="rora-mod-btn is-primary" onClick={requestClose}>Done</button>
            </footer>
          </>
        ) : (
          <>
            <div className="rora-mod-body">
              <p className="rora-mod-lede">What's happening? Pick the closest reason.</p>
              <p className="rora-mod-note">
                <span>For an intimate image shared without consent, <InfoLink to="/contact#intimate-image-removal" onClick={onClose}>request removal here</InfoLink>. <InfoLink to="/contact#privacy-requests" onClick={onClose}>Privacy and account eligibility requests</InfoLink> are also available without an account. Do not send copies of illegal imagery.</span>
              </p>

              <div className="rora-mod-reasons" role="radiogroup" aria-label="Reason for reporting">
                {REPORT_REASONS.map((option) => (
                  <button
                    key={option.code}
                    type="button"
                    role="radio"
                    aria-checked={reasonCode === option.code}
                    className={`rora-mod-reason${reasonCode === option.code ? " is-on" : ""}`}
                    onClick={() => setReasonCode(option.code)}
                    disabled={busy}
                  >
                    <span className="rora-mod-reason-dot" aria-hidden="true" />
                    <span className="rora-mod-reason-copy">
                      <strong>{option.label}</strong>
                      <small>{option.hint}</small>
                    </span>
                  </button>
                ))}
              </div>

              <label className="rora-mod-field">
                <span>
                  Anything else we should know?{detailsRequired ? "" : " (optional)"}
                </span>
                <textarea
                  value={details}
                  onChange={(event) => setDetails(event.target.value.slice(0, DETAIL_MAX))}
                  rows={3}
                  maxLength={DETAIL_MAX}
                  placeholder={reason?.urgent
                    ? "Add anything that helps a reviewer act quickly."
                    : "Context helps a reviewer decide."}
                  disabled={busy}
                />
                <small className="rora-mod-count">{details.length}/{DETAIL_MAX}</small>
              </label>

              {reason?.urgent ? (
                <p className="rora-mod-note is-urgent">
                  <AlertTriangle size={13} aria-hidden="true" />
                  <span>This reason is reviewed immediately and can remove content before a human sees it.</span>
                </p>
              ) : null}

              {error ? <p className="rora-mod-error">{error}</p> : null}
            </div>

            <footer className="rora-mod-foot">
              <button type="button" className="rora-mod-btn" onClick={requestClose} disabled={busy}>Cancel</button>
              <button
                type="button"
                className="rora-mod-btn is-primary is-danger"
                onClick={submit}
                disabled={!canSubmit || busy}
              >
                {busy ? "Sending…" : "Submit report"}
              </button>
            </footer>
          </>
        )}
      </div>
  );

  if (isPhone) {
    return (
      <MobileBottomSheet
        open={mobileSheetOpen}
        className="main-messages-action-sheet main-moderation-action-sheet is-report"
        title={done ? "Report received" : "Report"}
        kicker="Conversation"
        onClose={onClose}
        labelledBy="main-report-mobile-sheet-title"
      >
        {card}
      </MobileBottomSheet>
    );
  }

  return (
    <div
      className="rora-mod-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Report ${subjectLabel}`}
      onMouseDown={busy ? undefined : requestClose}
    >
      {card}
    </div>
  );
}
