# Channel Hub — room/channel selection, setup checklist, invite deep link

**2026-08-24 · applied live**

Four asks, in order: a room picker on create-channel, a channel dropdown on
edit-channel, the Reader/Showcase setup checklist brought to Channel Hub and
wired into the Command Panel, and an audit of the invite flow.

---

## 1 · Room picker and channel dropdown — the code already existed

The declaration in `diversityCatalog.cjs` has carried `selectable: true` on
`owner:create-channel`'s room subject, and a nested `channels` option source for
`owner:edit-channel`, since commit `9d82f23e`. The renderer
(`commandPanelControlSurface.jsx`) has rendered `subject.selectable` as a
`<select>` for just as long.

What was missing was neither: **the panel reads its control declaration from the
Verse's stored `compiled_payload`, and every live manifest was compiled before
that commit.** Measured directly against production before touching anything:

```
owner:create-channel   subject={source:rooms, matchOn:name}          ← no `selectable`
owner:edit-channel     subject=null                                   ← no source at all
optionSources          rooms, pins, access-requests, audit-events, …  ← no `channels`
```

`refreshActiveCommandPanelManifests.mjs` is the sanctioned repair for exactly
this. It was widened from one allowed path to two (see §2), planned, and
applied: **38 active canonical Verses, one serializable transaction,
all-or-none, verified after commit, zero out-of-scope diffs.** Post-apply, live:

```
owner:edit-room        subject=rooms     selectable=true  label="Room to edit"
owner:create-channel   subject=rooms     selectable=true  label="Room"
owner:edit-channel     subject=channels  selectable=true  label="Channel to edit"
optionSources          rooms, channels(children:channels), pins, …
```

The channel dropdown is grouped by room — `channels` declares
`childrenPath: "channels"` and `parentLabelPath: "name"`, so an option reads
`Community / general`.

---

## 2 · The Channel Hub setup checklist

### The steps

Channel Hub had no checklist. It fell through `buildFirstRunTasks` to the
generic default — `pin-welcome | copy-invite | post-first` — which **no code
anywhere observed**. A step was "done" only if the owner had clicked the row
that wrote a `verse_setup_tasks` record, so an owner who had already posted,
already pinned, already added a channel still saw three untouched to-dos.

Five steps now, declared once as `CHANNEL_HUB_FIRST_RUN_TASKS` and referenced by
all three starters (the same rule the shared invite surface follows — three
transcriptions is how one copy silently loses a step):

| key | label | opens |
|---|---|---|
| `create-first-channel` | Add a channel of your own | `owner:create-channel` |
| `post-first` | Post the first message | `comms:focus-composer` |
| `set-channel-topic` | Give a channel a topic | `owner:edit-channel` |
| `pin-welcome` | Pin a welcome | `nav:open-rules` |
| `copy-invite` | Create an invite link | `comms:invite` |

Each step declares its **`commandId`**, a new optional field the compiler carries
onto the manifest. It is not decoration: `OPEN_COMMAND_PANEL` is the intent of
eleven rows in a Channel Hub, and the panel's `commandByIntent` Map kept
whichever it saw last — so "Add a channel of your own" resolved to whatever row
happened to be built after it. A step that names its own row cannot be resolved
to a different one. A task compiled before the field existed carries no id and
falls through to the intent match exactly as before.

### The observer

`verseArch/channelHub/context/setupProgress.js` reads the Verse and answers
`{key, done}` for the four steps that HAVE an observer, emitted on `recipeState`
as `setup_progress`. It runs server-side, once, because there are two readers —
the floating checklist and the Command Panel's Setup section — and they must
never disagree.

Two judgements worth keeping:

* **A starter channel is not "a channel of your own."** `create-first-channel`
  compares live channels against `generated_resources.channels`, so shipping a
  starter does not pre-complete the step.
* **A starter's own topic is not the owner's topic.** `set-channel-topic`
  compares against the topic the manifest's `starterStructure` shipped for that
  channel; only an owner-made channel with a topic, or a starter channel whose
  topic no longer matches, counts. A renamed room falls back to a slug-only
  match so renaming does not un-finish the step.

`copy-invite` is **deliberately absent from the result**. Creating a link leaves
no trace on the Verse, so nothing can observe it after the fact. A key absent
from `setup_progress` means "not observed", not "not done", and both readers
fall back to the persisted click record for it. The merge rule is
`derived > recorded > manifest default`, with one asymmetry: a derived `false`
still loses to a recorded click — an observer exists to catch work the record
missed, never to un-finish something the owner already ticked.

### The surface

`ChannelHubSetupChecklist.jsx` — a bottom-inline-start puck that opens a rail
upward. Showcase's `.sw-hang` is the reference and the interaction is the same
one; the anchor differs because the Channel Hub's top-inline-end corner belongs
to the global Command launcher and its top-inline-start corner to the mast.

Mounted in `SwitchboardRuntime` as a **sibling of the layout root**, like the
launcher, so its `position: fixed` anchor does not depend on which of the three
layouts is live. Owner-only; gone the moment every step is finished.

It carries `data-role="owner-setup-checklist"` and listens for
`rora:owner-setup:reveal` — the selector and the event `OPEN_OWNER_SETUP` reads
as its postcondition.

---

## 3 · Command Panel wiring

**`setup:open-checklist` now leaves the panel.** It was
`OPEN_COMMAND_PANEL{initialSection:"setup"}`, which is a no-op from inside the
Setup section the row is listed in — the operator clicked "Open setup checklist"
and the panel showed them the section they were already reading. It is now
`OPEN_OWNER_SETUP`, which clears the overlay, reveals the Verse's checklist, and
**verifies the reveal in the DOM**, so a Verse with nothing left to set up
reports `unavailable` rather than closing onto nothing.

**Each step's "Open" opens the step's own destination**, resolved by declared
`commandId`, and honours that command's enabled state rather than spending a
click to learn it cannot run.

**The Setup section reads both answers.** `completedTaskKeys` merges the
persisted click record with `setup_progress`.

---

## 4 · Invite / share

### The hole

`/join/:token` stashed the token in `sessionStorage` under
`rora:invite-return-token` and sent the visitor to `/login`. **Nothing has ever
read that key.** Every logged-out recipient authenticated successfully and
landed on `/main/feed` with the Verse they were invited to nowhere in sight. The
invite worked exactly once — for someone already signed in.

`VersePreviewPage` had the same bare `navigate("/login")`.

### The contract

Rora Main already has a working deep link and it is `?next=`
(`ShareLandingPage` builds it, `Login` resolves it, `Register` carries it through
`/register/complete` and both OAuth round trips). Invites now ride that rail:

```
no account      → /register?next=/join/<token> → … → /join/<token> → preview
has an account  → /login?next=/join/<token>    → … → /join/<token> → preview
already signed in                              →     /join/<token> → preview
```

`/join/:token` stops being a destination and becomes a **resolver**: it validates
the token, and either shows the public card (logged out, now offering *both*
sign-in and create-account) or forwards to
`/main/<slug>/preview?invite=<token>`. All three arrivals converge on the Verse
preview page, which is where every other route into a Verse resolves.

**One deliberate exception:** a `private` Verse is not forwarded, because
`GET /verses/preview/:slug` answers 404 for it by design. There the invite card
*is* the preview. The contract asserts that 404 still exists, so a later change
to the preview route fails loudly rather than silently breaking the exclusion.

`VersePreviewPage` accepts `?invite=` and turns its one dead end
(`invite_required` → a toast) into a real join through `POST /verses/join/:token`.

### Internal and external, and which half is new

**External invite — the link.** The panel's `comms:invite` control surface (a
form with an expiry field, a Create button, and a copyable link) **already
existed**; this pass did not build it. What it added on the external side is
everything that happens *after* the link is sent: the `/join/<token>` landing,
the login/signup round trip, and the resolution onto the preview page — the
"redirects into the platform" half. Plus the fix that the URL could be relative.

**Internal invite — the send.** This is new end to end:
`comms:invite-people` → `SHARE_VERSE_INVITE` → the **real** `ShareSheetModal` —
the same sheet a post, board, profile and tracker are shared through, already
portalling to `.rora-verse-runtime`, so it works inside a self-verse unchanged.

The sheet gives both halves in one place: an **Invite outside Rora** lane (the
visible link, copy, Email / X / Reddit / Discord) and an **Invite someone on
Rora** lane (the people list, one invite each, delivered to their Rora inbox).

Two declared seams were added to the sheet rather than a second people-picker
being built inside the panel:

* `target.canonicalUrl` — a pre-resolved link. The share resolver's five types
  are all content; a Verse invite is a revocable token whose only link is
  `/join/<token>`, and asking `/api/share/resolve` about it would 404.
* `internalShare.mode: "verse-invite"` — sends through
  `POST /verses/:id/invites {recipient_user_id}`, which mints the token *and*
  emits the `verse_invite_received` inbox event `MainShell` already routes to
  `/join/<token>`. Not `/rora/main/feed/share`: that delivers a content card
  into a thread and requires a friendship, and an invite is neither.

The receipt is honest — the endpoint reports separately whether the inbox event
landed, and the sheet says "already a member, so nothing was sent" rather than
"sent".

The row is defined once in `providers/inviteCommands.js` and referenced by the
three recipes that have invites.

### Two UI gaps closed in the sheet

**An invite rendered as a post.** The generic panel's preview chain ends in a
POST card — avatar, `@handle`, likes / comments / shares. A Verse invite fell
through to it and produced an authorless card claiming *0 likes · 0 comments ·
0 shares* about a link. It now has its own preview: the Verse name, what the
link does, the member count and the expiry. `null` and `0` stay different
answers — a Verse with no members says so, a count that did not load says
nothing rather than claiming zero.

**The link was copy-only.** Everywhere else in this sheet that is right: a
post's canonical `/s/…` URL is a long opaque string nobody reads. An invite is
the opposite — it *is* the payload, people want to see which Verse it points at
before sending it, and a clipboard write can be refused by the browser with
nothing to fall back on. The invite case now shows the same readonly field the
Command Panel's own invite receipt already had.

---

## Defects found on the way

**An invite link could be relative.** The endpoint read `process.env.FRONTEND_URL`
alone while the share system that builds every other outward link reads a
four-variable chain. An environment setting `PUBLIC_SITE_URL` and not
`FRONTEND_URL` produced absolute share links and a relative invite —
`/join/<token>`, which routes correctly and is useless the moment anyone pastes
it. The chain is now written once in `shareArch/publicOrigin.js` (it had three
copies), used by all three callers, and falls back to the request's own `Origin`
— validated as http(s) — rather than emitting a path.

**Three `completeSetupTask` declarations named steps their recipe does not have.**
`POST /setupTasks/:key/done` validates the key against the compiled manifest and
answers 400 `SETUP_TASK_UNKNOWN`; the client swallows a 400. So the owner does
the work, the receipt says it worked, and the step stays open forever.

* The shared invite surface hard-coded `copy-invite`, which only `channel_hub`
  declares — **Hearth and Open Hours have been silently failing to tick
  `invite-first-members` / `invite-first-open-hour` on every invite ever
  created.** `INVITE_SURFACE` is now `inviteSurface(setupTaskKey)`.
* `channel_hub`'s create-room control completed `create-first-room`, a step no
  starter declares. Removed rather than added: every starter ships rooms, so
  "create your first room" is finished before the Verse exists.

A gate over **every** recipe in the catalog now fails the build if a surface
names a step its recipe does not declare.

**The setup puck bobbed forever.** `animation: … infinite` means the element
never satisfies a pointer's stability check — Playwright refuses it outright
("element is not stable"). Bounded to three cycles: a control that never stops
moving is an alert, and onboarding is not an alert.

**No global `box-sizing` reset.** `verse.css` applies `border-box` rule by rule,
and this component is a sibling of the layout root, so it inherited nothing. The
rail's 14px side padding and 1px border sat *outside* its declared 366px width
and it rendered 396px wide inside a 390px viewport. The stylesheet now declares
its own box model. **Measured in the browser** — computed width 366px against a
395.29px border box — not assumed.

**`column-reverse` inverted the stack.** The puck rendered above the rail and the
rail hung off the bottom of the screen. Plain `column` with the rail written
first is what makes a bottom-anchored container read correctly.

---

## Verification

| | |
|---|---|
| Command Panel freeze | 9400/9400 (regenerated deliberately — 3 rows added, 1 changed, 1 intent) |
| Operations contract | 18/18 |
| Phase 4 / 6 / 8 | 18/18 · 51/51 + 61 440 paired · 408/408 |
| Channel Hub setup contract | 17/17 *(new)* |
| Verse invite deep-link contract | 18/18 *(new)* |
| Channel Hub frontend contracts | 33 files, all green |
| Verse invite share sheet | 7/7 browser at 1280 and 390 *(new)* |
| Browser evidence | 17/17 across both suites, 1440 / 1280 / 390 *(new)* |
| Frontend build | green; harness absent from `dist` |
| Live manifest refresh | 38/38 changed, 38 with controls, 0 stamp mismatch |
| Observer vs. real data | verses 236 / 216 / 151 — `post-first` DONE only where messages exist |

### Pre-existing failures, untouched

`src/commands/__tests__/commandRegistry.contract.mjs` (3) and
`tests/smoke/commandPanel.smoke.mjs` (5) assert `support:status`, which Sheet
Elimination deliberately deleted from all seven recipes. Confirmed identical
with this pass's provider edits stashed. Not fixed here — updating them is a
decision about someone else's deletion, not this pass's scope.

`tests/verseResourcesContract.mjs` times out against `example.invalid:443`; it
is network-dependent and untouched.
