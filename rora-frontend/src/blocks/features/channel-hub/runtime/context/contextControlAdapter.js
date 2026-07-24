// Phase 4A-R5A — pure adapters for server-owned setup truth and the existing
// universal Command/Profile/Pin/Resource owners. No client role is accepted as
// input, so this module cannot promote a display label into a capability.

const MAX_TASKS = 50;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function positiveId(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function taskText(value, max) {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, max)
    : null;
}

function setupDescriptor(recipeState) {
  const control = recipeState?.setup_control;
  if (
    !control
    || control.status !== "available"
    || control.owner !== "command_panel"
    || control.intent?.type !== "OPEN_COMMAND_PANEL"
    || control.intent?.payload?.initialSection !== "setup"
    || Object.keys(control).some((key) => !new Set(["status", "owner", "intent"]).has(key))
    || Object.keys(control.intent || {}).some((key) => !new Set(["type", "payload"]).has(key))
    || Object.keys(control.intent?.payload || {}).some((key) => key !== "initialSection")
  ) return null;
  return {
    type: "OPEN_COMMAND_PANEL",
    payload: { initialSection: "setup" },
  };
}

export function adaptSetupControl({ verseId, recipeState, manifest } = {}) {
  const numericVerseId = positiveId(verseId);
  const serverIntent = setupDescriptor(recipeState);
  if (!numericVerseId || !serverIntent) {
    return {
      visible: false,
      truth: "permission_hidden",
      unresolvedTasks: [],
      action: null,
    };
  }
  const completed = new Set(
    (Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [])
      .filter((row) => Number(row?.verse_id) === numericVerseId && row?.completed_at)
      .map((row) => taskText(row?.task_key, 128))
      .filter(Boolean),
  );
  const seen = new Set();
  const unresolvedTasks = (Array.isArray(manifest?.recipe?.firstRunTasks)
    ? manifest.recipe.firstRunTasks
    : [])
    .slice(0, MAX_TASKS)
    .flatMap((row) => {
      const key = taskText(row?.key, 128);
      const label = taskText(row?.label, 200);
      if (!key || !label || seen.has(key) || completed.has(key) || row?.done === true) return [];
      seen.add(key);
      const hint = taskText(row?.hint, 500);
      return [{ key, label, ...(hint ? { hint } : {}) }];
    });
  return {
    visible: unresolvedTasks.length > 0,
    truth: "real",
    complete: unresolvedTasks.length === 0,
    unresolvedTasks,
    action: {
      intent: "open_command",
      target: { verseId: numericVerseId },
      dispatch: serverIntent,
    },
  };
}

export function mapContextIntentToOwner({
  intent,
  people = null,
} = {}) {
  const verseId = positiveId(intent?.target?.verseId);
  if (!verseId) return null;
  if (intent.intent === "open_profile") {
    const subaccountId = positiveId(intent.target.subaccountId);
    if (!subaccountId) return null;
    const member = (people?.members || []).find((row) => row.subaccountId === subaccountId);
    // R6A: `subaccount_id` is the sole authority identity the account owner loads
    // by; the display name is a non-authoritative render hint. Emit BOTH the
    // canonical (`displayName`) and legacy (`display_name`) hint keys from the
    // single authoritative source so every downstream reader resolves the same
    // label. This changes no profile loading, serialization, privacy, or account
    // ownership — it only normalizes the hint shape at this narrow boundary.
    const displayNameHint = typeof member?.displayName === "string" && member.displayName.trim()
      ? member.displayName
      : null;
    return {
      owner: "verse_intent",
      dispatch: {
        type: "OPEN_CHANNEL_HUB_ACCOUNT",
        payload: {
          member: {
            subaccount_id: subaccountId,
            ...(displayNameHint ? { displayName: displayNameHint, display_name: displayNameHint } : {}),
            ...(member?.role ? { role: member.role } : {}),
          },
        },
      },
    };
  }
  if (intent.intent === "open_reference") {
    const roomId = positiveId(intent.target.roomId);
    const channelId = positiveId(intent.target.channelId);
    if (!roomId || !channelId) return null;
    return {
      owner: "verse_intent",
      dispatch: {
        type: "OPEN_PINNED_PANEL",
        payload: {
          roomId,
          channelId,
          referenceId: intent.target.referenceId,
          ...(intent.target.messageId ? { messageId: intent.target.messageId } : {}),
        },
      },
    };
  }
  if (intent.intent === "open_resource") {
    const resourceId = typeof intent.target.resourceId === "string"
      && UUID_RE.test(intent.target.resourceId)
      ? intent.target.resourceId.toLowerCase()
      : null;
    if (!resourceId) return null;
    return {
      owner: "resource_core",
      operation: "deliberate_open",
      target: { verseId, resourceId },
    };
  }
  if (intent.intent === "open_command") {
    return {
      owner: "verse_intent",
      dispatch: {
        type: "OPEN_COMMAND_PANEL",
        payload: { initialSection: "setup" },
      },
    };
  }
  return null;
}

// No access-approval capability exists in the verified owner map. R5A exports
// no control/action for it; callers must omit the control.
export const CHANNEL_HUB_ACCESS_APPROVAL_CONTROL = null;
