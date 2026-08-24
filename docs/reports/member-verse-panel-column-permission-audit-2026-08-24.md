# Member Verse panel: permission audit and vertical-card implementation

Date: 2026-08-24  
Status: implemented and verified

## Outcome

The member-tier **You & this Verse** overview now presents its four cards in a
single readable column. Every card has a consistent title, explanatory subtitle
and icon. The cards expose more of the already-resolved context without adding
an API request or changing any request/response contract:

1. **Your Verse profile** — Verse identity, active membership, effective role,
   custom-role type when applicable, Verse-local profile scope and join date.
2. **About this Verse** — Verse name, recipe/experience, description, owner,
   visibility and member count.
3. **Your access** — effective role and every capability granted by the shared
   authority resolver, including Verse chat access that the previous hand-picked
   three-item list omitted.
4. **Membership controls** — report and leave actions with plain-language
   consequences, while retaining the existing leave confirmation and API flow.

The column fills the panel body's available width, respecting its existing
content padding. Profile and Verse facts use two internal columns on wide
screens; permissions use a two-column list. Below 720 px, those details,
permissions and action rows collapse to one column.

## Permission architecture audit

The user's broad assumption is correct: the panel is capability-driven and
changes with effective access. There are two important corrections.

### Confirmed

- The shared frontend/backend authority resolves canonical ownership, active
  membership and the membership's built-in or custom role before answering any
  capability check.
- A plain member receives the member panel. A viewer with any capability beyond
  the ordinary member bundle receives the operator panel. A non-member receives
  the visitor panel.
- Operator commands and sensitive section contents are filtered through the
  same `can(actor, capability)` decision. The UI tier does not itself grant
  authority; backend routes independently resolve and enforce the same model.
- Section visibility is intentionally mixed: owner-only Insights and Logs are
  omitted without `verse.settings.manage`, while some recipe-supported embedded
  destinations (notably Analytics and Diagnostics) can remain in the rail and
  render an explicit unavailable state after their internal capability check.
- Custom roles are owner-defined named capability bundles stored under Verse
  governance. Assignment is stored on the membership's metadata while the
  underlying membership grade remains database-compatible.
- Custom roles cannot include owner-exclusive capabilities. Those include Verse
  settings, access/invites, rooms/channels, design, publishing, member ban/role
  assignment and service attachment management.
- Verse archive is guarded directly by `actor.isCanonicalOwner`, so neither a
  moderator nor a custom admin-like role can archive a Verse.

### Audit mismatch / clarification

- **`admin` is not a built-in role.** It is deliberately reserved/withdrawn
  because historical server layers disagreed about what it meant. The built-in
  roles are `owner`, `mod`, `member` and the no-standing `guest` state.
- The built-in **mod** role is broader than moderation alone. It currently also
  includes resource management, analytics, diagnostics, recipe configuration
  and attached-service visibility. A true moderation-only role should therefore
  be an owner-defined custom role containing only the desired moderation
  capabilities.
- An admin-like role for analytics + resources + moderation should likewise be
  a custom role. It can receive those grantable capabilities while remaining
  unable to archive or use owner-exclusive mutation paths.
- A limited operator does **not** necessarily get a rail containing only the
  tools they can run. The authority is granular and fail-closed, but the panel
  sometimes educates insiders with a visible unavailable destination instead
  of removing it. The architecture is therefore capability-driven, but not a
  strict one-role-to-one-panel-layout mapping.

## Files changed

- `rora-frontend/src/blocks/features/commandPanelAudienceSections.jsx`
  - adds the shared audience-card header;
  - renders effective custom-role labels;
  - derives the access list from `resolveActorCapabilities`;
  - enriches membership and action detail while preserving handlers.
- `rora-frontend/src/verse-channel-hub.css`
  - changes the audience overview to one capped column;
  - adds consistent card header/body, fact, capability and action layouts;
  - adds the 720 px single-column responsive collapse.

## Verification

### Automated

- `npm run lint -- --quiet src/blocks/features/commandPanelAudienceSections.jsx`
  — passed.
- `npm run build` — passed, including the command-panel prebuild suite:
  operations isolation, 18/18 operations contract checks and 9,267/9,267 frozen
  command-panel assertions.
- `node tests/verseAuthorityParity.mjs` — passed: 7/7 checks and 61,440 paired
  client/server assertions across 1,280 actors.
- `node tests/verseAuthorityContract.mjs` — passed: 51/51.
- `node tests/commandPanelPhase6.contract.mjs` — passed: 39/39.
- `git diff --check` — passed.

The build retains the repository's pre-existing large-chunk warning; this
change adds no new chunk or dependency.

### Rendered layout

A deterministic browser harness rendered the real React component, real CSS and
real `resolveVerseActor` result with representative member/Verse data.

- Desktop, 1440 px viewport: all four cards share the panel content body's
  padded left and right edges; the audience container uses `width: 100%`.
- Phone, 390 px viewport: all four cards shared `left = 29 px`, `width = 332 px`;
  the audience container reported `clientWidth = scrollWidth = 332 px`, and the
  document width stayed 390 px.
- Visual inspection confirmed the two-column desktop detail layouts and the
  single-column phone facts, permission rows and full-width action buttons.

The repository's read-only live-account screenshot audit was also attempted
against the local frontend. Its login wait timed out before navigation, so it
produced no evidence and is not counted as verification. No production data or
membership state was changed.

## Status classification

- **Fixed:** vertical four-card member layout, per-card titles, richer profile,
  Verse, permission and membership information, responsive collapse.
- **Partially fixed:** none.
- **Deferred:** authenticated live-account screenshot capture; local login did
  not complete. This does not block the component, authority, build or
  deterministic rendered-layout verification above.
- **Audit mismatch:** `admin` is not canonical, and built-in `mod` is broader
  than moderation-only. Custom roles are the supported architecture for both
  examples.
