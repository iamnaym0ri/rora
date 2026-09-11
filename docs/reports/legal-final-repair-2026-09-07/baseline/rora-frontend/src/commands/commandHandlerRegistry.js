// Command Panel V2 — Phase 0. THE HANDLER REGISTRY.
//
// Before this module the panel accepted any non-empty string as an intent and
// posted it into `verseNav`'s switch. `manifestCommands` — the one provider
// whose rows are not authored in this repository — could name any intent at
// all, and an intent with no `case` closed the panel and warned to a console
// nobody reads.
//
// The registry is the allowlist. It names every one of `handleIntent`'s 135
// handler arms and splits them in two:
//
//   PANEL_HANDLERS      the arms a Command Panel row may execute. Each carries
//                       its destination shape, its confirmation policy, and the
//                       result discipline the arm is expected to honour.
//
//   NON_PANEL_INTENTS   the arms reached from recipe UI, from another intent,
//                       or from a runtime — live paths, not dead code. They are
//                       registered so the registry is a complete description of
//                       the surface (Phase 8's parser needs that), and they are
//                       NOT panel-executable, so a forged manifest row cannot
//                       reach them.
//
// WHY THE SPLIT RATHER THAN ONE FLAT LIST. 114 of the 146 case labels are
// emitted by components that already own their own result surface — a chat
// composer, a board editor, an aesthetic tablet. Routing them through the
// panel's result contract would mean rewriting those callers, which is Phase 8.
// Gating them at the PANEL boundary instead of inside `handleIntent` means the
// injection seam closes today and every live path keeps working untouched.
//
// The union of the two is asserted against the frozen intent surface by
// `tests/commandPanelHandlerRegistry.contract.mjs`, so an arm added to
// `verseNav` without a registry entry fails loudly instead of silently
// becoming unreachable from the panel — or silently reachable from a manifest.

import { DESTRUCTIVE_ACTION } from "./commandConfirmation.js";

/**
 * Destination shapes, as classified in Phase 0a. The shape decides the panel's
 * close ordering and the minimum observable guarantee the arm owes its caller.
 *
 *   sheet            replaces the overlay with an action sheet — the sheet owns
 *                    the overlay, so the panel must NOT close over it
 *   embedded         re-opens the panel focused on a data section — same
 *                    overlay, different section; the panel must not close
 *   navigate         changes route — panel closes, destination is visible
 *   client-state     mutates route state in place — panel closes
 *   runtime-dispatch hands to a mounted recipe runtime — MUST prove the runtime
 *                    took it, or report `unavailable`
 *   focus-inline     moves focus to an inline region — MUST prove the region
 *                    exists, or report `unavailable`
 *   direct-api       performs an HTTP write itself — MUST await it and report
 *                    the real outcome
 */
export const DESTINATION_SHAPE = Object.freeze({
  SHEET: "sheet",
  EMBEDDED: "embedded",
  NAVIGATE: "navigate",
  CLIENT_STATE: "client-state",
  RUNTIME_DISPATCH: "runtime-dispatch",
  FOCUS_INLINE: "focus-inline",
  DIRECT_API: "direct-api",
});

/**
 * The minimum observable guarantee per shape. These are legitimately different
 * implementations; they are NOT legitimately different in whether they report.
 * Read as: "for this shape, a `completed`/`accepted` result means at least X
 * was verified."
 */
export const SHAPE_GUARANTEE = Object.freeze({
  [DESTINATION_SHAPE.SHEET]:
    "The overlay now holds the named sheet. `accepted` — the sheet owns the outcome.",
  [DESTINATION_SHAPE.EMBEDDED]:
    "The panel is now showing the named section. `accepted` — the section owns the outcome.",
  [DESTINATION_SHAPE.NAVIGATE]:
    "The route exists and navigation was issued. A missing route is `unavailable`, never a silent no-op.",
  [DESTINATION_SHAPE.CLIENT_STATE]:
    "The state change was applied. `completed` when the effect is the state change itself.",
  [DESTINATION_SHAPE.RUNTIME_DISPATCH]:
    "A mounted runtime acknowledged the action. An unmounted runtime is `unavailable` — never a silent dispatch.",
  [DESTINATION_SHAPE.FOCUS_INLINE]:
    "The target region was found in the document and focused. An absent region is `unavailable`.",
  [DESTINATION_SHAPE.DIRECT_API]:
    "The request was awaited. `completed` on success, `failed` with the backend's reason otherwise.",
});

function handler(shape, extra = {}) {
  return Object.freeze({
    shape,
    panelExecutable: true,
    danger: false,
    requiresConfirmation: false,
    confirmAction: null,
    ...extra,
  });
}

/**
 * The 32 intents a Command Panel row may execute — 30 reached by a frozen
 * command row today plus two registered aliases. `OPEN_ROOM_CREATE_SHEET`
 * shares an arm (and therefore an authority) with
 * `OPEN_CHATROOM_CREATE_SHEET`. SHEET ELIMINATION removed `OPEN_SUPPORT_STATUS_SHEET`
 * for contexts outside the frozen inventory. Registration is at ARM
 * granularity: an alias reaching identical code is not a widening.
 */
export const PANEL_HANDLERS = Object.freeze({
  // ── navigate ──────────────────────────────────────────────────────────────
  ENTER_CHAT_ROOM: handler(DESTINATION_SHAPE.NAVIGATE),
  OPEN_VERSE_INFO: handler(DESTINATION_SHAPE.NAVIGATE),

  // ── client-state ──────────────────────────────────────────────────────────
  SELECT_CHANNEL: handler(DESTINATION_SHAPE.CLIENT_STATE),
  OPEN_DESIGN_STUDIO: handler(DESTINATION_SHAPE.CLIENT_STATE),
  OPEN_OWNER_SETUP: handler(DESTINATION_SHAPE.CLIENT_STATE),

  // ── sheet ─────────────────────────────────────────────────────────────────
  OPEN_DESIGN_CUSTOMIZE_SHEET: handler(DESTINATION_SHAPE.SHEET),
  OPEN_CHANNEL_MENU: handler(DESTINATION_SHAPE.SHEET),
  OPEN_INVITE_SHEET: handler(DESTINATION_SHAPE.SHEET),
  OPEN_CHATROOM_CREATE_SHEET: handler(DESTINATION_SHAPE.SHEET),
  OPEN_ROOM_CREATE_SHEET: handler(DESTINATION_SHAPE.SHEET),
  OPEN_ROOM_EDIT_SHEET: handler(DESTINATION_SHAPE.SHEET),
  OPEN_CHANNEL_CREATE_SHEET: handler(DESTINATION_SHAPE.SHEET),
  REQUEST_CHANNEL_ACCESS: handler(DESTINATION_SHAPE.SHEET),
  OPEN_ACCESS_REQUESTS_SHEET: handler(DESTINATION_SHAPE.SHEET),
  OPEN_PINNED_PANEL: handler(DESTINATION_SHAPE.SHEET),
  OPEN_REPORT_TARGET_SHEET: handler(DESTINATION_SHAPE.SHEET),
  // The Rora share sheet, opened on a Verse invite. Registered as a SHEET
  // rather than DIRECT_API even though the arm performs a write first: what the
  // operator ends up looking at is a sheet that owns the rest of the outcome,
  // and DIRECT_API would keep the Command Panel open underneath it. The mint is
  // still awaited and a refusal is still reported as `failed` with the
  // backend's own reason — a rate limit or a non-owner must not open an empty
  // sheet with no link in it.
  SHARE_VERSE_INVITE: handler(DESTINATION_SHAPE.SHEET),

  // ── embedded ──────────────────────────────────────────────────────────────
  OPEN_COMMAND_PANEL: handler(DESTINATION_SHAPE.EMBEDDED),
  OPEN_COMMAND_HELP: handler(DESTINATION_SHAPE.EMBEDDED),

  // ── focus-inline ──────────────────────────────────────────────────────────
  FOCUS_COMPOSER: handler(DESTINATION_SHAPE.FOCUS_INLINE),
  FOCUS_RUNTIME_REGION: handler(DESTINATION_SHAPE.FOCUS_INLINE),

  // ── runtime-dispatch ──────────────────────────────────────────────────────
  READER_RUNTIME_ACTION: handler(DESTINATION_SHAPE.RUNTIME_DISPATCH),
  SHOWCASE_RUNTIME_ACTION: handler(DESTINATION_SHAPE.RUNTIME_DISPATCH),
  COLLECTION_ATLAS_RUNTIME_ACTION: handler(DESTINATION_SHAPE.RUNTIME_DISPATCH),
  DISCOVERY_LOOP_RUNTIME_ACTION: handler(DESTINATION_SHAPE.RUNTIME_DISPATCH),

  // ── direct-api ────────────────────────────────────────────────────────────
  // The only first-party command row that itself performs destructive state
  // replacement. §4.1's rule — "a row that removes, restricts, resets, or
  // archives is dangerous" — selects exactly this one out of 96 authored ids.
  RESET_DESIGN_TO_DEFAULT: handler(DESTINATION_SHAPE.DIRECT_API, {
    danger: true,
    requiresConfirmation: true,
    confirmAction: DESTRUCTIVE_ACTION.DESIGN_RESET,
  }),
});

/**
 * The 114 registered intents a panel row may NOT execute. They are live paths with
 * their own result surfaces; the panel is simply not one of their callers.
 *
 * Derived from the Phase 0a frozen intent surface and asserted against it.
 */
export const NON_PANEL_INTENTS = Object.freeze([
  "FOCUS_AESTHETIC", "OPEN_AESTHETIC_CANVAS", "APPLY_AESTHETIC_SUGGESTION",
  "CANVAS_ADD_ITEM_REQUEST", "CANVAS_REMOVE_ITEM_REQUEST", "OPEN_MESSAGES",
  "OPEN_THREAD", "OPEN_FEED_ITEM", "OPEN_COMMENTS", "OPEN_CHAT_ROOM",
  "SHARE_POST", "SHARE_BOARD", "SHARE_TRACKER", "SEND_CHAT_MESSAGE",
  "CREATE_THREAD", "OPEN_NEWS_ITEM", "OPEN_EXTERNAL", "UPDATE_VERSE_PREF",
  "SUBSCRIBE_VERSE", "OPEN_TOS", "EXIT_VERSE", "NAVIGATE_TO_FEED", "OPEN_HOME",
  "MARK_ACTIVITY_READ", "OPEN_ACTIVITY_TARGET", "SET_ANIME_TASTE",
  "OPEN_SERIES", "OPEN_SERIES_FEED", "OPEN_SERIES_CHAT", "OPEN_WATCHLIST",
  "OPEN_WATCH_ENTRY", "WATCHLIST_UPDATE_STATUS", "OPEN_ART_ITEM",
  "PIN_ART_ITEM", "SET_TECH_INTERESTS", "SET_TECH_LEVEL", "OPEN_TECH_PROJECT",
  "CREATE_TECH_PROJECT", "OPEN_TECH_ITEM", "CREATE_TECH_ITEM",
  "OPEN_GRUNGE_BOARD", "SET_FEED_LANE", "OPEN_PROFILE", "OPEN_PROFILE_EXPANDED",
  "PROFILE_EXPANDED_GO_TO_POST", "CLOSE_PROFILE_PANEL", "OPEN_DISCOVER_ROOMS",
  "OPEN_ROOMS", "CLOSE_DISCOVER_ROOMS", "SAVE_JOINED_ROOMS", "SAVE_CHATROOMS",
  "REMOVE_CHATROOM", "REMOVE_JOINED_ROOM", "OPEN_AESTHETIC_TRACKER",
  "OPEN_ROOM_GATE", "TOGGLE_VERSE_DRAWER", "CLOSE_OVERLAY", "LEAVE_CHAT_ROOM",
  "MARK_CHANNEL_READ", "PIN_MESSAGE", "UNPIN_MESSAGE", "ARCHIVE_CHANNEL",
  "OPEN_CHANNEL_EDIT_SHEET", "CREATE_CHANNEL_FROM_SUGGESTED",
  "DISMISS_SUGGESTED_CHANNEL", "APPROVE_ACCESS_REQUEST", "DENY_ACCESS_REQUEST",
  "COMPLETE_SETUP_TASK", "JUMP_TO_CHANNEL", "JUMP_TO_RULES",
  "OPEN_DEFERRED_FEATURE",
  "OPEN_CHANNEL_HUB_ACCOUNT", "DISMISS_RESTRICTION", "RETRY_CHAT_CONNECTION",
  "OPEN_REACTION_PICKER", "OPEN_ATTACH_PICKER", "OPEN_STATUS_PAGE",
  "OPEN_PRIVATE_MESSAGES", "CLOSE_PRIVATE_MESSAGES", "OPEN_DM_THREAD",
  "LEAVE_DM_THREAD", "OPEN_USER_OVERLAY", "OPEN_SEED_ASSET_FOCUS",
  "OPEN_VERSE_READER", "OPEN_VERSE_WATCH", "OPEN_POST_FOCUS", "OPEN_POST",
  "CLOSE_POST_FOCUS", "POSTFOCUS_OPEN_POST", "SET_AESTHETIC_FILTER",
  "SET_FEED_SEED", "CLEAR_FEED_SEED", "OPEN_POST_MODAL", "POST_CREATED",
  "OPEN_EXPLORE", "CLOSE_EXPLORE", "OPEN_ACTIVITY_OVERLAY",
  "OPEN_VERSE_SETTINGS", "OPEN_VERSE_SETTINGS_SECTION", "CLOSE_VERSE_SETTINGS",
  "OPEN_BOARD_CREATION", "BOARD_CREATED", "BOARD_CONTENT_UPDATED",
  "OPEN_AESTHETIC_TABLET_BOARD", "OPEN_AESTHETIC_TABLET_BOARD_SECTION",
  "OPEN_AESTHETIC_TABLET_VIEWER", "CLEAR_AESTHETIC_TABLET_VIEWER",
  "OPEN_AESTHETIC_TABLET_FEED_SEED", "CLOSE_VIEW_PROFILE",
  "OPEN_AESTHETIC_TABLET_VIEW_BOARD", "CLOSE_VIEW_BOARD",
  "OPEN_AESTHETIC_TABLET_POST_FOCUS",
  // Phase 0 adds this arm. Member tools emits it after every successful role or
  // status change and `verseNav` had no case for it, so the in-panel roster
  // stayed stale (H10). It is emitted by a destination, never by a command row.
  "REFRESH_VERSE_MEMBERS",
]);

const NON_PANEL_SET = new Set(NON_PANEL_INTENTS);

/** Is this intent a registered handler arm at all? */
export function isRegisteredIntent(intent) {
  const key = String(intent || "");
  return Object.prototype.hasOwnProperty.call(PANEL_HANDLERS, key) || NON_PANEL_SET.has(key);
}

/** May a Command Panel row execute this intent? */
export function isPanelExecutable(intent) {
  const entry = PANEL_HANDLERS[String(intent || "")];
  return !!entry && entry.panelExecutable === true;
}

export function handlerFor(intent) {
  return PANEL_HANDLERS[String(intent || "")] || null;
}

/** Every registered intent — the complete arm surface, panel or not. */
export function registeredIntents() {
  return [...Object.keys(PANEL_HANDLERS), ...NON_PANEL_INTENTS];
}

/**
 * The confirmation policy, at the boundary.
 *
 * A manifest row may RAISE confirmation on a row that does not require it; it
 * can never lower it. `manifestCommands` is the one provider whose rows are not
 * authored here, so the registry — not the row — is the authority on whether a
 * destructive intent may run unconfirmed.
 */
export function resolveConfirmation(command) {
  const entry = handlerFor(command?.intent);
  const declaredByRow = command?.requiresConfirmation === true;
  if (!entry) return { required: declaredByRow, action: null, danger: command?.danger === true };
  return {
    required: entry.requiresConfirmation === true || declaredByRow,
    action: entry.confirmAction,
    danger: entry.danger === true || command?.danger === true,
  };
}
