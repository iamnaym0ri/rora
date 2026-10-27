'use strict';

const {
  evaluateRecipeCreationEligibility,
} = require('./recipeCreationPolicy.cjs');

// ── SHEET ELIMINATION — control surfaces shared by more than one recipe ─────
//
// Three of the sheets being replaced were mounted by several recipes against
// the SAME command, the SAME route and the SAME fields: invite (3), report (5)
// and audit history (3). Transcribing each of them three or five times is how a
// field goes missing in one copy and nobody notices, which is the specific
// failure this phase was warned about. They are written once and referenced.
//
// This is not a recipe branch and it does not travel into the panel: these are
// plain declarations in the catalog, indistinguishable at the contract from a
// recipe that spelled them out itself.

/**
 * The invite surface — a FACTORY, not a constant, and the parameter is why.
 *
 * It was a shared frozen object carrying `completeSetupTask: 'copy-invite'`,
 * which is a step only `channel_hub` declares. Hearth's step is
 * `invite-first-members` and Open Hours' is `invite-first-open-hour`, so in two
 * of the three recipes that mount this surface the completion call named a task
 * the manifest does not have — and `POST /setupTasks/:key/done` answers 400
 * `SETUP_TASK_UNKNOWN` for exactly that. The client swallows a 400, so creating
 * an invite in Hearth or Open Hours ticked nothing and said nothing.
 *
 * Sharing the surface is still right; sharing the task key never was. The
 * `setupTaskKey` gate in `channelHubSetupChecklist.contract.mjs` now fails the
 * build if a recipe names a step it does not declare.
 */
function inviteSurface(setupTaskKey) {
  return Object.freeze({
    commandId: 'comms:invite',
    kind: 'form',
    description: 'Verse-scoped invite. Anyone with this link can join.',
    submitLabel: 'Create invite',
    busyLabel: 'Creating…',
    fields: [
      { key: 'days', type: 'number', label: 'Expires in (days)', min: 1, max: 30, default: 7 },
    ],
    submit: {
      via: 'request',
      method: 'POST',
      endpoint: '/verses/{verseId}/invites',
      body: { expires_in_days: { field: 'days' } },
      fallbackErrorMessage: 'Failed to create invite',
    },
    onSuccess: {
      // The sheet fired this on create AND on copy; its own comment records that
      // creating the link is what satisfies the task, so once is right.
      completeSetupTask: setupTaskKey,
      message: 'Invite created.',
      show: [{ path: 'invite_url', label: 'Share link', as: 'copyable' }],
    },
  });
}

/**
 * ACTIVE INVITE LINKS — the operator's view of what this Verse has minted.
 *
 * A revoke endpoint has existed since invites shipped and nothing could
 * enumerate what there was to revoke, so an owner who had shared a link and
 * wanted it dead had to still be holding the link. This is the missing half.
 *
 * SHARED BY THE THREE RECIPES THAT HAVE INVITES, for the same reason
 * `inviteSurface` is: a list and its revoke action transcribed three times is
 * how one copy silently loses the confirmation.
 *
 * THE ROWS CARRY NO TOKEN. `GET /verses/:id/invites` returns an id and a
 * six-character tail, and the row action revokes BY ID — because a list is a
 * different exposure from the one-time copy at creation: it puts every live
 * token for a Verse into one payload that lands in browser memory, in a
 * screenshot, and in any log that captures a response body.
 */
const INVITE_LINKS_SOURCE = Object.freeze({
  key: 'invite-links',
  label: 'Invite link',
  from: 'request',
  endpoint: '/verses/{verseId}/invites',
  path: 'invites',
  valuePath: 'id',
  labelPath: 'token_tail',
  emptyReason: 'No invite links have been created yet.',
});

const INVITE_LINKS_SURFACE = Object.freeze({
  commandId: 'access:invite-links',
  kind: 'queue',
  description: 'Every link this Verse has minted, newest first. Revoking one is immediate and cannot be undone — anyone still holding it simply stops being able to join.',
  rows: {
    source: 'invite-links',
    idPath: 'id',
    summaryPaths: [
      { path: 'status', label: 'state' },
      { path: 'expires_at', label: 'expires' },
      { path: 'use_count', label: 'uses' },
      { path: 'max_uses', label: 'max' },
      { path: 'created_by_name', label: 'created by' },
      { path: 'created_at', label: 'created' },
    ],
    emptyMessage: 'No invite links have been created yet.',
  },
  rowActions: [{
    key: 'revoke',
    label: 'Revoke link',
    tone: 'danger',
    confirm: 'invite.revoke',
    // Only a link that can still let someone in is worth revoking. An expired
    // or already-revoked row keeps its place in the list as a record and
    // offers no action, rather than offering one that does nothing.
    visibleWhen: { rowPath: 'revocable', equals: true },
    submit: {
      via: 'request',
      method: 'DELETE',
      endpoint: '/verses/{verseId}/invites/id/{rowId}',
      fallbackErrorMessage: 'Failed to revoke this invite',
    },
  }],
});

const REPORT_REASON_OPTIONS = Object.freeze([
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'hate', label: 'Hate' },
  { value: 'sexual_content', label: 'Sexual content' },
  { value: 'violence', label: 'Violence' },
  { value: 'scam', label: 'Scam / fraud' },
  { value: 'off_topic', label: 'Off-topic' },
  { value: 'other', label: 'Other' },
]);

/**
 * The report surface. `commandId` varies (three recipes call it
 * `moderation:report-verse`, one calls it `reader:report-archive`) and the
 * channel variant carries one extra wire field, so the shared part is a factory
 * rather than a constant.
 *
 * `contextLabel` is deliberately NOT carried across. The sheet needed it
 * because its title bar said only "Report"; the panel renders the command's own
 * label — "Report this channel", "Report this room", "Report this archive" —
 * so the context is on screen already and a second copy of it would be noise.
 */
function reportSurface(commandId, { includeChannel = false } = {}) {
  const body = {
    target_type: { seedFrom: 'command.payload.target_type' },
    reason: { field: 'reason' },
    details: { field: 'details' },
  };
  if (includeChannel) body.channel_id = { seedFrom: 'command.payload.channel_id' };
  return {
    commandId,
    kind: 'form',
    description: 'A verse moderator will review this.',
    submitLabel: 'Send report',
    busyLabel: 'Sending…',
    fields: [
      { key: 'reason', type: 'choice', label: 'Reason', default: 'spam', options: REPORT_REASON_OPTIONS },
      { key: 'details', type: 'longtext', label: 'Details (optional)', maxLength: 2000, rows: 4, nullWhenEmpty: true, placeholder: 'Add context for the moderator (optional)' },
    ],
    submit: {
      via: 'request',
      method: 'POST',
      endpoint: '/verses/{verseId}/moderation/reports',
      body,
      fallbackErrorMessage: 'Failed to submit report',
    },
    onSuccess: {
      reset: true,
      message: 'Thanks. Your report has been sent to the verse moderators.',
    },
  };
}

// The route defaults `limit` to 50, which is exactly what the sheet asked for,
// so dropping the query string is behaviour-identical rather than a change.
const AUDIT_HISTORY_SOURCE = Object.freeze({
  key: 'audit-events',
  label: 'Audit event',
  from: 'request',
  endpoint: '/verses/{verseId}/audit/events',
  path: 'events',
  valuePath: 'id',
  labelPath: 'summary',
  emptyReason: 'No audit events yet.',
});

const AUDIT_HISTORY_SURFACE = Object.freeze({
  commandId: 'audit:history',
  kind: 'read-list',
  description: 'Most recent verse-scoped events first. Records start from when the audit table was migrated; older actions are not backfilled.',
  rows: { source: 'audit-events', idPath: 'id', emptyMessage: 'No audit events yet.' },
});

// ── Channel Hub first-run tasks ─────────────────────────────────────────────
//
// The one setup checklist for `channel_hub`, shared by all three starters the
// way the invite surface is shared by the three recipes that mount it. Written
// once because three transcriptions of the same six lines is how one copy
// silently loses a step.
//
// Every key here is DERIVABLE from state the Verse already reads
// (`recipeState`), which is the difference between this list and the generic
// three it replaces: `pin-welcome` / `post-first` had no observer at all, so a
// completed step stayed "to do" until the owner clicked the row that marked it.
// `channelHubSetupProgress.js` is the observer, and it is the SAME answer the
// floating checklist and the Command Panel's Setup section both read.
//
// `commandId` is the exact panel row the step opens. `intent` stays for the
// recipe surface, which interprets it itself; the panel resolves the id,
// because `OPEN_COMMAND_PANEL` is carried by eleven rows and matching on the
// intent alone picks whichever one the Map happened to see last.
const CHANNEL_HUB_FIRST_RUN_TASKS = Object.freeze([
  Object.freeze({
    key: 'create-first-channel',
    label: 'Add a channel of your own',
    hint: 'The starter rooms are a shape, not a plan — add the first channel that is yours.',
    intent: 'OPEN_COMMAND_PANEL',
    commandId: 'owner:create-channel',
    done: false,
  }),
  Object.freeze({
    key: 'post-first',
    label: 'Post the first message',
    hint: 'An empty room reads as abandoned. Say the first thing.',
    intent: 'FOCUS_COMPOSER',
    commandId: 'comms:focus-composer',
    done: false,
  }),
  Object.freeze({
    key: 'set-channel-topic',
    label: 'Give a channel a topic',
    hint: 'One line under the channel name tells members what belongs there.',
    intent: 'OPEN_COMMAND_PANEL',
    commandId: 'owner:edit-channel',
    done: false,
  }),
  Object.freeze({
    key: 'pin-welcome',
    label: 'Pin a welcome',
    hint: 'Pin the message you want every new member to land on.',
    intent: 'OPEN_PINNED_PANEL',
    commandId: 'nav:open-rules',
    done: false,
  }),
  Object.freeze({
    key: 'copy-invite',
    label: 'Create an invite link',
    hint: 'Nobody arrives on their own. Make the link and send it.',
    intent: 'OPEN_COMMAND_PANEL',
    commandId: 'comms:invite',
    done: false,
  }),
]);

const ARCHETYPE_DEFINITIONS = Object.freeze({
  hybrid_club: {
    label: 'Hybrid Club',
    purpose: 'Balanced social verse blending feed, boards, and chat.',
    bestUse: 'Private collectives, fandom rooms, mixed-interest clubs.',
    defaultSurface: 'feed',
    defaultStyleProfile: 'social_dark',
    defaultTone: 'expressive',
    defaultLayoutPreset: 'three_region',
    defaultNavbarPreset: 'standard',
    defaultUseDrawer: false,
    defaultFeedFamily: 'text_image',
    defaultFeedSort: 'trending',
    allowedSorts: ['trending', 'latest'],
    drawerPromoteTypes: ['settings', 'inbox', 'profile', 'exit'],
    defaultFeatures: {
      boards: true,
      chat_room: true,
      discovery_rail: true,
      gathering: false,
    },
    feedRouteMode: 'hybrid',
    messagesRouteMode: 'standard',
    boardRouteMode: 'compact',
    contentPosture: 'mixed social',
    interactionModel: 'club',
    // PHASE 10B-A2 Task 3 — per-archetype hints for new behaviors.
    feedEmphasis:        { emphasis: 'mixed',     mediaWeight: 0.55 },
    discoveryPosture:    { rail: 'auto',  surface: 'feed', maxItems: 12 },
    boardOrdering:       { defaultOrder: 'recent',  allowMemberSort: true },
    conversationPosture: { posture: 'secondary', surfacingPolicy: 'route', primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: false, defaultLanding: 'feed' },
    // PHASE 10B-A2 Task 2 — declared region orchestration policy.
    regionPolicy: {
      shape: 'three_region',
      regions: [
        { id: 'left',    role: 'navigation',      priority: 'sub',     density: 'normal' },
        { id: 'center',  role: 'primary-content', priority: 'primary', density: 'normal' },
        { id: 'right',   role: 'context-rail',    priority: 'sub',     density: 'normal' },
      ],
      acceptedBlockRoles: ['feed', 'discovery', 'identity', 'navigation', 'chat'],
      sharedDataHints:    ['memberCount', 'recentActivity'],
    },
    // PHASE 8A (Hybrid Club) — Soft-presence recipe overlays. These two
    // siblings reframe `hybrid_club` from the legacy "balanced feed/boards/
    // chat" base into the blueprint's soft-presence social home base. Each
    // recipe declares its OWN single-room structural contract (regionPolicy
    // shape `single_room`), so the recipe overlay fully replaces the base
    // archetype's three_region feed/boards/chat posture when active. The
    // base archetype fields above are left untouched and remain the fallback
    // for any recipe-less `hybrid_club` Verse (and the compiler default).
    //
    // SCAFFOLDING ONLY (Phase 8A): the Prompt Engine / Ambient / Trace /
    // Cadence mechanics are NOT implemented here. `primitiveBindings` and the
    // soft-presence `starterStructure` describe rows to WRITE LIVE at
    // instance-creation time in later phases — they are never render-time
    // fixtures. See docs/blueprint.md §5 / §9 and parkingLot.md §4.4.
    recipes: {
      hearth: {
        label: 'Hearth',
        userFacingName: 'Hearth',
        archetypeKey: 'hybrid_club',
        // Single-room shell flag the compiler reads to suppress the legacy
        // feed/boards/chat features and emit a single-room lounge route.
        shellKind: 'single-room',
        commandPanelCapabilities: {
          navigation: true,
          communication: true,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true,
          support: false,
          stats: true,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          countableEntities: [
            { key: 'prompts', singularLabel: 'Prompt', pluralLabel: 'Prompts' },
            { key: 'traces', singularLabel: 'Trace', pluralLabel: 'Traces' },
            { key: 'drops', singularLabel: 'Drop', pluralLabel: 'Drops' },
          ],
          attachmentScopes: [
            { key: 'verse', label: 'Attach Verse', scopeType: 'verse', target: { kind: 'none' }, transport: 'resource_link' },
            { key: 'room', label: 'Attach to Hearth', scopeType: 'hearth', target: { kind: 'fixed', value: 'main' }, transport: 'resource_link' },
          ],
          optionSources: [AUDIT_HISTORY_SOURCE, INVITE_LINKS_SOURCE],
          operationalControls: [
            { key: 'room-state', label: 'Room state', commandIds: ['hearth:mood', 'hearth:host-steward'] },
            { key: 'drop-governance', label: 'Drop governance', commandIds: ['hearth:manage-drops', 'hearth:pinned-drop'] },
            // SHEET ELIMINATION #2 / #7 / #10 — the three surfaces this
            // recipe shares with the others, declared once above.
            {
              key: 'access',
              label: 'Access controls',
              section: 'members',
              // The mint and the ledger are one decision seen from two sides, so
              // they share a group: an owner who creates a link is exactly who
              // needs to see the four they created last month still open.
              commandIds: ['comms:invite', 'access:invite-links'],
              surfaces: [inviteSurface('invite-first-members'), INVITE_LINKS_SURFACE],
            },
            { key: 'reporting', label: 'Report', section: 'moderation', commandIds: ['moderation:report-verse'], surfaces: [reportSurface('moderation:report-verse')] },
            { key: 'audit', label: 'Audit history', section: 'diagnostics', commandIds: ['audit:history'], surfaces: [AUDIT_HISTORY_SURFACE] },
          ],
          healthSignals: [
            { key: 'prompt-writes', label: 'Saving prompts', kind: 'write' },
            { key: 'presence-reads', label: 'Seeing who is around', kind: 'read' },
            { key: 'room-dependencies', label: 'What the room needs', kind: 'dependency' },
          ],
          memberAccount: { state: 'unavailable', label: 'View account', reason: 'This recipe has no member account surface yet.' },
          memberMessaging: { state: 'deferred', reason: 'Direct member messaging is reserved for a later version.' },
          sectionStates: { support: 'not_applicable' },
        },
        // Lounge maps onto the repo-native `feed` surface key (a known,
        // route-safe default surface); the product-facing name is carried
        // here + in the runtime shell, never as the route identity.
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'The Hearth',
        // navigationSkin ∈ {single-room, lobby} only — the anti-Channel-Hub
        // guardrail. Default to single-room.
        defaultNavigationModel: 'single-room',
        defaultStarter: 'cozy_hearth',
        // Modes adjust presence emphasis / owner surface, NOT structure.
        modes: {
          intimate:   { label: 'Intimate',   densityDefault: 'cozy',        navigationSkin: 'single-room' },
          open_house: { label: 'Open House', densityDefault: 'comfortable', navigationSkin: 'single-room' },
        },
        defaultMode: 'intimate',
        // Variants adjust recipe-safe visual + starter defaults only. They
        // reuse existing palette tokens + an exact accent hex so the catalog
        // design-option tables stay unchanged. navigationSkin is pinned to
        // single-room for every variant (a Hearth variant can never add a
        // channel rail).
        variants: {
          cozy: {
            label: 'Cozy',
            modes: ['intimate', 'open_house'],
            defaultMode: 'intimate',
            defaultStarter: 'cozy_hearth',
            visibilityPosture: 'invite_only',
            starterMood: 'slow & golden',
            // warm ember (#e8a24a) on near-black — studio apartment at golden hour.
            designDefaults: { palette: 'ember', accent: '#e8a24a', surface: 'void', density: 'cozy', typography: 'serif', navigationSkin: 'single-room', emptyState: 'quote' },
          },
          studio: {
            label: 'Studio',
            modes: ['intimate', 'open_house'],
            defaultMode: 'intimate',
            defaultStarter: 'cozy_hearth',
            visibilityPosture: 'invite_only',
            starterMood: 'heads-down',
            // cool graphite + accent — creative workspace.
            designDefaults: { palette: 'mono', accent: '#9fb2c9', surface: 'slate', density: 'comfortable', typography: 'inter', navigationSkin: 'single-room', emptyState: 'minimal' },
          },
          salon: {
            label: 'Salon',
            modes: ['intimate', 'open_house'],
            defaultMode: 'intimate',
            defaultStarter: 'cozy_hearth',
            visibilityPosture: 'invite_only',
            starterMood: 'considered',
            // refined charcoal + jewel — intimate members' room.
            designDefaults: { palette: 'violet', accent: '#a678ff', surface: 'dawn', density: 'comfortable', typography: 'serif', navigationSkin: 'single-room', emptyState: 'quote' },
          },
        },
        defaultVariant: 'cozy',
        // Design Primitive slice (Phase 8A static defaults). Bounded to the
        // blueprint-approved slice (§6.1). navigationSkin is bound to the two
        // soft-presence skins only — rails / channel-tabs are rejected.
        allowedDesignControls: {
          palette:        ['none_black', 'rora_teal', 'violet', 'mono', 'ocean', 'sunset', 'ember'],
          accent:         { type: 'hex' },
          surface:        ['void', 'dark', 'midnight', 'slate', 'dim', 'dawn'],
          density:        ['compact', 'comfortable', 'cozy'],
          typography:     ['system', 'inter', 'serif', 'mono_display'],
          navigationSkin: ['single-room', 'lobby'],
          emptyState:     ['quote', 'minimal'],
          banner:         { type: 'url' },
        },
        regionPolicy: {
          shape: 'single_room',
          regions: [
            { id: 'topbar', role: 'verse-identity', priority: 'always',  density: 'comfortable' },
            { id: 'center', role: 'lounge',         priority: 'primary', density: 'cozy' },
          ],
          acceptedBlockRoles: ['verseIdentity', 'hybridClubLounge'],
          sharedDataHints:    ['presenceMap', 'ambientState', 'livePrompt'],
        },
        // PHASE 8A — primitive binding CONFIG/SEED placeholders only. No live
        // verse_prompts / verse_ambient_state / verse_presence_traces rows are
        // written here; `seed` describes rows to write at instance creation in
        // Phase 8B+. Hearth = always-on prompt + mood ambient + traces, NO cadence.
        primitiveBindings: {
          prompt: {
            alwaysOn: true,
            shapesAllowed: ['one_tap', 'word', 'short_text'],
            maxOptions: 4,
            seed: [
              { text: "What's the smallest good thing today?", shape: 'short_text' },
            ],
          },
          ambient: {
            kind: 'mood',
            seed: { label: 'slow & golden', warmth: 70 },
          },
          trace: {
            kinds: ['check_in', 'wave', 'note'],
            windowHours: 48,
          },
          // cadence intentionally absent for Hearth (sibling Open Hours owns it).
        },
        // Owner first-run / setup checklist scaffold (§4.10). Uncompletable
        // placeholders in Phase 8A — they MUST NOT claim completion from fake
        // state; completion triggers wire up with the real mutations later.
        setupChecklist: [
          { key: 'set-room-mood',       label: 'Set the room mood',       hint: 'Pick a word + warmth for tonight.',  intent: 'OPEN_SET_MOOD_SHEET',     phase: 'Phase 3' },
          { key: 'write-first-prompt',  label: 'Write your first prompt',  hint: 'Ask the room one small thing.',     intent: 'OPEN_WRITE_PROMPT_SHEET', phase: 'Phase 2' },
          { key: 'invite-first-members', label: 'Invite first members',    hint: 'Send your invite to three people.', intent: 'OPEN_INVITE_SHEET',       phase: 'Phase 1' },
          { key: 'leave-first-trace',   label: 'Light the room',           hint: 'Leave the first check-in or wave.', intent: 'OPEN_LEAVE_TRACE',        phase: 'Phase 3' },
          { key: 'drop-first-thought',  label: 'Drop the first thought',   hint: 'Share a small note or link.',       intent: 'OPEN_SOFT_COMPOSER',      phase: 'Phase 4' },
          { key: 'pin-first-drop',      label: 'Choose the room focus',    hint: 'Pin one drop, trace, or answer.',   intent: 'OPEN_PINNED_DROP',        phase: 'Phase 4' },
        ],
        // Suggested objects scaffold (§4.11) — config/manifest entries only;
        // no live Prompt/Mood rows are created in Phase 8A.
        suggestedObjects: {
          starterPrompts: [
            { text: 'One word for how today felt.', shape: 'word' },
            { text: 'Show us where you are right now.', shape: 'short_text' },
          ],
          starterMoods: [
            { label: 'slow & golden', warmth: 70 },
            { label: 'quiet focus',   warmth: 35 },
          ],
          traceIdeas: [
            { kind: 'check_in', label: 'Checked in' },
            { kind: 'wave',     label: 'Waved' },
          ],
          dropIdeas: [
            { kind: 'note', label: 'A small note', body: 'One tiny thing worth keeping here.' },
            { kind: 'link', label: 'A link for the room', body: 'Something for later' },
          ],
        },
        starters: {
          cozy_hearth: {
            label: 'Cozy Hearth',
            description: 'One warm room with an always-on prompt, a felt mood, and presence — no channels.',
            // Single-room recipe: no chatrooms/channels (the anti-drift line).
            chatrooms: [],
            firstRunTasks: [
              { key: 'set-room-mood',        label: 'Set the room mood',      hint: 'Pick a word + warmth for tonight.', intent: 'OPEN_SET_MOOD_SHEET' },
              { key: 'write-first-prompt',   label: 'Write your first prompt', hint: 'Ask the room one small thing.',    intent: 'OPEN_WRITE_PROMPT_SHEET' },
              { key: 'invite-first-members', label: 'Invite first members',   hint: 'Send your invite to three people.', intent: 'OPEN_INVITE_SHEET' },
              { key: 'leave-first-trace',     label: 'Light the room',         hint: 'Leave the first check-in or wave.', intent: 'OPEN_LEAVE_TRACE' },
              { key: 'drop-first-thought',    label: 'Drop the first thought', hint: 'Share a small note or link.',       intent: 'OPEN_SOFT_COMPOSER' },
              { key: 'pin-first-drop',        label: 'Choose the room focus',  hint: 'Pin one drop, trace, or answer.',   intent: 'OPEN_PINNED_DROP' },
            ],
            suggestedChannels: [],
          },
        },
      },
      open_hours: {
        label: 'Open Hours',
        userFacingName: 'Open Hours',
        archetypeKey: 'hybrid_club',
        shellKind: 'single-room',
        commandPanelCapabilities: {
          navigation: true,
          communication: true,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true,
          support: false,
          stats: true,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          countableEntities: [
            { key: 'cadences', singularLabel: 'Cadence', pluralLabel: 'Cadences' },
            { key: 'responses', singularLabel: 'Response', pluralLabel: 'Responses' },
            { key: 'rituals', singularLabel: 'Ritual', pluralLabel: 'Rituals' },
          ],
          attachmentScopes: [
            { key: 'verse', label: 'Attach Verse', scopeType: 'verse', target: { kind: 'none' }, transport: 'resource_link' },
            { key: 'room', label: 'Attach to Open Hours', scopeType: 'open_hours', target: { kind: 'fixed', value: 'main' }, transport: 'resource_link' },
            { key: 'cadence', label: 'Attach to Open Hours cadence', scopeType: 'open_hours_cadence', target: { kind: 'placement' }, transport: 'declared_endpoint', endpoint: '/verses/{verseId}/open-hours/cadences/{scopeId}/resources/{resourceId}/links' },
          ],
          optionSources: [AUDIT_HISTORY_SOURCE, INVITE_LINKS_SOURCE],
          operationalControls: [
            { key: 'cadence', label: 'Cadence controls', commandIds: ['openhours:edit-cadence', 'openhours:cadence-lifecycle', 'openhours:start-now'] },
            { key: 'response-governance', label: 'Response governance', commandIds: ['openhours:feature-response'] },
            // SHEET ELIMINATION #2 / #7 / #10 — the three surfaces this
            // recipe shares with the others, declared once above.
            {
              key: 'access',
              label: 'Access controls',
              section: 'members',
              // The mint and the ledger are one decision seen from two sides, so
              // they share a group: an owner who creates a link is exactly who
              // needs to see the four they created last month still open.
              commandIds: ['comms:invite', 'access:invite-links'],
              surfaces: [inviteSurface('invite-first-open-hour'), INVITE_LINKS_SURFACE],
            },
            { key: 'reporting', label: 'Report', section: 'moderation', commandIds: ['moderation:report-verse'], surfaces: [reportSurface('moderation:report-verse')] },
            { key: 'audit', label: 'Audit history', section: 'diagnostics', commandIds: ['audit:history'], surfaces: [AUDIT_HISTORY_SURFACE] },
          ],
          healthSignals: [
            { key: 'cadence-writes', label: 'Saving schedules', kind: 'write' },
            { key: 'response-reads', label: 'Loading replies', kind: 'read' },
            { key: 'schedule-dependencies', label: 'What the schedule needs', kind: 'dependency' },
          ],
          memberAccount: { state: 'unavailable', label: 'View account', reason: 'This recipe has no member account surface yet.' },
          memberMessaging: { state: 'deferred', reason: 'Direct member messaging is reserved for a later version.' },
          sectionStates: { support: 'not_applicable' },
        },
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'Today',
        defaultNavigationModel: 'single-room',
        defaultStarter: 'daily_room',
        modes: {
          club:      { label: 'Club',      densityDefault: 'comfortable', navigationSkin: 'single-room' },
          broadcast: { label: 'Broadcast', densityDefault: 'compact',     navigationSkin: 'single-room' },
        },
        defaultMode: 'club',
        variants: {
          daily_ritual: {
            label: 'Daily Ritual',
            modes: ['club', 'broadcast'],
            defaultMode: 'club',
            defaultStarter: 'daily_room',
            visibilityPosture: 'invite_only',
            starterTheme: 'three words for today',
            // twilight indigo (#9aa6f5) — a club with standing hours.
            designDefaults: { palette: 'violet', accent: '#9aa6f5', surface: 'midnight', density: 'comfortable', typography: 'inter', navigationSkin: 'single-room', emptyState: 'minimal' },
          },
          weekly_club: {
            label: 'Weekly Club',
            modes: ['club', 'broadcast'],
            defaultMode: 'club',
            defaultStarter: 'daily_room',
            visibilityPosture: 'invite_only',
            starterTheme: 'a salon that meets on a schedule',
            // deep plum — a salon that meets on a schedule.
            designDefaults: { palette: 'violet', accent: '#9b5fb0', surface: 'dawn', density: 'comfortable', typography: 'serif', navigationSkin: 'single-room', emptyState: 'quote' },
          },
          standup: {
            label: 'Standup',
            modes: ['club', 'broadcast'],
            defaultMode: 'club',
            defaultStarter: 'daily_room',
            visibilityPosture: 'invite_only',
            starterTheme: "a team's gentle daily",
            // slate utility — a team's gentle daily.
            designDefaults: { palette: 'mono', accent: '#8aa0b8', surface: 'slate', density: 'compact', typography: 'mono_display', navigationSkin: 'single-room', emptyState: 'minimal' },
          },
        },
        defaultVariant: 'daily_ritual',
        allowedDesignControls: {
          palette:        ['none_black', 'rora_teal', 'violet', 'mono', 'ocean', 'sunset', 'ember'],
          accent:         { type: 'hex' },
          surface:        ['void', 'dark', 'midnight', 'slate', 'dim', 'dawn'],
          density:        ['compact', 'comfortable', 'cozy'],
          typography:     ['system', 'inter', 'serif', 'mono_display'],
          navigationSkin: ['single-room', 'lobby'],
          emptyState:     ['quote', 'minimal'],
          banner:         { type: 'url' },
        },
        regionPolicy: {
          shape: 'single_room',
          regions: [
            { id: 'topbar', role: 'verse-identity', priority: 'always',  density: 'comfortable' },
            { id: 'center', role: 'lounge',         priority: 'primary', density: 'comfortable' },
          ],
          acceptedBlockRoles: ['verseIdentity', 'hybridClubLounge'],
          sharedDataHints:    ['presenceMap', 'ambientState', 'liveRitual', 'cadence'],
        },
        // PHASE 6 — Open Hours = scheduled-ritual room. prompt.alwaysOn=false;
        // cadence is PRESENT as config/seed; live cadence rows are created by
        // the Open Hours service and GA reads closed cadence prompts as archive.
        // ambient.kind=theme. trace absent (not specified by the blueprint for
        // Open Hours — do not invent trace-first behavior).
        primitiveBindings: {
          prompt: {
            alwaysOn: false,
            shapesAllowed: ['one_tap', 'word', 'short_text'],
            maxOptions: 4,
          },
          ambient: {
            kind: 'theme',
            seed: { label: 'this week we are…' },
          },
          cadence: {
            // Scheduler/seed config only; never a manifest-baked live ritual.
            seed: [
              {
                recurrence: 'daily',
                openTime: '18:00',
                durationHours: 4,
                timezone: 'UTC',
                promptTemplate: { text: 'Three words for today.', shape: 'word' },
              },
            ],
          },
        },
        setupChecklist: [
          { key: 'pick-ritual-cadence',   label: 'Pick a ritual cadence',     hint: 'Daily, weekly, or custom — when does the room meet?', intent: 'OPEN_EDIT_CADENCE_SHEET', phase: '6' },
          { key: 'confirm-first-ritual',  label: 'Confirm the first ritual',  hint: 'Approve the prompt your first open hour will ask.',   intent: 'OPEN_PICK_RITUALS_SHEET', phase: '6' },
          { key: 'invite-first-open-hour', label: 'Invite for the first open hour', hint: 'Bring people for the first ritual.',           intent: 'OPEN_INVITE_SHEET',       phase: '6' },
          { key: 'archive-first-ritual',  label: 'Archive the first ritual',  hint: 'Close one real cadence-linked ritual into memory.',   intent: 'OPEN_RITUAL_ARCHIVE',    phase: '6' },
          { key: 'start-ritual-rhythm',   label: 'Start the room rhythm',     hint: 'A member answers a real Open Hours ritual.',         intent: 'OPEN_TODAY_RITUAL',      phase: '6' },
          { key: 'feature-first-response', label: 'Feature a response',       hint: 'Host-highlight one real ritual answer.',             intent: 'OPEN_FEATURE_RESPONSE',   phase: '6' },
        ],
        suggestedObjects: {
          starterRituals: [
            { text: 'Three words for today.', shape: 'word' },
            { text: 'Show us your desk.',     shape: 'short_text' },
          ],
          cadenceTemplates: [
            { recurrence: 'daily',  openTime: '18:00', durationHours: 4 },
            { recurrence: 'weekly', days: [1, 3, 5],   openTime: '19:00', durationHours: 3 },
          ],
          weeklyRhythmTemplates: [
            { label: 'Mon question · Wed show-&-tell · Fri wind-down' },
          ],
        },
        starters: {
          daily_room: {
            label: 'Daily Room',
            description: 'One room that runs on a daily ritual with a countdown — responses gather, closed rituals archive. No channels.',
            chatrooms: [],
            firstRunTasks: [
              { key: 'pick-ritual-cadence',    label: 'Pick a ritual cadence',          hint: 'When does the room meet?',              intent: 'OPEN_EDIT_CADENCE_SHEET' },
              { key: 'confirm-first-ritual',   label: 'Confirm the first ritual',       hint: 'Approve the first open hour prompt.',   intent: 'OPEN_PICK_RITUALS_SHEET' },
              { key: 'invite-first-open-hour', label: 'Invite for the first open hour', hint: 'Bring people for the first ritual.',    intent: 'OPEN_INVITE_SHEET' },
              { key: 'archive-first-ritual',   label: 'Archive the first ritual',       hint: 'Close one real ritual into memory.',    intent: 'OPEN_RITUAL_ARCHIVE' },
              { key: 'start-ritual-rhythm',    label: 'Start the room rhythm',          hint: 'A member answers a real ritual.',       intent: 'OPEN_TODAY_RITUAL' },
              { key: 'feature-first-response', label: 'Feature a response',             hint: 'Choose one real answer to highlight.',  intent: 'OPEN_FEATURE_RESPONSE' },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  media_social: {
    label: 'Media Social',
    purpose: 'Fast visual feed with discovery-forward posture.',
    bestUse: 'Media societies, public visual communities, trend-led worlds.',
    defaultSurface: 'feed',
    defaultStyleProfile: 'social_dark',
    defaultTone: 'expressive',
    defaultLayoutPreset: 'three_region',
    defaultNavbarPreset: 'standard',
    defaultUseDrawer: false,
    defaultFeedFamily: 'image_dominant',
    defaultFeedSort: 'trending',
    allowedSorts: ['trending', 'latest'],
    drawerPromoteTypes: ['inbox', 'profile', 'settings'],
    defaultFeatures: {
      boards: false,
      chat_room: true,
      discovery_rail: true,
      gathering: false,
    },
    feedRouteMode: 'media',
    messagesRouteMode: 'standard',
    boardRouteMode: 'compact',
    contentPosture: 'media-first',
    interactionModel: 'discovery',
    feedEmphasis:        { emphasis: 'media',    mediaWeight: 0.85 },
    discoveryPosture:    { rail: 'on',    surface: 'feed', maxItems: 18 },
    boardOrdering:       { defaultOrder: 'recent',  allowMemberSort: false },
    conversationPosture: { posture: 'auxiliary', surfacingPolicy: 'drawer', primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: false, defaultLanding: 'feed' },
    regionPolicy: {
      shape: 'three_region',
      regions: [
        { id: 'left',    role: 'identity',        priority: 'sub',     density: 'compact' },
        { id: 'center',  role: 'primary-content', priority: 'primary', density: 'dense' },
        { id: 'right',   role: 'discovery-rail',  priority: 'sub',     density: 'normal' },
      ],
      acceptedBlockRoles: ['feed', 'discovery', 'identity', 'navigation'],
      sharedDataHints:    ['discoveryFeed', 'activeMembers'],
    },
    recipes: {
      discovery_loop: {
        key: 'discovery_loop',
        label: 'Discovery Loop',
        displayName: 'Discovery Loop',
        userFacingName: 'Discovery Loop',
        archetypeKey: 'media_social',
        shellKind: 'discoveryLoop',
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'Discover',
        defaultNavigationModel: 'lobby',
        defaultStarter: 'starter_loop_foundation',
        defaultVariant: 'feed_society',
        description: 'Media-first social loop with prompt-led posts, visible signal lanes, and a full-bleed discovery surface.',
        purpose: 'Turn a Media Social Verse into a transparent media loop with featured, fresh, prompt, signal, and tag lanes.',
        contentFamily: 'image_dominant',
        layoutFamily: 'masonry',
        focusMode: 'gallery',
        metadataPath: 'metadata.discoveryLoop',
        projectionKey: 'discoveryLoop',
        resourceScope: { scopeType: 'verse', scopeId: null },
        socialEngagementChrome: true,
        starterPackSlug: 'discovery-loop-starter-kit',
        modes: {
          loop: { label: 'Loop', densityDefault: 'compact', navigationSkin: 'lobby' },
        },
        defaultMode: 'loop',
        variants: {
          feed_society: {
            label: 'Feed Society',
            modes: ['loop'],
            defaultMode: 'loop',
            defaultStarter: 'starter_loop_foundation',
            visibilityPosture: 'public',
            starterMood: 'discover-led media world',
            defaultLane: 'discover',
            emphasis: 'Public media rhythm, tags, and community signals.',
            designDefaults: { palette: 'ocean', accent: '#3fe0c8', surface: 'midnight', density: 'compact', typography: 'inter', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
          creator_drop: {
            label: 'Creator Drop',
            modes: ['loop'],
            defaultMode: 'loop',
            defaultStarter: 'starter_loop_foundation',
            visibilityPosture: 'public',
            starterMood: 'owner-curated media drops',
            defaultLane: 'featured',
            emphasis: 'Owner-curated drops, prompt labels, and featured media.',
            designDefaults: { palette: 'ocean', accent: '#3fe0c8', surface: 'midnight', density: 'compact', typography: 'inter', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
          signal_room: {
            label: 'Signal Room',
            modes: ['loop'],
            defaultMode: 'loop',
            defaultStarter: 'starter_loop_foundation',
            visibilityPosture: 'public',
            starterMood: 'high-tempo media society',
            defaultLane: 'signals',
            emphasis: 'Community signal readouts and visible activity.',
            designDefaults: { palette: 'ocean', accent: '#3fe0c8', surface: 'midnight', density: 'compact', typography: 'inter', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
        },
        allowedDesignControls: {
          palette:        ['none_black', 'ocean', 'mono'],
          accent:         { type: 'hex' },
          surface:        ['dark', 'midnight', 'slate'],
          density:        ['compact', 'comfortable'],
          typography:     ['inter', 'system', 'mono_display'],
          navigationSkin: ['lobby'],
          emptyState:     ['minimal'],
          banner:         { type: 'url' },
        },
        themeTokens: {
          accent: '#3fe0c8',
          accentSoft: 'rgba(63, 224, 200, 0.18)',
          bgBase: '#0a0a0f',
          bgRail: '#0f1118',
          bgStage: '#07070b',
          bgElevated: '#151820',
          hairline: 'rgba(238, 240, 247, 0.12)',
          textBase: '#eef0f7',
          textDim: 'rgba(238, 240, 247, 0.68)',
          textFaint: 'rgba(238, 240, 247, 0.42)',
          fontDisplay: '"Archivo", "Inter", system-ui, sans-serif',
          fontBody: '"Archivo", "Inter", system-ui, sans-serif',
          fontMono: '"Space Mono", "JetBrains Mono", ui-monospace, monospace',
          densityRow: '32px',
          densityRowTouch: '44px',
          radiusRow: '8px',
          radiusGlyph: '8px',
        },
        regionPolicy: {
          shape: 'one_region',
          regions: [
            { id: 'center', role: 'discoveryLoop', priority: 'primary', density: 'dense' },
          ],
          acceptedBlockRoles: ['discoveryLoop'],
          sharedDataHints: ['discoveryLoopPosts', 'loopLanes', 'resourceShelf', 'signalReadouts'],
        },
        primitiveBindings: {
          discoveryLoop: {
            recipeKey: 'discovery_loop',
            archetypeKey: 'media_social',
            workContentFamily: 'image_dominant',
            contentFamily: 'image_dominant',
            layoutFamily: 'masonry',
            focusMode: 'gallery',
            sort: 'latest',
            defaultSurface: 'feed',
            defaultSurfaceLabel: 'Discover',
            metadataPath: 'metadata.discoveryLoop',
            projectionKey: 'discoveryLoop',
            resourceScope: { scopeType: 'verse', scopeId: null },
            facets: ['lane', 'interestTags', 'tags', 'featured', 'pinned', 'prompt', 'mediaType'],
            lanes: [
              { key: 'discover', label: 'Discover', reason: 'Featured, fresh, prompt, signal, and tag facets.' },
              { key: 'featured', label: 'Featured', reason: 'Owner-featured and pinned media.' },
              { key: 'fresh', label: 'Fresh', reason: 'Newest visible posts in this loop.' },
              { key: 'prompt', label: 'Prompt', reason: 'Posts grouped by prompt and drop labels.' },
              { key: 'signals', label: 'Signals', reason: 'Visible community activity.' },
              { key: 'tags', label: 'Tags', reason: 'Tag and interest-tag filters.' },
            ],
            safeCopyLabels: {
              ranking: 'How this loop ranks',
              featured: 'Featured by owner',
              fresh: 'Fresh in this loop',
              prompt: 'Popular in this prompt',
              signals: 'Visible community signals',
            },
            endpoints: {
              feed: '/verses/feed',
              item: '/verses/feed/item',
              resources: '/verses/:id/resources',
            },
            features: {
              lanes: true,
              featuredPosts: true,
              pinnedPosts: true,
              promptLabels: true,
              dropLabels: true,
              tagFilters: true,
              resourceShelf: true,
              socialSignals: true,
              mediaFirstComposer: true,
              mediaDetail: true,
              setupStrip: true,
              transparentRanking: true,
              socialEngagementChrome: true,
              personalization: false,
              adaptiveSignals: false,
              mediaVectorFeatures: false,
            },
          },
        },
        commandPanelCapabilities: {
          navigation: true,
          communication: true,
          resources: true,
          recipe: true,
          owner: true,
          moderation: false,
          support: false,
          stats: false,
          design: false,
          setup: true,
          verse: true,
          diagnostics: true,
          discovery: true,
          rooms: false,
          channels: false,
          chat: false,
          gathering: false,
          countableEntities: [
            { key: 'media-posts', singularLabel: 'Media post', pluralLabel: 'Media posts' },
            { key: 'prompts', singularLabel: 'Prompt', pluralLabel: 'Prompts' },
            { key: 'tags', singularLabel: 'Tag', pluralLabel: 'Tags' },
          ],
          attachmentScopes: [
            { key: 'verse', label: 'Attach Verse', scopeType: 'verse', target: { kind: 'none' }, transport: 'resource_link' },
          ],
          operationalControls: [
            { key: 'publishing', label: 'Publishing controls', commandIds: ['discovery-loop:new-media-post', 'discovery-loop:feature-media'] },
            { key: 'starter-materials', label: 'Starter materials', commandIds: ['discovery-loop:import-starter-kit'] },
          ],
          healthSignals: [
            { key: 'media-writes', label: 'Saving media', kind: 'write' },
            { key: 'feed-reads', label: 'Loading the feed', kind: 'read' },
            { key: 'media-dependencies', label: 'What media needs', kind: 'dependency' },
          ],
          memberAccount: { state: 'unavailable', label: 'View account', reason: 'This recipe has no member account surface yet.' },
          memberMessaging: { state: 'deferred', reason: 'Direct member messaging is reserved for a later version.' },
          sectionStates: { support: 'not_applicable' },
        },
        setupChecklist: [
          { key: 'add-loop-description', label: 'Add a loop description', hint: 'Tell members what kind of media belongs here.', intent: 'DISCOVERY_LOOP_EDIT_DESCRIPTION', phase: '3' },
          { key: 'add-first-media-post', label: 'Add your first media post', hint: 'Seed the loop with one visual post or captioned media post.', intent: 'DISCOVERY_LOOP_NEW_MEDIA_POST', phase: '3' },
          { key: 'choose-interest-tags', label: 'Choose interest tags', hint: 'Add tags that help members browse the loop.', intent: 'DISCOVERY_LOOP_MANAGE_TAGS', phase: '3' },
          { key: 'create-first-prompt-label', label: 'Create a prompt label', hint: 'Name the first prompt or drop label members can post into.', intent: 'DISCOVERY_LOOP_ADD_PROMPT_LABEL', phase: '3' },
          { key: 'feature-first-post', label: 'Feature a post', hint: 'Choose one post that should define the loop.', intent: 'DISCOVERY_LOOP_FEATURE_POST', phase: '3' },
          { key: 'add-first-resource', label: 'Add a resource', hint: 'Keep a guide, reference, or credit note in the Verse Library.', intent: 'OPEN_RESOURCE_CREATE', phase: '4' },
          { key: 'share-loop', label: 'Share the loop', hint: 'Copy a link to bring people into the loop.', intent: 'OPEN_SHARE_SHEET', phase: '3' },
        ],
        suggestedObjects: {
          laneLabels: ['Discover', 'Featured', 'Fresh', 'Prompt', 'Signals', 'Tags'],
          promptIdeas: [
            { kind: 'prompt', label: 'Daily media prompt' },
            { kind: 'drop', label: 'Creator drop label' },
          ],
          resourceIdeas: [
            { kind: 'text', label: 'Loop brief' },
            { kind: 'link', label: 'Source or credit link' },
            { kind: 'text', label: 'Signal guide' },
          ],
        },
        starters: {
          starter_loop_foundation: {
            label: 'Loop Foundation',
            description: 'A transparent media loop starter with six lanes, setup tasks, and a planned Verse Library starter kit.',
            chatrooms: [],
            loopLanes: ['discover', 'featured', 'fresh', 'prompt', 'signals', 'tags'],
            starterPackSlug: 'discovery-loop-starter-kit',
            firstRunTasks: [
              { key: 'add-loop-description', label: 'Add a loop description', hint: 'Tell members what kind of media belongs here.', intent: 'DISCOVERY_LOOP_EDIT_DESCRIPTION', done: false },
              { key: 'add-first-media-post', label: 'Add your first media post', hint: 'Seed the loop with one visual post or captioned media post.', intent: 'DISCOVERY_LOOP_NEW_MEDIA_POST', done: false },
              { key: 'choose-interest-tags', label: 'Choose interest tags', hint: 'Add tags that help members browse the loop.', intent: 'DISCOVERY_LOOP_MANAGE_TAGS', done: false },
              { key: 'create-first-prompt-label', label: 'Create a prompt label', hint: 'Name the first prompt or drop label members can post into.', intent: 'DISCOVERY_LOOP_ADD_PROMPT_LABEL', done: false },
              { key: 'feature-first-post', label: 'Feature a post', hint: 'Choose one post that should define the loop.', intent: 'DISCOVERY_LOOP_FEATURE_POST', done: false },
              { key: 'add-first-resource', label: 'Add a resource', hint: 'Keep a guide, reference, or credit note in the Verse Library.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'share-loop', label: 'Share the loop', hint: 'Copy a link to bring people into the loop.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  boards_collections: {
    label: 'Boards / Collections',
    purpose: 'Collection-first board world with supporting feed context.',
    bestUse: 'Moodboards, archives, collection spaces, reference worlds.',
    defaultSurface: 'board',
    defaultStyleProfile: 'gallery',
    defaultTone: 'archival',
    defaultLayoutPreset: 'three_region',
    defaultNavbarPreset: 'quiet',
    defaultUseDrawer: true,
    defaultFeedFamily: 'image_dominant',
    defaultFeedSort: 'latest',
    allowedSorts: ['latest', 'trending'],
    drawerPromoteTypes: ['settings', 'profile', 'exit'],
    defaultFeatures: {
      boards: true,
      chat_room: false,
      discovery_rail: true,
      gathering: false,
    },
    feedRouteMode: 'boards_preview',
    messagesRouteMode: 'standard',
    boardRouteMode: 'immersive',
    contentPosture: 'collection-first',
    interactionModel: 'curation',
    feedEmphasis:        { emphasis: 'media',     mediaWeight: 0.7 },
    discoveryPosture:    { rail: 'auto',  surface: 'side', maxItems: 8 },
    boardOrdering:       { defaultOrder: 'curated', allowMemberSort: true },
    conversationPosture: { posture: 'auxiliary', surfacingPolicy: 'drawer', primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: false, defaultLanding: 'board' },
    regionPolicy: {
      shape: 'three_region',
      regions: [
        { id: 'left',    role: 'navigation',      priority: 'sub',     density: 'compact' },
        { id: 'center',  role: 'board-canvas',    priority: 'primary', density: 'normal' },
        { id: 'right',   role: 'collection-meta', priority: 'sub',     density: 'normal' },
      ],
      acceptedBlockRoles: ['board', 'identity', 'navigation', 'feed'],
      sharedDataHints:    ['boardIndex', 'collectionStats'],
    },
    recipes: {
      collection_atlas: {
        key: 'collection_atlas',
        label: 'Collection Atlas',
        displayName: 'Collection Atlas',
        userFacingName: 'Collection Atlas',
        archetypeKey: 'boards_collections',
        shellKind: 'collectionAtlas',
        defaultSurfaceKey: 'board',
        defaultSurfaceLabel: 'Atlas',
        defaultNavigationModel: 'lobby',
        defaultStarter: 'moodboard_studio',
        defaultVariant: 'moodboard_studio',
        description: 'A source-aware atlas of references, notes, links, files, and visual material.',
        purpose: 'Turn a Collection Verse into a curated map of entries, sections, and sources.',
        contentFamily: 'text_image',
        layoutFamily: 'masonry',
        focusMode: 'contextual',
        metadataPath: 'metadata.collectionAtlas',
        projectionKey: 'collectionAtlas',
        resourceScope: { scopeType: 'verse', scopeId: null },
        socialEngagementChrome: false,
        modes: {
          atlas: { label: 'Atlas', densityDefault: 'comfortable', navigationSkin: 'lobby' },
        },
        defaultMode: 'atlas',
        variants: {
          moodboard_studio: {
            label: 'Moodboard Studio',
            modes: ['atlas'],
            defaultMode: 'atlas',
            defaultStarter: 'moodboard_studio',
            visibilityPosture: 'public',
            starterMood: 'visual source table',
            intent: 'Visual inspiration, materials, palettes, spatial references, style boards.',
            sectionPresets: ['Palette', 'Texture', 'Shape', 'Scenes', 'References'],
            libraryLabel: 'Studio Sources',
            designDefaults: { palette: 'mono', accent: '#5aa87a', surface: 'slate', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
          reference_library: {
            label: 'Reference Library',
            modes: ['atlas'],
            defaultMode: 'atlas',
            defaultStarter: 'reference_library',
            visibilityPosture: 'public',
            starterMood: 'durable source shelf',
            intent: 'Durable source collections, PDFs, links, people, places, terms.',
            sectionPresets: ['Sources', 'People', 'Places', 'Terms', 'Open Questions'],
            libraryLabel: 'Reference Library',
            designDefaults: { palette: 'mono', accent: '#c08b45', surface: 'dark', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
          research_collection: {
            label: 'Research Collection',
            modes: ['atlas'],
            defaultMode: 'atlas',
            defaultStarter: 'research_collection',
            visibilityPosture: 'unlisted',
            starterMood: 'evidence and decisions',
            intent: 'Evidence, decisions, notes, examples, field captures, leads.',
            sectionPresets: ['Evidence', 'Notes', 'Papers', 'Leads', 'Decisions'],
            libraryLabel: 'Research Sources',
            designDefaults: { palette: 'ocean', accent: '#4e8c73', surface: 'midnight', density: 'comfortable', typography: 'inter', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
        },
        allowedDesignControls: {
          palette:        ['none_black', 'mono', 'ocean'],
          accent:         { type: 'hex' },
          surface:        ['dark', 'midnight', 'slate'],
          density:        ['comfortable', 'spacious'],
          typography:     ['inter', 'serif', 'system'],
          navigationSkin: ['lobby'],
          emptyState:     ['minimal'],
          banner:         { type: 'url' },
        },
        themeTokens: {
          accent: '#5aa87a',
          accentSoft: 'rgba(90, 168, 122, 0.18)',
          bgBase: '#0f1512',
          bgRail: '#141b17',
          bgStage: '#17201b',
          bgElevated: '#202921',
          hairline: 'rgba(232, 228, 214, 0.12)',
          textBase: '#e8e4d6',
          textDim: 'rgba(232, 228, 214, 0.68)',
          textFaint: 'rgba(232, 228, 214, 0.44)',
          fontDisplay: '"Source Serif Pro", Georgia, serif',
          fontBody: '"Inter", system-ui, -apple-system, sans-serif',
          fontMono: '"JetBrains Mono", "SF Mono", ui-monospace, monospace',
          densityRow: '36px',
          densityRowTouch: '48px',
          radiusRow: '6px',
          radiusGlyph: '8px',
        },
        regionPolicy: {
          shape: 'one_region',
          regions: [
            { id: 'center', role: 'collectionAtlas', priority: 'primary', density: 'comfortable' },
          ],
          acceptedBlockRoles: ['collectionAtlas'],
          sharedDataHints: ['collectionAtlasEntries', 'sectionPresets', 'sourceLibrary'],
        },
        primitiveBindings: {
          collectionAtlas: {
            recipeKey: 'collection_atlas',
            archetypeKey: 'boards_collections',
            workContentFamily: 'text_image',
            contentFamily: 'text_image',
            layoutFamily: 'masonry',
            focusMode: 'contextual',
            sort: 'latest',
            defaultSurface: 'board',
            metadataPath: 'metadata.collectionAtlas',
            projectionKey: 'collectionAtlas',
            resourceScope: { scopeType: 'verse', scopeId: null },
            facets: ['section', 'tags', 'featured', 'pinned'],
            sourceLibrary: { enabled: true },
            features: {
              featuredEntries: true,
              pinnedEntries: true,
              sectionFilters: true,
              tagFilters: true,
              sourceShelf: true,
              savedImport: false,
              socialEngagementChrome: false,
            },
          },
        },
        commandPanelCapabilities: {
          navigation: true,
          communication: false,
          resources: true,
          recipe: true,
          owner: true,
          moderation: false,
          support: false,
          stats: false,
          design: false,
          setup: true,
          verse: true,
          diagnostics: true,
          rooms: false,
          channels: false,
          chat: false,
          gathering: false,
          discovery: false,
          countableEntities: [
            { key: 'entries', singularLabel: 'Entry', pluralLabel: 'Entries' },
            { key: 'sections', singularLabel: 'Section', pluralLabel: 'Sections' },
            { key: 'sources', singularLabel: 'Source', pluralLabel: 'Sources' },
          ],
          attachmentScopes: [
            { key: 'verse', label: 'Attach Verse', scopeType: 'verse', target: { kind: 'none' }, transport: 'resource_link' },
          ],
          operationalControls: [
            { key: 'publishing', label: 'Publishing controls', commandIds: ['collection-atlas:new-entry'] },
            { key: 'organization', label: 'Organization controls', commandIds: ['collection-atlas:manage-sections'] },
          ],
          healthSignals: [
            { key: 'entry-writes', label: 'Saving entries', kind: 'write' },
            { key: 'source-reads', label: 'Loading sources', kind: 'read' },
            { key: 'source-dependencies', label: 'What sources need', kind: 'dependency' },
          ],
          memberAccount: { state: 'unavailable', label: 'View account', reason: 'This recipe has no member account surface yet.' },
          memberMessaging: { state: 'deferred', reason: 'Direct member messaging is reserved for a later version.' },
          sectionStates: { support: 'not_applicable' },
        },
        setupChecklist: [
          { key: 'add-atlas-description', label: 'Add an atlas description', hint: 'Describe what this atlas collects and why.', intent: 'COLLECTION_ATLAS_EDIT_DESCRIPTION', phase: '3' },
          { key: 'add-first-entry', label: 'Add your first entry', hint: 'Add a sourced note, link, file, or visual reference.', intent: 'COLLECTION_ATLAS_NEW_ENTRY', phase: '3' },
          { key: 'create-first-section', label: 'Create your first section', hint: 'Name the first region of the atlas.', intent: 'COLLECTION_ATLAS_MANAGE_SECTIONS', phase: '3' },
          { key: 'add-first-source', label: 'Add your first source', hint: 'Add a link, file, PDF, image, or note to the source library.', intent: 'OPEN_RESOURCE_CREATE', phase: '4' },
          { key: 'pin-or-feature-entry', label: 'Pin or feature an entry', hint: 'Choose an entry that should stay easy to find.', intent: 'COLLECTION_ATLAS_FEATURE_ENTRY', phase: '3' },
          { key: 'import-starter-kit', label: 'Import starter materials', hint: 'Bring in starter source material when packs are available.', intent: 'COLLECTION_ATLAS_IMPORT_STARTER', phase: '4' },
          { key: 'share-atlas', label: 'Share the atlas', hint: 'Copy a link to invite people into the atlas.', intent: 'OPEN_SHARE_SHEET', phase: '3' },
        ],
        suggestedObjects: {
          sectionPresets: {
            moodboard_studio: ['Palette', 'Texture', 'Shape', 'Scenes', 'References'],
            reference_library: ['Sources', 'People', 'Places', 'Terms', 'Open Questions'],
            research_collection: ['Evidence', 'Notes', 'Papers', 'Leads', 'Decisions'],
          },
          sourceIdeas: [
            { kind: 'link', label: 'Source link' },
            { kind: 'pdf', label: 'Reference PDF' },
            { kind: 'image', label: 'Visual reference' },
            { kind: 'text', label: 'Source note' },
            { kind: 'file', label: 'Supporting file' },
          ],
          entryIdeas: [
            { kind: 'note', label: 'Annotated note' },
            { kind: 'link', label: 'Sourced link' },
            { kind: 'image', label: 'Visual entry' },
            { kind: 'reference', label: 'Reference card' },
          ],
        },
        starters: {
          moodboard_studio: {
            label: 'Moodboard Studio',
            description: 'A visual source table for palettes, textures, shapes, scenes, and references.',
            chatrooms: [],
            sectionPresets: ['Palette', 'Texture', 'Shape', 'Scenes', 'References'],
            libraryLabel: 'Studio Sources',
            firstRunTasks: [
              { key: 'add-atlas-description', label: 'Add an atlas description', hint: 'Describe what this atlas collects and why.', intent: 'COLLECTION_ATLAS_EDIT_DESCRIPTION', done: false },
              { key: 'add-first-entry', label: 'Add your first entry', hint: 'Add a sourced note, link, file, or visual reference.', intent: 'COLLECTION_ATLAS_NEW_ENTRY', done: false },
              { key: 'create-first-section', label: 'Create your first section', hint: 'Name the first region of the atlas.', intent: 'COLLECTION_ATLAS_MANAGE_SECTIONS', done: false },
              { key: 'add-first-source', label: 'Add your first source', hint: 'Add a link, file, PDF, image, or note to the source library.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'pin-or-feature-entry', label: 'Pin or feature an entry', hint: 'Choose an entry that should stay easy to find.', intent: 'COLLECTION_ATLAS_FEATURE_ENTRY', done: false },
              { key: 'import-starter-kit', label: 'Import starter materials', hint: 'Bring in starter source material when packs are available.', intent: 'COLLECTION_ATLAS_IMPORT_STARTER', done: false },
              { key: 'share-atlas', label: 'Share the atlas', hint: 'Copy a link to invite people into the atlas.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
          reference_library: {
            label: 'Reference Library',
            description: 'A durable source collection for sources, people, places, terms, and open questions.',
            chatrooms: [],
            sectionPresets: ['Sources', 'People', 'Places', 'Terms', 'Open Questions'],
            libraryLabel: 'Reference Library',
            firstRunTasks: [
              { key: 'add-atlas-description', label: 'Add an atlas description', hint: 'Describe what this atlas collects and why.', intent: 'COLLECTION_ATLAS_EDIT_DESCRIPTION', done: false },
              { key: 'add-first-entry', label: 'Add your first entry', hint: 'Add a sourced note, link, file, or visual reference.', intent: 'COLLECTION_ATLAS_NEW_ENTRY', done: false },
              { key: 'create-first-section', label: 'Create your first section', hint: 'Name the first region of the atlas.', intent: 'COLLECTION_ATLAS_MANAGE_SECTIONS', done: false },
              { key: 'add-first-source', label: 'Add your first source', hint: 'Add a link, file, PDF, image, or note to the source library.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'pin-or-feature-entry', label: 'Pin or feature an entry', hint: 'Choose an entry that should stay easy to find.', intent: 'COLLECTION_ATLAS_FEATURE_ENTRY', done: false },
              { key: 'import-starter-kit', label: 'Import starter materials', hint: 'Bring in starter source material when packs are available.', intent: 'COLLECTION_ATLAS_IMPORT_STARTER', done: false },
              { key: 'share-atlas', label: 'Share the atlas', hint: 'Copy a link to invite people into the atlas.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
          research_collection: {
            label: 'Research Collection',
            description: 'A research atlas for evidence, notes, papers, leads, and decisions.',
            chatrooms: [],
            sectionPresets: ['Evidence', 'Notes', 'Papers', 'Leads', 'Decisions'],
            libraryLabel: 'Research Sources',
            firstRunTasks: [
              { key: 'add-atlas-description', label: 'Add an atlas description', hint: 'Describe what this atlas collects and why.', intent: 'COLLECTION_ATLAS_EDIT_DESCRIPTION', done: false },
              { key: 'add-first-entry', label: 'Add your first entry', hint: 'Add a sourced note, link, file, or visual reference.', intent: 'COLLECTION_ATLAS_NEW_ENTRY', done: false },
              { key: 'create-first-section', label: 'Create your first section', hint: 'Name the first region of the atlas.', intent: 'COLLECTION_ATLAS_MANAGE_SECTIONS', done: false },
              { key: 'add-first-source', label: 'Add your first source', hint: 'Add a link, file, PDF, image, or note to the source library.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'pin-or-feature-entry', label: 'Pin or feature an entry', hint: 'Choose an entry that should stay easy to find.', intent: 'COLLECTION_ATLAS_FEATURE_ENTRY', done: false },
              { key: 'import-starter-kit', label: 'Import starter materials', hint: 'Bring in starter source material when packs are available.', intent: 'COLLECTION_ATLAS_IMPORT_STARTER', done: false },
              { key: 'share-atlas', label: 'Share the atlas', hint: 'Copy a link to invite people into the atlas.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  chat_community: {
    label: 'Chat Community',
    purpose: 'Conversation-first community world centered on rooms.',
    bestUse: 'Communities, crews, server-like member spaces.',
    defaultSurface: 'messages',
    defaultStyleProfile: 'dense_command',
    defaultTone: 'electric',
    defaultLayoutPreset: 'three_region',
    defaultNavbarPreset: 'control',
    defaultUseDrawer: true,
    defaultFeedFamily: 'text_image',
    defaultFeedSort: 'latest',
    allowedSorts: ['latest'],
    drawerPromoteTypes: ['inbox', 'settings', 'profile', 'exit'],
    defaultFeatures: {
      boards: false,
      chat_room: true,
      discovery_rail: false,
      gathering: false,
    },
    feedRouteMode: 'community_feed',
    messagesRouteMode: 'community_panel',
    boardRouteMode: 'compact',
    contentPosture: 'conversation-first',
    interactionModel: 'rooms',
    feedEmphasis:        { emphasis: 'text',      mediaWeight: 0.3 },
    discoveryPosture:    { rail: 'off',   surface: 'feed', maxItems: 0 },
    boardOrdering:       { defaultOrder: 'recent',  allowMemberSort: true },
    conversationPosture: { posture: 'primary',   surfacingPolicy: 'inline', primaryRoom: null },
    onboardingPosture:   { posture: 'guided',     requireBio: false, defaultLanding: 'messages' },
    regionPolicy: {
      shape: 'three_region',
      regions: [
        { id: 'left',    role: 'room-list',       priority: 'sub',     density: 'compact' },
        { id: 'center',  role: 'conversation',    priority: 'primary', density: 'dense' },
        { id: 'right',   role: 'member-list',     priority: 'sub',     density: 'compact' },
      ],
      acceptedBlockRoles: ['chat', 'navigation', 'identity', 'members'],
      sharedDataHints:    ['activeRoom', 'presenceMap'],
    },
    // PHASE 11UX — Recipe overlay table. Each entry replaces the archetype's
    // base regionPolicy + supplies starter structure (chatrooms/channels)
    // and recipe-specific behavior policy hints. Compiler reads this when
    // builderConfig.recipe matches an entry id; unknown ids fall back to
    // the base archetype policy with a warning.
    recipes: {
      channel_hub: {
        label: 'Room Network (Channel Hub)',
        userFacingName: 'Room Network',
        defaultStarter: 'topic_network',
        commandPanelCapabilities: {
          navigation: true,
          communication: true,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true,
          support: false,
          stats: true,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          countableEntities: [
            { key: 'rooms', singularLabel: 'Room', pluralLabel: 'Rooms' },
            { key: 'channels', singularLabel: 'Channel', pluralLabel: 'Channels' },
            { key: 'messages', singularLabel: 'Message', pluralLabel: 'Messages' },
          ],
          attachmentScopes: [
            { key: 'verse', label: 'Attach Verse', scopeType: 'verse', target: { kind: 'none' }, transport: 'resource_link' },
            { key: 'current-channel', label: 'Attach Current Channel', scopeType: 'channel', target: { kind: 'route', path: 'activeChannelId' }, transport: 'resource_link' },
          ],
          // SHEET ELIMINATION — the sources this recipe's control surfaces
          // resolve against. Declared here, beside the controls that use them,
          // because the panel must never learn what a source is named for: it
          // walks the declared path out of a bag it already holds.
          optionSources: [
            { key: 'rooms', label: 'Room', from: 'verseRooms', valuePath: 'id', labelPath: 'name', emptyReason: 'This Verse has no rooms yet.' },
            {
              key: 'channels',
              label: 'Channel',
              from: 'verseRooms',
              childrenPath: 'channels',
              parentLabelPath: 'name',
              valuePath: 'id',
              labelPath: 'name',
              emptyReason: 'This Verse has no channels yet.',
            },
            { key: 'pins', label: 'Pin', from: 'recipeState', path: 'pins', valuePath: 'id', labelPath: 'title', emptyReason: 'Nothing pinned in this channel yet.' },
            { key: 'access-requests', label: 'Request', from: 'recipeState', path: 'access_requests', valuePath: 'id', labelPath: 'note', emptyReason: 'No access requests yet.' },
            AUDIT_HISTORY_SOURCE,
            INVITE_LINKS_SOURCE,
            {
              key: 'restricted-channels',
              label: 'Restricted channel',
              from: 'request',
              endpoint: '/verses/{verseId}/channels/restricted',
              path: 'channels',
              valuePath: 'id',
              labelPath: 'label',
              emptyReason: 'No restricted channels found.',
            },
            {
              key: 'moderation-queue',
              label: 'Report',
              from: 'request',
              endpoint: '/verses/{verseId}/moderation/reports',
              path: 'reports',
              valuePath: 'id',
              labelPath: 'reason',
              query: ['status'],
              emptyReason: 'No reports for this filter.',
            },
          ],
          operationalControls: [
            {
              key: 'rooms',
              label: 'Room and channel controls',
              commandIds: ['owner:create-room', 'owner:edit-room', 'owner:create-channel', 'owner:edit-channel'],
              surfaces: [
                // SHEET ELIMINATION #3 — `createChatroom`.
                {
                  commandId: 'owner:create-room',
                  kind: 'form',
                  submitLabel: 'Create room',
                  busyLabel: 'Creating…',
                  fields: [
                    { key: 'name', type: 'text', label: 'Name', maxLength: 40, placeholder: 'general', required: true },
                    { key: 'topic', type: 'text', label: 'Topic', maxLength: 200, placeholder: "What's this room for?" },
                    { key: 'isPrivate', type: 'toggle', label: 'Private (invite-only)' },
                  ],
                  submit: {
                    via: 'request',
                    method: 'POST',
                    endpoint: '/verses/{verseId}/rooms',
                    body: {
                      name: { field: 'name' },
                      topic: { field: 'topic' },
                      is_private: { field: 'isPrivate' },
                    },
                    fallbackErrorMessage: 'Failed to create room',
                  },
                  // No `completeSetupTask`. `create-first-room` is a step no
                  // channel_hub starter declares — every one of them ships
                  // rooms, so "create your first room" is finished before the
                  // Verse exists. Naming it here pointed the completion call at
                  // a key the manifest does not have, which the endpoint
                  // answers with a 400 the client swallows.
                  onSuccess: { refresh: 'verseRooms', reset: true },
                },
                // SHEET ELIMINATION #5 — `editChatroom`. The subject is the
                // room the dynamic row already names; Archive keeps its
                // confirmation, which is one of the four the panel had before
                // any of this and must not become one of the ones it lost.
                {
                  commandId: 'owner:edit-room',
                  kind: 'form',
                  submitLabel: 'Save',
                  busyLabel: 'Saving…',
                  subject: {
                    source: 'rooms',
                    seedFrom: 'command.payload.room.id',
                    matchOn: 'id',
                    fallbackFrom: 'route.activeRoomId',
                    selectable: true,
                    selectLabel: 'Room to edit',
                    placeholder: 'Choose a room',
                    summary: 'Editing {label}',
                    missing: 'Choose the room you want to edit.',
                  },
                  fields: [
                    { key: 'name', type: 'text', label: 'Room name', maxLength: 40, required: true, seedFrom: 'subject.name' },
                    { key: 'topic', type: 'text', label: 'Topic', maxLength: 200, seedFrom: 'subject.topic' },
                  ],
                  submit: {
                    via: 'request',
                    method: 'PATCH',
                    endpoint: '/verses/{verseId}/rooms/{subjectId}',
                    body: { name: { field: 'name' }, topic: { field: 'topic' } },
                    fallbackErrorMessage: 'Failed to update room',
                  },
                  onSuccess: { refresh: 'verseRooms' },
                  actions: [{
                    key: 'archive',
                    label: 'Archive',
                    tone: 'danger',
                    confirm: 'room.archive',
                    submit: {
                      via: 'request',
                      method: 'DELETE',
                      endpoint: '/verses/{verseId}/rooms/{subjectId}',
                      fallbackErrorMessage: 'Failed to archive room',
                    },
                  }],
                },
                // SHEET ELIMINATION #4 — `createChannel`, the worked example.
                {
                  commandId: 'owner:create-channel',
                  kind: 'form',
                  submitLabel: 'Create channel',
                  busyLabel: 'Creating…',
                  subject: {
                    source: 'rooms',
                    seedFrom: 'command.payload.chatroomSlug',
                    matchOn: 'name',
                    fallbackFrom: 'route.activeRoomId',
                    selectable: true,
                    selectLabel: 'Room',
                    placeholder: 'Choose a room',
                    summary: 'In room: {label}',
                    missing: 'Choose where the new channel should live.',
                  },
                  fields: [
                    { key: 'name', type: 'text', label: 'Name', maxLength: 40, placeholder: 'general', seedFrom: 'command.payload.seed.name' },
                    {
                      key: 'slug', type: 'text', label: 'Slug', maxLength: 40, placeholder: 'general',
                      format: 'slug', deriveFrom: 'name', seedFrom: 'command.payload.seed.slug',
                      invalidMessage: 'Slug must be lowercase, start with a letter or digit, and use only a–z 0–9 _ -',
                    },
                    { key: 'topic', type: 'text', label: 'Topic', maxLength: 200, nullWhenEmpty: true, seedFrom: 'command.payload.seed.topic' },
                    {
                      key: 'kind', type: 'choice', label: 'Kind', default: 'text', seedFrom: 'command.payload.seed.kind',
                      options: [
                        { value: 'text', label: 'text' },
                        { value: 'announcements', label: 'announcements' },
                        { value: 'rules', label: 'rules' },
                        { value: 'media', label: 'media' },
                      ],
                    },
                    {
                      key: 'writePolicy', type: 'choice', label: 'Who can post', default: 'members',
                      options: [
                        { value: 'members', label: 'members' },
                        { value: 'mod', label: 'mods only' },
                        { value: 'owner', label: 'owner only' },
                      ],
                    },
                    {
                      key: 'readPolicy', type: 'choice', label: 'Who can read', default: 'members',
                      options: [
                        { value: 'members', label: 'members' },
                        { value: 'mod', label: 'mods only' },
                        { value: 'owner', label: 'owner only' },
                      ],
                    },
                    {
                      key: 'postingMode', type: 'choice', label: 'Posting mode', default: 'free',
                      options: [
                        { value: 'free', label: 'free' },
                        { value: 'announcements', label: 'announcements' },
                      ],
                    },
                  ],
                  submit: {
                    via: 'request',
                    method: 'POST',
                    endpoint: '/verses/{verseId}/rooms/{subjectId}/channels',
                    enabledWhenAnyPresent: ['name', 'slug'],
                    body: {
                      slug: { field: 'slug' },
                      name: { field: 'name', fallbackField: 'slug' },
                      kind: { field: 'kind' },
                      topic: { field: 'topic' },
                      write_policy: { field: 'writePolicy' },
                      read_policy: { field: 'readPolicy' },
                      posting_mode: { field: 'postingMode' },
                    },
                    errorMessages: { CHANNEL_SLUG_TAKEN: 'A channel with that slug already exists.' },
                    fallbackErrorMessage: 'Failed to create channel',
                  },
                  onSuccess: { refresh: 'verseRooms', completeSetupTask: 'create-first-channel', reset: true },
                },
                // SHEET ELIMINATION #6 — `editChannel`. The row is dynamic and
                // carries the whole channel, so the subject is the payload's own
                // id rather than a lookup.
                {
                  commandId: 'owner:edit-channel',
                  kind: 'form',
                  submitLabel: 'Save',
                  busyLabel: 'Saving…',
                  subject: {
                    source: 'channels',
                    seedFrom: 'command.payload.channel.id',
                    matchOn: 'id',
                    fallbackFrom: 'route.activeChannelId',
                    selectable: true,
                    selectLabel: 'Channel to edit',
                    placeholder: 'Choose a channel',
                    summary: 'Editing #{label}',
                    missing: 'Choose the channel you want to edit.',
                  },
                  fields: [
                    { key: 'name', type: 'text', label: 'Channel name', maxLength: 40, required: true, seedFrom: 'subject.name' },
                    { key: 'topic', type: 'text', label: 'Topic', maxLength: 200, nullWhenEmpty: true, seedFrom: 'subject.topic' },
                    {
                      key: 'writePolicy', type: 'choice', label: 'Who can post', default: 'members',
                      seedFrom: 'subject.write_policy',
                      options: [
                        { value: 'members', label: 'members' },
                        { value: 'mod', label: 'mods only' },
                        { value: 'owner', label: 'owner only' },
                      ],
                    },
                    {
                      key: 'readPolicy', type: 'choice', label: 'Who can read', default: 'members',
                      seedFrom: 'subject.read_policy',
                      options: [
                        { value: 'members', label: 'members' },
                        { value: 'mod', label: 'mods only' },
                        { value: 'owner', label: 'owner only' },
                      ],
                    },
                    {
                      key: 'postingMode', type: 'choice', label: 'Posting mode', default: 'free',
                      seedFrom: 'subject.posting_mode',
                      options: [
                        { value: 'free', label: 'free' },
                        { value: 'announcements', label: 'announcements' },
                      ],
                    },
                  ],
                  submit: {
                    via: 'request',
                    method: 'PATCH',
                    endpoint: '/verses/{verseId}/channels/{subjectId}',
                    body: {
                      name: { field: 'name' },
                      topic: { field: 'topic' },
                      write_policy: { field: 'writePolicy' },
                      read_policy: { field: 'readPolicy' },
                      posting_mode: { field: 'postingMode' },
                    },
                    fallbackErrorMessage: 'Failed to update channel',
                  },
                  onSuccess: { refresh: 'verseRooms' },
                  actions: [{
                    key: 'archive',
                    label: 'Archive channel',
                    tone: 'danger',
                    confirm: 'channel.archive',
                    submit: {
                      via: 'request',
                      method: 'DELETE',
                      endpoint: '/verses/{verseId}/channels/{subjectId}',
                      fallbackErrorMessage: 'Failed to archive channel',
                    },
                  }],
                },
              ],
            },
            // SHEET ELIMINATION #2 — invite renders in `members` here exactly
            // as it does in the other two recipes that declare it. The command
            // has always carried `section: members`; leaving it under Recipe
            // Controls in one recipe and Members in the others would make the
            // panel's shape depend on the recipe, which is the one thing the
            // organizing principle forbids.
            {
              key: 'access',
              label: 'Access controls',
              section: 'members',
              // The mint and the ledger are one decision seen from two sides, so
              // they share a group: an owner who creates a link is exactly who
              // needs to see the four they created last month still open.
              commandIds: ['comms:invite', 'access:invite-links'],
              surfaces: [inviteSurface('copy-invite'), INVITE_LINKS_SURFACE],
            },
            {
              key: 'access-requests',
              label: 'Access requests',
              commandIds: ['owner:access-requests'],
              // SHEET ELIMINATION #9 — `accessRequests`.
              surfaces: [
                {
                  commandId: 'owner:access-requests',
                  kind: 'queue',
                  description: 'This queue records requests; it cannot grant access. To let someone in, send an Invite or change the channel’s visibility. Dismissing a request only clears it from this list.',
                  rows: { source: 'access-requests', idPath: 'id', emptyMessage: 'No access requests yet.' },
                  rowActions: [{
                    key: 'dismiss',
                    label: 'Dismiss request',
                    tone: 'secondary',
                    visibleWhen: { rowPath: 'status', equals: 'pending' },
                    submit: { via: 'intent', intent: 'DENY_ACCESS_REQUEST', payload: { requestId: { seedFrom: 'row.id' }, channelId: { seedFrom: 'row.channel_id' } } },
                  }],
                },
              ],
            },
            // SHEET ELIMINATION #1 — `requestAccess`. Rendered in the section
            // the row already lives in; a migration relocates the surface, not
            // the row and not the write. Same route, same 240-character note,
            // same terminal message the sheet showed on success.
            {
              key: 'member-access',
              label: 'Channel access',
              section: 'members',
              commandIds: ['comms:request-access'],
              surfaces: [{
                commandId: 'comms:request-access',
                kind: 'form',
                submitLabel: 'Send request',
                busyLabel: 'Sending…',
                fields: [
                  { key: 'note', type: 'longtext', label: 'Note for the owner (optional)', maxLength: 240, rows: 3, placeholder: 'Why you want access…' },
                ],
                submit: {
                  via: 'request',
                  method: 'POST',
                  endpoint: '/verses/{verseId}/channels/{channelId}/accessRequests',
                  pathParams: { channelId: { seedFrom: 'command.payload.channelId' } },
                  body: { note: { field: 'note' } },
                  fallbackErrorMessage: 'Failed to send request',
                },
                onSuccess: {
                  reset: true,
                  message: "Request sent. The owner has been notified — they'll need to either invite you or change the channel's visibility before you can post here. We don't auto-grant access.",
                },
              }],
            },
            // SHEET ELIMINATION #7 — `reportTarget`, both variants.
            {
              key: 'reporting',
              label: 'Report',
              section: 'moderation',
              commandIds: ['moderation:report-channel', 'moderation:report-verse'],
              surfaces: [
                reportSurface('moderation:report-channel', { includeChannel: true }),
                reportSurface('moderation:report-verse'),
              ],
            },
            // SHEET ELIMINATION — `restrictedChannels`. The predicate the
            // vocabulary could not express now lives on the server, beside the
            // policy authority that defines it, so this is an ordinary read.
            {
              key: 'restricted-channels',
              label: 'Restricted channels',
              section: 'moderation',
              commandIds: ['moderation:restricted-channels'],
              surfaces: [{
                commandId: 'moderation:restricted-channels',
                kind: 'read-list',
                description: 'Channels whose read or write policy is narrower than the member baseline.',
                rows: {
                  source: 'restricted-channels',
                  idPath: 'id',
                  summaryPaths: [{ path: 'summary' }],
                  emptyMessage: 'No restricted channels found.',
                },
              }],
            },
            // SHEET ELIMINATION #14 — `moderationQueue`, the awkward one, last
            // in the order. Every action the sheet offered, every confirmation
            // it asked for, and the H13 three-outcome result it was repaired to
            // report — all declared.
            //
            // TWO THINGS THE SHEET HAD ARE NOT HERE, and both are deliberate:
            // "View post" and "View account" emitted intents that CLOSED the
            // panel to open another overlay. In-panel they would be a handoff
            // out of the surface this phase exists to keep people in, and both
            // targets are reachable from the Verse itself. They are recorded as
            // a scope reduction in the report rather than silently dropped.
            {
              key: 'moderation-review',
              label: 'Moderation queue',
              section: 'moderation',
              commandIds: ['moderation:queue'],
              surfaces: [{
                commandId: 'moderation:queue',
                kind: 'queue',
                description: 'Reports filed in this Verse. Resolving one that names a resource can also remove it.',
                fields: [{
                  key: 'statusFilter',
                  type: 'choice',
                  label: 'Status',
                  default: 'open',
                  options: [
                    { value: 'open', label: 'Open' },
                    { value: 'reviewing', label: 'Reviewing' },
                    { value: 'escalated', label: 'Escalated' },
                    { value: 'resolved', label: 'Resolved' },
                    { value: 'dismissed', label: 'Dismissed' },
                    { value: 'all', label: 'All' },
                  ],
                }],
                rows: {
                  source: 'moderation-queue',
                  idPath: 'id',
                  query: { status: { field: 'statusFilter' } },
                  summaryPaths: [
                    { path: 'target_type', label: 'target' },
                    { path: 'status', label: 'status' },
                    { path: 'severity', label: 'severity' },
                    { path: 'channel_id', label: 'channel' },
                    { path: 'reported_user_id', label: 'user' },
                    { path: 'details' },
                  ],
                  emptyMessage: 'No reports for this filter.',
                },
                rowActions: [
                  {
                    key: 'mark-reviewing',
                    label: 'Mark reviewing',
                    tone: 'secondary',
                    visibleWhen: { rowPath: 'status', equals: 'open' },
                    submit: {
                      via: 'request', method: 'PATCH',
                      endpoint: '/verses/{verseId}/moderation/reports/{rowId}',
                      body: { status: { value: 'reviewing' } },
                      fallbackErrorMessage: 'Action failed',
                    },
                  },
                  {
                    key: 'dismiss',
                    label: 'Dismiss',
                    tone: 'secondary',
                    confirm: 'moderation.dismiss',
                    visibleWhen: { rowPath: 'status', equals: 'open' },
                    submit: {
                      via: 'request', method: 'PATCH',
                      endpoint: '/verses/{verseId}/moderation/reports/{rowId}',
                      body: { status: { value: 'dismissed' } },
                      fallbackErrorMessage: 'Action failed',
                    },
                  },
                  {
                    key: 'escalate',
                    label: 'Escalate',
                    tone: 'secondary',
                    visibleWhen: { rowPath: 'status', equals: 'open' },
                    submit: {
                      via: 'request', method: 'PATCH',
                      endpoint: '/verses/{verseId}/moderation/reports/{rowId}',
                      body: { status: { value: 'escalated' } },
                      fallbackErrorMessage: 'Action failed',
                    },
                  },
                  {
                    key: 'resolve',
                    label: 'Resolve',
                    tone: 'primary',
                    confirm: 'moderation.resolve',
                    visibleWhen: { rowPath: 'status', equals: 'open' },
                    submit: {
                      via: 'request', method: 'PATCH',
                      endpoint: '/verses/{verseId}/moderation/reports/{rowId}',
                      body: { status: { value: 'resolved' } },
                      fallbackErrorMessage: 'Action failed',
                    },
                  },
                  {
                    key: 'resolve-remove-resource',
                    label: 'Resolve & remove resource',
                    tone: 'danger',
                    confirm: 'moderation.remove_target',
                    visibleWhen: { rowPath: 'target_type', equals: 'resource' },
                    submit: {
                      via: 'request', method: 'PATCH',
                      endpoint: '/verses/{verseId}/moderation/reports/{rowId}',
                      body: { status: { value: 'resolved' }, resolution_action: { value: 'remove_target' } },
                      partial: {
                        responsePath: 'resourceModeration.ok',
                        expected: true,
                        message: 'The report was resolved, but the reported resource could NOT be removed — it is still live. Remove it from the Resources library, or retry.',
                        absentMessage: "The report was resolved, but this Verse's backend did not confirm what happened to the reported resource. Check the Resources library.",
                      },
                      fallbackErrorMessage: 'Action failed',
                    },
                  },
                  {
                    key: 'restore-resource',
                    label: 'Restore resource',
                    tone: 'secondary',
                    confirm: 'moderation.restore_target',
                    visibleWhen: { rowPath: 'status', equals: 'resolved' },
                    submit: {
                      via: 'request', method: 'PATCH',
                      endpoint: '/verses/{verseId}/moderation/reports/{rowId}',
                      body: { resolution_action: { value: 'restore_target' } },
                      partial: {
                        responsePath: 'resourceModeration.ok',
                        expected: true,
                        message: 'The report was updated, but the reported resource could not be restored.',
                        absentMessage: "The report was updated, but this Verse's backend did not confirm what happened to the reported resource.",
                      },
                      fallbackErrorMessage: 'Action failed',
                    },
                  },
                ],
              }],
            },
            // SHEET ELIMINATION #8 — `pinnedPanel`. Read for members, one
            // owner action per row; the write is the same intent the sheet
            // emitted.
            {
              key: 'pinned',
              label: 'Pinned',
              section: 'overview',
              commandIds: ['nav:open-rules'],
              surfaces: [{
                commandId: 'nav:open-rules',
                kind: 'queue',
                rows: { source: 'pins', idPath: 'id', emptyMessage: 'Nothing pinned in this channel yet.' },
                rowActions: [{
                  key: 'unpin',
                  label: 'Unpin',
                  tone: 'secondary',
                  submit: { via: 'intent', intent: 'UNPIN_MESSAGE', payload: { pinId: { seedFrom: 'row.id' } } },
                }],
              }],
            },
            // SHEET ELIMINATION #10 — `auditHistory`.
            {
              key: 'audit',
              label: 'Audit history',
              section: 'diagnostics',
              commandIds: ['audit:history'],
              surfaces: [AUDIT_HISTORY_SURFACE],
            },
          ],
          healthSignals: [
            { key: 'message-writes', label: 'Sending messages', kind: 'write' },
            { key: 'channel-reads', label: 'Loading channels', kind: 'read' },
            { key: 'realtime-dependencies', label: 'What live chat needs', kind: 'dependency' },
          ],
          // PHASE 5c — the metric dimensions this recipe's rollups may be
          // sliced by. Declared HERE, beside countableEntities and
          // healthSignals, for the same reason those are: the telemetry service
          // derives its whole vocabulary from this catalog and never branches on
          // a recipe. Six recipes declare none, so no breakdown surface exists.
          //
          // `appliesTo` is PER METRIC rather than uniform, and the reason is not
          // cost — it is that a uniform coordinate makes most rows false in a
          // specific way. A per-channel `platform.members.active` is not a finer
          // measurement; it is the same number written once per channel, with a
          // key claiming it varies by channel. `moderation.reports.open` per
          // channel is worse: it is not stored per channel anywhere, so the row
          // could only be a copy or a zero, and a zero there is the
          // absence-rendered-as-a-number defect Phase 4 spent a phase removing.
          //
          // Measured before choosing (5c §A5): five of this recipe's
          // twenty-one metric keys have a source that actually varies by
          // channel. `entity.channels.count` is excluded because per channel it
          // is the constant 1; `health.channel-reads` because a degraded read is
          // a property of the service, not of whichever channel a member
          // happened to open; `activity.requests` because slicing it is the
          // closest this design could get to slicing by person.
          metricDimensions: [
            {
              key: 'channel',
              label: 'Channel',
              appliesTo: [
                'entity.messages.count',
                'platform.pins.total',
                'platform.access_requests.total',
                'platform.access_requests.pending',
                'health.message-writes',
              ],
            },
          ],
          memberAccount: { state: 'available', label: 'View account', intent: 'OPEN_CHANNEL_HUB_ACCOUNT' },
          memberMessaging: { state: 'deferred', reason: 'Direct member messaging is reserved for a later version.' },
          sectionStates: { support: 'not_applicable' },
        },
        // PHASE 11UX Phase 3 — Scale modes. Each entry is a posture, not
        // a different recipe. Mode affects density, suggested cluster size,
        // navigation skin defaults, and which variants fit "well". Mode is
        // structural — owners cannot toggle it like a setting.
        modes: {
          small:  { label: 'One Room World',  densityDefault: 'comfortable', navigationSkin: 'rails',       maxStarterChannels: 4  },
          medium: { label: 'Managed Club',    densityDefault: 'compact',     navigationSkin: 'rails',       maxStarterChannels: 12 },
          large:  { label: 'Room Network',    densityDefault: 'compact',     navigationSkin: 'rails-dense', maxStarterChannels: 30 },
        },
        defaultMode: 'large',
        // PHASE 11UX Phase 3 — Variants. Each variant is a community
        // archetype that lives on top of the recipe — same chat-community
        // engine, distinct posture, defaults, and design hints. Variants
        // declare:
        //   modes:               which scale modes they fit (referenced from `modes`)
        //   defaultMode:         the mode emitted if owner doesn't pick one
        //   defaultStarter:      the starter to use for this variant
        //   visibilityPosture:   public | private | invite_only (default for the variant)
        //   designDefaults:      design tokens applied if no owner profile
        //   suggestedCluster:    additional suggested channels added on top of starter's
        variants: {
          public_community: {
            label: 'Public Community',
            modes: ['large', 'medium'],
            defaultMode: 'large',
            defaultStarter: 'topic_network',
            visibilityPosture: 'public',
            // Channel Hub v2 — distinct visual posture per variant so two
            // Verses on the same recipe still feel like different products.
            // Public Community: Rora teal accents on midnight, dense rails.
            designDefaults: { palette: 'rora_teal', surface: 'midnight', density: 'compact', typography: 'inter', railStyle: 'hairline', channelRowStyle: 'rounded', memberRailStyle: 'list', navigationSkin: 'rails' },
            suggestedCluster: [
              { slug: 'planning',     kind: 'text', reason: 'Coordinate events.' },
              { slug: 'feedback',     kind: 'text', reason: 'Hear from your members.' },
            ],
            channelHubAccount: {
              style: 'creator_card',
              optionalFields: ['banner', 'bio', 'links'],
              allowedAccountStyles: ['creator_card', 'discord_compact'],
            },
          },
          private_club: {
            label: 'Private Club',
            modes: ['medium', 'small'],
            defaultMode: 'medium',
            defaultStarter: 'staff_and_stage',
            visibilityPosture: 'invite_only',
            // Private Club: soft violet on dawn, comfortable top tabs.
            designDefaults: { palette: 'violet', surface: 'dawn', density: 'comfortable', typography: 'serif', railStyle: 'elevated', channelRowStyle: 'rounded', memberRailStyle: 'list', navigationSkin: 'top-tabs' },
            suggestedCluster: [
              { slug: 'lounge',       kind: 'text', reason: 'A slower-paced room for members.' },
            ],
            channelHubAccount: {
              style: 'private_club_card',
              optionalFields: ['bio', 'links'],
              allowedAccountStyles: ['private_club_card', 'discord_compact'],
            },
          },
          creator_fan_hub: {
            label: 'Creator/Fan Hub',
            modes: ['large', 'medium'],
            defaultMode: 'large',
            defaultStarter: 'topic_network',
            visibilityPosture: 'public',
            // Creator/Fan Hub: warm ember accent on midnight, channel pills.
            designDefaults: { palette: 'ember', surface: 'midnight', density: 'compact', typography: 'inter', railStyle: 'elevated', channelRowStyle: 'tag', memberRailStyle: 'grid', navigationSkin: 'channel-pills' },
            suggestedCluster: [
              { slug: 'announcements-extra', kind: 'announcements', reason: 'Drop a second announcement channel for big news.' },
              { slug: 'fan-art',             kind: 'media',         reason: 'A channel for fan submissions.' },
            ],
            channelHubAccount: {
              style: 'creator_card',
              optionalFields: ['banner', 'bio', 'links'],
              allowedAccountStyles: ['creator_card'],
            },
          },
          friend_group: {
            label: 'Friend Group',
            modes: ['small'],
            defaultMode: 'small',
            defaultStarter: 'cozy_crew',
            visibilityPosture: 'invite_only',
            // Friend Group: ocean accent on dim, spacious bottom tabs.
            designDefaults: { palette: 'ocean', surface: 'dim', density: 'spacious', typography: 'inter', railStyle: 'flat', channelRowStyle: 'minimal', memberRailStyle: 'initials', navigationSkin: 'bottom-tabs' },
            suggestedCluster: [
              { slug: 'plans', kind: 'text', reason: 'Pick a time to meet.' },
            ],
            channelHubAccount: {
              style: 'discord_compact',
              optionalFields: [],
              allowedAccountStyles: ['discord_compact'],
            },
          },
          study_project_group: {
            label: 'Study / Project Group',
            modes: ['medium', 'small'],
            defaultMode: 'medium',
            defaultStarter: 'staff_and_stage',
            visibilityPosture: 'invite_only',
            // Study / Project Group: monochrome mono-typed slate, dense rails.
            designDefaults: { palette: 'mono', surface: 'slate', density: 'compact', typography: 'mono_display', railStyle: 'hairline', channelRowStyle: 'minimal', memberRailStyle: 'initials', navigationSkin: 'rails-dense' },
            suggestedCluster: [
              { slug: 'resources', kind: 'text', reason: 'Drop links and references.' },
              { slug: 'questions', kind: 'text', reason: 'Ask the group anything.' },
            ],
            channelHubAccount: {
              style: 'workspace_compact',
              optionalFields: ['bio'],
              allowedAccountStyles: ['workspace_compact', 'discord_compact'],
            },
          },
        },
        defaultVariant: 'public_community',
        // PHASE 11UX Phase 3 — Design controls the recipe exposes for
        // per-Verse override. The compiler validates owner `designProfile`
        // against this allow-list. Unknown controls are dropped with a
        // warning so a bad input never breaks the runtime contract.
        allowedDesignControls: {
          palette:         ['none_black', 'rora_teal', 'sunset', 'violet', 'mono', 'ocean', 'ember'],
          accent:          { type: 'hex' },
          surface:         ['void', 'dark', 'midnight', 'slate', 'dim', 'dawn'],
          density:         ['compact', 'comfortable', 'spacious'],
          typography:      ['system', 'inter', 'serif', 'mono_display'],
          railStyle:       ['flat', 'hairline', 'elevated'],
          channelRowStyle: ['rounded', 'minimal', 'tag'],
          memberRailStyle: ['list', 'grid', 'initials'],
          navigationSkin:  ['rails', 'rails-dense'],
          banner:          { type: 'url' },
          // Channel Hub subaccount card style. Owner can swap within the
          // variant's allowedAccountStyles via the Design sheet. Compiler
          // drops the override if it isn't permitted by the active variant.
          accountStyle:    ['discord_compact', 'creator_card', 'private_club_card', 'workspace_compact', 'anonymous_compact'],
        },
        regionPolicy: {
          shape: 'four_region_chat',
          regions: [
            { id: 'topbar', role: 'verse-strip',    priority: 'always',  density: 'compact' },
            { id: 'rail',   role: 'chatroom-rail',  priority: 'sub',     density: 'compact' },
            { id: 'left',   role: 'channel-list',   priority: 'sub',     density: 'compact' },
            { id: 'center', role: 'conversation',   priority: 'primary', density: 'dense' },
            { id: 'right',  role: 'member-list',    priority: 'sub',     density: 'compact' },
          ],
          acceptedBlockRoles: [
            'verseStrip', 'chatroomRail', 'channelList', 'channelStage',
            'memberList', 'pinnedRules', 'ownerSetup', 'suggestedChannels',
          ],
          sharedDataHints: [
            'activeChatroom', 'activeChannel', 'presenceMap',
            'restrictionMap', 'suggestedChannels', 'supportState',
          ],
        },
        // Recipe-bound behavior policy hints (folded into the manifest).
        chatPresence: { pollMs: 2500, heartbeatMs: 30000 },
        chatUnread:   { mode: 'lastReadAt', perChannel: true, perChatroomMute: true, perVerseMute: true },
        chatInvite:   { defaultExpirySec: 7 * 24 * 60 * 60, allowOwnerToggleNeverExpire: true },
        // Starter structures emitted into manifest.recipe.starterStructure.
        // Each starter declares chatrooms[].slug + channels per chatroom.
        // Channel keys composite with the room slug to bridge the
        // verse → chatrooms → channels hierarchy onto the existing
        // (verseType, channelKey) chat backend without a schema migration.
        // Documented tradeoff: composite-key bridge for v1; promotion to a
        // dedicated `verse_chat_channels` table is tracked in the
        // implementation report.
        starters: {
          cozy_crew: {
            label: 'Cozy Crew',
            description: 'Single room, single channel — perfect for tight crews.',
            chatrooms: [
              {
                slug: 'main', name: 'Main', glyph: 'M', accent: '#7c5cff',
                topic: 'The home room for everyone.',
                channels: [
                  { slug: 'general', name: 'general', kind: 'text', topic: 'Talk about anything.', writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                ],
              },
            ],
            firstRunTasks: CHANNEL_HUB_FIRST_RUN_TASKS,
            suggestedChannels: [
              { slug: 'introductions', kind: 'text', reason: 'Help newcomers say hi.' },
            ],
          },
          topic_network: {
            label: 'Topic Network',
            description: 'Multi-room topic network with welcome, community, and media rooms.',
            chatrooms: [
              {
                slug: 'welcome', name: 'Welcome', glyph: 'W', accent: '#7c5cff',
                topic: 'Land here first.',
                channels: [
                  { slug: 'start-here',    name: 'start-here',    kind: 'text',          topic: 'Get oriented.',       writePolicy: 'owner',    readPolicy: 'members', postingMode: 'announcements' },
                  { slug: 'announcements', name: 'announcements', kind: 'announcements', topic: 'Owner posts only.',   writePolicy: 'owner',    readPolicy: 'members', postingMode: 'announcements' },
                  { slug: 'rules',         name: 'rules',         kind: 'rules',         topic: 'Read before posting.', writePolicy: 'owner',   readPolicy: 'members', postingMode: 'announcements' },
                ],
              },
              {
                slug: 'community', name: 'Community', glyph: 'C', accent: '#3aa9ff',
                topic: 'Daily community life.',
                channels: [
                  { slug: 'general',        name: 'general',        kind: 'text', topic: 'Open chat.',          writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                  { slug: 'introductions',  name: 'introductions',  kind: 'text', topic: 'Say hi.',             writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                  { slug: 'questions',      name: 'questions',      kind: 'text', topic: 'Ask anything.',       writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                ],
              },
              {
                slug: 'media', name: 'Media', glyph: 'D', accent: '#ff6b9a',
                topic: 'Drops, art, links.',
                channels: [
                  { slug: 'drops', name: 'drops', kind: 'media', topic: 'Share things.', writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                ],
              },
            ],
            firstRunTasks: CHANNEL_HUB_FIRST_RUN_TASKS,
            suggestedChannels: [
              { slug: 'planning',  kind: 'text', reason: 'Coordinate events.' },
              { slug: 'feedback',  kind: 'text', reason: 'Give the owner signal.' },
            ],
          },
          staff_and_stage: {
            label: 'Staff and Stage',
            description: 'Adds a private staff room and mod-log on top of the topic network.',
            chatrooms: [
              {
                slug: 'welcome', name: 'Welcome', glyph: 'W', accent: '#7c5cff',
                topic: 'Land here first.',
                channels: [
                  { slug: 'start-here',    name: 'start-here',    kind: 'text',          topic: 'Get oriented.',     writePolicy: 'owner',   readPolicy: 'members', postingMode: 'announcements' },
                  { slug: 'announcements', name: 'announcements', kind: 'announcements', topic: 'Owner posts only.', writePolicy: 'owner',   readPolicy: 'members', postingMode: 'announcements' },
                ],
              },
              {
                slug: 'community', name: 'Community', glyph: 'C', accent: '#3aa9ff',
                topic: 'Daily community life.',
                channels: [
                  { slug: 'general', name: 'general', kind: 'text', topic: 'Open chat.', writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                ],
              },
              {
                slug: 'staff', name: 'Staff', glyph: 'S', accent: '#ffb347',
                topic: 'Private staff room.', isPrivate: true, rolePolicy: 'mod',
                channels: [
                  { slug: 'planning', name: 'planning', kind: 'text', topic: 'Behind the scenes.', writePolicy: 'mod', readPolicy: 'mod', postingMode: 'free' },
                  { slug: 'mod-log',  name: 'mod-log',  kind: 'text', topic: 'Audit trail.',       writePolicy: 'mod', readPolicy: 'mod', postingMode: 'free' },
                ],
              },
            ],
            firstRunTasks: CHANNEL_HUB_FIRST_RUN_TASKS,
            suggestedChannels: [],
          },
        },
      },
    },
  },
  editorial_journal: {
    label: 'Editorial / Journal',
    purpose: 'Reader-first publishing world with slower, cleaner rhythm.',
    bestUse: 'Journals, magazines, essays, publishing spaces.',
    defaultSurface: 'feed',
    defaultStyleProfile: 'editorial',
    defaultTone: 'intimate',
    defaultLayoutPreset: 'one_region',
    defaultNavbarPreset: 'quiet',
    defaultUseDrawer: false,
    defaultFeedFamily: 'text_only',
    defaultFeedSort: 'latest',
    allowedSorts: ['latest'],
    drawerPromoteTypes: ['settings', 'profile', 'exit'],
    defaultFeatures: {
      boards: false,
      chat_room: false,
      discovery_rail: false,
      gathering: false,
    },
    feedRouteMode: 'editorial',
    messagesRouteMode: 'standard',
    boardRouteMode: 'compact',
    contentPosture: 'publishing-first',
    interactionModel: 'reading',
    feedEmphasis:        { emphasis: 'editorial', mediaWeight: 0.2 },
    discoveryPosture:    { rail: 'off',   surface: 'feed', maxItems: 0 },
    boardOrdering:       { defaultOrder: 'curated', allowMemberSort: false },
    conversationPosture: { posture: 'auxiliary', surfacingPolicy: 'route',  primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: true,  defaultLanding: 'feed' },
    regionPolicy: {
      shape: 'one_region',
      regions: [
        { id: 'center',  role: 'reader',          priority: 'primary', density: 'comfortable' },
      ],
      acceptedBlockRoles: ['feed', 'identity'],
      sharedDataHints:    ['publicationIndex'],
    },
    recipes: {
      reader: {
        key: 'reader',
        label: 'Reader',
        displayName: 'Reader',
        userFacingName: 'Reader',
        archetypeKey: 'editorial_journal',
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'Archive',
        defaultNavigationModel: 'lobby',
        defaultStarter: 'research_archive',
        defaultVariant: 'research_archive',
        description: 'A quiet publishing archive for essays, papers, PDFs, references, and author-backed writing.',
        purpose: 'Turn an Editorial Verse into a durable reading room and reference archive.',
        modes: {
          archive: { label: 'Archive', densityDefault: 'comfortable', navigationSkin: 'lobby' },
        },
        defaultMode: 'archive',
        variants: {
          research_archive: {
            label: 'Research Archive',
            modes: ['archive'],
            defaultMode: 'archive',
            defaultStarter: 'research_archive',
            visibilityPosture: 'public',
            starterMood: 'source-backed research',
            designDefaults: { palette: 'mono', accent: '#c2a35e', surface: 'dark', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
            readerTopics: ['Papers', 'Sources', 'Notes', 'Literature', 'Reports'],
          },
          independent_journal: {
            label: 'Independent Journal',
            modes: ['archive'],
            defaultMode: 'archive',
            defaultStarter: 'independent_journal',
            visibilityPosture: 'public',
            starterMood: 'essay-led publication',
            designDefaults: { palette: 'mono', accent: '#c2a35e', surface: 'midnight', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
            readerTopics: ['Essays', 'Letters', 'Reviews', 'Field Notes', 'Updates'],
          },
          project_archive: {
            label: 'Project Archive',
            modes: ['archive'],
            defaultMode: 'archive',
            defaultStarter: 'project_archive',
            visibilityPosture: 'unlisted',
            starterMood: 'documentation shelf',
            designDefaults: { palette: 'mono', accent: '#c2a35e', surface: 'slate', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
            readerTopics: ['Documentation', 'Decisions', 'References', 'Reports', 'Changelog'],
          },
        },
        allowedDesignControls: {
          palette:        ['none_black', 'mono', 'ember'],
          accent:         { type: 'hex' },
          surface:        ['dark', 'midnight', 'slate'],
          density:        ['comfortable', 'spacious'],
          typography:     ['inter', 'serif', 'system'],
          navigationSkin: ['lobby'],
          emptyState:     ['minimal'],
          banner:         { type: 'url' },
        },
        themeTokens: {
          accent: '#c2a35e',
          accentSoft: 'rgba(194, 163, 94, 0.18)',
          bgBase: '#0a0908',
          bgRail: '#100e0c',
          bgStage: '#100e0c',
          bgElevated: '#16130f',
          hairline: 'rgba(241, 236, 224, 0.10)',
          textBase: '#f1ece0',
          textDim: 'rgba(241, 236, 224, 0.68)',
          textFaint: 'rgba(241, 236, 224, 0.42)',
          fontDisplay: '"Cormorant Garamond", Georgia, serif',
          fontBody: '"Spectral", Georgia, serif',
          fontMono: '"JetBrains Mono", "SF Mono", ui-monospace, monospace',
          densityRow: '36px',
          densityRowTouch: '48px',
          radiusRow: '8px',
          radiusGlyph: '8px',
        },
        regionPolicy: {
          shape: 'one_region',
          regions: [
            { id: 'center', role: 'reader', priority: 'primary', density: 'comfortable' },
          ],
          acceptedBlockRoles: ['verseIdentity', 'ownerSetup', 'readerArchive'],
          sharedDataHints: ['publicationIndex', 'readerTopics', 'referenceShelf'],
        },
        primitiveBindings: {
          readerArchive: {
            workContentFamily: 'text_only',
            layoutFamily: 'column',
            focusMode: 'reader',
            sort: 'latest',
            resourceScope: { scopeType: 'verse', scopeId: null },
            metadataPath: 'metadata.reader',
            features: {
              latestWork: true,
              featuredWorks: true,
              topicFilters: true,
              referenceShelf: true,
              authorStrip: true,
              socialEngagementChrome: false,
            },
          },
        },
        commandPanelCapabilities: {
          navigation: true,
          communication: false,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true,
          support: false,
          stats: true,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          rooms: false,
          channels: false,
          chat: false,
          gathering: false,
          discovery: false,
          countableEntities: [
            { key: 'works', singularLabel: 'Work', pluralLabel: 'Works' },
            { key: 'topics', singularLabel: 'Topic', pluralLabel: 'Topics' },
          ],
          attachmentScopes: [
            { key: 'verse', label: 'Attach Verse', scopeType: 'verse', target: { kind: 'none' }, transport: 'resource_link' },
          ],
          // The invite ledger reads this source (CP-04, owner O3/O9).
          optionSources: [INVITE_LINKS_SOURCE],
          operationalControls: [
            { key: 'publishing', label: 'Publishing controls', commandIds: ['reader:new-work'] },
            { key: 'identity', label: 'Archive identity', commandIds: ['reader:edit-profile', 'reader:edit-curator'] },
            // VERSE-B6S2 CP-04 (owner O3/O9, android CP04-DECL-01): the shared
            // invite mint and ledger, the same surfaces and command ids as the
            // recipes with chat. Members section, gated by verse.access.manage
            // (owner-exclusive); no rooms or chat. Reader has no invite setup
            // step, so creating a link completes none.
            { key: 'access', label: 'Access controls', section: 'members', commandIds: ['comms:invite', 'access:invite-links'], surfaces: [inviteSurface(null), INVITE_LINKS_SURFACE] },
            // SHEET ELIMINATION #7 — this recipe's only sheet-backed row apart
            // from stats and design, both of which are handled elsewhere.
            { key: 'reporting', label: 'Report', section: 'moderation', commandIds: ['reader:report-archive'], surfaces: [reportSurface('reader:report-archive')] },
          ],
          healthSignals: [
            { key: 'publication-writes', label: 'Publishing work', kind: 'write' },
            { key: 'archive-reads', label: 'Loading the archive', kind: 'read' },
            { key: 'reference-dependencies', label: 'What references need', kind: 'dependency' },
          ],
          memberAccount: { state: 'unavailable', label: 'View account', reason: 'This recipe has no member account surface yet.' },
          memberMessaging: { state: 'deferred', reason: 'Direct member messaging is reserved for a later version.' },
          sectionStates: { support: 'not_applicable' },
        },
        setupChecklist: [
          { key: 'add-archive-description', label: 'Add archive description', hint: 'Tell readers what this archive preserves or publishes.', intent: 'OPEN_READER_ARCHIVE_SETTINGS', phase: '3' },
          { key: 'choose-topics', label: 'Give a work a topic', hint: 'Topics come from your works. Add one, like Papers or Notes, when you publish.', intent: 'OPEN_READER_TOPICS', phase: '3' },
          { key: 'publish-first-work', label: 'Publish first work', hint: 'Add the first essay, paper entry, note, or archive record.', intent: 'OPEN_READER_WORK_COMPOSER', phase: '3' },
          { key: 'add-first-reference', label: 'Add first reference', hint: 'Add a PDF, source link, text note, or file to the Reference Shelf.', intent: 'OPEN_RESOURCE_CREATE', phase: '3' },
          { key: 'feature-work', label: 'Feature an important work', hint: 'Pin a work that should define the archive.', intent: 'OPEN_READER_FEATURE_PICKER', phase: '3' },
          { key: 'share-reader', label: 'Share Reader', hint: 'Copy a link to invite readers into the archive.', intent: 'OPEN_SHARE_SHEET', phase: '3' },
        ],
        suggestedObjects: {
          topicPresets: {
            research_archive: ['Papers', 'Sources', 'Notes', 'Literature', 'Reports'],
            independent_journal: ['Essays', 'Letters', 'Reviews', 'Field Notes', 'Updates'],
            project_archive: ['Documentation', 'Decisions', 'References', 'Reports', 'Changelog'],
          },
          referenceIdeas: [
            { kind: 'pdf', label: 'A source PDF' },
            { kind: 'link', label: 'A source link' },
            { kind: 'text', label: 'A source note' },
            { kind: 'file', label: 'A supporting file' },
          ],
          workIdeas: [
            { kind: 'essay', label: 'Essay' },
            { kind: 'paper', label: 'Paper entry' },
            { kind: 'note', label: 'Field note' },
            { kind: 'record', label: 'Archive record' },
          ],
        },
        starters: {
          research_archive: {
            label: 'Research Archive',
            description: 'A source-backed archive for papers, notes, literature, and reports.',
            chatrooms: [],
            readerTopics: ['Papers', 'Sources', 'Notes', 'Literature', 'Reports'],
            firstRunTasks: [
              { key: 'add-archive-description', label: 'Add archive description', hint: 'Tell readers what this archive preserves or publishes.', intent: 'OPEN_READER_ARCHIVE_SETTINGS', commandId: 'reader:edit-profile', done: false },
              { key: 'choose-topics', label: 'Give a work a topic', hint: 'Topics come from your works. Add one, like Papers or Notes, when you publish.', intent: 'OPEN_READER_TOPICS', commandId: 'reader:new-work', done: false },
              { key: 'publish-first-work', label: 'Publish first work', hint: 'Add the first essay, paper entry, note, or archive record.', intent: 'OPEN_READER_WORK_COMPOSER', commandId: 'reader:new-work', done: false },
              { key: 'add-first-reference', label: 'Add first reference', hint: 'Add a PDF, source link, text note, or file to the Reference Shelf.', intent: 'OPEN_RESOURCE_CREATE', commandId: 'reader:add-reference', done: false },
              { key: 'feature-work', label: 'Feature an important work', hint: 'Pin a work that should define the archive.', intent: 'OPEN_READER_FEATURE_PICKER', commandId: 'reader:feature-work', done: false },
              { key: 'share-reader', label: 'Share Reader', hint: 'Copy a link to invite readers into the archive.', intent: 'OPEN_SHARE_SHEET', commandId: 'reader:share-archive', done: false },
            ],
            suggestedChannels: [],
          },
          independent_journal: {
            label: 'Independent Journal',
            description: 'A quiet journal starter for essays, letters, reviews, field notes, and updates.',
            chatrooms: [],
            readerTopics: ['Essays', 'Letters', 'Reviews', 'Field Notes', 'Updates'],
            firstRunTasks: [
              { key: 'add-archive-description', label: 'Add archive description', hint: 'Tell readers what this archive preserves or publishes.', intent: 'OPEN_READER_ARCHIVE_SETTINGS', commandId: 'reader:edit-profile', done: false },
              { key: 'choose-topics', label: 'Give a work a topic', hint: 'Topics come from your works. Add one, like Papers or Notes, when you publish.', intent: 'OPEN_READER_TOPICS', commandId: 'reader:new-work', done: false },
              { key: 'publish-first-work', label: 'Publish first work', hint: 'Add the first essay, paper entry, note, or archive record.', intent: 'OPEN_READER_WORK_COMPOSER', commandId: 'reader:new-work', done: false },
              { key: 'add-first-reference', label: 'Add first reference', hint: 'Add a PDF, source link, text note, or file to the Reference Shelf.', intent: 'OPEN_RESOURCE_CREATE', commandId: 'reader:add-reference', done: false },
              { key: 'feature-work', label: 'Feature an important work', hint: 'Pin a work that should define the archive.', intent: 'OPEN_READER_FEATURE_PICKER', commandId: 'reader:feature-work', done: false },
              { key: 'share-reader', label: 'Share Reader', hint: 'Copy a link to invite readers into the archive.', intent: 'OPEN_SHARE_SHEET', commandId: 'reader:share-archive', done: false },
            ],
            suggestedChannels: [],
          },
          project_archive: {
            label: 'Project Archive',
            description: 'A documentation archive starter for decisions, references, reports, and changelog entries.',
            chatrooms: [],
            readerTopics: ['Documentation', 'Decisions', 'References', 'Reports', 'Changelog'],
            firstRunTasks: [
              { key: 'add-archive-description', label: 'Add archive description', hint: 'Tell readers what this archive preserves or publishes.', intent: 'OPEN_READER_ARCHIVE_SETTINGS', commandId: 'reader:edit-profile', done: false },
              { key: 'choose-topics', label: 'Give a work a topic', hint: 'Topics come from your works. Add one, like Papers or Notes, when you publish.', intent: 'OPEN_READER_TOPICS', commandId: 'reader:new-work', done: false },
              { key: 'publish-first-work', label: 'Publish first work', hint: 'Add the first essay, paper entry, note, or archive record.', intent: 'OPEN_READER_WORK_COMPOSER', commandId: 'reader:new-work', done: false },
              { key: 'add-first-reference', label: 'Add first reference', hint: 'Add a PDF, source link, text note, or file to the Reference Shelf.', intent: 'OPEN_RESOURCE_CREATE', commandId: 'reader:add-reference', done: false },
              { key: 'feature-work', label: 'Feature an important work', hint: 'Pin a work that should define the archive.', intent: 'OPEN_READER_FEATURE_PICKER', commandId: 'reader:feature-work', done: false },
              { key: 'share-reader', label: 'Share Reader', hint: 'Copy a link to invite readers into the archive.', intent: 'OPEN_SHARE_SHEET', commandId: 'reader:share-archive', done: false },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  gallery_showcase: {
    label: 'Gallery / Showcase',
    purpose: 'Showcase-first visual verse with roomy presentation.',
    bestUse: 'Portfolios, galleries, visual showcases, archives.',
    defaultSurface: 'feed',
    defaultStyleProfile: 'minimal',
    defaultTone: 'intimate',
    defaultLayoutPreset: 'one_region',
    defaultNavbarPreset: 'quiet',
    defaultUseDrawer: false,
    defaultFeedFamily: 'image_dominant',
    defaultFeedSort: 'trending',
    allowedSorts: ['trending', 'latest'],
    drawerPromoteTypes: ['profile', 'settings', 'exit'],
    defaultFeatures: {
      // Showcase Wall groups Works by a bounded `series` FACET on each Work.
      // There is no Set/board entity, no Set CRUD, ordering, ownership, archive
      // or permissions, and the one-region full-bleed wall exposes no board
      // surface at all — so declaring `boards` here advertised a lifecycle the
      // recipe has never implemented. It is now false: the manifest capability
      // matches the product.
      boards: false,
      chat_room: false,
      discovery_rail: false,
      gathering: false,
    },
    feedRouteMode: 'gallery',
    messagesRouteMode: 'standard',
    boardRouteMode: 'immersive',
    contentPosture: 'showcase-first',
    interactionModel: 'showcase',
    feedEmphasis:        { emphasis: 'media',     mediaWeight: 0.9 },
    discoveryPosture:    { rail: 'off',   surface: 'feed', maxItems: 0 },
    boardOrdering:       { defaultOrder: 'curated', allowMemberSort: false },
    conversationPosture: { posture: 'auxiliary', surfacingPolicy: 'route',  primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: false, defaultLanding: 'feed' },
    regionPolicy: {
      shape: 'one_region',
      regions: [
        { id: 'center',  role: 'gallery',         priority: 'primary', density: 'comfortable' },
      ],
      acceptedBlockRoles: ['feed', 'board', 'identity'],
      sharedDataHints:    ['galleryIndex'],
    },
    recipes: {
      showcase_wall: {
        key: 'showcase_wall',
        label: 'Showcase Wall',
        displayName: 'Showcase Wall',
        userFacingName: 'Showcase Wall',
        archetypeKey: 'gallery_showcase',
        shellKind: 'showcaseWall',
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'The Wall',
        defaultNavigationModel: 'gallery-spine',
        defaultStarter: 'starter_portfolio_wall',
        defaultVariant: 'artist_portfolio',
        description: 'A gallery wall for presenting visual work with context, not a feed for posting images.',
        purpose: 'Turn a Gallery Verse into a calm wall of framed works, statements, sets, and materials.',
        modes: {
          wall: { label: 'Wall', densityDefault: 'spacious', navigationSkin: 'gallery-spine' },
        },
        defaultMode: 'wall',
        variants: {
          artist_portfolio: {
            label: 'Artist Portfolio',
            modes: ['wall'],
            defaultMode: 'wall',
            defaultStarter: 'starter_portfolio_wall',
            visibilityPosture: 'public',
            starterMood: 'portfolio wall',
            materialsLabel: 'Press Kit',
            designDefaults: { palette: 'mono', accent: '#cf4a3a', surface: 'dark', density: 'spacious', typography: 'serif', navigationSkin: 'gallery-spine', emptyState: 'minimal' },
            showcaseTopics: ['Featured', 'Works', 'Series', 'Materials'],
          },
          studio_lookbook: {
            label: 'Studio Lookbook',
            modes: ['wall'],
            defaultMode: 'wall',
            defaultStarter: 'starter_studio_lookbook',
            visibilityPosture: 'public',
            starterMood: 'studio lookbook',
            materialsLabel: 'Studio Materials',
            designDefaults: { palette: 'mono', accent: '#9fb2c9', surface: 'slate', density: 'spacious', typography: 'inter', navigationSkin: 'gallery-spine', emptyState: 'minimal' },
            showcaseTopics: ['Projects', 'Sets', 'Credits', 'Materials'],
          },
          exhibition_wall: {
            label: 'Exhibition Wall',
            modes: ['wall'],
            defaultMode: 'wall',
            defaultStarter: 'starter_exhibit_wall',
            visibilityPosture: 'public',
            starterMood: 'exhibition wall',
            materialsLabel: 'Exhibit Materials',
            designDefaults: { palette: 'mono', accent: '#c2a35e', surface: 'midnight', density: 'spacious', typography: 'serif', navigationSkin: 'gallery-spine', emptyState: 'minimal' },
            showcaseTopics: ['Statement', 'Works', 'Sequence', 'Materials'],
          },
        },
        allowedDesignControls: {
          palette:        ['none_black', 'mono'],
          accent:         { type: 'hex' },
          surface:        ['dark', 'midnight', 'slate'],
          density:        ['comfortable', 'spacious'],
          typography:     ['inter', 'serif', 'system'],
          navigationSkin: ['gallery-spine'],
          emptyState:     ['minimal'],
          banner:         { type: 'url' },
        },
        themeTokens: {
          accent: '#cf4a3a',
          accentSoft: 'rgba(207, 74, 58, 0.16)',
          bgBase: '#0b0b0d',
          bgRail: '#111115',
          bgStage: '#17171b',
          bgElevated: '#202126',
          hairline: 'rgba(236, 235, 230, 0.12)',
          textBase: '#ecebe6',
          textDim: 'rgba(236, 235, 230, 0.70)',
          textFaint: 'rgba(236, 235, 230, 0.44)',
          fontDisplay: '"Space Grotesk", "Inter", system-ui, sans-serif',
          fontBody: '"Spectral", Georgia, serif',
          fontMono: '"JetBrains Mono", "SF Mono", ui-monospace, monospace',
          densityRow: '40px',
          densityRowTouch: '48px',
          radiusRow: '8px',
          radiusGlyph: '8px',
        },
        regionPolicy: {
          shape: 'one_region',
          regions: [
            { id: 'center', role: 'showcase', priority: 'primary', density: 'spacious' },
          ],
          acceptedBlockRoles: ['verseIdentity', 'ownerSetup', 'showcaseWall'],
          sharedDataHints: ['showcaseWorks', 'showcaseSeries', 'materialsShelf'],
        },
        primitiveBindings: {
          showcaseWall: {
            workContentFamily: 'image_dominant',
            layoutFamily: 'masonry',
            focusMode: 'gallery',
            sort: 'latest',
            resourceScope: { scopeType: 'verse', scopeId: null },
            metadataPath: 'metadata.showcase',
            facets: ['featured', 'series', 'latest'],
            materialsShelf: true,
            features: {
              featuredWorks: true,
              seriesFilters: true,
              materialsShelf: true,
              artistStrip: true,
              socialEngagementChrome: false,
            },
          },
        },
        commandPanelCapabilities: {
          navigation: true,
          communication: false,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true, // VERSE-B6S2 (S2-9, owner O1): the Showcase report queue
          support: false,
          stats: false,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          rooms: false,
          channels: false,
          chat: false,
          gathering: false,
          discovery: false,
          countableEntities: [
            { key: 'works', singularLabel: 'Work', pluralLabel: 'Works' },
            { key: 'series', singularLabel: 'Series', pluralLabel: 'Series' },
          ],
          attachmentScopes: [
            { key: 'verse', label: 'Attach Verse', scopeType: 'verse', target: { kind: 'none' }, transport: 'resource_link' },
          ],
          // The invite ledger reads this source (CP-04, owner O3/O9).
          optionSources: [INVITE_LINKS_SOURCE],
          operationalControls: [
            { key: 'publishing', label: 'Publishing controls', commandIds: ['showcase:new-work'] },
            // VERSE-B6S2 (LG-S-recipe-02, owner O13): the wall's own operations
            // reachable from the panel, not only through search. A series is a
            // label on each work and featuring is a work's own action, so both
            // are links into the wall (open works, open series) that return to
            // the panel; no second management surface.
            { key: 'wall-identity', label: 'Wall identity', commandIds: ['showcase:edit-statement', 'showcase:share-wall'] },
            { key: 'works', label: 'Works, series and featured', commandIds: ['showcase:open-works', 'showcase:open-sets'] },
            { key: 'materials', label: 'Materials', commandIds: ['showcase:open-materials', 'showcase:add-material'] },
            // VERSE-B6S2 CP-04 (owner O3/O9, android CP04-DECL-01): the shared
            // invite mint and ledger, as in Reader. No invite setup step.
            { key: 'access', label: 'Access controls', section: 'members', commandIds: ['comms:invite', 'access:invite-links'], surfaces: [inviteSurface(null), INVITE_LINKS_SURFACE] },
            // VERSE-B6S2 CP-04 (owner O1): a member reports the wall through
            // the shared report intake (POST /verses/:id/moderation/reports,
            // target_type from the command payload: verse).
            { key: 'reporting', label: 'Report', section: 'moderation', commandIds: ['showcase:report-wall'], surfaces: [reportSurface('showcase:report-wall')] },
          ],
          healthSignals: [
            { key: 'publication-writes', label: 'Publishing work', kind: 'write' },
            { key: 'gallery-reads', label: 'Loading the gallery', kind: 'read' },
            { key: 'media-dependencies', label: 'What media needs', kind: 'dependency' },
          ],
          memberAccount: { state: 'unavailable', label: 'View account', reason: 'This recipe has no member account surface yet.' },
          memberMessaging: { state: 'deferred', reason: 'Direct member messaging is reserved for a later version.' },
          sectionStates: { support: 'not_applicable' },
        },
        setupChecklist: [
          { key: 'add-wall-statement', label: 'Add a wall statement', hint: 'Tell visitors what this wall presents.', intent: 'SHOWCASE_EDIT_STATEMENT', phase: '3' },
          { key: 'publish-first-work', label: 'Publish your first work', hint: 'Add an image work with a title and statement.', intent: 'SHOWCASE_NEW_WORK', phase: '3' },
          { key: 'add-work-details', label: 'Add work details', hint: 'Add medium, year, credits, or process notes.', intent: 'SHOWCASE_EDIT_WORK', phase: '3' },
          { key: 'feature-first-work', label: 'Feature one work', hint: 'Choose the piece visitors should open first.', intent: 'SHOWCASE_FEATURE_WORK', phase: '3' },
          { key: 'add-first-material', label: 'Add a material', hint: 'Keep a press note, file, or link near the wall.', intent: 'SHOWCASE_ADD_MATERIAL', phase: '4' },
          { key: 'create-first-series', label: 'Create a series', hint: 'Group related works under a series name.', intent: 'SHOWCASE_MANAGE_SETS', phase: '4' },
          { key: 'share-showcase', label: 'Share the wall', hint: 'Copy a link to invite visitors into the wall.', intent: 'SHOWCASE_SHARE_WALL', phase: '3' },
        ],
        suggestedObjects: {
          seriesIdeas: [
            { kind: 'series', label: 'Featured Works' },
            { kind: 'series', label: 'Recent Studies' },
            { kind: 'series', label: 'Available Materials' },
          ],
          materialIdeas: [
            { kind: 'pdf', label: 'Press note' },
            { kind: 'link', label: 'Portfolio link' },
            { kind: 'text', label: 'Credits note' },
            { kind: 'file', label: 'Lookbook file' },
          ],
          workIdeas: [
            { kind: 'image', label: 'Framed work' },
            { kind: 'image', label: 'Featured piece' },
            { kind: 'image', label: 'Series entry' },
          ],
        },
        starters: {
          starter_portfolio_wall: {
            label: 'Portfolio Wall',
            description: 'A portfolio starter for featured works, statement, press kit, and series.',
            chatrooms: [],
            showcaseTopics: ['Featured', 'Works', 'Series', 'Materials'],
            materialsLabel: 'Press Kit',
            firstRunTasks: [
              { key: 'add-wall-statement', label: 'Add a wall statement', hint: 'Tell visitors what this wall presents.', intent: 'SHOWCASE_EDIT_STATEMENT', commandId: 'showcase:edit-statement', done: false },
              { key: 'publish-first-work', label: 'Publish your first work', hint: 'Add an image work with a title and statement.', intent: 'SHOWCASE_NEW_WORK', commandId: 'showcase:new-work', done: false },
              { key: 'add-work-details', label: 'Add work details', hint: 'Add medium, year, credits, or process notes.', intent: 'SHOWCASE_EDIT_WORK', commandId: 'showcase:open-works', done: false },
              { key: 'feature-first-work', label: 'Feature one work', hint: 'Choose the piece visitors should open first.', intent: 'SHOWCASE_FEATURE_WORK', commandId: 'showcase:open-works', done: false },
              { key: 'add-first-material', label: 'Add a material', hint: 'Keep a press note, file, or link near the wall.', intent: 'SHOWCASE_ADD_MATERIAL', commandId: 'showcase:add-material', done: false },
              { key: 'create-first-series', label: 'Create a series', hint: 'Group related works under a series name.', intent: 'SHOWCASE_MANAGE_SETS', commandId: 'showcase:new-work', done: false },
              { key: 'share-showcase', label: 'Share the wall', hint: 'Copy a link to invite visitors into the wall.', intent: 'SHOWCASE_SHARE_WALL', commandId: 'showcase:share-wall', done: false },
            ],
            suggestedChannels: [],
          },
          starter_studio_lookbook: {
            label: 'Studio Lookbook',
            description: 'A studio starter for project series, client credits, lookbook materials, and sets.',
            chatrooms: [],
            showcaseTopics: ['Projects', 'Sets', 'Credits', 'Materials'],
            materialsLabel: 'Studio Materials',
            firstRunTasks: [
              { key: 'add-wall-statement', label: 'Add a wall statement', hint: 'Tell visitors what this wall presents.', intent: 'SHOWCASE_EDIT_STATEMENT', commandId: 'showcase:edit-statement', done: false },
              { key: 'publish-first-work', label: 'Publish your first work', hint: 'Add an image work with a title and statement.', intent: 'SHOWCASE_NEW_WORK', commandId: 'showcase:new-work', done: false },
              { key: 'add-work-details', label: 'Add work details', hint: 'Add medium, year, credits, or process notes.', intent: 'SHOWCASE_EDIT_WORK', commandId: 'showcase:open-works', done: false },
              { key: 'feature-first-work', label: 'Feature one work', hint: 'Choose the piece visitors should open first.', intent: 'SHOWCASE_FEATURE_WORK', commandId: 'showcase:open-works', done: false },
              { key: 'add-first-material', label: 'Add a material', hint: 'Keep a press note, file, or link near the wall.', intent: 'SHOWCASE_ADD_MATERIAL', commandId: 'showcase:add-material', done: false },
              { key: 'create-first-series', label: 'Create a series', hint: 'Group related works under a series name.', intent: 'SHOWCASE_MANAGE_SETS', commandId: 'showcase:new-work', done: false },
              { key: 'share-showcase', label: 'Share the wall', hint: 'Copy a link to invite visitors into the wall.', intent: 'SHOWCASE_SHARE_WALL', commandId: 'showcase:share-wall', done: false },
            ],
            suggestedChannels: [],
          },
          starter_exhibit_wall: {
            label: 'Exhibition Wall',
            description: 'An exhibition starter for a wall statement, sequence, featured piece, and exhibit materials.',
            chatrooms: [],
            showcaseTopics: ['Statement', 'Works', 'Sequence', 'Materials'],
            materialsLabel: 'Exhibit Materials',
            firstRunTasks: [
              { key: 'add-wall-statement', label: 'Add a wall statement', hint: 'Tell visitors what this wall presents.', intent: 'SHOWCASE_EDIT_STATEMENT', commandId: 'showcase:edit-statement', done: false },
              { key: 'publish-first-work', label: 'Publish your first work', hint: 'Add an image work with a title and statement.', intent: 'SHOWCASE_NEW_WORK', commandId: 'showcase:new-work', done: false },
              { key: 'add-work-details', label: 'Add work details', hint: 'Add medium, year, credits, or process notes.', intent: 'SHOWCASE_EDIT_WORK', commandId: 'showcase:open-works', done: false },
              { key: 'feature-first-work', label: 'Feature one work', hint: 'Choose the piece visitors should open first.', intent: 'SHOWCASE_FEATURE_WORK', commandId: 'showcase:open-works', done: false },
              { key: 'add-first-material', label: 'Add a material', hint: 'Keep a press note, file, or link near the wall.', intent: 'SHOWCASE_ADD_MATERIAL', commandId: 'showcase:add-material', done: false },
              { key: 'create-first-series', label: 'Create a series', hint: 'Group related works under a series name.', intent: 'SHOWCASE_MANAGE_SETS', commandId: 'showcase:new-work', done: false },
              { key: 'share-showcase', label: 'Share the wall', hint: 'Copy a link to invite visitors into the wall.', intent: 'SHOWCASE_SHARE_WALL', commandId: 'showcase:share-wall', done: false },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
});

const STYLE_PROFILE_DEFINITIONS = Object.freeze({
  minimal: {
    label: 'Minimal',
    route: {
      gap: '20px',
      padding: '24px',
      maxWidth: '1080px',
      leftWidth: '260px',
      rightWidth: '300px',
    },
    feedUi: {
      variant: 'list',
      displayMode: 'stack',
      cardWeight: 'light',
      contentDensity: 'comfortable',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'lg',
      defaultJoin: 'none',
      feedChrome: 'none',
      feedPad: 'none',
      boardChrome: 'none',
      boardPad: 'none',
      identityChrome: 'surface',
      navChrome: 'none',
    },
  },
  editorial: {
    label: 'Editorial',
    route: {
      gap: '24px',
      padding: '28px',
      maxWidth: '980px',
      leftWidth: '250px',
      rightWidth: '280px',
    },
    feedUi: {
      variant: 'list',
      displayMode: 'editorial',
      cardWeight: 'light',
      contentDensity: 'comfortable',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'lg',
      defaultJoin: 'none',
      feedChrome: 'surface',
      feedPad: 'lg',
      boardChrome: 'surface',
      boardPad: 'lg',
      identityChrome: 'none',
      navChrome: 'none',
    },
  },
  dense_command: {
    label: 'Dense Command',
    route: {
      gap: '10px',
      padding: '12px',
      maxWidth: '100%',
      leftWidth: '270px',
      rightWidth: '300px',
    },
    feedUi: {
      variant: 'grid',
      displayMode: 'grid',
      cardWeight: 'light',
      contentDensity: 'dense',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'sm',
      defaultJoin: 'none',
      feedChrome: 'surface',
      feedPad: 'sm',
      boardChrome: 'surface',
      boardPad: 'sm',
      identityChrome: 'surface',
      navChrome: 'surface',
    },
  },
  gallery: {
    label: 'Gallery',
    route: {
      gap: '18px',
      padding: '22px',
      maxWidth: '1440px',
      leftWidth: '260px',
      rightWidth: '320px',
    },
    feedUi: {
      variant: 'masonry',
      displayMode: 'masonry',
      cardWeight: 'light',
      contentDensity: 'comfortable',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'md',
      defaultJoin: 'none',
      feedChrome: 'none',
      feedPad: 'none',
      boardChrome: 'none',
      boardPad: 'none',
      identityChrome: 'surface',
      navChrome: 'none',
    },
  },
  social_dark: {
    label: 'Social Dark',
    route: {
      gap: '14px',
      padding: '16px',
      maxWidth: '100%',
      leftWidth: '290px',
      rightWidth: '320px',
    },
    feedUi: {
      variant: 'masonry',
      displayMode: 'grid',
      cardWeight: 'medium',
      contentDensity: 'normal',
    },
    shell: {
      defaultChrome: 'card',
      defaultPad: 'md',
      defaultJoin: 'none',
      feedChrome: 'card',
      feedPad: 'md',
      boardChrome: 'surface',
      boardPad: 'md',
      identityChrome: 'surface',
      navChrome: 'surface',
    },
  },
  soft_community: {
    label: 'Soft Community',
    route: {
      gap: '18px',
      padding: '18px',
      maxWidth: '1180px',
      leftWidth: '280px',
      rightWidth: '300px',
    },
    feedUi: {
      variant: 'grid',
      displayMode: 'stack',
      cardWeight: 'heavy',
      contentDensity: 'comfortable',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'md',
      defaultJoin: 'none',
      feedChrome: 'surface',
      feedPad: 'md',
      boardChrome: 'surface',
      boardPad: 'md',
      identityChrome: 'surface',
      navChrome: 'surface',
    },
  },
});

const ARCHETYPE_IDS = Object.freeze(Object.keys(ARCHETYPE_DEFINITIONS));
const STYLE_PROFILE_IDS = Object.freeze(Object.keys(STYLE_PROFILE_DEFINITIONS));
const DEFAULT_SURFACE_IDS = Object.freeze(['feed', 'messages', 'profile', 'settings', 'board']);

function getArchetypeDefinition(id) {
  return ARCHETYPE_DEFINITIONS[id] || ARCHETYPE_DEFINITIONS.hybrid_club;
}

// PHASE 11UX — Recipe lookup. Returns the recipe overlay (regionPolicy,
// starters, behavior hints) declared on the archetype's `recipes` table.
// Returns null when the archetype has no recipes table or the recipe id
// is not defined; the compiler then falls back to the archetype base
// policy and records a warning.
function getRecipeDefinition(archetypeId, recipeKey) {
  if (!recipeKey || typeof recipeKey !== 'string') return null;
  const arch = ARCHETYPE_DEFINITIONS[archetypeId];
  if (!arch || !arch.recipes || typeof arch.recipes !== 'object') return null;
  return arch.recipes[recipeKey] || null;
}

function getStyleProfileDefinition(id, fallbackArchetypeId = 'hybrid_club') {
  if (STYLE_PROFILE_DEFINITIONS[id]) return STYLE_PROFILE_DEFINITIONS[id];
  const fallbackProfile = getArchetypeDefinition(fallbackArchetypeId).defaultStyleProfile;
  return STYLE_PROFILE_DEFINITIONS[fallbackProfile] || STYLE_PROFILE_DEFINITIONS.social_dark;
}

// ──────────────────────────────────────────────────────────────────────────
// Channel Hub v2 variant pass — Builder Catalog API
//
// Single source of truth for the recipe-first creator flow. The frontend
// stops hand-maintaining a `RECIPE_OPTIONS` mirror and instead calls
// `GET /verses/builder/catalog`, which serializes the result of
// `listBuilderCatalog()`. Resolution of a user's pick is centralized in
// `resolveRecipeSelection` so the compiler, the builder UI, and the dry-
// run preview endpoint all agree on what "valid" means.
// ──────────────────────────────────────────────────────────────────────────

function listArchetypeOptions({ includeCreationRetired = false } = {}) {
  return ARCHETYPE_IDS.map((id) => {
    const def = ARCHETYPE_DEFINITIONS[id];
    const recipeKeys = Object.keys(def.recipes || {});
    const selectableRecipeCount = includeCreationRetired
      ? recipeKeys.length
      : recipeKeys.filter((recipeKey) => evaluateRecipeCreationEligibility({
          archetypeKey: id,
          recipeKey,
          recipeVersion: '1',
        }).eligible).length;
    return {
      key:                id,
      label:              def.label,
      purpose:            def.purpose,
      bestUse:            def.bestUse,
      defaultSurface:     def.defaultSurface,
      defaultStyleProfile:def.defaultStyleProfile,
      defaultFeedFamily:  def.defaultFeedFamily,
      defaultLayoutPreset:def.defaultLayoutPreset,
      defaultNavbarPreset:def.defaultNavbarPreset,
      defaultUseDrawer:   def.defaultUseDrawer === true,
      defaultFeatures:    { ...def.defaultFeatures },
      hasRecipes:         selectableRecipeCount > 0,
    };
  });
}

function listRecipeOptions(archetypeId, { includeCreationRetired = false } = {}) {
  const arch = ARCHETYPE_DEFINITIONS[archetypeId];
  if (!arch || !arch.recipes) return [];
  return Object.entries(arch.recipes)
    .filter(([key]) => includeCreationRetired || evaluateRecipeCreationEligibility({
      archetypeKey: archetypeId,
      recipeKey: key,
      recipeVersion: '1',
    }).eligible)
    .map(([key, def]) => ({
    key,
    label:           def.label || key,
    userFacingName:  def.userFacingName || def.label || key,
    defaultMode:     def.defaultMode || null,
    defaultVariant:  def.defaultVariant || null,
    defaultStarter:  def.defaultStarter || null,
    // PHASE 5A — structural/surface truth the builder needs so the creator can
    // derive the default surface from recipe truth (never force "messages" for
    // a single-room recipe) and so the UI can branch soft-presence copy without
    // hardcoding recipe keys. `structureType` is derived from the recipe's own
    // regionPolicy shape, so a future single-room recipe is handled too.
    defaultSurfaceKey:   def.defaultSurfaceKey || arch.defaultSurface || null,
    defaultSurfaceLabel: def.defaultSurfaceLabel || null,
    navigationModel:     def.defaultNavigationModel || null,
    shellKind:           def.shellKind || null,
    structureType:       (def.regionPolicy && def.regionPolicy.shape === 'single_room')
      ? 'single_room'
      : 'multi_region',
    modes:           Object.entries(def.modes || {}).map(([modeKey, mode]) => ({
      key:                 modeKey,
      label:               mode.label || modeKey,
      densityDefault:      mode.densityDefault || null,
      navigationSkin:      mode.navigationSkin || null,
      maxStarterChannels:  mode.maxStarterChannels || null,
    })),
    variants:        Object.entries(def.variants || {}).map(([variantKey, variant]) => ({
      key:                variantKey,
      label:              variant.label || variantKey,
      visibilityPosture:  variant.visibilityPosture || null,
      modes:              Array.isArray(variant.modes) ? variant.modes.slice() : [],
      defaultMode:        variant.defaultMode || null,
      defaultStarter:     variant.defaultStarter || null,
      // Channel Hub v2 variant pass — designDefaults are exposed so the
      // builder can render a thumbnail using the variant's true palette/
      // surface posture without re-implementing the resolver.
      designDefaults:     variant.designDefaults ? { ...variant.designDefaults } : null,
      suggestedCluster:   Array.isArray(variant.suggestedCluster)
        ? variant.suggestedCluster.map((s) => ({
            slug:   String(s.slug || ''),
            kind:   String(s.kind || 'text'),
            reason: String(s.reason || ''),
          }))
        : [],
      readerTopics:       Array.isArray(variant.readerTopics)
        ? variant.readerTopics.map((t) => String(t || '')).filter(Boolean)
        : [],
      showcaseTopics:     Array.isArray(variant.showcaseTopics)
        ? variant.showcaseTopics.map((t) => String(t || '')).filter(Boolean)
        : [],
      sectionPresets:     Array.isArray(variant.sectionPresets)
        ? variant.sectionPresets.map((t) => String(t || '')).filter(Boolean)
        : [],
      materialsLabel:     variant.materialsLabel ? String(variant.materialsLabel) : null,
      libraryLabel:       variant.libraryLabel ? String(variant.libraryLabel) : null,
      channelHubAccount:  variant.channelHubAccount ? {
        style: variant.channelHubAccount.style || null,
        allowedAccountStyles: Array.isArray(variant.channelHubAccount.allowedAccountStyles)
          ? variant.channelHubAccount.allowedAccountStyles.slice()
          : [],
        optionalFields: Array.isArray(variant.channelHubAccount.optionalFields)
          ? variant.channelHubAccount.optionalFields.slice()
          : [],
      } : null,
    })),
    starters:        Object.entries(def.starters || {}).map(([starterKey, starter]) => ({
      key:           starterKey,
      label:         starter.label || starterKey,
      description:   starter.description || '',
      roomCount:     Array.isArray(starter.chatrooms) ? starter.chatrooms.length : 0,
      channelCount:  Array.isArray(starter.chatrooms)
        ? starter.chatrooms.reduce((n, r) => n + (Array.isArray(r.channels) ? r.channels.length : 0), 0)
        : 0,
      rooms:         Array.isArray(starter.chatrooms)
        ? starter.chatrooms.map((r) => ({
            slug:        String(r.slug || ''),
            name:        String(r.name || r.slug || ''),
            isPrivate:   r.isPrivate === true,
            channels:    Array.isArray(r.channels) ? r.channels.length : 0,
          }))
        : [],
      suggestedChannels: Array.isArray(starter.suggestedChannels)
        ? starter.suggestedChannels.map((s) => ({
            slug:   String(s.slug || ''),
            kind:   String(s.kind || 'text'),
            reason: String(s.reason || ''),
          }))
        : [],
      readerTopics: Array.isArray(starter.readerTopics)
        ? starter.readerTopics.map((t) => String(t || '')).filter(Boolean)
        : [],
      showcaseTopics: Array.isArray(starter.showcaseTopics)
        ? starter.showcaseTopics.map((t) => String(t || '')).filter(Boolean)
        : [],
      sectionPresets: Array.isArray(starter.sectionPresets)
        ? starter.sectionPresets.map((t) => String(t || '')).filter(Boolean)
        : [],
      materialsLabel: starter.materialsLabel ? String(starter.materialsLabel) : null,
      libraryLabel: starter.libraryLabel ? String(starter.libraryLabel) : null,
    })),
    allowedDesignControls: def.allowedDesignControls
      ? JSON.parse(JSON.stringify(def.allowedDesignControls))
      : null,
    regionPolicy:    def.regionPolicy ? {
      shape:   String(def.regionPolicy.shape || ''),
      regions: Array.isArray(def.regionPolicy.regions)
        ? def.regionPolicy.regions.map((r) => ({ id: r.id, role: r.role }))
        : [],
    } : null,
    }));
}

function listBuilderCatalog({ includeCreationRetired = false } = {}) {
  return {
    archetypes: listArchetypeOptions({ includeCreationRetired }).map((arch) => ({
      ...arch,
      recipes: listRecipeOptions(arch.key, { includeCreationRetired }),
    })),
    styleProfiles: STYLE_PROFILE_IDS.map((id) => ({
      key:   id,
      label: STYLE_PROFILE_DEFINITIONS[id].label,
    })),
    defaultSurfaces: DEFAULT_SURFACE_IDS.slice(),
  };
}

// Resolve a user's partial pick into a fully defaulted (archetype, recipe,
// mode, variant, starter) tuple — same precedence the compiler uses, so
// the builder UI's preview can never disagree with what `compileVersePayload`
// will actually emit. Returns `{ resolved, warnings }`. Warnings are
// renderable strings the builder can display next to the offending field.
function resolveRecipeSelection(
  { archetype, recipe, mode, variant, starter } = {},
  { includeCreationRetired = false } = {},
) {
  const warnings = [];
  const archKey = ARCHETYPE_DEFINITIONS[archetype] ? archetype : 'hybrid_club';
  if (archetype && archKey !== archetype) {
    warnings.push(`archetype '${archetype}' unknown; using '${archKey}'`);
  }
  const arch = ARCHETYPE_DEFINITIONS[archKey];
  if (recipe && !includeCreationRetired) {
    const eligibility = evaluateRecipeCreationEligibility({
      archetypeKey: archKey,
      recipeKey: recipe,
      recipeVersion: '1',
    });
    if (!eligibility.eligible) {
      return {
        resolved: { archetype: archKey, recipe: null, mode: null, variant: null, starter: null },
        warnings,
        error: { code: eligibility.code, message: eligibility.message },
        eligibility,
      };
    }
  }
  const recipeKeys = Object.keys(arch.recipes || {}).filter((recipeKey) =>
    includeCreationRetired || evaluateRecipeCreationEligibility({
      archetypeKey: archKey,
      recipeKey,
      recipeVersion: '1',
    }).eligible);
  if (!recipeKeys.length) {
    return { resolved: { archetype: archKey, recipe: null, mode: null, variant: null, starter: null }, warnings };
  }
  const recipeKey = recipe && recipeKeys.includes(recipe) ? recipe : recipeKeys[0];
  if (recipe && recipeKey !== recipe) {
    warnings.push(`recipe '${recipe}' not declared on archetype '${archKey}'; using '${recipeKey}'`);
  }
  const recipeDef = arch.recipes[recipeKey];
  const variantKey = variant && recipeDef.variants && recipeDef.variants[variant]
    ? variant
    : (recipeDef.defaultVariant && recipeDef.variants && recipeDef.variants[recipeDef.defaultVariant]
        ? recipeDef.defaultVariant
        : (recipeDef.variants ? Object.keys(recipeDef.variants)[0] : null));
  if (variant && variantKey !== variant) {
    warnings.push(`variant '${variant}' not declared on recipe '${recipeKey}'; using '${variantKey || 'none'}'`);
  }
  const variantDef = variantKey && recipeDef.variants ? recipeDef.variants[variantKey] : null;
  let modeKey = null;
  if (recipeDef.modes) {
    if (variantDef && Array.isArray(variantDef.modes) && variantDef.modes.length) {
      modeKey = mode && variantDef.modes.includes(mode)
        ? mode
        : (variantDef.defaultMode && recipeDef.modes[variantDef.defaultMode]
            ? variantDef.defaultMode
            : variantDef.modes[0]);
      if (mode && !variantDef.modes.includes(mode)) {
        warnings.push(`mode '${mode}' not allowed for variant '${variantKey}'; using '${modeKey}'`);
      }
    } else {
      modeKey = mode && recipeDef.modes[mode]
        ? mode
        : (recipeDef.defaultMode && recipeDef.modes[recipeDef.defaultMode]
            ? recipeDef.defaultMode
            : Object.keys(recipeDef.modes)[0] || null);
      if (mode && !recipeDef.modes[mode]) {
        warnings.push(`mode '${mode}' not declared on recipe '${recipeKey}'; using '${modeKey}'`);
      }
    }
  }
  const starterKey =
    (starter && recipeDef.starters && recipeDef.starters[starter] && starter)
    || (variantDef && variantDef.defaultStarter && recipeDef.starters && recipeDef.starters[variantDef.defaultStarter]
        ? variantDef.defaultStarter : null)
    || recipeDef.defaultStarter
    || (recipeDef.starters ? Object.keys(recipeDef.starters)[0] : null)
    || null;
  if (starter && starterKey !== starter) {
    warnings.push(`starter '${starter}' not declared on recipe '${recipeKey}'; using '${starterKey || 'none'}'`);
  }
  return {
    resolved: {
      archetype: archKey,
      recipe:    recipeKey,
      mode:      modeKey,
      variant:   variantKey,
      starter:   starterKey,
    },
    warnings,
  };
}

module.exports = {
  ARCHETYPE_DEFINITIONS,
  STYLE_PROFILE_DEFINITIONS,
  ARCHETYPE_IDS,
  STYLE_PROFILE_IDS,
  DEFAULT_SURFACE_IDS,
  getArchetypeDefinition,
  getStyleProfileDefinition,
  getRecipeDefinition,
  listArchetypeOptions,
  listRecipeOptions,
  listBuilderCatalog,
  resolveRecipeSelection,
};
