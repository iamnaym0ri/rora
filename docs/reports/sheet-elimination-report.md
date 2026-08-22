---
doc_key: sheet_elimination_report
title: Sheet Elimination — Declarative Control Rendering
date: 2026-08-21
status: complete — gate delivered and executed; one scope boundary reported
---

# Sheet Elimination — Declarative Control Rendering

## Disposition

**The gate was delivered, authorized, and executed.** Twenty of the 35
sheet-shaped command rows now render inside the panel body from a declaration;
**eight of the twenty-one registered sheets are deleted**; and the panel hands
off to a sheet for nothing except four Design Studio rows it was told to retire
rather than rebuild.

**One scope boundary was found mid-execution and is reported rather than
crossed.** Ten sheets could not be deleted: they are opened from **27 places in
the Verse's own runtime UI**, not from the Command Panel. The brief's premise —
"every sheet disappears" — assumed they were panel destinations. They are not;
the panel simply stopped using them. §D3 has the measurement.

| Owner decision | Executed as |
|---|---|
| Per-control `section:`, supply derived per recipe | §B0, §D1. `analytics`/`diagnostics` also flipped at platform level |
| `designCustomize` retired behind Design Studio | §F. Untouched; retires per instance as Verses bind |
| `restrictedChannels` gets a server endpoint | §D4. Built, **and it found a live defect**: the sheet listed all 125 channels |
| Fix the freeze first, then migrate | §H1. `returnsTypedResult` compared before the first migration |

**The freeze fix earned itself immediately.** Adding `panelControlSurface` made
each migration a visible diff, and it then caught a defect I had introduced:
four commands left pointing at intent arms I had deleted, which would have
failed from the terminal. §H3.

| Measure | Before | After |
|---|---:|---:|
| Registered sheets | 21 | **13** |
| Sheet components in `actionSheetBlock.jsx` | 20 | **12** |
| Rows rendering in the panel body | 0 | **20** |
| Rows where the panel hands off to a sheet | 35 | **4** (Design Studio's, retired) |
| Freeze assertions | 8,676 | **9,121** |
| `npm run e2e:panel` | 4 actors green | **4 actors green** |
| Frontend lint | 23 errors / 85 warnings | **23 errors / 85 warnings** |

---

## Verification summary

| Suite | Result |
|---|---|
| `test:command-panel-phase2` — isolation | **PASS** — 14 files clean; census 13 registered / 8 removed / 0 to move |
| `test:command-panel-phase2` — contract | **PASS** — **15/15** (4 new, incl. the eighth-recipe surface proof) |
| `test:command-panel-phase2` — freeze | **PASS** — **9,121/9,121**, regenerated three times deliberately |
| `test:command-panel-phase3` | **PASS** — 17/17 |
| `commandPanelPhase4.contract` | **PASS** — 15/15 (two baselines updated with justification) |
| `verseResourcesContract` | **PASS** — 130/130 (see §H6 on how to run it here) |
| `test:command-panel-phase6` | **PASS** — 37/37 and 51/51 |
| `verseAuthorityParity` | **PASS** — 7/7, 61,440 paired assertions |
| `test:command-panel-phase7` / `phase71` | **PASS** — 8/8 and 39/39 |
| `test:command-panel-phase8` | **PASS** — 407/407 |
| `test:confirmation-boundary` | **PASS** — 25/25, and it covers the new renderer automatically |
| `npm run e2e:panel` | **ALL ACTORS PASSED** — 62 assertions, run after the migrations *and* after the deletions |
| `npm run build` (frontend, gate as `prebuild`) | **PASS** |
| Restricted-channels endpoint, live | **29/29 verses exact**; 401 unauthenticated, 403 non-owner |

---

> **§A and §B are the recon and design of record, written at the gate and kept
> unchanged.** Where execution corrected them, the correction is in §D and §H —
> most importantly §B3's note that `visibleWhen` had no live consumer (it does:
> the moderation queue's row actions) and the gate's §D order, which listed
> `acceptSuggested` as migratable before the measurement in §D3 showed no
> command reaches it.

## A — The taxonomy

### A1. The count, corrected

`actionSheetBlock.jsx` is 2,944 lines and defines **20** sheet components plus
three helpers (`slugify`, `actionVerbPast`, `moderationReporterLabel`).
`SHEET_REGISTRY` has **21** entries; the twenty-first is `commandPanel`, whose
component is imported, not defined here. `intent-surface.json` agrees: 21 sheet
entries, every one `openedByAnyIntent: true`.

Where "32" plausibly came from: the freeze carries **35** rows with
`destinationShape: sheet`. That is a count of *command rows*, not components.
Those 35 rows land on **16** distinct sheets; five registered sheets carry no
command row at all.

### A2. The five kinds

**There is not a single picker among the twenty.** The brief's §2.1 guesses that
`RestrictedChannelsSheet` and `PinnedPanelSheet` are pickers; both are lists.
`RestrictedChannelsSheet` has no interactive element other than Close.

| Kind | Count | What defines it | Members |
|---|---:|---|---|
| **form** | 9 | Fields the operator fills, one write on submit | `invite`, `createChatroom`, `editChatroom`, `createChannel`, `editChannel`, `requestAccess`, `memberModeration`, `reportTarget`, `designCustomize` |
| **queue** | 3 | A list whose rows carry actions | `accessRequests`, `moderationQueue`, `pinnedPanel` |
| **read-list** | 3 | A list with no row action | `auditHistory`, `memberList`, `restrictedChannels` |
| **display** | 4 | Non-list read-out; at most a scope selector | `supportStatus`, `verseStats`, `recipeDiagnostics`, `deferredFeature` |
| **confirm** | 1 | A summary and one action, no input | `acceptSuggested` |

**`confirm` has one member and does not earn a vocabulary.** It is a `form` with
zero fields; the renderer needs no new branch for it. Recorded per §2.1's
instruction rather than built.

### A3. Raw material, per sheet

Every field, option set, default, validation and conditional. Wire names are
given where they differ from the field name, because those are what §5.3
forbids changing.

**`invite`** — form. `days` number, default 7, min 1 max 30, clamped
`Math.max(1, Math.min(30, …))` at submit. `POST /verses/{id}/invites`
`{expires_in_days}`. Owner-only lock. On success the body **replaces the form
with a result view**: a read-only `invite_url` input that selects on focus, plus
a clipboard button with a 1,500 ms "Copied ✓" state. Fires
`completeSetupTask('copy-invite')` on both create and copy. Clipboard failure
has its own message.

**`createChatroom`** — form. `name` text maxLength 40, required, autoFocus,
placeholder `general`; `topic` text maxLength 200; `isPrivate` toggle → wire
`is_private`. `POST /verses/{id}/rooms`. Name is `.slice(0,40)`, topic
`.slice(0,200)`. Submit disabled while `!name.trim()`. On success: `refresh()`,
`completeSetupTask('create-first-room')`, close. Owner-only.

**`editChatroom`** — form. `name`, `topic` seeded from `payload.room`.
`PATCH /verses/{id}/rooms/{roomId}`. Secondary destructive action: Archive →
`confirmDestructive(ROOM_ARCHIVE, {name})` → `DELETE …/rooms/{roomId}`. Two
guards: owner, and `payload.room?.id` present.

**`createChannel`** — form, 7 fields. Full transcription in §B7.

**`editChannel`** — form. `name`, `topic`, `writePolicy`, `readPolicy`,
`postingMode`, all seeded from `payload.channel` with **dual-case reads**
(`write_policy || writePolicy`). `PATCH /verses/{id}/channels/{channelId}`;
`name` falls back to `channel.name`, `topic` nulls when empty. Archive →
`confirmDestructive(CHANNEL_ARCHIVE, …)` → `DELETE`. Hint row shows `#slug`.

**`requestAccess`** — form. `note` longtext maxLength 240 rows 3, placeholder
interpolates the channel label. `POST /verses/{id}/channels/{channelId}/accessRequests`.
Terminal `done` state replaces the form. `REQUEST_PENDING` is treated as
**success**, not error. Guard when `channelId` is absent.

**`memberModeration`** — form with **the only real conditional visibility in the
inventory**. `action` choice; the option set is itself gated — `mute`/`unmute`/
`kick` for moderators, plus `ban`/`unban`/`set_role` for owners, and the
`set_role` label flips between "Promote to mod" and "Demote to member" on the
target's current role. `durationMinutes` number 1..43200 visible only when
`action === 'mute'`. `targetRole` choice visible only when
`action === 'set_role'`. `note` longtext 280. Confirmation per action via
`MEMBER_ACTION_CONFIRMATION`; `unmute` deliberately has none.
`POST /verses/{id}/members/{subAccId}/moderate`, then emits
`REFRESH_VERSE_MEMBERS`.

**`reportTarget`** — form. `reason` choice over eight static reasons; `details`
longtext 2000. Body assembled conditionally from payload: `channel_id`,
`room_id`, `message_id`, `post_id`, `reported_user_id`, `context`. `POST
/verses/{id}/moderation/reports`. `available === false` in the response is
surfaced as an error, not a success. Terminal `submitted` state.

**`designCustomize`** — form whose **entire option set is manifest-driven**.
Eight selects rendered only when `recipe.allowedDesignControls[key]` is an
array; a preset select from `runtime.designPresets` with an eight-value fallback
list; four accent swatches plus a `Custom` toggle revealing a hex input
maxLength 7; `accountStyle` rendered only when the runtime offers **more than
one** style. Submit routes through `submitOwnerConfigMutation` with a
ref-stable idempotency UUID when `structuredConfigRoutesEnabled()`, else
`PATCH /verses/{id}/admin/config`; 404/501 is reported as preview-only. Reset
emits `RESET_DESIGN_TO_DEFAULT`.

**`accessRequests`** — queue over `recipeState.access_requests`, sorted
pending→approved→other. Row action `DENY_ACCESS_REQUEST` (intent, not HTTP).
Row body opens `OPEN_CHANNEL_HUB_ACCOUNT` with a synthetic seed. Carries the
H09 repair copy: this queue **cannot grant access**.

**`moderationQueue`** — queue, and the largest surface at 379 lines.
`statusFilter` choice over six values drives
`GET /verses/{id}/moderation/reports?status=`. Per row the action set is a
function of three inputs — `status`, `target_type`, and whether the viewer is
owner — producing: View post, View account, Mark reviewing, Dismiss, Escalate,
Resolve, Resolve & remove resource, Restore resource. Each destructive path
maps to a distinct `DESTRUCTIVE_ACTION`. **The H13 repair is load-bearing**: the
response's `resourceModeration` field is inspected and a *third* outcome —
partial — is rendered in its own `role="alert"` region kept separate from
`error` so a reload does not clear it. Silence from an older backend is also
partial, not success.

**`pinnedPanel`** — queue over `recipeState.pins` filtered by
`payload.channelId || routeState.activeChannelId`. Owner-only row action
`UNPIN_MESSAGE` (intent).

**`auditHistory`** — read-list. `GET /verses/{id}/audit/events?limit=50`, manual
Reload, `available === false` state, owner-only.

**`memberList`** — read-list over `rawPayload.verse.members`, grouped
owners/mods/rest with counts. One affordance: an owner-only `+ Invite` that
emits `OPEN_INVITE_SHEET`.

**`restrictedChannels`** — read-list **derived by predicate**: iterate
`verseRooms[].channels[]`, keep any where `read_policy !== 'public'` or
`write_policy !== 'public'`. No fetch — the sheet says so itself: "no server
audit endpoint exists yet."

**`supportStatus`** — display. Key/value rows from
`rawPayload.verse.supportState || manifest.runtime.supportState`, or, for soft-
presence recipes, from a live `fetchRecipeLiveContext` call. Derives
degraded/unknown/deferred summary states.

**`verseStats`** — display. Two modes on `payload.feature`
(`verse_stats` | `channel_stats`), a window choice over
`OPERATIONAL_TELEMETRY_WINDOWS`, and rendering delegated to the Phase 4
telemetry components (`TelemetryValue`, `TelemetryReadState`,
`TelemetryAvailabilityState`, `HistoryPresence`). Enforces the
absence-is-not-zero rule for a recipe with no channel dimension.

**`recipeDiagnostics`** — display. Window choice, then delegates entirely to
`HealthDiagnostics` from `commandPanelDiagnostics.jsx` — **which is panel code
already**.

**`deferredFeature`** — display. Static `DEFERRED_FEATURES` map plus payload
echo. Reached only from `bottomTabsBlock`'s "Photos" tab.

**`acceptSuggested`** — confirm. Summary sentence and one `POST
…/channels/accept-suggested`. Reached only from `suggestedChannelsBlock`.

### A4. Overlaps with existing embedded sections (§2.4)

Three sheets are **duplicates of surfaces the panel already renders**, and one
is a wrapper around panel code.

- **`memberList` is fully superseded.** `CommandPanelMembersSection` renders a
  searchable roster with role chips, a member preview card, member history, and
  an owner-note writer. It is `supply: embedded` and already mounted.
  **Delete, do not migrate.**
- **`memberModeration` is fully superseded, and separately dead** — see A5.
  `CommandPanelMembersSection` lines 764–815 already render the identical
  control: the same action select, the same `mute`-conditional duration input,
  the same `set_role`-conditional role select (improved — it offers Phase 6
  custom roles), the same 280-char note, and the same
  `POST /verses/{id}/members/{subAccId}/moderate` write behind the same
  `confirmDestructive` map. **Delete, do not migrate.**
- **`auditHistory` is partially superseded.** Insights renders
  `owner-control-activity` from `GET /verses/{id}/admin/audit?limit=25`. That is
  a **different route and a different projection** from the sheet's
  `GET /verses/{id}/audit/events?limit=50`. The Members section reads the
  sheet's route, scoped to one member. Migration is real work, not a delete.
- **`recipeDiagnostics` is a wrapper.** Its only content is `HealthDiagnostics`,
  whose sole production importer is `actionSheetBlock.jsx:45`. The Phase 7 work
  is already panel-native; only the host is a sheet.
- **`verseStats` shares Insights' boundary.** Both call
  `useOperationalTelemetry`; Insights uses `scope: "insights"`, the sheet uses
  `scope: "analytics"`. Not a duplicate, but not new machinery either.

### A5. What is already unreachable (§2.5) — and where the grounding is wrong

Reported, not deleted.

- **`memberModeration` has no emitter anywhere in the repository.** A repo-wide
  search for `OPEN_MEMBER_MODERATION_SHEET` outside tests and docs returns
  exactly three hits: the registry declaration
  (`commandHandlerRegistry.js:188`), the `verseNav.jsx:3810` case, and a
  **comment** in `actionSheetBlock.jsx:1062` describing an emitter that does not
  exist. **The recursive closure report §E3 is wrong about this one.** It
  corrected Phase 0a about `deferredFeature` — rightly — and in the same
  paragraph asserted that `acceptSuggested` and `memberModeration` "are likewise
  reached from non-command UI." `acceptSuggested` is: `suggestedChannelsBlock.jsx:56`
  emits `CREATE_CHANNEL_FROM_SUGGESTED`. `memberModeration` is not. Its frozen
  arm also carries `returnsTypedResult: false`, consistent with an arm nothing
  exercises.
- **`supportStatus` is unreachable by declaration**, exactly as §E3 records: all
  seven recipes set `support: false`, the three provider commands are gated on
  `capabilities.support !== false`, and the freeze holds zero rows for it. This
  is the three-state rule working.
- **`deferredFeature` is live**, via `bottomTabsBlock.jsx:8`. §E3's correction of
  Phase 0a stands.

---

## B — The declaration

### B0. Where it attaches, and the granularity decision

The extension hangs off `operationalControls`, per §3.0, and **nothing existing
changes**. But it attaches one level deeper than the brief implies, and the
reason is migration granularity.

A control today is `{ key, label, commandIds[] }` and renders **one button per
commandId**. Channel Hub's `rooms` control alone lists four commands that open
four different sheets. If the new detail attached to the control, migrating
`createChannel` would force `editChannel`, `createChatroom` and `editChatroom`
to move in the same commit — the lockstep failure §3.0 warns about, one level
down.

So the declaration attaches **per command inside a control**:

```js
{
  key: 'rooms',
  label: 'Room and channel controls',
  commandIds: ['owner:create-room', 'owner:edit-room',
               'owner:create-channel', 'owner:edit-channel'],

  // NEW — optional, additive. A commandId absent from `surfaces`
  // renders exactly as it does today: a button that runs the command.
  surfaces: [ { commandId: 'owner:create-channel', kind: 'form', … } ],
}
```

**An undeclared control renders exactly as today, and so does an undeclared
command inside a declared control.** `readOperationalControls` already drops
anything malformed; `surfaces` defaults to `[]`; `CommandPanelRecipeControlsSection`
keeps its existing `commandIds.map(…)` path for every id with no surface.

One generic rule ties them together: **a commandId with a surface is rendered by
the surface renderer and suppressed from the flat row list**, so no row both
opens a sheet and renders a form.

### B1. The five field types

Derived from A3, not invented. Every field in all twenty sheets maps to one of
these, and there is no sixth.

| Type | Attributes | Covers |
|---|---|---|
| `text` | `maxLength`, `placeholder`, `autoFocus`, `format`, `deriveFrom`, `nullWhenEmpty` | name, slug, topic, accent hex |
| `longtext` | `maxLength`, `rows`, `placeholder` | note, details, owner note |
| `number` | `min`, `max` (clamped at submit, matching today) | expiry days, mute minutes |
| `toggle` | — | `is_private` |
| `choice` | `options` **or** `optionsFrom`, `default`, `omitWhenSingleOption` | 20 selects across the inventory |

`format` is a closed platform set with exactly one member today: `slug`. It
supplies **both** the normalizer (`slugify`) and the validator (`SLUG_RE`), so
the two cannot drift apart — they are one concept in the current code and stay
one here.

`deriveFrom` names another field. The renderer applies the standard behaviour
generically: derive until the field is touched, then stop. That is
`slugTouched`, hoisted out of `CreateChannelSheet` and made a property of the
renderer rather than of channels.

### B2. Validation (§3.4)

Declared validation is **advisory and pre-submit only**. Server validation on
every path is unchanged and is still the authority; nothing here is a safety
boundary.

Expressible: `required`, `maxLength`, `minLength`, `min`, `max`,
`format: 'slug'`, and `submit.enabledWhenAnyPresent: [fieldKeys]` (which is how
`CreateChannelSheet` enables submit on *either* name or slug).

**Not expressible, deliberately**: uniqueness. `CHANNEL_SLUG_TAKEN` is a server
answer and stays one — it is declared as a message mapping under
`submit.errorMessages`, not as a rule.

### B3. Conditional visibility (§3.5) — it exists, and it is small

§3.5 asks whether any field's presence depends on another's, and says not to
build it if none does. **Two do**, both in `memberModeration`: `durationMinutes`
when `action === 'mute'`, `targetRole` when `action === 'set_role'`.

`visibleWhen: { field: 'action', equals: 'mute' }` — one field, one equality.
Both cases fit. There is no boolean algebra because nothing in the inventory
needs any.

**And here is the honest consequence: the only sheet that needs this is the one
I am recommending be deleted.** `memberModeration` is dead (A5) and superseded
(A4). If the owner accepts the deletion, `visibleWhen` has **zero** live
consumers and should not be built until something needs it.

The other conditionals in the inventory are not field-on-field at all:
`designCustomize`'s selects appear based on *manifest data*, which B4 handles as
an empty option source, and `accountStyle`'s "more than one style" rule is
`omitWhenSingleOption: true` — a generic UI rule, not a recipe rule.

### B4. Dynamic option sources (§3.3) — the crux

**The design already exists in this repository and should be copied rather than
reinvented.** `attachmentScopes[].target` is `{ kind: 'route', path: 'activeChannelId' }`,
resolved by the generic `readPath(source, path)` in `commandPanelContract.js`.
The panel resolves a path out of a bag it already holds and never learns what
the value means.

A recipe declares its sources once, beside `operationalControls`:

```js
optionSources: [
  { key: 'rooms',   label: 'Room',
    from: 'verseRooms',     path: '',
    valuePath: 'id', labelPath: 'name',
    emptyReason: 'This Verse has no rooms yet.' },
  { key: 'presets', label: 'Preset',
    from: 'manifestRuntime', path: 'designPresets' },
]
```

and a field points at one: `{ key: 'room', type: 'choice', optionsFrom: 'rooms' }`.

**`from` is a closed set of six hydration roots the panel already receives**, and
that closure is what keeps a source from becoming a recipe branch:

| `from` | Root | Real consumers in the inventory |
|---|---|---|
| `verseRooms` | `useVerse().verseRooms` | `createChannel` target room, `restrictedChannels` |
| `recipeState` | `useVerse().recipeState` | `pins`, `access_requests` |
| `verse` | `rawPayload.verse` | `members`, `supportState` |
| `manifestRuntime` | `verseManifest.runtime` | `designPresets`, `allowedAccountStyles` |
| `manifestRecipe` | `verseManifest.recipe` | `allowedDesignControls.*` |
| `request` | a declared verse-scoped GET | `moderation/reports`, `audit/events` |

The first five are bags. `readPath` walks the dot path; each item is mapped
through `valuePath`/`labelPath`; a scalar array (like `designPresets`, which is
a list of strings) maps value-to-label. The panel performs **no** lookup keyed on
the source's name.

**`request` is the one that needs a guard**, and the guard already exists:
`normalizeAttachmentScopes` validates endpoint templates — must start
`/verses/{verseId}/`, no `..`, no `?`, no `#`, placeholders from an allowlist.
The same validator is reused verbatim. A source that could name an arbitrary URL
would be a new capability, not a rendering detail.

**Why this cannot become a recipe branch:** the isolation grep is the proof, and
it must be extended to the renderer (§C). If resolving `rooms` ever required the
panel to write the token `rooms`, the grep would say so — which is precisely how
Phase 2 proved the section compiler.

### B5. Submission (§3.1, §5.3)

Two transports, because the inventory has two:

```js
submit: { via: 'request', method: 'POST',
          endpoint: '/verses/{verseId}/rooms/{subjectId}/channels',
          body: { write_policy: { field: 'writePolicy' }, … },
          errorMessages: { CHANNEL_SLUG_TAKEN: '…' },
          fallbackErrorMessage: 'Failed to create channel' }

submit: { via: 'intent', intent: 'UNPIN_MESSAGE',
          payload: { pinId: { row: 'id' } } }
```

`body` maps **wire key → field key**, and that direction is deliberate: the wire
names (`write_policy`, `is_private`, `expires_in_days`, `posting_mode`) are the
recipe's business and must survive verbatim. §5.3 is enforced structurally —
the declaration cannot express a route the sheet did not already call, because
the endpoint is transcribed, and any migration that appears to need a new one
stops and reports.

`onSuccess` carries the three follow-ups the inventory actually uses:
`refresh` (the existing `refreshVerseRooms`), `completeSetupTask: '<key>'`, and
`reset`.

### B6. Capability gating (§3.6) — mostly by inheritance

**No new declaration is needed for the common case.** Every one of the nine
owner locks in `actionSheetBlock.jsx` re-derives authority from `ctx.isOwner`,
and Phase 1 already repaired the drift that caused (`actionSheetBlock.jsx:2874`:
"a canonical owner whose row drifted was locked out of controls their own
backend accepts"). A surface is bound to a command, and **that command already
carries `requiredCapability`**. The surface inherits it.

A surface may declare `capability:` to **raise** the gate, never to lower it —
the rule Phase 0 established for `requiresConfirmation`. Phase 6's three states
are already how `CommandButton` renders (`enabled`, `disabledReason`, absent),
so the renderer inherits them too.

**Per-option capability is not built.** Its only consumer is
`memberModeration`'s owner-only actions, on a sheet recommended for deletion.

`confirm:` on a surface or a row action must name a member of
`DESTRUCTIVE_ACTION`. `confirmDestructive` already refuses an unregistered
action at runtime; §B9 makes it refuse at build.

### B7. Worked example — `CreateChannelSheet`

The current source is `actionSheetBlock.jsx:393–582` — **190 lines**. Shown
against the declaration below.

**The additive shape.** The existing three fields are untouched; everything new
is the `surfaces` entry beside them.

```js
operationalControls: [
  {
    // ── UNCHANGED. Exactly as it is in diversityCatalog.cjs today. ──
    key: 'rooms',
    label: 'Room and channel controls',
    commandIds: ['owner:create-room', 'owner:edit-room',
                 'owner:create-channel', 'owner:edit-channel'],

    // ── NEW. Absent today; the other three ids keep rendering as buttons. ──
    surfaces: [{
      commandId: 'owner:create-channel',
      kind: 'form',
      submitLabel: 'Create channel',
      busyLabel: 'Creating…',

      // The room this channel is created in. Today: a useMemo that matches
      // payload.chatroomSlug against ctx.verseRooms by lowercased name and
      // falls back to ctx.activeRoom.
      subject: {
        source: 'rooms',
        seedFrom: 'command.payload.chatroomSlug',
        matchOn: 'name',
        fallbackFrom: 'route.activeRoomId',
        summary: 'In room: #{label}',
        missing: 'Pick a room first — channels live inside rooms.',
      },

      fields: [
        { key: 'name',  type: 'text', label: 'Name', maxLength: 40,
          placeholder: 'general', autoFocus: true,
          seedFrom: 'command.payload.seed.name' },

        { key: 'slug',  type: 'text', label: 'Slug', maxLength: 40,
          placeholder: 'general', format: 'slug', deriveFrom: 'name',
          seedFrom: 'command.payload.seed.slug',
          invalidMessage: 'Slug must be lowercase, start with a letter or digit, and use only a–z 0–9 _ -' },

        { key: 'topic', type: 'text', label: 'Topic', maxLength: 200,
          nullWhenEmpty: true, seedFrom: 'command.payload.seed.topic' },

        { key: 'kind', type: 'choice', label: 'Kind', default: 'text',
          seedFrom: 'command.payload.seed.kind',
          options: [{ value: 'text',          label: 'text' },
                    { value: 'announcements', label: 'announcements' },
                    { value: 'rules',         label: 'rules' },
                    { value: 'media',         label: 'media' }] },

        { key: 'writePolicy', type: 'choice', label: 'Who can post', default: 'members',
          options: [{ value: 'members', label: 'members' },
                    { value: 'mod',     label: 'mods only' },
                    { value: 'owner',   label: 'owner only' }] },

        { key: 'readPolicy', type: 'choice', label: 'Who can read', default: 'members',
          options: [{ value: 'members', label: 'members' },
                    { value: 'mod',     label: 'mods only' },
                    { value: 'owner',   label: 'owner only' }] },

        { key: 'postingMode', type: 'choice', label: 'Posting mode', default: 'free',
          options: [{ value: 'free',          label: 'free' },
                    { value: 'slow',          label: 'slow' },
                    { value: 'announcements', label: 'announcements' }] },
      ],

      submit: {
        via: 'request', method: 'POST',
        endpoint: '/verses/{verseId}/rooms/{subjectId}/channels',
        enabledWhenAnyPresent: ['name', 'slug'],
        body: {
          slug:         { field: 'slug' },
          name:         { field: 'name', fallbackField: 'slug' },
          kind:         { field: 'kind' },
          topic:        { field: 'topic' },
          write_policy: { field: 'writePolicy' },
          read_policy:  { field: 'readPolicy' },
          posting_mode: { field: 'postingMode' },
        },
        errorMessages: { CHANNEL_SLUG_TAKEN: 'A channel with that slug already exists.' },
        fallbackErrorMessage: 'Failed to create channel',
      },

      onSuccess: { refresh: 'verseRooms', completeSetupTask: 'create-first-channel' },
    }],
  },
]
```

**Line-by-line correspondence with the current source:**

| Current source | Declaration | Note |
|---|---|---|
| `targetRoom` useMemo (l. 394–402) | `subject` | Match-by-name and the `activeRoom` fallback become renderer behaviour |
| `if (!ctx.isOwner)` (l. 414) | *nothing* | Inherited from `owner:create-channel`'s `verse.rooms.manage` — **strictly better**, per B6 |
| `if (!targetRoom?.id)` (l. 424) | `subject.missing` | Same copy |
| `In room: #{name}` (l. 471) | `subject.summary` | |
| seven `useState` (l. 403–410) | `fields[].seedFrom` / `default` | |
| `effectiveSlug` + `slugTouched` (l. 435, 495) | `deriveFrom: 'name'` | Derive-until-touched is generic |
| `SLUG_RE` check (l. 438–441) | `format: 'slug'` + `invalidMessage` | One concept, one declaration |
| `axios.post(…)` (l. 445–458) | `submit` | Wire names preserved exactly |
| `CHANNEL_SLUG_TAKEN` branch (l. 461) | `errorMessages` | |
| `refresh(); completeSetupTask; close()` (l. 459–462) | `onSuccess` | `close()` is dropped — the panel stays, per §3.7 |
| `disabled={busy \|\| !(name.trim() \|\| effectiveSlug)}` (l. 545) | `enabledWhenAnyPresent` | |
| 110 lines of JSX (l. 470–578) | *nothing* | The renderer draws it |

**One field is deliberately lost, and it is not a loss.** `close()` on success:
the panel now stays open and reports the typed result in the body, which is
§3.7 and Phase 8 §C behaviour.

### B8. What the vocabulary cannot express (§4.4)

Four gaps. Each is a vocabulary gap, a deletion, or an argued exception — none is
assumed.

**1. `restrictedChannels` — a predicate over a nested list. Genuine gap.**
The list is `verseRooms[].channels[]` filtered on `read_policy !== 'public' ||
write_policy !== 'public'`. No source expression covers a nested flat-map with a
disjunctive predicate, and adding a predicate language is a branch the renderer
carries forever for **one row in one recipe**. Three options, in my order of
preference:
  1. **Leave it as a sheet** and record it as the phase's one non-Design-Studio
     exception. Cheapest, honest, and it keeps the vocabulary small.
  2. **Give it a server endpoint** — the sheet already says one should exist —
     and it becomes a plain `request` source with zero new vocabulary.
  3. Build the predicate language. I recommend against it.

**2. `moderationQueue`'s row-action matrix. Vocabulary gap, and it is the
awkward one.** Eight actions whose visibility is a function of three row/viewer
inputs, plus the H13 three-outcome result handling. A `queue` kind with
`rowActions[].visibleWhen` supporting equality on row fields covers seven of the
eight; the partial-outcome notice needs `submit.partialWhen: { responsePath:
'resourceModeration.ok', notEquals: true }` plus a distinct
`partialMessage`, **and a separate `partialWhenAbsent` message**, because the
current code treats a silent response as partial rather than success. That is
real new vocabulary and it exists for one sheet. It is expressible; it is not
cheap; it is correctly last in the order.

**3. `verseStats` and `recipeDiagnostics` — not declarations at all.**
These render telemetry envelopes through `TelemetryValue`, `TelemetryReadState`,
`TelemetryAvailabilityState`, `HistoryPresence` and `HealthDiagnostics` — **all
of which are already panel components**. Expressing them as field declarations
would mean re-describing Phase 4's three-state envelope rendering in a form
language, which would be strictly worse. The right treatment is a **section
flip**, not a declaration: mount the existing components in the body. Zero new
vocabulary, and it deletes two sheets.

**4. `designCustomize` — superseded, not migrated.** Design Studio is the
exemption, and this sheet is the *legacy surface Design Studio replaced*.
`isLegacyRecipeDesignRetired` already refuses `OPEN_DESIGN_CUSTOMIZE_SHEET` at
the intent layer for any **bound** instance. The transition rule is explicit in
`channelHubDesignAuthority.js`: "There is never a moment where both are offered
as alternate truth." Rebuilding it as a declarative form would create exactly
that second truth. **Recommendation: retire it as instances bind, and do not
migrate it.** This needs an owner decision because unbound instances still use
it, and it is the largest single block of sheet rows after `reportTarget` (4).

**Also not expressible, and worth naming:** `invite`'s post-success view. The
result carries a URL that the body must render as a selectable, copyable field.
`onSuccess.show: [{ path: 'invite_url', as: 'copyable' }]` covers it — small, but
it is new vocabulary and it exists for one surface.

### B9. The unsupplied gate (§3.8), and when it can tighten

Phase 2's mechanism is followed rather than worked around: structural refusals
throw `TypeError` in `commandPanelContract.cjs` at compiler import;
cross-reference refusals join `validateCommandPanelSupply`. Both reach the build
through `rora-frontend`'s existing `prebuild` hook.

New refusals, all at build:

| Code | Refuses |
|---|---|
| `DECLARED_FIELD_TYPE_UNKNOWN` | a `type` outside the five |
| `DECLARED_FORMAT_UNKNOWN` | a `format` outside the closed set |
| `DECLARED_SOURCE_UNKNOWN` | `optionsFrom` naming no declared source |
| `DECLARED_SOURCE_ROOT_UNKNOWN` | a source `from` outside the six roots |
| `DECLARED_ENDPOINT_UNSAFE` | reuses the existing attachment-endpoint validator verbatim |
| `DECLARED_FIELD_REFERENCE_UNKNOWN` | `deriveFrom` / `visibleWhen.field` / `body[].field` naming no field |
| `DECLARED_SURFACE_COMMAND_UNBOUND` | `surfaces[].commandId` not in the control's own `commandIds` |
| `DECLARED_CONFIRM_UNREGISTERED` | a `confirm` outside `DESTRUCTIVE_ACTION` |
| `DECLARED_SUBMIT_INTENT_UNREGISTERED` | `via: 'intent'` naming an unregistered intent |

**The validator accepts both shapes during migration** (§3.0): `surfaces` is
optional and defaults to `[]`. **The gate can be tightened to require a surface
on every commandId only when the last migration lands** — and on the dispositions
in §D that is not "all 35 rows", it is "every row that is migrating". The
tightening condition should be written as a test that enumerates the exceptions
explicitly, so an exception has to be re-argued rather than silently inherited.

---

## C — The renderer, as built

**`rora-frontend/src/blocks/features/commandPanelControlSurface.jsx`**, mounted
by `CommandPanelRecipeControlsSection`.

**The name is the mechanism.** `commandPanelOperationsIsolation.mjs` globs
`/^commandPanel.*\.jsx$/`, so the renderer entered the grep the moment it was
created — no one had to remember. It reported **12 files clean** on its first
run and 14 now. That is the whole reason twenty recipe-specific components were
able to live one directory away from a grep that would have refused them.

**How it stays generic.** It holds no map keyed on a recipe, a section, a field
name or a source name. Its closed sets — five field types, one format, six
source roots, two submit transports, four surface kinds — are platform
vocabulary, all validated at build.

**What it does that the sheets did:**

- resolves declared sources through the **existing** `readPath`, exported as
  `readDeclaredPath`;
- derives a field from another until touched, then stops (`slugTouched`,
  generalised);
- applies one `format` as both normalizer and validator, so they cannot drift;
- clamps numbers to their declared range at submit, as the invite sheet did;
- awaits `confirmDestructive` at every call site;
- keeps `partialNotice` separate from `error`, so a partial application is not
  cleared by the next successful reload — the H13 repair, declared;
- reports a Phase 0 typed result in its own body and leaves the panel open.

**Three things it does that no sheet did**, each because the build gate made the
alternative impossible:

1. **An unresolved path parameter refuses the write.** A `{param}` with no value
   would otherwise interpolate to an empty segment and send the request to a
   *different route than the declaration names*. It returns `unavailable` /
   `TARGET_ABSENT` instead.
2. **`available: false` is reported as `unavailable`**, never as a success with
   no effect.
3. **`commandPayload` is memoized.** `command?.payload || {}` mints a new object
   every render, which changes the identity of every dependency array holding
   it. That is the shape of the defect that lost an in-progress selection in
   `RecipeResourceMaterials`, and the panel body rerenders far more often than
   the sheet host did. Lint flagged it three times; it is fixed, not silenced.

### The isolation extension, and what it cannot prove

Delivered in three parts, and the second is a finding:

1. The renderer is in the grep by construction (above).
2. **`actionSheetBlock.jsx` was added to the grep — and it passes, as it always
   would have.** Its recipe-specificity was never spelled as a recipe
   *identifier*; it is domain knowledge (a channel has a slug, a kind, a write
   policy, a posting mode). **The token grep is structurally incapable of seeing
   the thing the exit test's first clause is about.** Including the file
   prevents a regression; it does not measure the phase.
3. **The registry census does measure it.** Every registered sheet carries a
   disposition. Adding one fails. A sheet recorded as deleted but still present
   fails. The line each deletion removes is the review record. Today it prints:

   `13 registered, 8 removed, 0 still to move, 10 retained for the Verse runtime`

---

## D — Migration, delivered

Twenty rows, in the §4.5 order, each declared and then measured through
`panelControlSurface` in the freeze.

| Kind | Rows | Sections |
|---|---:|---|
| `form` | 13 | members 4, moderation 6, recipe 3 |
| `queue` | 3 | recipe 2, overview 1 |
| `read-list` | 4 | diagnostics 3, moderation 1 |

Per control, with what each one first proved:

| # | Row(s) | Recipes | First to exercise |
|---:|---|---|---|
| 1 | `comms:request-access` | channel_hub | the whole path, end to end |
| 2 | `comms:invite` | ×3 | `onSuccess.show` with a copyable result value |
| 3 | `owner:create-room` | channel_hub | multi-field form; the `toggle` type |
| 4 | `owner:create-channel` | channel_hub | the worked example — subject, derive, format, 7 fields |
| 5 | `owner:edit-room` | channel_hub | a form-level destructive action (**§H2**) |
| 6 | `owner:edit-channel` | channel_hub | a declared path parameter from the command payload |
| 7 | `moderation:report-*` | ×4 recipes, 5 rows | one shared declaration across recipes |
| 8 | `nav:open-rules` | channel_hub | the first `queue`; the first `via: 'intent'` submit |
| 9 | `owner:access-requests` | channel_hub | a queue with a row-gated action |
| 10 | `audit:history` | ×3 | the first `request` source |
| 11 | `moderation:queue` | channel_hub | the awkward one — filter query, six row actions, H13 |
| 12 | `moderation:restricted-channels` | channel_hub | a server endpoint replacing a predicate (**§D4**) |
| — | `stats:*`, `diagnostics:recipe` | ×4 / ×3 | section flips, **no declaration at all** |

**Three declarations are shared across recipes** (`INVITE_SURFACE`,
`reportSurface()`, `AUDIT_HISTORY_SURFACE`) rather than transcribed three and
five times. Transcription is how a field goes missing in one copy and nobody
notices, which is the specific failure the brief warned about.

### D1 — The section decision, as implemented

A control may declare `section:`, defaulting to `recipe`. A section that
receives a control **with a surface** becomes `embedded` for that recipe;
`buildSections` derives it. A recipe declaring no sectioned control derives
exactly today's supply — proven by a paired assertion.

`analytics` and `diagnostics` were flipped at **platform** level instead,
because their content is not a declaration: it is Phase 4's and Phase 7's own
components. Measured consequence: **none of the seven recipes gains or loses a
visible section.** Analytics stays `not_applicable` for the three recipes that
declare `stats: false`; Diagnostics was already available and supplied for all
seven. The flip changes how they render, not whether they appear.

### D2 — Section flips: the two that needed no vocabulary

`verseStats` and `recipeDiagnostics` were sheets wrapped around panel code —
`HealthDiagnostics`'s only production importer was `actionSheetBlock.jsx:45`.
They became `commandPanelTelemetrySections.jsx`, mounting the existing
components. Expressing telemetry envelopes as field declarations would have
meant re-describing Phase 4's three-state rendering in a form language.

Analytics now shows both halves the sheet showed one at a time. The
absence-is-not-zero rule travels with it verbatim.

### D3 — THE SCOPE BOUNDARY, measured

Before deleting anything I counted what opens each sheet from **outside** the
Command Panel. The brief assumed these were panel destinations. Ten are not:

| Sheet | Non-panel emitters | Where |
|---|---:|---|
| `reportTarget` | **9** | chatBlock per-message Report, both resource shelves, the aesthetic post focus, discovery loop |
| `invite` | **5** | drawer, member rail, verse strip, lounge, Members section |
| `pinnedPanel` | **4** | channel stage, empty state, Switchboard runtime, context adapter |
| `requestAccess` | **3** | restricted composer, empty state, suggested channels |
| `createChannel` | **2** | channel list, empty state |
| `createChatroom` | 1 (+1 for `OPEN_ROOM_CREATE_SHEET`) | chatroom rail, empty state |
| `editChatroom` | 1 | channel list |
| `editChannel` | 1 | channel list |
| `accessRequests` | 1 | verse strip |
| `acceptSuggested` | 1 | suggested channels — **and no command reaches it, so no declaration can** |

**27 live entry points.** Deleting these components would break every one. The
panel no longer uses them — its rows are declared surfaces — but the Verse
runtime does, from its own UI, where a 520px modal on a channel list is the
right surface and the full Command Panel would not be.

Converting those 27 call sites is a **product decision**, not a migration, and
it is reported rather than taken. This is 7.2 §H6 applied: count what depends on
something before removing it.

`acceptSuggested` is a stronger case still: a control surface binds to a
`commandId`, and it has no command. The vocabulary structurally cannot express
it. My own §D in the gate report classified it as migratable; that was wrong,
and the census now records it correctly.

### D4 — `restrictedChannels`, and the defect the endpoint found

Built as instructed: reusing the existing policy vocabulary and the shared
`resolveAccess` authority, no new read path, owner-only exactly as the sheet was.

**The sheet had never worked.** It filtered on
`read_policy !== 'public' || write_policy !== 'public'`. The live CHECK on both
columns is `members | mod | owner` — `VERSE_CHANNEL_POLICY_VALUES`, recorded as
the measured CHECK bodies. **There is no `'public'`.** Measured over all 125
live channels:

```
read=members  write=members  n=76
read=members  write=owner    n=47
read=mod      write=mod      n=2
```

Every channel satisfies "not public", so the sheet listed **125 of 125** under
the heading *"Channels with non-public read or write policies"*. The honest
definition — narrower than the widest value the column can hold — gives **49**.

`GET /verses/:id/channels/restricted` implements that, deriving the baseline
from the policy constant rather than restating it, and failing closed if the
baseline ever stops being a legal value. Proven live: **29/29 owned verses
returned exactly the DB-expected set**, 403 to a non-member, 401 unauthenticated.
Evidence in `sheet-elimination-evidence/restricted-channels-endpoint-proof.txt`.

---

## E — Deletions, delivered

Eight sheets removed: component, registry entry, intent arm, handler-registry
entry, and every orphaned import.

| Sheet | Why it was safe | Freeze cost |
|---|---|---:|
| `memberList` | Members section supersedes it; **2** non-panel call sites re-pointed to the panel first | 129 |
| `memberModeration` | **Zero emitters repo-wide** (§H4); Members section already reimplements it | 9 |
| `supportStatus` | `support: not_applicable` in all seven recipes; 0 frozen rows | 9 |
| `verseStats` | section flip; command re-pointed | 224 |
| `recipeDiagnostics` | section flip; command re-pointed | 138 |
| `auditHistory` | migrated to a declared read-list | 138 |
| `moderationQueue` | migrated to a declared queue | 52 |
| `restrictedChannels` | migrated once its endpoint existed | 49 |

The three `support:status` provider commands were removed with the sheet, along
with the `readSupportState` helper that existed only to label them. Leaving a
command whose handler is gone is the registered-but-unreachable defect Phase 0a
found, arrived at from the other direction.

### The freeze diff, justified

Regenerated **three times**, each with the diff captured first
(`sheet-elimination-evidence/freeze-diff-*.txt`).

1. **Adding the coordinate** — 388 diffs = 194 rows × 2 new properties. One row
   non-null, verified before regenerating.
2. **Migrations 2–12** — 34 diffs = 17 rows × 2, every one `null → <kind>`.
3. **Deletions and re-pointing** — 180 diffs:
   - **8** `[sheets] sheet REMOVED from the registry` — the eight deleted
   - **8** `[intents] intent case REMOVED` — their arms
   - **15 rows × 10 destination properties** — the re-pointed commands
   - **3** `confirmationToday` — confirmation moving from sheet to declaration
   - cross-reference totals

**The freeze has no git history to diff against**: `backend-logic/tests/commandPanelFreeze/`
is entirely **untracked**. The run-time diff is the only record, which is why it
is captured to files rather than described.

---

## F — Exceptions

| Surface | Status |
|---|---|
| **Design Studio** | Pre-authorized exemption. **Untouched** — not read, not imported, not referenced |
| `designCustomize` | **Retired, per your decision.** Left in place; `isLegacyRecipeDesignRetired` already refuses its intent for bound instances, so it disappears per Verse as they bind. Rebuilding it would create the second design truth that rule exists to prevent — and its submit path forks on a build flag, which the contract should not encode |
| `deferredFeature` | Not panel-reachable; a Verse-surface tab (`bottomTabsBlock`) |
| **The ten runtime sheets** | §D3. Panel-migrated, runtime-retained, 27 call sites measured |

---

## G — Verification

Everything in the summary table at the top. The parts worth naming:

**The eighth-recipe proof, extended to controls.** Phase 2's proof could not
reach controls because a control was three fields and a button. A synthetic
recipe that does not exist now declares a surface with all five field types, a
dynamic source, a static enum, a derived slug, a conditional field, a literal
body binding and a fallback binding — compiled by the shared contract, read back
by the same reader every live recipe uses, **with zero panel file changes**.
This is the exit test's decisive clause and it passes.

**A companion proof that the section derivation is additive**: a recipe
declaring a `moderation` control gets `supply: 'embedded'`; a recipe declaring
nothing still gets `'commands'`.

**Eleven build-gate refusals**, each asserted: unknown field type, unknown
format, unknown source, unknown `deriveFrom`, unknown `visibleWhen` field,
unregistered confirmation, a surface for a command the control does not own, a
queue with no rows, an unknown section, a body binding to a nonexistent field,
an absolute endpoint, a `..` endpoint, an unknown source root, a query string in
an endpoint, and an unknown refresh channel.

**A parity assertion** keeps the duplicated confirmation catalogue identical to
the panel's, the way the verse authority is proven identical.

**Browser-adjacent evidence for the awkward third** comes from `e2e:panel`'s
panel-surface actor (typed refusal, suggestion/row parity, unregistered
destructive action refused, `confirmDestructive` refusing with no host) plus the
live endpoint proof. **A real browser was not driven** — §H7.

---

## H — Findings

### H1. The freeze could not see `returnsTypedResult` — fixed before migrating

`intentSurface.mjs` generated ten properties per arm; the contract compared six.
`returnsTypedResult` varied (34 true / 101 false) and **19 of the 34 were the
sheet-opening arms this phase rewrote**. Adding it cost +135 assertions and
required no regeneration — the values were already frozen; only the comparison
was missing. Also added: `globalExecutionDefects` and `annotationProvenance`.
`line`, `bodyChars` and `verseNavLine` stay out deliberately — positional, and
`bodyHash` covers their content.

### H2. The build gate caught me dropping two confirmations

My first `editChatroom` declaration had no Archive action, and `editChannel`'s
was missing too. Those are two of the four confirmations the panel had **before**
Phase 0. The contract refused the declaration (`rowActions` on a form), which is
how I noticed. Form-level `actions` were added and both Archives restored with
`room.archive` / `channel.archive` intact.

**A missing button is a visible bug. A missing confirmation is not** — it is a
destructive action that stopped asking, which is exactly the hardening pass's
scar in a new costume.

### H3. The new freeze coordinate caught a defect I had introduced

After deleting seven intent arms, four commands — `audit:history` ×3 and
`moderation:queue` — still carried those intents. `intentResolves` flipped
`true → false` and the freeze said so. In the panel they render surfaces and
never fire, so nothing on screen would have looked wrong; **from the terminal
they would have failed with `unknown_intent`.** Re-pointed to
`OPEN_COMMAND_PANEL` with their section. Zero orphaned intents now.

The instrument added at the start of the phase found a defect created in the
middle of it. That is the argument for having added it first.

### H4. `memberModeration` is dead, and the recursive closure is wrong about it

`OPEN_MEMBER_MODERATION_SHEET` has **zero emitters** repo-wide. The only three
references were the registry, the `verseNav` case, and a **comment** describing
an emitter that never existed. §E3 corrected Phase 0a about `deferredFeature`
(rightly — `bottomTabsBlock` emits it) and generalised to `acceptSuggested` and
`memberModeration` without measuring. `acceptSuggested` is reached;
`memberModeration` is not. Its frozen arm also carried
`returnsTypedResult: false`, consistent with an arm nothing exercises.

### H5. `RestrictedChannelsSheet` never worked — §D4

It tested for a value the column's CHECK cannot hold, and so listed all 125
channels as restricted. Same family as 7.2's finding that the database already
refused a value a brief said it accepted.

### H6. `PATH_PATTERN` cannot express real data, and `verseResourcesContract` cannot run here

- Phase 2's `PATH_PATTERN` is camelCase-only, because the one thing it ever
  addressed was `activeChannelId`. Every response body and hydrated row here is
  snake_case — `invite_url`, `access_requests`, `read_policy`. A separate
  `DATA_PATH_PATTERN` was added; the route pattern is untouched. **The build gate
  surfaced this on the first declaration that needed it.**
- `verseResourcesContract.mjs` sets `SUPABASE_URL ||= "https://example.invalid"`.
  That host never refuses — it times out, and undici's connect timeout is a fixed
  10 s (the L29 constraint), so the suite is effectively unrunnable on WSL2. With
  `SUPABASE_URL=http://127.0.0.1:9999` — same "unreachable", fast refusal — it
  passes **130/130** in seconds. Worth changing the default.

### H7. What remains unproven

- **No real browser was driven.** The nested-modality and self-held-state
  evidence for the awkward third is contract- and E2E-level. A Playwright pass
  over the moderation queue's filter, its six row actions and the partial notice
  is the gap.
- **Nothing is deployed.** The Command Panel V2 backend and the freeze directory
  are untracked; the new endpoint runs only against a local server.
- **The 27 runtime call sites are unconverted** by decision, not oversight.

### H8. What the deployment needs

Frontend and compiler-catalog changes, plus **one new backend route**:
`GET /verses/:id/channels/restricted` in `moderationRoutes.js`. No migration, no
database change, no data backfill.

---

## I — The ledger

| # | Finding | Status | Outcome |
|---|---|---|---|
| **S1** | Freeze never compared `returnsTypedResult` | **CLOSED** | Compared before the first migration; +137 assertions |
| **S2** | `globalExecutionDefects` / `annotationProvenance` uncompared | **CLOSED** | Both compared |
| **S3** | `memberModeration` dead; closure §E3 wrong | **CLOSED** | Deleted whole |
| **S4** | Brief's "32 components / 7 recipes" | **CORRECTED** | 20 / 21 / 35 rows / 4 recipes |
| **S5** | Brief's picker examples are lists | **CORRECTED** | No picker exists |
| **S6** | `memberList` / `memberModeration` already in-panel | **CLOSED** | Both deleted; 2 call sites re-pointed |
| **S7** | `verseStats` / `recipeDiagnostics` need no declaration | **CLOSED** | Section flips |
| **S8** | Only 5 of 35 rows sat in `recipe` | **CLOSED** | Per-control `section:`, supply derived per recipe |
| **S9** | `restrictedChannels` predicate inexpressible | **CLOSED** | Server endpoint, proven live |
| **S10** | `designCustomize` is Design Studio's predecessor | **CLOSED** | Retired, not rebuilt |
| **S11** | `actionSheetBlock.jsx` outside the isolation grep | **CLOSED, with a caveat** | Added — but it always passed; the census is the real instrument |
| **S12** | `visibleWhen`'s only consumer was slated for deletion | **CLOSED** | Built anyway: `moderationQueue`'s row actions need the row-level form |
| **S13** | **`RestrictedChannelsSheet` listed all 125 channels as restricted** | **NEW — CLOSED** | No `'public'` in the CHECK; correct answer is 49 |
| **S14** | **`PATH_PATTERN` cannot express snake_case data paths** | **NEW — CLOSED** | `DATA_PATH_PATTERN` added alongside |
| **S15** | **Ten sheets have 27 non-panel call sites** | **NEW — OPEN, product decision** | Panel-migrated, runtime-retained. Converting them is not a migration |
| **S16** | **`verseResourcesContract` is unrunnable on WSL2 by default** | **NEW — OPEN, one-line fix** | Change the fallback host to one that refuses |
| **S17** | **Freeze directory is untracked** | **NEW — OPEN** | "Justify the diff row by row" has no git history to diff against |
| **S18** | No browser evidence for the awkward third | **OPEN** | §H7 |

---

## Exit test

> `actionSheetBlock.jsx` contains no recipe-specific component; every control a
> recipe declares renders in the panel body from its declaration alone; the
> renderer names no recipe; and a synthetic eighth recipe declaring a control
> produces a working form with zero panel file changes.

| Clause | Verdict |
|---|---|
| No recipe-specific component in `actionSheetBlock.jsx` | **NOT MET, and cannot be met by this phase.** 12 remain: 10 with 27 live Verse-runtime call sites, plus the retired design sheet and the deferred-feature tab. The panel reaches none of them |
| Every declared control renders from its declaration alone | **MET** — 20 rows, 3 kinds, 5 sections, no component boundary |
| The renderer names no recipe | **MET** — in the grep by construction; 14 files clean |
| **Eighth recipe declaring a control works with zero panel changes** | **MET** — the decisive clause, extended to the full vocabulary |

**Three of four.** The failing clause fails on a premise the brief got wrong,
and the measurement is in §D3. The organizing principle it stands for —
*the Command Panel does not know what Verse it is in* — holds completely: the
panel contains no recipe-specific component, reaches none, and hands off to a
sheet for nothing but the four Design Studio rows it was told to leave alone.
