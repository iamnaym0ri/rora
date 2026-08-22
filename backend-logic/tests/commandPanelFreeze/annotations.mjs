// Command Panel V2 — Phase 0a. The NON-DERIVED layer.
// ---------------------------------------------------------------------------
// Everything the freeze can observe by executing code or reading the file that
// contains it is derived elsewhere. This module holds only what genuinely
// cannot be: the backend service on the far side of an HTTP call, the authority
// that service enforces, and the deep-recon defect ids that apply to a row.
//
// It is deliberately small, and every entry names where it came from. Treat it
// as evidence with a citation, not as observation:
//
//   A derived field failing the freeze means the product changed.
//   An annotated field failing the freeze means someone edited this file.
//
// That asymmetry is the reason the two are kept apart. Phase 0's brief needs to
// know which of its properties are load-bearing and which are testimony.

export const ANNOTATION_PROVENANCE = Object.freeze({
  source: "doc_key='command_panel_deep_recon' §A2, §A4, §B2, §H (2026-08-18, HEAD 5b4b3a97)",
  derivedElsewhere: [
    "HTTP method + URL — destinations.mjs, read from the destination component",
    "confirmation mechanism — destinations.mjs, window.confirm literals",
    "outcome visibility — destinations.mjs, toast/inline-error presence",
    "destination shape, sheet key, handler body hash — intentSurface.mjs",
    "role tri-state, capability gate, payload shape — inventory.mjs, by execution",
  ],
  caveat: "The service/authority columns below were traced by the deep recon, not re-executed here. A backend refactor can invalidate them without failing this suite. Named as a gap in the Phase 0a report §F.",
});

// Defects that apply to EVERY row rather than to particular ones. Recorded once
// instead of repeated 81 times, because a defect on every row is a property of
// the execution seam — which is exactly what Phase 0 replaced.
//
// PHASE 0 EDITED THIS LIST DELIBERATELY. The four global defects were the
// execution seam itself, and the seam is what Phase 0 rebuilt; leaving them
// asserted on 197 rows after the repair would make the baseline claim a defect
// that no longer exists. The pre-Phase-0 text is kept beneath each entry so the
// transition is legible in the file rather than only in a report.
export const GLOBAL_EXECUTION_DEFECTS = Object.freeze([]);

// What the global list held before Phase 0, and what closed each one. Retained
// as history: a future phase reading only the empty list above would have no
// way to know these were repaired rather than never recorded.
export const GLOBAL_EXECUTION_DEFECTS_REPAIRED_IN_PHASE_0 = Object.freeze([
  {
    id: "H02",
    was: "`requiresConfirmation` is normalized on every row and read by nothing.",
    closedBy: "commands/commandHandlerRegistry.js::resolveConfirmation is read by the panel executor before every run; the policy is authored per intent so a manifest row can raise it but never lower it. Frozen per row as `panelRequiresConfirmation`.",
  },
  {
    id: "H08",
    was: "The `rora:command-panel:execute` telemetry event has no listener anywhere in the repository.",
    closedBy: "Replaced by `rora:command-panel:result`, emitted AFTER the outcome is known and carrying it. Still has no persistent sink — that is Phase 3 — but it now carries something worth persisting and something a browser test can await.",
  },
  {
    id: "H19",
    was: "No focus trap or focus-return contract; runCommand closes the panel before the destination exists.",
    closedBy: "commands/commandTriggerRegistry.js captures the trigger inside the click and restores it, refusing a detached node; every result declares COMMAND_FOCUS.DESTINATION or RESTORE. The panel no longer closes before it knows — `ownsOverlay` decides.",
  },
  {
    id: "H24",
    was: "runCommand awaits no acknowledgement, so a no-op and a success begin with the same visible event.",
    closedBy: "Every panel-executable arm returns a typed CommandResult, awaited by the executor and rendered by commandResultReporter. Frozen per row as `observableResultToCaller: \"typed-result\"`.",
  },
]);

// Per-command defects. Keyed by the frozen command id.
//
// PHASE 0 EDITED THIS MAP DELIBERATELY. An id is removed when the defect it
// names no longer reproduces on that row. Ids Phase 0 cleared:
//
//   H01  resource attach to the current channel sent the string "null"
//   H02  declared confirmation was never read
//   H03  View account 409'd on Reader and Showcase
//   H05  Open setup revealed nothing
//   H09  Approve access request always failed
//   H10  the roster went stale after moderation
//   H11  mute wrote an expiry no send path read
//   H22  a failed private-room creation could leave a room behind
//   H24  a silent no-op and a success looked identical
//
// Ids deliberately LEFT in place, with the phase that owns them:
//
//   H04  a Showcase setup path opens the panel with an invalid section (Phase 4)
//   H07  dead contract surface — compiled `commandPanel.style`, COMMAND_SOURCE.CONTEXT (Phase 2)
//   H14  resource create + placement partial success (Phase 4 — Resources rebuild)
//   H18  two audit streams, each UI reading only one (Phase 5)
//   H27  `command:help` reopens the panel searching "help" (Phase 8)
//   H28  resource delete leaves storage bytes and links (Phase 6)
export const COMMAND_DEFECTS = Object.freeze({
  "owner:access-requests":  [],
  "moderation:queue":       [],
  "setup:open-checklist":   [],
  "runtime:setup-progress": [],
  "command:help":           ["H27"],
  "verse:info":             [],
  "comms:focus-composer":   [],
  "stats:channel-activity": [],
  "stats:verse-overview":   [],
  "reader:stats":           [],
  "design:reset":           [],
  "resources:open-library": ["H14", "H28"],
  "resources:search":       ["H14", "H28"],
  "resources:add":          ["H14"],
  "resources:add-link":     ["H14"],
  "resources:add-text":     ["H14"],
  "resources:upload-public-file": ["H14"],
  "resources:import-pack":  ["H14"],
  "resources:storage-note": ["H07"],
  "resources:status":       ["H07"],
  "members:open-directory": [],
  "members:moderate":       [],
  "members:report":         [],
  "showcase:new-work":      [],
  "showcase:open-works":    [],
  "showcase:open-sets":     [],
  "showcase:open-materials":[],
  "showcase:add-material":  [],
  "showcase:share-wall":    ["H07"],
  "showcase:view-setup":    ["H04"],
  "owner:create-room":      [],
  "audit:history":          ["H18"],
  "diagnostics:recipe":     ["H18"],
});

// The hop the freeze cannot see: which backend service ultimately runs, and what
// it actually enforces. `client-only` means no durable authority is involved.
const A = (service, enforces, defects = []) => Object.freeze({ terminalAuthority: { service, enforces }, defects });

export const INTENT_ANNOTATIONS = Object.freeze({
  // ── Client-only: no durable authority anywhere on the path ────────────────
  FOCUS_COMPOSER:        A("client-only", "none — DOM query then .focus(); absent selector fails silently"),
  ENTER_CHAT_ROOM:       A("client-only", "none — route/state change; membership is enforced when the room loads"),
  SELECT_CHANNEL:        A("client-only", "none — route/state change"),
  OPEN_COMMAND_PANEL:    A("client-only", "none — reopens the panel on an embedded section; the section's own API calls carry the authority"),
  OPEN_COMMAND_HELP:     A("client-only", "none — reopens the panel with the search field seeded 'help'"),
  OPEN_VERSE_INFO:       A("client-only", "none — navigates to a manifest `settings` route the compiler does not emit"),
  OPEN_PINNED_PANEL:     A("client-only", "none — opens the pinned sheet over hydrated state"),
  OPEN_MEMBER_LIST:      A("verseService member serialization", "active membership at the members route"),

  // ── Sheet + API ───────────────────────────────────────────────────────────
  OPEN_CHATROOM_CREATE_SHEET: A("verseService.createVerseRoomHandler", "canonical verses.owner_user_id via _requireVerseOwner; a failed owner-membership insert now compensates the room and reports rolled-back or partial (Phase 0, H22)", []),
  OPEN_ROOM_EDIT_SHEET:       A("verseService room update/archive handlers", "canonical verses.owner_user_id; last public room protected"),
  OPEN_CHANNEL_CREATE_SHEET:  A("verseService channel create handler", "canonical verses.owner_user_id"),
  OPEN_CHANNEL_MENU:          A("verseService channel update handler", "canonical verses.owner_user_id"),
  OPEN_INVITE_SHEET:          A("verseService invite handler", "canonical verses.owner_user_id; recent-invite rate cap"),
  REQUEST_CHANNEL_ACCESS:     A("verseService access-request handler", "authenticated member"),
  OPEN_ACCESS_REQUESTS_SHEET: A("verseService access-request handler", "canonical owner; APPROVE is still refused server-side with 409 ACCESS_APPROVAL_UNSUPPORTED, and the client no longer offers it (Phase 0, H09)", []),
  OPEN_REPORT_TARGET_SHEET:   A("verseModerationService.createReport", "active membership or canonical owner; 10/hour rate limit"),
  OPEN_MODERATION_QUEUE_SHEET: A("verseModerationService.patchReport", "canonical owner or active mod/moderator; escalated terminal resolution owner-only; Resource Core removal failure remains non-fatal but is now RETURNED by the service, forwarded by the route and rendered as a partial application (Phase 0, H13)", []),
  OPEN_RESTRICTED_CHANNELS_SHEET: A("verseService restricted-channel read", "canonical owner"),
  OPEN_VERSE_STATS_SHEET:     A("verseAnalyticsService.getVerseAnalyticsSummary", "canonical owner or active mod/moderator; failed reads now return available:false with a state and a reason via the three-state value rule (Phase 0, H15)", []),
  OPEN_SUPPORT_STATUS_SHEET:  A("recipe live-context read + manifest support state", "read-only; no durable authority"),
  OPEN_RECIPE_DIAGNOSTICS_SHEET: A("client hydrated state + optional auditService read", "audit read requires owner/mod; the rest is a client snapshot", ["H18"]),
  OPEN_AUDIT_HISTORY_SHEET:   A("auditService over verse_audit_events", "canonical owner or active mod; verse_owner_audit_events is a separate stream this view never reads", ["H18"]),
  OPEN_DESIGN_CUSTOMIZE_SHEET: A("Config Core config route (legacy /admin/config lane for unbound instances)", "canonical owner; DB guard blocks raw builder_config writes to a canonical Verse"),
  RESET_DESIGN_TO_DEFAULT:    A("Config Core reset / guarded legacy route", "canonical owner; semantically idempotent; audited through the config authority; the panel now awaits it and confirms before running (Phase 0, H02)", []),
  OPEN_DESIGN_STUDIO:         A("Design Studio binding + Config Core canonical writer", "canonical owner AND active owner membership AND exact recipe/binding/revision match"),

  // ── Panel-close-only ──────────────────────────────────────────────────────
  OPEN_OWNER_SETUP:           A("none", "none — client-only; the handler now reveals the checklist, scrolls and focuses it, and verifies it is in the document before reporting (Phase 0, H05)", []),

  // ── Runtime dispatch ──────────────────────────────────────────────────────
  READER_RUNTIME_ACTION:      A("readerRuntimeService (on the later submit, not on dispatch)", "dispatch returns {handled, reason} and toasts when the runtime is absent; the write itself derives canonical owner / active membership"),
  SHOWCASE_RUNTIME_ACTION:    A("showcaseRuntimeService (on the later submit, not on dispatch)", "window CustomEvent with no listener count, acknowledgement or rejection; vanishes when the wall is unmounted", []),
});
