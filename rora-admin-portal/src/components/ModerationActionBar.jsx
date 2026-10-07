import { useEffect, useMemo, useState } from "react";
import ReasonCodeField from "./ReasonCodeField.jsx";
import { GUARD_REFUSALS, isChildSafetyRestricted, maySafetyOperate } from "../lib/mediaSafety.js";

const ACTIONS = {
  clear: {
    label: "Clear",
    permission: "clear_content",
    tone: "neutral",
    requiresConfirm: true,
    message: "This will clear the current moderation decision and restore normal visibility.",
  },
  softHide: {
    label: "Soft-hide",
    permission: "soft_hide_content",
    requestKey: "soft-hide",
    tone: "neutral",
    requiresConfirm: true,
    message: "This will soft-hide this content platform-wide.",
  },
  quarantine: {
    label: "Quarantine",
    permission: "quarantine_content",
    requestKey: "quarantine",
    tone: "warning",
    requiresConfirm: true,
    requiresReasons: true,
    message: "This will quarantine this content platform-wide.",
  },
  remove: {
    label: "Remove",
    permission: "remove_content",
    requestKey: "remove",
    tone: "danger",
    requiresConfirm: true,
    requiresReasons: true,
    message: "This will remove this content platform-wide.",
  },
  restore: {
    label: "Restore",
    permissions: ["restore_content_own", "restore_content_any"],
    requestKey: "restore",
    tone: "accent",
    requiresConfirm: true,
    message: "This will overturn the current moderation state and restore the subject.",
  },
};

const MAX_NOTE_LENGTH = 1000;

function normalizeNote(value) {
  const text = String(value || "").replace(/\r\n/g, "\n");
  const trimmed = text.trim();
  return trimmed || undefined;
}

export default function ModerationActionBar({
  item,
  can,
  onAction,
  onViewDetail,
  allowRestore = false,
  fullWidth = false,
}) {
  const [reasonCodes, setReasonCodes] = useState([]);
  const [noteDraft, setNoteDraft] = useState("");
  const [confirmAction, setConfirmAction] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setReasonCodes([]);
    setNoteDraft("");
    setConfirmAction("");
    setError("");
  }, [item?.id, item?.subject_id, item?.updated_at]);

  const visibleActions = useMemo(() => {
    const entries = [];
    const isSeedAsset = item?.subject_type === "seed_asset";

    if (onViewDetail) {
      entries.push({
        key: "view",
        label: "View Detail",
        tone: "accent",
      });
    }

    // Child-safety restricted items: clear/restore belong to a safety operator
    // (the server refuses anyone else; see lib/mediaSafety.js).
    const lowerBlocked = isChildSafetyRestricted(item) && !maySafetyOperate(can);
    if (can("clear_content") && !lowerBlocked) entries.push({ key: "clear", ...ACTIONS.clear });
    if (!isSeedAsset && can("soft_hide_content")) entries.push({ key: "softHide", ...ACTIONS.softHide });
    if (can("quarantine_content")) entries.push({ key: "quarantine", ...ACTIONS.quarantine });
    if (can("remove_content")) entries.push({ key: "remove", ...ACTIONS.remove });
    if (
      allowRestore &&
      !lowerBlocked &&
      item?.visibility_state !== "visible" &&
      ACTIONS.restore.permissions.some((permission) => can(permission))
    ) {
      entries.push({ key: "restore", ...ACTIONS.restore });
    }

    return entries;
  }, [allowRestore, can, item, onViewDetail]);

  async function invokeAction(actionKey) {
    const action = ACTIONS[actionKey];
    if (!action) return;

    setBusyAction(actionKey);
    setError("");

    try {
      await onAction(action.requestKey || actionKey, {
        reasonCodes: reasonCodes.length ? reasonCodes : undefined,
        note: normalizeNote(noteDraft),
      });
      setReasonCodes([]);
      setNoteDraft("");
      setConfirmAction("");
    } catch (actionError) {
      setError(GUARD_REFUSALS[actionError?.code] || actionError?.message || "Action failed.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleActionClick(actionKey) {
    if (actionKey === "view") {
      onViewDetail();
      return;
    }

    const action = ACTIONS[actionKey];
    if (!action) return;

    if (action.requiresConfirm) {
      setReasonCodes([]);
      setNoteDraft("");
      setConfirmAction(actionKey);
      setError("");
      return;
    }

    await invokeAction(actionKey);
  }

  const confirmMeta = ACTIONS[confirmAction];

  return (
    <div className={`moderation-actions${fullWidth ? " moderation-actions--full" : ""}`}>
      <div className="moderation-actions__buttons">
        {visibleActions.map((action) => (
          <button
            key={action.key}
            type="button"
            className={`button button--${action.tone || "neutral"}`}
            onClick={() => handleActionClick(action.key)}
            disabled={busyAction === action.key}
          >
            {busyAction === action.key ? "Working…" : action.label}
          </button>
        ))}
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      {confirmMeta ? (
        <div className="inline-confirm">
          <p>{confirmMeta.message}</p>
          <label className="field">
            <span>Operator note</span>
            <textarea
              rows={4}
              maxLength={MAX_NOTE_LENGTH}
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              placeholder="Optional. Stored in the moderation audit trail."
            />
          </label>
          <p className="screen-note">
            Optional. Supports approvals, overturns, blocks, and manual review context. {noteDraft.length}/{MAX_NOTE_LENGTH}
          </p>
          {confirmMeta.requiresReasons ? (
            <ReasonCodeField value={reasonCodes} onChange={setReasonCodes} required />
          ) : null}
          <div className="inline-actions">
            <button
              type="button"
              className={`button button--${confirmMeta.tone || "neutral"}`}
              onClick={() => invokeAction(confirmAction)}
              disabled={busyAction === confirmAction || (confirmMeta.requiresReasons && !reasonCodes.length)}
            >
              {busyAction === confirmAction ? "Working…" : "Confirm"}
            </button>
            <button
              type="button"
              className="button button--ghost"
              onClick={() => {
                setConfirmAction("");
                setReasonCodes([]);
                setNoteDraft("");
              }}
              disabled={busyAction === confirmAction}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
