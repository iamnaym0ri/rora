// Channel Hub Switchboard — public presentation barrel (Phase 4A-R3A).
//
// ISOLATED. Exports only presentation code (components + pure view model +
// pure shape adapters). It imports NO fixture module, NO backend module, and NO
// live client, so it is safe for R3B to import into the runtime branch.
//
// ===========================================================================
// SwitchboardShell — public prop contract (presentation-only)
// ===========================================================================
// The shell consumes validated presentation envelopes + typed intent callbacks
// ONLY. It never accepts or infers: raw role/permission as authority, raw
// runtime_flags, builder/config docs, backend models/services, session objects,
// Supabase clients, route objects, unbounded arrays, signed/private media URLs,
// or live-refresh ownership.
//
//   domain            { verseId:number, name:string, descriptor?:string,
//                       ownerLabel?:string }
//   wall              R2 switchboardWallSummary v1 envelope, or null
//                       { version, verseId, generatedAt, cursor?, nextCursor?,
//                         rooms:[{ id, name, channels:[ readable | locked ] }] }
//   stage             R1 stage envelope, or null
//                       { version, verseId, roomId, channelId, messages:[...],
//                         controls?, nextCursor? }
//   people            FRONTEND people envelope, or null
//                       { version, verseId, members:[{ subaccountId, displayName,
//                         role, membershipState, presenceState }] }
//                     (from a backend people schema via
//                      adaptPeopleBackendToFrontend — R3B binds the live one.)
//   material          material envelope, or null
//   reference         references envelope, or null
//   presence          FRONTEND presence envelope (verse-wide summary), or null
//                       { version, verseId, activeCount, members? }
//   selection         initial display state, not authority:
//                       { view:'floor'|'channel', roomId?, channelId?,
//                         fallbackReason? }
//   stageIdentity     open channel identity when it is NOT on the current wall
//                       page (the wall is paginated), or null:
//                       { name, kind, topic?, postingState?, readPolicy? }
//   network           { state:'initial'|'loading'|'empty'|'ready'|'stale'
//                       |'offline'|'recoverable_error'|'typed_denial',
//                       httpError?:{ status:number }, fallbackReason?, generatedAt? }
//   composerState     resolved composer truth, or null
//                       { sendControl?, retryControl?, attachControl?,
//                         postingLabel?, offline?, failedSend?, failedBody? }
//   commandControl    control descriptor for the single universal Command entry
//   exitControl       control descriptor for global Exit
//   inviteControl     control descriptor (render only if a real invite exists)
//   createControl     owner +Channel control descriptor (permission-hidden else)
//   ownerSetupControl owner first-run setup control descriptor
//   nowMs             number | null — deterministic "now" for relative times
//   onIntent(action)  typed-intent sink (records only; no success mutation)
//   onOpenCommand()   opens the shared universal Command Panel (owned elsewhere)
//   onExit()          existing verse navigation (no history trap)
//
// Every control descriptor is { truth, action?, reason?, id?, label? } in the
// frontend OR backend truth vocabulary (normalizeControl accepts both).
// ===========================================================================

export { default as SwitchboardShell } from "./SwitchboardShell.jsx";
export { default as SwitchboardDomainMast } from "./SwitchboardDomainMast.jsx";
export { default as SwitchboardWall } from "./SwitchboardWall.jsx";
export { default as SwitchboardChannelRibbon } from "./SwitchboardChannelRibbon.jsx";
export { default as SwitchboardStage } from "./SwitchboardStage.jsx";
export { default as SwitchboardContextPane } from "./SwitchboardContextPane.jsx";
export { default as SwitchboardLiveDock } from "./SwitchboardLiveDock.jsx";
export { default as SwitchboardStatus } from "./SwitchboardStatus.jsx";
export { default as SwitchboardSkeleton } from "./SwitchboardSkeleton.jsx";
export { default as SwitchboardControl } from "./SwitchboardControl.jsx";

export * from "./switchboardViewModel.js";
export * from "./switchboardPresentationAdapter.js";
