// Command Panel V2 — Phase 0. THE CONFIRMATION BOUNDARY.
//
// Before this module, confirmation in the entire panel surface was four
// scattered `window.confirm` calls — room archive, and three in Resources.
// Kick, ban, mute, set-role, report resolve, remove target, design reset and
// channel archive had none. `requiresConfirmation` was normalized, accepted
// from manifests, and read by nothing.
//
// Every destructive operation reachable from the panel — whether it is a
// command row itself or a control nested inside a destination it opened — now
// asks here. One catalogue, one function, one place to change the widget.
//
// ON THE WIDGET. Phase 0 chose `window.confirm` and recorded its reasoning: the
// panel is already `role="dialog" aria-modal="true"`, a second modal dialog
// nested inside it is a known trap in this codebase, and `window.confirm` is
// synchronous, focus-safe and screen-reader-native. It also predicted that "a
// later phase can replace the widget behind this function without touching a
// single call site."
//
// THE HARDENING PASS IS THAT LATER PHASE, AND THAT LAST PREDICTION WAS WRONG.
// It holds only for a replacement that is also synchronous, and no in-page
// widget is: `window.confirm` blocks the main thread, a React dialog cannot.
// So `confirmDestructive` had to become async, and every call site had to gain
// an `await`.
//
// The call sites could NOT be left alone, because the failure mode of leaving
// them alone is silent and total: a Promise is always truthy, so
// `if (!confirmDestructive(...)) return;` against an async function proceeds
// WITHOUT asking. Every destructive operation in the panel would have stopped
// confirming while still appearing to. `confirmationCallSites.contract.mjs`
// exists to make that impossible to reintroduce — it fails if any call site
// omits the `await`.
//
// WHAT DID NOT CHANGE, and is the actual point of Phase 0's boundary: one
// function, one catalogue, an unregistered destructive action refused, a
// manifest row able to raise confirmation and never lower it, and a declined
// confirmation that leaves the panel open and reports `cancelled`.

/** Every destructive operation the panel can reach, named. */
export const DESTRUCTIVE_ACTION = Object.freeze({
  DESIGN_RESET: "design.reset",
  MEMBER_KICK: "member.kick",
  MEMBER_BAN: "member.ban",
  MEMBER_UNBAN: "member.unban",
  MEMBER_MUTE: "member.mute",
  MEMBER_SET_ROLE: "member.set_role",
  MODERATION_RESOLVE: "moderation.resolve",
  MODERATION_DISMISS: "moderation.dismiss",
  MODERATION_REMOVE_TARGET: "moderation.remove_target",
  MODERATION_RESTORE_TARGET: "moderation.restore_target",
  ROOM_ARCHIVE: "room.archive",
  CHANNEL_ARCHIVE: "channel.archive",
  RESOURCE_ARCHIVE: "resource.archive",
  RESOURCE_DELETE: "resource.delete",
  RESOURCE_DETACH: "resource.detach",
  // Phase 6 — done to PEOPLE, not to content, and the asymmetry Phase 0 named
  // applies: a wrongly-removed post can be restored and nobody was told; a
  // member who lost their role experienced the loss regardless of what the
  // database says afterwards.
  ROLE_DELETE: "role.delete",
  SERVICE_PAUSE: "service.pause",
  SERVICE_DETACH: "service.detach",
  // Revoking an invite is destructive to something already in the world: the
  // link may be pasted in a group chat nobody here can see, and the people
  // holding it are given no notice. It cannot be undone — a new link is a new
  // token, so anyone who had the old one is simply locked out.
  INVITE_REVOKE: "invite.revoke",
});

// Verse lifecycle actions are platform-owned controls rather than values a
// recipe may declare. Keep them in the same confirmation boundary without
// widening the recipe compiler's frozen confirmation vocabulary.
export const VERSE_LIFECYCLE_ACTION = Object.freeze({
  VERSE_ARCHIVE: "verse.archive",
  VERSE_LEAVE: "verse.leave",
});

// Some operations grant a standing capability rather than remove one. They
// still need the same panel-native, single-flight consent boundary, but must
// not be added to the recipe compiler's destructive-action vocabulary.
export const CONSENT_ACTION = Object.freeze({
  PANEL_LEAVE: "panel.leave_edited_page",
  SERVICE_ATTACH: "service.attach",
});

// `severity` and `presentation` let one confirmation boundary distinguish a
// dangerous consequence from ordinary consent without pushing that decision
// into the widget or the call site.
const COPY = Object.freeze({
  [CONSENT_ACTION.PANEL_LEAVE]: {
    severity: "normal",
    presentation: "consent",
    confirmLabel: "Leave page",
    cancelLabel: "Keep editing",
    prompt: "Leave this page?\n\nYou edited this page. Check that you saved any changes you want to keep before leaving.",
  },
  [DESTRUCTIVE_ACTION.DESIGN_RESET]: {
    severity: "severe",
    prompt: "Reset this Verse's design to the variant default?\n\nEvery customisation you have made is replaced. This cannot be undone from here.",
  },
  [DESTRUCTIVE_ACTION.MEMBER_KICK]: {
    severity: "severe",
    prompt: (ctx) => `Remove ${subject(ctx)} from this Verse?\n\nThey lose access immediately and can rejoin only if you invite them again.`,
  },
  [DESTRUCTIVE_ACTION.MEMBER_BAN]: {
    severity: "severe",
    prompt: (ctx) => `Ban ${subject(ctx)} from this Verse?\n\nThey lose access immediately and cannot rejoin until you lift the ban.`,
  },
  [DESTRUCTIVE_ACTION.MEMBER_UNBAN]: {
    severity: "elevated",
    prompt: (ctx) => `Lift the ban on ${subject(ctx)}?\n\nThey will be able to rejoin this Verse.`,
  },
  [DESTRUCTIVE_ACTION.MEMBER_MUTE]: {
    severity: "elevated",
    prompt: (ctx) => `Mute ${subject(ctx)}${ctx?.durationMinutes ? ` for ${ctx.durationMinutes} minutes` : ""}?\n\nThey stay in the Verse but cannot post in chat until the mute expires.`,
  },
  [DESTRUCTIVE_ACTION.MEMBER_SET_ROLE]: {
    severity: "elevated",
    prompt: (ctx) => `Change ${subject(ctx)}'s role to ${ctx?.targetRole || "member"}?\n\nThis changes what they are allowed to do in this Verse.`,
  },
  [DESTRUCTIVE_ACTION.INVITE_REVOKE]: {
    severity: "severe",
    prompt: "Revoke this invite link?\n\nAnyone still holding it stops being able to join, immediately and without notice. This cannot be undone — a replacement link is a different link.",
  },
  [DESTRUCTIVE_ACTION.MODERATION_RESOLVE]: {
    severity: "elevated",
    prompt: "Resolve this report?\n\nIt leaves the open queue. The reported content is not changed.",
  },
  [DESTRUCTIVE_ACTION.MODERATION_DISMISS]: {
    severity: "elevated",
    prompt: "Dismiss this report?\n\nIt leaves the open queue and the reported content stays exactly as it is.",
  },
  [DESTRUCTIVE_ACTION.MODERATION_REMOVE_TARGET]: {
    severity: "severe",
    prompt: "Resolve this report AND remove the reported resource?\n\nThe resource is withdrawn from every Verse surface that shows it.",
  },
  [DESTRUCTIVE_ACTION.MODERATION_RESTORE_TARGET]: {
    severity: "elevated",
    prompt: "Restore the reported resource?\n\nIt becomes visible again everywhere it was placed.",
  },
  [DESTRUCTIVE_ACTION.ROOM_ARCHIVE]: {
    severity: "severe",
    prompt: "Archive this room?\n\nIt disappears from the room list for everyone. Messages are kept, but there is no restore control in the panel.",
  },
  [DESTRUCTIVE_ACTION.CHANNEL_ARCHIVE]: {
    severity: "severe",
    prompt: "Archive this channel?\n\nIt disappears for everyone. Messages are kept, but there is no restore control in the panel.",
  },
  [DESTRUCTIVE_ACTION.RESOURCE_ARCHIVE]: {
    severity: "elevated",
    prompt: "Archive this resource?\n\nIt leaves the library and its shelves. Its file is kept; use Archived resources to restore it.",
  },
  [DESTRUCTIVE_ACTION.RESOURCE_DELETE]: {
    severity: "severe",
    prompt: "Remove this resource from the library?\n\nIt disappears from every placement, its stored file is deleted, and its library record is redacted for audit. This cannot be restored here.",
  },
  [DESTRUCTIVE_ACTION.RESOURCE_DETACH]: {
    severity: "elevated",
    prompt: "Detach this association? The resource itself stays in the Verse library.",
  },
  [DESTRUCTIVE_ACTION.ROLE_DELETE]: {
    severity: "severe",
    prompt: (ctx) => {
      const named = ctx?.name ? `"${ctx.name}"` : "this role";
      // `holderCount` is three-state on purpose: `null` means the count could
      // not be read, and saying "0 members" when we do not know would be the
      // panel deciding for the owner. Phase 4's rule, applied to copy.
      const who = ctx?.holderCount == null
        ? "Anyone holding it"
        : (ctx.holderCount === 1 ? "The 1 member holding it" : `The ${ctx.holderCount} members holding it`);
      return `Delete the role ${named}?\n\n${who} stays in the Verse and keeps their membership, but immediately loses everything this role granted. There is no undo — you would have to define the role again and re-assign each member.`;
    },
  },
  [DESTRUCTIVE_ACTION.SERVICE_PAUSE]: {
    severity: "elevated",
    prompt: (ctx) => `Pause ${ctx?.name ? `"${ctx.name}"` : "this service"}?\n\nIt stops reading this Verse and stops producing results. What it has already produced is kept, and you can resume it.`,
  },
  [DESTRUCTIVE_ACTION.SERVICE_DETACH]: {
    severity: "severe",
    prompt: (ctx) => `Detach ${ctx?.name ? `"${ctx.name}"` : "this service"} from this Verse?\n\nIt loses all read access and its reading position is cleared. Results it already produced stay with this Verse.`,
  },
  [CONSENT_ACTION.SERVICE_ATTACH]: {
    severity: "standard",
    presentation: "consent",
    confirmLabel: "Connect service",
    cancelLabel: "Not now",
    prompt: (ctx) => {
      const named = ctx?.name ? `“${ctx.name}”` : "this service";
      const labels = Array.isArray(ctx?.dataLabels)
        ? ctx.dataLabels.map((label) => String(label || "").trim()).filter(Boolean)
        : [];
      const labelList = labels.length < 2
        ? labels[0]
        : labels.length === 2
          ? `${labels[0]} and ${labels[1]}`
          : `${labels.slice(0, -1).join(", ")}, and ${labels.at(-1)}`;
      const access = labels.length > 0
        ? `The service can read ${labelList}. Its results appear in this Verse.`
        : "The service can read only the data shown on its service card. Its results appear in this Verse.";
      return `Connect ${named}?\n\n${access}\n\nYou stay in control. Pause or disconnect it at any time.`;
    },
  },
  [VERSE_LIFECYCLE_ACTION.VERSE_ARCHIVE]: {
    severity: "severe",
    prompt: (ctx) => `Archive ${ctx?.name ? `"${ctx.name}"` : "this Verse"}?\n\nPeople can no longer enter it and it disappears from active lists. Everything is kept. Restore it here, or from the Danger zone in another Verse you own.`,
    confirmLabel: "Archive Verse",
  },
  [VERSE_LIFECYCLE_ACTION.VERSE_LEAVE]: {
    severity: "severe",
    prompt: (ctx) => `Leave ${ctx?.name ? `"${ctx.name}"` : "this Verse"}?\n\nYour membership and subaccount are deactivated. Rejoining within 30 days restores the subaccount; after that retention window, its data is permanently removed.`,
  },
});

function subject(ctx) {
  const name = ctx?.displayName || ctx?.name;
  return name ? String(name) : "this member";
}

export function destructiveActionSeverity(action) {
  return COPY[action]?.severity || "elevated";
}

function confirmationActionPresentation(action, context = {}) {
  const entry = COPY[action];
  if (!entry) return null;
  return {
    presentation: entry.presentation || "consequence",
    confirmLabel: context.confirmLabel || entry.confirmLabel || null,
    cancelLabel: entry.cancelLabel || "Cancel",
  };
}

/**
 * Resolve the prompt text for a destructive action.
 * Exported so a contract test can assert every action has copy without
 * needing a browser.
 */
export function destructiveActionPrompt(action, context = {}) {
  const entry = COPY[action];
  if (!entry) return null;
  return typeof entry.prompt === "function" ? entry.prompt(context) : entry.prompt;
}

/**
 * The panel-native renderer, when one is mounted.
 *
 * A module-level seam rather than React context on purpose: the thirteen call
 * sites live in seven components across the panel, the recipe runtime and
 * `verseNav`, and threading a provider through all of them would put the
 * confirmation boundary back into the call sites that Phase 0 took it out of.
 */
let host = null;

/** The one in-flight confirmation. See `confirmDestructive`'s single-flight. */
let pending = null;

/**
 * Mount point for the panel-native dialog. Returns an unregister function.
 *
 * Unregistering while a confirmation is open DECLINES it. An operator whose
 * panel unmounted mid-question did not answer "yes", and a promise left
 * unresolved would hang the calling handler forever.
 */
export function registerConfirmationHost(next) {
  host = next;
  return () => {
    if (host !== next) return;
    host = null;
    if (pending) pending.decline();
  };
}

/** True while a confirmation is awaiting an answer. Exported for the panel. */
export function isConfirmationOpen() {
  return pending !== null;
}

/**
 * Ask before a destructive operation or an explicit grant of access.
 *
 * @param {string} action   a registered destructive or explicit-consent action
 * @param {object} context  subject details used in the copy
 * @returns {Promise<boolean>} resolves true when the operation may proceed
 *
 * MUST BE AWAITED. See the note at the top of this file.
 *
 * An UNKNOWN action resolves false. A destructive path that forgets to register
 * its copy must not silently become an unconfirmed path — refusing is the safe
 * direction, and a contract test catches the omission before a user does.
 */
export async function confirmDestructive(action, context = {}) {
  const prompt = destructiveActionPrompt(action, context);
  if (!prompt) return false;
  const presentation = confirmationActionPresentation(action, context);

  // SINGLE FLIGHT. `window.confirm` blocked the main thread, so a second
  // destructive command could not be issued while one was open. A React dialog
  // does not block, so the panel can absolutely be asked to run a second one —
  // by Enter on another row, by the terminal, or by Cmd/Ctrl+K reopening the
  // panel from `Verse.jsx`'s window listener.
  //
  // The second request is REFUSED rather than queued. Queueing would answer a
  // question the operator has not been shown yet; opening a second dialog would
  // stack two alertdialogs inside a surface that already owns one. Refusing
  // makes it impossible rather than unlikely, which is what §5.3 asks for, and
  // the caller sees exactly what a decline looks like: nothing ran.
  if (pending) return false;

  // Explicit consent belongs to the panel-native dialog. It must never degrade
  // into a browser confirm when that host is unavailable; refusing keeps the
  // service detached and lets the owner try again from the mounted panel.
  // Destructive paths rendered outside the panel retain their existing native
  // fallback, and non-interactive callers continue to refuse.
  if (!host) {
    if (presentation?.presentation === "consent") return false;
    if (typeof window === "undefined" || typeof window.confirm !== "function") return false;
    return window.confirm(prompt) === true;
  }

  let settle;
  const answered = new Promise((resolve) => { settle = resolve; });
  let done = false;
  const finish = (value) => {
    if (done) return;
    done = true;
    settle(value === true);
  };
  pending = { action, decline: () => finish(false) };

  try {
    host.open({
      action,
      prompt,
      severity: destructiveActionSeverity(action),
      ...presentation,
      resolve: finish,
    });
    return await answered;
  } finally {
    pending = null;
    host?.close?.();
  }
}
