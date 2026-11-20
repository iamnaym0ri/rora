import { useCallback, useEffect, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { confirmRora, failRora } from "../../platform/confirmRora.js";
import { exitMs } from "../../platform/motionPreference.js";
import CenteredActionDialog, { ActionDialogPoints } from "../components/CenteredActionDialog.jsx";
import { blockSections, blockToast, conversationHandle, unblockPoints } from "../messages/lib/conversationActions.js";

/**
 * Release 2.2.19n (owner, 20 Nov: N18): Block from a conversation's ⋮. The same centred layout as Close DM: "Block" /
 * "@username", what blocking does, what they see and what you see, then the Block button. "make sure the actually
 * WORK, especially the block button": it is the same request the Block or restrict modal makes
 * (POST /settings/blocks { targetUserId, kind: 'block' }), and the person is told only once the server agrees.
 *
 * Like that modal, it reads the current relation when it opens instead of trusting its caller: while the viewer's
 * block stands it offers Unblock (DELETE /settings/blocks/:id?kind=block), so it never re-blocks a blocked account
 * and calls that news. Mounted by UserModerationProvider, so a parent's time limit still leaves it usable.
 */
export default function BlockConfirmDialog({ target, onClose, onResolved }) {
  const targetUserId = Number(target?.id);
  const who = conversationHandle({ username: target?.username, name: target?.name });
  const [open, setOpen] = useState(true);
  const [relation, setRelation] = useState(target?.relation ?? null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  const closeTimer = useRef(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; window.clearTimeout(closeTimer.current); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    axios.get(`/rora/main/settings/blocks/relation/${targetUserId}`)
      .then((res) => { if (!cancelled) setRelation(res.data?.relation ?? null); })
      .catch(() => { /* unknown: the caller's hint stands, and the server decides */ })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [targetUserId]);

  const finish = useCallback(() => {
    setOpen(false);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => onClose?.(), exitMs(160));
  }, [onClose]);

  const blocked = relation === "block";
  const submit = async () => {
    if (busy || loading) return;
    if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
      failRora("This account can't be blocked right now.");
      return;
    }
    setBusy(true);
    try {
      if (blocked) await axios.delete(`/rora/main/settings/blocks/${targetUserId}?kind=block`);
      else await axios.post("/rora/main/settings/blocks", { targetUserId, kind: "block" });
      if (!mounted.current) return;
      const result = { action: blocked ? "cleared" : "block", kind: "block", targetUserId };
      onResolved?.(result);
      confirmRora(blockToast(who, result.action));
      finish();
    } catch (error) {
      if (mounted.current) failRora(error?.response?.data?.message || (blocked ? "Couldn't unblock. Try again." : "Couldn't block. Try again."));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <CenteredActionDialog
      open={open}
      onClose={finish}
      busy={busy}
      title={blocked ? "Unblock" : "Block"}
      handle={who}
      role="alertdialog"
      className={`main-block-dialog${blocked ? " is-unblock" : ""}`}
      footer={(
        <button
          type="button"
          className={`rora-action-dialog-primary${blocked ? "" : " is-danger"}`}
          onClick={() => void submit()}
          disabled={busy || loading}
        >
          {busy ? (blocked ? "Unblocking…" : "Blocking…") : (blocked ? "Unblock" : "Block")}
        </button>
      )}
    >
      {blocked ? (
        <ActionDialogPoints points={unblockPoints()} label="What happens" />
      ) : blockSections().map((section) => (
        <section key={section.title} className="rora-action-dialog-group" aria-label={section.title}>
          <p className="rora-action-dialog-section">{section.title}</p>
          <ActionDialogPoints points={section.points} />
        </section>
      ))}
    </CenteredActionDialog>
  );
}
