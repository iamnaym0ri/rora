// Channel Hub Switchboard — machine-readable acceptance atlas (Phase 4A-R1B).
//
// FIXTURE_ONLY / design evidence. Pure data. This is the coverage + visual +
// responsive + control-truth + accessibility oracle that R2 (data) and R3
// (presentation) must satisfy. It carries NO authority and imports no runtime.

import { HUB_FIXTURE_VOCABULARY, HUB_DENSE_FIXTURE_MINIMUMS } from "../fixtureVocabulary.js";

export const ACCEPTANCE_MATRIX_VERSION = 1;

// R1B control-truth classification vocabulary (brief §11).
export const CONTROL_TRUTH_CLASS = Object.freeze({
  REAL_EXISTING_AUTHORITY: "REAL_EXISTING_AUTHORITY",
  REAL_LATER_ADAPTER: "REAL_LATER_ADAPTER",
  PERMISSION_HIDDEN: "PERMISSION_HIDDEN",
  HONESTLY_UNAVAILABLE: "HONESTLY_UNAVAILABLE",
  DEFERRED_PRODUCT_CONTRACT: "DEFERRED_PRODUCT_CONTRACT",
  REFERENCE_ONLY: "REFERENCE_ONLY",
});

const C = CONTROL_TRUTH_CLASS;

// ---------------------------------------------------------------------------
// Adapter shape map — the key R2/R3 handoff. Grounded in the locked R1A code.
// ---------------------------------------------------------------------------

export const ADAPTER_SHAPE_MAP = Object.freeze({
  dualValid: Object.freeze(["wall", "stage", "material", "references"]),
  divergent: Object.freeze({
    people: {
      frontendEnvelope: "{ version, verseId, members:[{ subaccountId, role, membershipState, presenceState }] }",
      backendSchema: "{ version, kind:'people', verseId, membership:{ count, members:[+role] }, activePresence?, controls? }",
      r3Obligation: "R3 must adapt the backend people schema into the frontend people-envelope shape; membership and active presence stay distinct in both.",
    },
    presence: {
      frontendEnvelope: "{ version, verseId, activeCount, members? }",
      backendSchema: "{ version, kind:'presence', verseId, roomId, channelId, source:'chat_active', presence:{ activeCount, members?, expiresAt? } }",
      r3Obligation: "R3 must lift backend presence.activeCount to the frontend top-level activeCount.",
    },
    command: {
      frontendEnvelope: "{ version, verseId, action:{ intent, target } }",
      backendSchema: "{ version, kind:'command', verseId, provider:'universal_command', commands:[{ id, label, intent }] }",
      r3Obligation: "R3 dispatches one typed intent to the existing universal Command provider; no Channel-Hub-owned panel.",
    },
  }),
  controlTruthLayerMap: Object.freeze({ honestly_unavailable: "unavailable" }),
  actionIntentLayerMap: Object.freeze({ open_profile: "open_member_profile", report_target: "report_content" }),
  backendOnlyIntents: Object.freeze(["jump_message", "pin_content", "create_channel"]),
});

// ---------------------------------------------------------------------------
// Canonical composition rules (§9.1) and design-language rejections (§9.2).
// ---------------------------------------------------------------------------

export const VISUAL_ACCEPTANCE_RULES = Object.freeze([
  { id: "VR-01", rule: "Domain identity is established before the interface reads as generic chat chrome.", passWhen: "domain mast present and dominant", rejectWhen: "interface reads as generic chat first" },
  { id: "VR-02", rule: "The node wall communicates simultaneous life without a permanent Discord channel rail.", passWhen: "content-forward preview cards", rejectWhen: "server rail + channel rail + member rail anatomy" },
  { id: "VR-03", rule: "The primary stage is always legible as the current conversational focus.", passWhen: "one focused stage", rejectWhen: "stage lost among panels" },
  { id: "VR-04", rule: "Context surfaces support the stage/Verse; they are not independent dashboards.", passWhen: "contextual People/Material/Reference", rejectWhen: "permanent dashboards" },
  { id: "VR-05", rule: "People is contextual and presence-aware, not a permanent member rail.", passWhen: "membership distinct from presence, contextual", rejectWhen: "permanent member rail" },
  { id: "VR-06", rule: "Material and Reference remain distinct but visually coherent.", passWhen: "distinct surfaces", rejectWhen: "merged or indistinguishable" },
  { id: "VR-07", rule: "Only one universal Command launcher exists.", passWhen: "single launcher", rejectWhen: "duplicate launcher or recipe-owned panel" },
  { id: "VR-08", rule: "Design/Owner/Add-Banner/duplicate controls do not appear as standalone permanent chrome.", passWhen: "routed through Command/contextual shortcut", rejectWhen: "stray permanent buttons" },
  { id: "VR-09", rule: "Owner setup guidance disappears after resolution and never persists as clutter.", passWhen: "setup guidance transient", rejectWhen: "persistent setup clutter" },
  { id: "VR-10", rule: "Empty states remain natural and truthful.", passWhen: "calm empty", rejectWhen: "desperate/attention-begging empty" },
  { id: "VR-11", rule: "Busy/burst states become richer through real fixture data, not animation or fake counts.", passWhen: "richness from real data", rejectWhen: "fabricated activity/motion" },
  { id: "VR-12", rule: "No fixture requires a second configuration authority or local permission decision.", passWhen: "authority stays server-owned", rejectWhen: "fixture-local permission/config authority" },
  { id: "VR-13", rule: "No active dock appears before R7.", passWhen: "dock inactive/absent", rejectWhen: "active dock pre-R7" },
  { id: "VR-14", rule: "Status is never color-only (unread/presence/role/denial/stale/failure).", passWhen: "non-color pairing", rejectWhen: "color-only status" },
  { id: "VR-15", rule: "Rora's global shell recedes; it does not visually dominate the owner's domain.", passWhen: "Rora recedes", rejectWhen: "global shell elevated above domain" },
  { id: "VR-16", rule: "No unsupported control is added to make the surface look capable.", passWhen: "controls truthful", rejectWhen: "decorative unsupported controls" },
  { id: "VR-17", rule: "Channel cards do not fracture the Verse into unrelated mini-apps.", passWhen: "nodes in one Verse", rejectWhen: "independent mini-apps" },
  { id: "VR-18", rule: "Not a single feed with decorative cards; not a generic admin dashboard.", passWhen: "Switchboard composition", rejectWhen: "feed-with-cards or dashboard" },
]);

// ---------------------------------------------------------------------------
// Responsive recomposition matrix (§10). For each viewport, where each semantic
// slot goes. A slot may move (sheet/overlay/ribbon/chip) but never silently
// vanish unless permission-hidden or unavailable.
// ---------------------------------------------------------------------------

export const RESPONSIVE_SLOTS = Object.freeze([
  "domainIdentity", "navigationWall", "wallSummary", "stage", "composer",
  "people", "material", "reference", "commandEntry", "exit",
]);

export const RESPONSIVE_DISPOSITIONS = Object.freeze([
  "absent_unauthorized", "omitted_inaccessible", "moved_responsive",
  "hidden_phase", "unavailable_no_effect", "deferred_product",
]);

export const RESPONSIVE_MATRIX = Object.freeze({
  1440: { behavior: "Full canonical composition; wall + stage + eligible contextual pane; no permanent member rail; one Command launcher.", slots: { navigationWall: "docked wall", people: "docked/contextual pane", commandEntry: "single launcher", exit: "verse navigation" } },
  1280: { behavior: "Context pane may overlay rather than compress the stage; identity + node-wall legibility preserved.", slots: { people: "overlay", material: "overlay", reference: "overlay" } },
  1024: { behavior: "Compact header; coherent wall/stage balance; no inaccessible control from reduced width.", slots: { domainIdentity: "compact header" } },
  768: { behavior: "Wall recomposes into the live ribbon; stage remains primary; contextual surfaces become overlays/sheets.", slots: { navigationWall: "live ribbon", people: "sheet", material: "sheet", reference: "sheet" } },
  390: { behavior: "Domain bar + channel chip strip + floor/home + channel-stage + bottom sheets; explicit global Exit; no desktop rail.", slots: { navigationWall: "chip strip + floor", people: "bottom sheet", material: "bottom sheet", reference: "bottom sheet", exit: "explicit Exit Verse" } },
  320: { behavior: "All critical actions reachable at 44px; long content safe; no horizontal page overflow; no clipped Exit/navigation.", slots: { commandEntry: "reachable", exit: "reachable" } },
  zoom_200: { behavior: "Adopt phone-equivalent composition; keyboard/focus order remains coherent.", slots: { navigationWall: "phone-equivalent", people: "sheet" } },
});

// ---------------------------------------------------------------------------
// Control-truth and authority ledger (§11). Every classified interaction.
// ---------------------------------------------------------------------------

export const CONTROL_TRUTH_LEDGER = Object.freeze([
  { control: "select/open channel", class: C.REAL_LATER_ADAPTER, phase: "R2/R3", r0Basis: "chat authority owns read; Switchboard wiring later", fixture: "REAL frontend/backend control with open_channel intent" },
  { control: "send message", class: C.REAL_LATER_ADAPTER, phase: "R3/R4", r0Basis: "/chat/send authority; retry key added in R4", fixture: "REAL send control + send action contract" },
  { control: "reply", class: C.REAL_LATER_ADAPTER, phase: "R3/R4", r0Basis: "exact-channel reply authority", fixture: "send action replyToMessageId (uuid, exact channel)" },
  { control: "attachment", class: C.REAL_LATER_ADAPTER, phase: "R4", r0Basis: "bounded current attachment capability", fixture: "send action attachments<=1 (metadata only)" },
  { control: "retry", class: C.HONESTLY_UNAVAILABLE, phase: "R4", r0Basis: "no authoritative duplicate suppression until R4", fixture: "honestly_unavailable control + failed receipt; retry reuses actionKey but stays deferred" },
  { control: "discard", class: C.REAL_LATER_ADAPTER, phase: "R3/R4", r0Basis: "client-only local removal (no server mutation)", fixture: "discardHubSendAction → explicit discarded local state" },
  { control: "mark read", class: C.REAL_LATER_ADAPTER, phase: "R3", r0Basis: "server read markers; optimistic UI rolls back", fixture: "mark_read intent (exact channel)" },
  { control: "mark unread", class: C.HONESTLY_UNAVAILABLE, phase: "R4/later", r0Basis: "no server mark-unread mutation", fixture: "honestly_unavailable control" },
  { control: "pin / reference", class: C.REAL_LATER_ADAPTER, phase: "R5", r0Basis: "pins repaired (D-005-B/UUID)", fixture: "references adapter + open_reference intent" },
  { control: "open People / member profile", class: C.REAL_LATER_ADAPTER, phase: "R5", r0Basis: "account projection authority", fixture: "open_profile/open_member_profile intent" },
  { control: "presence display", class: C.REAL_LATER_ADAPTER, phase: "R2", r0Basis: "/chat/active aggregate", fixture: "presence adapter source:'chat_active'; membership separate" },
  { control: "open/attach Resource", class: C.REAL_LATER_ADAPTER, phase: "R5", r0Basis: "Resource Core placements/signed access", fixture: "material adapter + open_resource intent" },
  { control: "promote attachment", class: C.HONESTLY_UNAVAILABLE, phase: "R6", r0Basis: "no complete promotion lifecycle", fixture: "unavailable control with reason" },
  { control: "search / navigation (Command)", class: C.REAL_EXISTING_AUTHORITY, phase: "R3/R5", r0Basis: "universal Command host exists", fixture: "command adapter typed intents; single provider" },
  { control: "invite", class: C.REAL_LATER_ADAPTER, phase: "R5", r0Basis: "existing admission authority", fixture: "typed intent to existing service (no fixture grant)" },
  { control: "report / moderate", class: C.REAL_LATER_ADAPTER, phase: "R5/R6", r0Basis: "shared moderation target resolver", fixture: "report_target/report_content intent" },
  { control: "create/edit/archive channel", class: C.REAL_LATER_ADAPTER, phase: "R5", r0Basis: "room/channel services (owner/mod)", fixture: "create_channel intent, permission-hidden for member" },
  { control: "reorder room/channel", class: C.HONESTLY_UNAVAILABLE, phase: "R5?", r0Basis: "no proven reorder route", fixture: "unavailable control with reason" },
  { control: "access request", class: C.REAL_LATER_ADAPTER, phase: "R5", r0Basis: "request route exists", fixture: "typed intent; no grant" },
  { control: "access approval (unsupported)", class: C.HONESTLY_UNAVAILABLE, phase: "R1–R5", r0Basis: "409 ACCESS_APPROVAL_UNSUPPORTED", fixture: "unavailable control; never modeled as success" },
  { control: "owner setup", class: C.REAL_LATER_ADAPTER, phase: "R5", r0Basis: "server task truth; mounting/order fix", fixture: "REAL control via Command (owner scene)" },
  { control: "visual edit / identity media", class: C.REAL_LATER_ADAPTER, phase: "R5", r0Basis: "Config Core structured mutation", fixture: "typed intent to Command→Config Core (no direct write)" },
  { control: "universal Command", class: C.REAL_EXISTING_AUTHORITY, phase: "R3/R5", r0Basis: "one universal host + bounded focus intents", fixture: "command adapter; single launcher" },
  { control: "Exit Verse", class: C.REAL_EXISTING_AUTHORITY, phase: "R3", r0Basis: "existing verse navigation (not history hack)", fixture: "history contract allowGlobalExit:true, trapBack:false" },
  { control: "active dock", class: C.DEFERRED_PRODUCT_CONTRACT, phase: "R7", r0Basis: "reserve inactive state only", fixture: "REFERENCE_ONLY note; semantic dock stays inactive" },
  { control: "reactions", class: C.HONESTLY_UNAVAILABLE, phase: "later", r0Basis: "no backend/action path", fixture: "omitted; no inert icons" },
  { control: "edit/delete message", class: C.HONESTLY_UNAVAILABLE, phase: "later", r0Basis: "no backend contract", fixture: "omitted" },
  { control: "slow mode", class: C.HONESTLY_UNAVAILABLE, phase: "later", r0Basis: "no end-to-end enforcement", fixture: "omitted" },
  { control: "mute", class: C.DEFERRED_PRODUCT_CONTRACT, phase: "Phase 9", r0Basis: "no preference/notification authority", fixture: "omitted" },
  { control: "roles / capabilities", class: C.DEFERRED_PRODUCT_CONTRACT, phase: "Phase 8", r0Basis: "owner/mod/member only", fixture: "display labels only; no management" },
  { control: "notices / inbox", class: C.DEFERRED_PRODUCT_CONTRACT, phase: "Phase 9", r0Basis: "no notice authority", fixture: "omitted; no decorative badge" },
]);

// ---------------------------------------------------------------------------
// Accessibility acceptance contract (§12). Locked requirements for R3/R6.
// ---------------------------------------------------------------------------

export const ACCESSIBILITY_CONTRACT = Object.freeze({
  landmarks: ["header(domain)", "nav(wall/navigation)", "main(primary stage)", "complementary(context surfaces)", "dialog(sheets/overlays)", "global Exit control"],
  headingHierarchy: "Verse → room group → channel/stage; logical, no skipped levels",
  keyboardReachability: "every REAL control reachable by keyboard",
  rovingTabindex: "wall/channel navigation uses roving tabindex",
  focusReturn: ["overlays", "sheets", "member profiles", "universal Command"],
  accessibleNames: "channel identity + unread/occupancy carried in the accessible name, not glyph-only",
  nonColorPairing: ["unread", "live/recent/away presence", "private/locked", "role", "stale", "offline", "denial", "failed send"],
  liveRegions: { polite: ["new-message", "reconnect status"], assertive: ["send failure", "blocking error"] },
  nestedInteractiveBan: "no interactive control inside message text/content",
  touchTargets: "minimum 44px",
  reducedMotion: "reduced-motion becomes immediate/static",
  zoom200: "phone-equivalent composition; focus order coherent",
  longContent: "long names/messages safe under text resize",
  screenReaderJourneys: ["first entry", "resume", "channel change", "denial fallback", "open/close context", "Exit"],
  certification: "LOCKED acceptance requirement for R3/R6 — NOT runtime-certified in R1B",
});

// ---------------------------------------------------------------------------
// 1:1 design-spec trace (master packet §5) → acceptance rules + scenes + notes.
// ---------------------------------------------------------------------------

export const DESIGN_SPEC_TRACE = Object.freeze([
  { section: "§5.1 promise/constraints", rules: ["VR-01", "VR-11", "VR-16"], scenes: ["SB-CORE-OWNER-NORMAL-1440", "SB-CORE-BURST-DENSE-1440"], correction: "Recipe presentation over shared systems; no fabricated motion." },
  { section: "§5.2 canonical anatomy", rules: ["VR-01", "VR-02", "VR-03", "VR-04", "VR-07"], scenes: ["SB-CORE-OWNER-NORMAL-1440"], correction: "Dock is R7; shown as reserved-inactive only." },
  { section: "§5.3 domain header", rules: ["VR-01", "VR-08", "VR-15"], scenes: ["SB-CORE-OWNER-NORMAL-1440"], correction: "Inbox omitted (no real source, Phase 9)." },
  { section: "§5.4 living node wall", rules: ["VR-02", "VR-11", "VR-14", "VR-17"], scenes: ["SB-CORE-BURST-DENSE-1440", "SB-CONTENT-MIXED-CHANNELS"], correction: "One aggregate read (R2); no per-card pollers." },
  { section: "§5.5 navigation/continuity", rules: ["VR-03"], scenes: ["SB-CORE-RETURNING-MEMBER-RESUME", "SB-CORE-AUTHORIZED-DEEP-LINK", "SB-NAV-HISTORY-BACK"], correction: "Popstate seal removed; global Exit retained; URL is IDs only." },
  { section: "§5.6 primary stage", rules: ["VR-03", "VR-16"], scenes: ["SB-POLICY-POSTING-DISABLED-READONLY", "SB-NET-FAILED-SEND"], correction: "Reactions/edit/delete absent; retry honestly unavailable until R4." },
  { section: "§5.7 People/identity", rules: ["VR-05"], scenes: ["SB-CTX-PEOPLE", "SB-POLICY-INACTIVE-MEMBER"], correction: "Membership ≠ live presence; role labels display-only; delegation is Phase 8." },
  { section: "§5.8 Material/reference", rules: ["VR-06"], scenes: ["SB-CTX-MATERIAL", "SB-CTX-REFERENCE", "SB-CONTENT-LINK"], correction: "Attachment promotion unavailable; pins/references distinct from Resources." },
  { section: "§5.9 universal Command", rules: ["VR-07", "VR-08"], scenes: ["SB-CTX-COMMAND-HANDOFF"], correction: "Reuse existing panel; typed deep links only; no recipe console." },
  { section: "§5.10 responsive recomposition", rules: ["VR-02", "VR-13"], scenes: ["SB-RESP-768-RIBBON", "SB-RESP-390-PHONE", "SB-RESP-320-SMALL", "SB-RESP-ZOOM-200"], correction: "Phone is not a collapsed desktop; no split dock on phone." },
  { section: "§5.11 state atlas", rules: ["VR-10", "VR-11"], scenes: ["SB-NET-INITIAL-LOADING", "SB-NET-STALE", "SB-NET-OFFLINE", "SB-NET-RECOVERABLE-ERROR", "SB-CORE-FIRST-ENTRY-OWNER-EMPTY"], correction: "Quiet stays quiet; burst only from real data." },
  { section: "§5.12 visual/material system", rules: ["VR-14", "VR-15"], scenes: ["SB-CORE-OWNER-NORMAL-1440"], correction: "Neutral surfaces + ember; owner-expression via Config Core design-profile only." },
  { section: "§5.13 accessibility", rules: ["VR-14"], scenes: ["SB-RESP-320-SMALL", "SB-RESP-ZOOM-200"], correction: "Landmarks/roving/focus-return/non-color — locked for R3/R6." },
  { section: "§5.15 component anatomy", rules: ["VR-04", "VR-07"], scenes: ["SB-CORE-OWNER-NORMAL-1440"], correction: "Names are proposals; ownership stays shared platform." },
  { section: "§5.16 inspector axes", rules: ["VR-11"], scenes: ["SB-CORE-BURST-DENSE-1440"], correction: "Prototype is a matrix; every control has a real effect or honest unavailable." },
]);

// ---------------------------------------------------------------------------
// Required canonical scenes (§8) and viewports (§10) — coverage assertions.
// ---------------------------------------------------------------------------

export const REQUIRED_CANONICAL_SCENES = Object.freeze([
  "SB-CORE-OWNER-NORMAL-1440",
  "SB-CORE-MEMBER-BUSY-UNREAD-1440",
  "SB-CORE-BURST-DENSE-1440",
  "SB-CORE-FIRST-ENTRY-OWNER-EMPTY",
  "SB-CORE-FIRST-ENTRY-VISITOR-SPARSE",
  "SB-CORE-RETURNING-MEMBER-RESUME",
  "SB-CORE-AUTHORIZED-DEEP-LINK",
  "SB-CORE-INVALID-ARCHIVED-FALLBACK",
  "SB-CORE-CROSS-VERSE-FALLBACK",
  "SB-POLICY-PRIVATE-MEMBER",
  "SB-POLICY-PRIVATE-OUTSIDER",
  "SB-POLICY-POSTING-DISABLED-READONLY",
  "SB-POLICY-TYPED-DENIAL",
  "SB-POLICY-INACTIVE-MEMBER",
  "SB-POLICY-ARCHIVED-CHANNEL",
  "SB-CONTENT-LONG-NAMES",
  "SB-CONTENT-LONG-MESSAGE",
  "SB-CONTENT-ATTACHMENT-MEDIA",
  "SB-CONTENT-LINK",
  "SB-CONTENT-REMOVED-RESTRICTED",
  "SB-CONTENT-MIXED-CHANNELS",
  "SB-NET-INITIAL-LOADING",
  "SB-NET-STALE",
  "SB-NET-OFFLINE",
  "SB-NET-RECOVERABLE-ERROR",
  "SB-NET-FAILED-SEND",
  "SB-NET-RECONNECT",
  "SB-CTX-PEOPLE",
  "SB-CTX-MATERIAL",
  "SB-CTX-REFERENCE",
  "SB-CTX-COMMAND-HANDOFF",
  "SB-CTX-OWNER-CONTRAST",
  "SB-PRES-NO-METADATA",
  "SB-PRES-UNKNOWN-METADATA",
  "SB-PRES-OBSOLETE-ENV",
  "SB-PRES-CANONICAL",
  "SB-DEFERRED-R7-DOCK-REFERENCE",
]);

export const REQUIRED_VIEWPORTS = Object.freeze(["1440", "1280", "1024", "768", "390", "320", "zoom_200"]);

// ---------------------------------------------------------------------------
// Exact handoff ledgers.
// ---------------------------------------------------------------------------

export const R2_HANDOFF = Object.freeze({
  mustProduce: [
    "switchboardWallSummarySchema payloads: room-grouped readable channel summaries with bounded latest line, unread count, bounded presence (activeCount + <=12 minis), safe media metadata (no signed URL), readPolicy/postingState, activityAt, generatedAt, bounded cursor/nextCursor.",
    "Private/denied channels omitted, OR the content-free switchboardLockedChannelSummarySchema placeholder ({access:'locked', id, roomId}) only.",
    "switchboardStageAdapterSchema: <=100 messages, <=24 controls, optional nextCursor.",
    "switchboardPeopleAdapterSchema: membership {count, members(+role)} separate from activePresence.",
    "switchboardPresenceAdapterSchema: source:'chat_active', bounded presence.",
    "switchboardMaterialAdapterSchema and switchboardReferencesAdapterSchema: bounded projections + typed targets.",
    "switchboardCommandAdapterSchema: provider:'universal_command' + typed intents.",
  ],
  mustProve: [
    "per-candidate-lane authority applied before aggregation (no cross-Verse/private leak).",
    "one aggregated read; no N+1 per-card message/presence/resource requests.",
    "cursor pagination + bounded freshness; dense-community query/index plan (channel messages by (channel_id, created_at), read markers by actor/channel, presence by canonical lane + last_seen_at, Resource placement by Verse/scope).",
    "no adapter field carries authority, raw runtime_flags, or private content.",
  ],
  scenesToSatisfy: ["SB-POLICY-PRIVATE-OUTSIDER", "SB-CONTENT-REMOVED-RESTRICTED", "SB-CORE-BURST-DENSE-1440", "SB-NET-STALE", "SB-CTX-PEOPLE"],
});

export const R3_HANDOFF = Object.freeze({
  mustRender: [
    "domain mast + living node wall + one primary stage + contextual People/Material/Reference + single universal Command launcher.",
    "responsive recomposition across all REQUIRED_VIEWPORTS per RESPONSIVE_MATRIX (move, do not amputate).",
    "honest empty/loading/stale/offline/denial/failed-send states.",
    "adapter-shape adaptation for people/presence/command per ADAPTER_SHAPE_MAP.divergent.",
  ],
  mustSatisfy: [
    "all VISUAL_ACCEPTANCE_RULES; reject all §9.2 design-language failures.",
    "control-truth per CONTROL_TRUTH_LEDGER; no fixture role/control label acts as authority.",
    "semantic-state precedence: authorized deep link → authorized resume → first-entry floor; global Exit without Back trap; dock inactive.",
    "presentation resolution: consume server presentationKey at exactly one branch; eligible Channel Hubs mount Switchboard only for the exact canonical key and show honest unavailable truth while the public key is unresolved or malformed.",
    "ACCESSIBILITY_CONTRACT (certified in R3/R6, not R1B).",
  ],
  pixelBaselineBinding: "When R3 builds production components, bind Playwright/visual baselines per scene×viewport using this catalog's scene IDs and REQUIRED_VIEWPORTS. R1B does not create pixel baselines because no production shell exists yet.",
});

export const DEFERRED_LEDGER = Object.freeze([
  { phase: "R4", items: ["idempotent send/duplicate suppression", "optimistic send", "Retry (currently honestly unavailable)", "attachment upload", "composer behavior"] },
  { phase: "R5", items: ["People/presence wiring", "Material/Resource placement", "references/pins repair", "universal Command consolidation", "owner setup mounting"] },
  { phase: "R6", items: ["full responsive certification", "attachment promotion (if lifecycle exists)", "axe/keyboard/SR certification"] },
  { phase: "R7", items: ["real secondary-thread dock (semantic dock stays inactive until then)"] },
  { phase: "Phase 8", items: ["roles/capabilities/delegation"] },
  { phase: "Phase 9", items: ["notices/inbox/ACPv2", "mute", "reactions backend"] },
  { phase: "Phase 10", items: ["creator defaults"] },
  { phase: "Layout phase", items: ["Floorplan / Concourse alternate Layout Profiles"] },
  { phase: "Security (post–Variant Layer / pre-external-user)", items: ["authenticated two-private-Verse cross-instance certification (R0-SEC-DEFER-01..10) — not R1B's responsibility, not relabeled complete"] },
]);

// ---------------------------------------------------------------------------
// Axis coverage descriptors — a guaranteed backstop that covers every vocabulary
// value at least once (mirrors the R1A vocabulary test shape).
// ---------------------------------------------------------------------------

export function axisCoverageDescriptors() {
  const base = {
    version: 1,
    fixtureOnly: true,
    load: "normal",
    content: "link",
    actor: "member",
    channel: "readable",
    network: "initial",
    navigation: "first",
    controlTruth: "real",
    responsive: "1440",
    presentation: "no_metadata",
    scale: { channels: 8, messages: 80, members: 24 },
  };
  const out = [];
  for (const [axis, values] of Object.entries(HUB_FIXTURE_VOCABULARY)) {
    for (const value of values) {
      const descriptor = { ...base, [axis]: value, scale: { ...base.scale } };
      if (descriptor.load === "dense") descriptor.scale = { ...HUB_DENSE_FIXTURE_MINIMUMS };
      out.push(descriptor);
    }
  }
  return out;
}
