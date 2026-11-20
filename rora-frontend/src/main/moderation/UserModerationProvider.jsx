import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UserModerationContext } from "./userModerationContext.js";
import BlockUserModal from "./BlockUserModal.jsx";
import BlockConfirmDialog from "./BlockConfirmDialog.jsx";
import ReportUserModal from "./ReportUserModal.jsx";
import { REPORT_SUBJECT_TYPES } from "./reportCatalog.js";
import ParentTimeRuntime from '../../platform/ParentTimeRuntime.jsx';
import "./moderation.css";

/**
 * Mounts the block/restrict and report modals once, above the router.
 *
 * Above the router deliberately: the same two decisions are reachable from
 * Rora Main and from inside a Verse runtime, and a modal owned by either one
 * would unmount mid-flight when the other took over the screen.
 *
 * Only ONE of the two is open at a time. They are mutually exclusive
 * decisions, and stacking them would put two `aria-modal` dialogs in the tree
 * with no defined focus owner.
 */
export default function UserModerationProvider({ children }) {
  const [blockTarget, setBlockTarget] = useState(null);
  const [reportSubject, setReportSubject] = useState(null);

  // Each open call gets its resolver so the caller can await the outcome.
  // Held in a ref rather than state: settling a promise is not a render.
  const blockResolver = useRef(null);
  const reportResolver = useRef(null);
  const requestSequence = useRef(0);

  const settle = (ref, value) => {
    const resolve = ref.current;
    ref.current = null;
    resolve?.(value);
  };

  useEffect(() => nativeSessionBoundary.onReset(() => {
    settle(reportResolver, null); settle(blockResolver, null);
    setReportSubject(null); setBlockTarget(null);
  }), []);

  // `{ confirm: true }` (release 2.2.19n, N18): the conversation menu's straight Block confirmation, centred, instead
  // of the Block or restrict choice. `relation` is only its first guess; the dialog reads the real one.
  const openBlock = useCallback((target, options = {}) => {
    const id = Number(target?.id ?? target?.userId);
    if (!Number.isFinite(id) || id <= 0) return Promise.resolve(null);
    settle(blockResolver, null); // a second open supersedes the first
    settle(reportResolver, null);
    setReportSubject(null);
    setBlockTarget({
      id,
      username: target?.username || null,
      name: target?.name || target?.displayName || null,
      confirm: options?.confirm === true,
      relation: options?.relation ?? null,
      requestKey: ++requestSequence.current,
    });
    return new Promise((resolve) => { blockResolver.current = resolve; });
  }, []);

  const openReport = useCallback((subject) => {
    const subjectType = subject?.subjectType || REPORT_SUBJECT_TYPES.USER;
    const subjectId = subject?.subjectId ?? subject?.id ?? subject?.userId;
    if (subjectId == null || String(subjectId).trim() === "") return Promise.resolve(null);
    settle(reportResolver, null);
    settle(blockResolver, null);
    setBlockTarget(null);
    setReportSubject({
      requestKey: ++requestSequence.current,
      subjectType,
      subjectId: String(subjectId),
      originArchitecture: subject?.originArchitecture || "main",
      verseType: subject?.verseType || null,
      subaccountId: subject?.subaccountId || null,
      callSessionId: subject?.callSessionId ?? null,
      displayName: subject?.displayName || subject?.name || null,
      username: subject?.username || null,
      userId: subject?.userId ?? (subjectType === REPORT_SUBJECT_TYPES.USER ? subjectId : null),
    });
    return new Promise((resolve) => { reportResolver.current = resolve; });
  }, []);

  const value = useMemo(() => ({ openBlock, openReport, available: true }), [openBlock, openReport]);

  return (
    <UserModerationContext.Provider value={value}>
      <ParentTimeRuntime safetyOpen={Boolean(blockTarget || reportSubject)} />
      {children}
      {blockTarget?.confirm ? (
        <BlockConfirmDialog
          key={blockTarget.requestKey}
          target={blockTarget}
          onResolved={(result) => settle(blockResolver, result)}
          onClose={() => {
            settle(blockResolver, null);
            setBlockTarget(null);
          }}
        />
      ) : blockTarget ? (
        <BlockUserModal
          target={blockTarget}
          onResolved={(result) => settle(blockResolver, result)}
          onClose={() => {
            // Closing without acting resolves null. A caller awaiting the
            // outcome must not hang because the user changed their mind.
            settle(blockResolver, null);
            setBlockTarget(null);
          }}
        />
      ) : null}
      {reportSubject ? (
        <ReportUserModal
          key={reportSubject.requestKey}
          subject={reportSubject}
          onResolved={(result) => settle(reportResolver, result)}
          onClose={() => {
            settle(reportResolver, null);
            setReportSubject(null);
          }}
        />
      ) : null}
    </UserModerationContext.Provider>
  );
}
