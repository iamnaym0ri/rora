# Rora Main Look Into communication-model realignment

Date: 2026-08-24

## Outcome

Main → Messages → Look Into now resolves communication by the joined Verse's
actual recipe instead of assuming every Verse owns a DM product. Predefined
Verses retain their existing DM behavior. Registered self-Verse recipes expose
only reply targets the viewer actually participated in, and conversation reads
and writes continue through each recipe's canonical authority boundary.

No database migration was required or applied. The implementation uses the
existing `dm_*`, `verse_chat_*`, `rora_posts`, and `rora_comments` stores and the
existing Channel Hub, Reader, and Showcase endpoints/RPCs.

## Fixed

### Recipe-owned communication registry

- Added an explicit Look Into communication registry with these initial
  adapters:
  - predefined Verse → direct-message thread;
  - `channel_hub` → channel;
  - `reader` → work discussion;
  - `showcase_wall` → work discussion.
- Unknown future self-Verse recipes fail closed with `medium: none`. They do not
  inherit DMs from the shared `aesthetic_club` template.
- The summary contract is additive: existing `threads` remain available, while
  `communicationModel` and `targets` carry the extensible medium and its native
  coordinates.

### Participation-driven reply targets

- Channel Hub emits a channel only after the viewer's exact Verse subaccount has
  sent a message in that channel.
- Reader and Showcase emit a work only after the viewer's exact Verse
  subaccount has commented in that work's discussion.
- A predefined DM target still requires real `dm_members` membership.
- The old synthetic `Direct thread / No messages yet` rows were removed. A
  joined Verse with no eligible interaction does not manufacture a reply target.

### Existing authority reused, not copied

- Channel discovery reuses active membership/private-room/read-policy checks,
  moderation filtering, and posting restriction resolution.
- Reader discovery calls the canonical Reader discussion service for each
  candidate, re-proving exact Verse membership, work visibility, discussion
  availability, moderation visibility, and block filtering.
- Showcase does the equivalent through the canonical Showcase discussion
  service.
- Main native reads and writes use the existing recipe routes:
  - `/verses/chat/messages` and `/verses/chat/send`;
  - `/verses/:id/reader/works/:workId/discussion`;
  - `/verses/:id/showcase/works/:workId/discussion`;
  - Channel Hub's existing read-marker route.
- This means Main cannot grant a reply that the home Verse would reject.

### Main UI adoption

- The Look Into rail now groups by exact self-Verse instance and renders:
  - Channel Hub channels as `# channel` targets with room/topic context;
  - Reader works as Reader discussion targets;
  - Showcase works as Showcase discussion targets;
  - predefined DM contacts with the existing reply-target behavior.
- Channel and work conversations use Main-owned native presentation adapters:
  Channel context, Reader editorial work context, Showcase work plaque context,
  and nested discussion replies.
- Media controls follow the server-issued medium capability. Reader/Showcase
  discussion composers are text-only; Channel Hub keeps media when its posting
  policy permits it.
- Native reply sends reload the canonical recipe projection after success, so
  the home Verse and Main converge on the same stored result.
- Enter Verse now deep-links to exact native coordinates:
  - Channel Hub: `room` + `channel`;
  - Reader/Showcase: `work`;
  - DMs: existing `surface=messaging` + `threadId`.
- Voice/video call IDs are no longer inferred from channel/work target IDs.
- Friends Corner was not changed.

## Partially fixed / bounded behavior

- Channel Hub summary unread counts are bounded by the existing wall-summary
  message scan. This is a rail preview optimization; the opened conversation is
  read from the canonical channel endpoint.
- Reader and Showcase do not currently have per-viewer discussion read-marker
  storage, so work-discussion targets do not claim an unread count.
- Native media currently poll every 4.5 seconds while open. The existing Main
  realtime adapter is DM-table-specific; presenting that subscription as native
  realtime would be inaccurate.
- Participation discovery is deliberately bounded to 1,000 recent viewer
  interactions and at most 24 targets per Verse.
- Main renders a native communication projection rather than mounting an entire
  Verse runtime inside Main. It preserves medium structure and uses the exact
  native read/write contracts without importing unrelated Verse navigation,
  ownership, or setup state.

## Deferred

- A future recipe must register a communication adapter before Look Into will
  expose it. The registry makes that addition local and explicit.
- A shared recipe-event/realtime adapter can replace polling later without
  changing the target contract.
- Discussion read markers/unread counts need a separate product/data decision;
  they were not fabricated in this pass.

## Audit mismatches found

- The pre-existing Look Into summary path was instance-aware for self-Verse
  identity, but all discovery still queried `dm_members`, `dm_threads`, and
  `dm_messages`.
- The global template capability gate gives unknown/template Verses standard DM
  defaults. That remains for legacy callers, but Look Into no longer uses it to
  infer a self-Verse recipe's communication model.
- Empty DM placeholders made membership appear to prove a DM surface existed.
  They now require an actual thread membership.

## Verification

- `node tests/lookIntoCommunicationContract.mjs` — passed.
- Syntax checks for the new/modified backend contract and services — passed.
- Focused ESLint over MessagesSection, rail, native renderer, and normalization
  modules — passed with zero warnings/errors.
- `npm run build -- --emptyOutDir=false` — passed, including the existing
  Command Panel prebuild suite (18/18 operations checks and 9,400/9,400 freeze
  checks).
- `npx playwright test tests/visual/look-into-native-communication.spec.ts` —
  passed. The browser fixture verifies mixed Channel Hub/Reader/Showcase targets,
  native channel send, nested Reader discussion rendering, media capability
  behavior, and that no legacy DM thread endpoint is used by native media.
