# Verse Membership Widget — build report and UI/UX handoff

**2026-08-24 · written for the agent who redesigns this widget, not for its author.**

You are picking up `VerseMembershipWidget` — the single panel that fills the
right-hand column of Rora Main's Overview. The **data layer is finished and
proven**; the **visual layer is a first pass and is what you are here to redo**.

Read §1 to understand what the widget is for, §3 for the exact payload it
consumes (that is the contract you design against), §5 for the rules you may not
break, and §6 for the specific UI/UX problems and what to do about them. §7 is
the data-reality inventory — the single most useful section if you are about to
design a layout, because several fields are structurally always null and
designing a slot for them wastes your pass.

**Background:** `docs/reports/overview-realignment-context-2026-08-24.md`
(pass 1, the payload architecture) and
`docs/reports/overview-realignment-pass2-2026-08-24.md` (pass 2, this widget and
the orbit cards). You do not need to read either to do the UI work, but §2 and
§5 here are compressed from them and the compression is lossy.

---

## 1 · What this widget is for

The Overview shows the Verses a person belongs to, five at a time, arranged in an
orbit around their main account avatar. Clicking one selects it. **This widget is
the answer to "what is this Verse, and what am I in it?"** for the selected one.

The unit is not "your profile in a Verse" — it is **your MEMBERSHIP of a Verse**.
That distinction is load-bearing: a self-verse (Reader archive, Channel Hub,
Showcase Wall) has no reason to ask its members for a profile, so 50 of 106 live
self-verse subaccounts have no avatar at all. A widget built around the profile
renders 50 empty shells; a widget built around the membership renders 106 real
answers.

The widget must carry three kinds of thing, and the user has asked explicitly for
all three:

| kind | what it is | source |
|---|---|---|
| **Verse info** | what the place is and what it holds | `payload.identity`, `payload.facts`, `payload.headline` |
| **Subaccount info** | who YOU are inside it | `payload.viewer.subaccount` + `identityExtras` prop |
| **Sensitive / role-gated info** | what only an owner (or a mod) may see | `payload.details`, `payload.attention` |

The third is the part a redesign most easily gets wrong: it is gated **in the
payload**, not in the component. See §5.2.

---

## 2 · What was there before, and why it was replaced

The panel used to be **two stacked surfaces**:

1. a membership widget (Verse picture, name, two counts, a control row), and
2. beneath it, the legacy subaccount viewer — a second header carrying the same
   Verse name in a different font, a banner, a bio, and a Profile/Feed/Activity
   tab strip that attempted to **re-render each Verse's NATIVE surfaces** (a
   feed, a post focus view with comment threads, a board grid) inside a 380px
   column.

That was removed, on the user's instruction, for three reasons worth keeping in
mind so nobody rebuilds it:

- It answered the same question twice, in two different fonts, with two headers.
- The lower answer was a **reproduction** of surfaces that already exist properly
  one click away inside the Verse itself. The `Enter` control is right there.
- The tab strip was chosen by a registry keyed on the verse **template**, whose
  own comment admitted it was provisional — so a Reader archive was offered a
  **Messages panel for messaging it does not have**.

**The subaccount is DATA on the one widget now, not a surface under it.** Do not
reintroduce a tab strip, a nested feed, or a native-look profile render. If a
future design needs "see the actual posts", the answer is `Enter`.

The `...` overflow menu went with it: Set Default / Pin / Deactivate are all in
`payload.controls`, so the menu was a second unlabelled route to three buttons
already on screen.

---

## 3 · The contract you design against

`MEMBERSHIP_PAYLOAD_VERSION = 2`. Built by
`backend-logic/roraArch/services/verseMembershipPayloadService.js`, shaped by
`backend-logic/roraArch/contracts/verseMembershipPayload.js`, shipped on
`GET /rora/main/overview/poll` as `membershipPayloads` keyed by `verseId`
(string), **beside** the cockpit rather than merged into it.

### 3.1 · Full shape

```jsonc
{
  "version": 2,
  "available": true,               // false + `reason` when the Verse is unreadable
  "verseId": 151,
  "slug": "chatc",
  "recipeKey": "channel_hub",      // null for the four founder Verses
  "recipeLabel": "Room Network",   // ALWAYS present — the generic profile says "Verse"
  "templateKey": "aesthetic_club",
  "isPredefined": false,

  "identity": {
    "name": "chatC",               // the Verse's own compiled name
    "tagline": "…" | null,
    "heroImageUrl": "https://…" | null,
    "backgroundImageUrl": "https://…" | null,
    "heroPalette": { "kind": "named"|"hex", "value": "dusk" } | null,
    "accentColor": "#…" | null,
    "fontClass": "verse-font-aesthetics" | null,
    "defaultSurface": "messages" | null,
    "visibility": "public"|"unlisted"|"invite_only" | null
  },

  "viewer": {
    "role": "owner"|"mod"|"member",
    "customRole": "…" | null,      // rides membership metadata, not the DB column
    "standing": "active"|"dormant",
    "muted": false,
    "joinedAt": "2026-05-19T21:24:30.618299+00:00",
    "isDefault": false,
    "isPinned": false,
    "displaySlot": 0..4 | null,
    "subaccount": {                // ALWAYS built now (see §5.3), null only if no row exists
      "id": 221,
      "displayName": "missMakim4" | null,
      "username": "iamnaym0ri" | null,
      "avatarUrl": "https://…" | null,
      "bio": "Miss Makimaa💕✨" | null,
      "isPublicFace": true,        // does the VERSE show this identity to others?
      "followers": null,           // see §7 — null for every self-verse
      "following": null,
      "boards": 0 | null,
      "lastActiveAt": "…" | null,
      "hasIdentity": true          // any of displayName/username/avatarUrl present
    }
  },

  "surfaces": { "profile": true, "feed": false, "activity": true },

  "facts":    [ { "key": "rooms", "label": "Rooms", "value": 3 }, … ],
  "headline": { "members": 2, "content": { "key": "channels", "label": "Channels", "value": 8 } },
  "details":  [ { "key": "your-role", "label": "Your role", "value": "Owner" }, … ],
  "attention":[ { "key": "moderation-queue", "label": "Reports waiting", "count": 3, "section": "moderation" } ],
  "controls": [ { "key": "enter", "label": "Enter", "destructive": false, "primary": true, "order": 0 }, … ]
}
```

### 3.2 · `facts` vs `headline` — they are not the same list

- **`headline`** is the guaranteed pair every ORBIT CARD shows: a member count
  and one content count in the recipe's own word. Always the same two fields, so
  five cards can be compared at a glance.
- **`facts`** is per-recipe and its keys vary. A Reader declares `works` and
  `topics` and **no member count at all**; a Channel Hub declares rooms, channels
  and members.

The widget currently merges them via `verseFactRows(payload)` in
`main/utils/verseCardData.js`: headline pair first, then the recipe's extras,
deduped by key. Keep that merge — without it a Reader's widget said "Works 3"
under a card that had just said "Members 2 · Works 3", and said nothing about its
members.

### 3.3 · `details` — the role-gated block

Closed vocabulary, declared in the contract as `DETAIL` and filtered by
`resolveDetails({ role, values })`:

| key | label | min role |
|---|---|---|
| `your-role` | Your role | member |
| `visibility` | Visibility | member |
| `run-by` | Run by | member (suppressed on your own Verses) |
| `joined` | You joined | member |
| `new-members` | Joined this week | **owner** |
| `new-content` | Added this week | **owner** |
| `reports-open` | Open reports | **owner** |
| `access-pending` | Waiting to join | **owner** |

Values arrive as numbers **or** strings **or** ISO timestamps. The widget's
`formatDetail` handles all three; keep or replace it, but do not assume a type.

**Details invert the `attention` zero rule on purpose.** An attention row DROPS a
zero (it exists to pull you somewhere and there is nowhere to go); a detail KEEPS
a measured zero, because "Open reports 0" is the sentence someone running a Verse
is looking for, and omitting it reads as broken rather than as calm. That
distinction needs `counters.measured` on the backend — a Set naming which reads
actually answered — because a count map cannot tell "no rows for this Verse" from
"nobody could read the table".

### 3.4 · `controls`

Descriptors, not handlers. The widget renders them and calls
`onControl(control, payload)`; `OverviewSection.runMembershipControl` owns every
write. `primary: true` is `enter`. `destructive: true` is `deactivate` / `leave`.
Owners get up to five (enter, mute, set-default, pin, invite); members get up to
six (…, deactivate, leave).

---

## 4 · What exists today

### 4.1 · Files

| file | lines | role |
|---|---|---|
| `rora-frontend/src/main/components/renderers/VerseMembershipWidget.jsx` | 305 | **the widget** |
| `rora-frontend/src/main/utils/verseCardData.js` | 125 | `compactCount`, `verseNameOf`, `verseCardIdentity`, `verseCardStats`, `verseFactRows` — shared with the orbit card |
| `rora-frontend/src/main/components/renderers/VerseOrbitCard.jsx` | 101 | the orbit card; shares the helpers above |
| `rora-frontend/src/main/utils/verseHeroStyle.js` | — | `verseHeroStyle(identity)` → image or `NEUTRAL_HERO` |
| `rora-frontend/src/main/main.css` | — | all `.main-vmw-*` rules, appended at the END of the file |

Mounted from `OverviewSection.renderCockpitDetail()` inside
`<div className="main-cockpit-detail-solo">`, which uses `margin: -12px` to
cancel the panel's padding so the hero can bleed to the panel border.

### 4.2 · Props

```jsx
<VerseMembershipWidget
  payload={selectedPayload}          // §3
  identityExtras={selectedIdentityExtras}
  busyControl={busyControl}          // key of the control currently running
  onControl={runMembershipControl}
  onOpenAttention={openAttention}
  onBack={inOverflowDetail ? () => setOverflowSelectedId(null) : null}
  backLabel="All subaccounts"
/>
```

`identityExtras` is `{ bio, posts, followers, following, boards }` assembled in
`OverviewSection` from the **subaccount profile read**
(`GET /rora/main/overview/subaccount/:id/profile`) plus the loaded board slice.
`posts` there is a DB `COUNT` and is the authority for that number — the poll's
own post fold is per-VERSE, not per-subaccount.

### 4.3 · Current section order and class names

```
article.main-vmw
├── header.main-vmw-hero              ← verseHeroStyle background, 168px min
│   ├── .main-vmw-hero-scrim
│   ├── button.main-vmw-back          ← only in the overflow drill-in
│   ├── .main-vmw-hero-copy           → .main-vmw-kicker, h3.main-verse-name-font, .main-vmw-tagline
│   └── .main-vmw-hero-chips          → .main-vmw-role, .main-vmw-chip, .main-vmw-dormant, .main-vmw-muted-chip
├── div.main-vmw-body                 ← the ONLY scrolling region
│   ├── dl.main-vmw-facts             → .main-vmw-fact (dt/dd)
│   ├── section.main-vmw-identity-block[data-public-face]
│   │   ├── p.main-vmw-section-title
│   │   ├── .main-vmw-identity        → .main-vmw-avatar, .main-vmw-identity-copy
│   │   ├── p.main-vmw-bio
│   │   └── .main-vmw-substats        → .main-vmw-substat[data-stat]
│   ├── section.main-vmw-details[data-scope="owner"|"member"]
│   │   ├── p.main-vmw-section-title
│   │   └── dl.main-vmw-detail-grid   → .main-vmw-detail[data-detail-key] (dt/dd)
│   └── section.main-vmw-attentions   → button.main-vmw-attention[data-attention-key]
└── footer.main-vmw-controls          ← pinned, does not scroll
    └── button.main-vmw-control[data-control][data-tone="primary"|"danger"|"neutral"]
```

Every one of those hooks is already in the CSS and already carries a data
attribute you can select on. **You may restructure freely** — nothing outside the
widget reads these class names except the CSS itself and four contract
assertions (§5.4).

---

## 5 · Rules you may not break

These are enforced by `backend-logic/tests/verseMembershipPayload.contract.mjs`
(**46 checks, currently 46/46**). Run it with
`cd backend-logic && npm run test:overview-membership`.

### 5.1 · The control rule

> **The Overview can change YOUR RELATIONSHIP to a Verse, and can TELL you what
> the Verse needs from you. It cannot change the Verse.**

`attention` rows are read-only **by construction**: they render a count and a way
into the Verse, and never resolve the thing itself. Approving a join request or
closing a report is a judgement about a person or a piece of content, and making
it from a panel that shows you neither is how a wrong call gets made quickly.

The test asserts the widget source contains `onOpen?.(row)` and the string
`"Open in Verse"`, and that it contains **no** `axios.post` / `axios.patch` /
`axios.delete`. If your redesign renames the CTA copy, update the assertion in
the same commit and say why — do not delete it.

### 5.2 · Role gating lives in the payload, not in your component

`payload.details` and `payload.attention` **arrive already filtered** for the
viewer's role. A member's payload literally does not contain `reports-open`.

Do **not** add `viewer.role === "owner" ? … : …` branches to decide what to
render. If you need a new owner-only field, add it to the `DETAIL` vocabulary in
the contract with a `minRole`, and the gate comes with a test. A branch in JSX is
a gate nobody can test and nobody will find.

You *may* branch on role for **presentation** — a different heading, a different
colour, a lock affordance. That is styling, not authorisation.

### 5.3 · Honest facts

A number is emitted only when it was measured. `null` means "not measured" and
must render as **absent**, never as `0`. A measured `0` is a real answer and does
render (in `facts`, `headline` and `details`; not in `attention`).

Two traps that have already bitten this codebase three times:

- **`Number(null)` is `0`, and `Number.isInteger(0)` is `true`.** Check
  `value == null` FIRST, before any numeric coercion. This exact mistake made
  unassigned orbit slots claim position 0 and made a failed count render as a
  confident zero.
- `compactCount(value)` returns **`null`** for a non-number, not `"NaN"` and not
  `"0"`. Callers must handle the null.

### 5.4 · Assertions that read the widget source

Four contract checks grep this file. If you restructure, keep them passing or
update them deliberately:

1. attention rows navigate (`onOpen?.(row)`, `"Open in Verse"`)
2. the widget performs no `axios.*` writes
3. the unavailable state renders `data-role="verse-membership-unavailable"`
4. the orbit card paints from `verseHeroStyle(payload?.identity` and never
   reaches `user?.banner` (that one is on `VerseOrbitCard.jsx`, not this file —
   it exists because the legacy chain made five Verses render one picture)

---

## 6 · What needs to be redone — the UI/UX brief

The current layout is a **working first pass, not a design**. It was built to get
the data on screen and to prove the payload; it has not had a composition pass.
Here is what is actually wrong, with what I observed rather than what I suspect.

### 6.1 · Vertical dead space — the biggest problem

The panel is `min-height: clamp(580px, 72vh, 860px)`. Measured at 1920×1000 on a
live account:

- **member view** (Aesthetics Verse): content ends around 620px into an ~740px
  panel. Roughly **a third of the panel is empty**, between the last detail row
  and the pinned control bar.
- **owner view** (a Channel Hub): fills more because owners get seven detail rows,
  but still leaves a visible gap.

`.main-vmw-body` is `flex: 1; align-content: start`, so everything piles at the
top and the remainder is a void. This is the first thing a viewer notices and it
makes the panel read as unfinished.

**Options worth considering** (your call — this is the design decision the pass
exists for): give one block the remaining space and let it breathe; introduce a
second column at wide widths; move the identity block into the hero as an
overlay; or make the hero proportional so the whole thing scales.

### 6.2 · Flat hierarchy — three blocks that look the same

`facts`, `substats` and `details` are three rows of similar chips-or-boxes. There
is nothing visual that says *this group is about the VERSE* and *this group is
about YOU* and *this group is private to your role*. A reader has to read the
labels to work out which is which. The section titles (`.main-vmw-section-title`)
are 0.6rem uppercase at 42% opacity and do almost no work.

**The three kinds are the design.** They are the whole reason the widget exists
(§1). Make them legible as three kinds at a glance.

### 6.3 · The hero is 168px of nothing, most of the time

**Measured: only 5 of one account's 36 Verses carry a hero image.** Everything
else gets `NEUTRAL_HERO` — a single radial black-grey, identical for every such
Verse (that uniformity is deliberate; see §7.2). So the common case is a large
empty dark rectangle with a kicker, a name and maybe a tagline pinned to the
bottom.

Consider: a compact header when there is no image, or using the space for the
identity block, or something that makes a picture-less Verse look intentional
rather than unloaded. `hasHeroImage(identity)` is exported from
`main/utils/verseHeroStyle.js` so you can branch on it.

### 6.4 · Sensitive information is not marked as sensitive

The owner block is titled "Running this Verse" and its rows are styled
identically to the member rows above them. Nothing tells the owner that these
numbers are **theirs alone** — that a member looking at the same Verse does not
see them.

The user asked specifically for "sensitive info related by role or depending if
the user owns the verse". Right now the gate is correct and invisible. Give it an
affordance: a lock, a rule, a tinted panel, a "only you can see this" line —
whatever reads as private without shouting.

`data-scope="owner"|"member"` is already on `.main-vmw-details`, and every row
carries `data-detail-key`, so you can style this without touching the JSX.

### 6.5 · The owner block is a wall of zeros

Live, an owner's details render:

```
Your role Owner   Visibility Invite only   You joined May 19, 2026
Joined this week 0   Added this week 0   Open reports 0   Waiting to join 0
```

Four zeros in a row. Each is a *correct, measured* zero (§5.3) and dropping them
would be wrong — but presenting them identically to the non-zero fields makes a
quiet Verse look broken. Consider a distinct treatment for a measured zero:
dimmer, smaller, grouped, or phrased as "nothing waiting".

### 6.6 · `isPublicFace` is nearly invisible

`viewer.subaccount.isPublicFace` says whether your identity in this Verse is
something **other members see** (a Channel Hub member's name is on every line
they say in chat) or an artifact of the plumbing (a Reader subscriber has no
public face in the archive). Today it changes exactly one thing: the section
title reads "You, in here" vs "Your membership".

That is a real and useful distinction rendered almost invisibly. Either make it
legible or drop the title variation — the current state is the worst of both.

### 6.7 · Smaller items

- **Controls wrap to two rows** for owners (five buttons) and the destructive
  control sits inline with the neutral ones. `data-tone="danger"` exists; it is
  only a border colour today. Consider separating destructive actions.
- **`bio` has no clamp.** It is `.main-vmw-bio`, a plain paragraph. A long bio
  pushes everything down. The orbit card clamps its equivalents; this does not.
- **No skeleton.** While `selectedPayload` is missing, `renderCockpitDetail`
  shows an `OverviewEmpty` sentence. On a slow poll that is a text block where a
  panel should be.
- **`attention` has never rendered with real content** — see §7.4. Its design is
  unexercised. If you restyle it, you are designing blind; consider stubbing a
  payload locally to look at it.
- **The tablet modal** (`.main-cockpit-detail is-tablet-modal`, opened from the
  tablet layout's expand control) mounts the same widget and **has not been
  visually verified at all** this pass.
- **The phone Overview does not use this widget.** `renderPhoneOverview` still
  runs the entire legacy panel stack — the old viewer, the tab strip, the native
  profile surfaces. That was deliberately left alone. If phone is in your scope,
  it is a port, not a restyle.

---

## 7 · Data reality — read before designing a slot for a field

Measured against the live database on account 28 (39 Verses). Designing a
prominent slot for a field in the "always null" column will waste your pass.

### 7.1 · Reliably present

| field | reality |
|---|---|
| `identity.name` | always |
| `recipeLabel` | always (unknown recipes get "Verse") |
| `identity.visibility` | always: `public` / `unlisted` / `invite_only` |
| `headline.members` | always for self-verses; founder Verses counted from `verse_sub_accounts` |
| `headline.content` | always where the post table answered |
| `viewer.role` | always — **but only `owner` and `member` exist live.** `mod` is in the DB vocabulary and unused |
| `viewer.joinedAt` | always |
| `viewer.subaccount.displayName` / `username` / `avatarUrl` | present for this account; 50 of 106 live self-verse subaccounts have **no avatar** |

### 7.2 · Sometimes present

| field | reality |
|---|---|
| `identity.heroImageUrl` | **5 of 36 Verses.** The rest get `NEUTRAL_HERO` |
| `identity.tagline` | some Verses only |
| `identity.heroPalette` | usually present, **but its `value` may not be in the frontend palette table** — `mono` was observed live and is not in `HERO_PALETTES`. The widget no longer reads palettes at all (one neutral bed instead); if you reintroduce them, handle unknown tokens |
| `identity.fontClass` | null for self-verses, set for the four founder Verses |
| `viewer.subaccount.bio` | present here; not guaranteed |
| `viewer.subaccount.boards` | `0` almost everywhere; `3` on the Aesthetics founder subaccount. `verse_boards` holds **five rows in the entire database** |

### 7.3 · Structurally always null

| field | why |
|---|---|
| `identity.accentColor` | not populated for self-verses |
| `viewer.subaccount.followers` / `following` | **self-verses have no follow system.** Only the Aesthetics founder Verse does. Do not design a follower row as a primary element |
| `viewer.customRole` | the feature exists (`metadata.custom_role`) but nothing writes it yet |
| `details.run-by` | suppressed on your own Verses, so absent from every owner payload |

### 7.4 · Always empty live

- **`attention` is `[]` for every Verse.** `verse_moderation_reports` and
  `verse_channel_access_requests` are both **0 rows** in the whole database. The
  owner/mod half of this widget has never rendered real content.
- `details.new-members` and `details.new-content` are `0` everywhere measured.
- Both telemetry tables behind the Command Panel's Insights page are also empty
  on this deployment, which is **why the owner details are counted directly from
  the tables the poll already touches** rather than read from the rollups. Do not
  "improve" this by wiring Insights in — you will get five ways of rendering "not
  measured".

---

## 8 · How to see your work

Supabase reachability from this WSL box **flaps** — 10-second connect timeouts
alternating with 150ms ones, on the order of seconds to minutes. `pg` over
`DATABASE_URL` keeps working (different transport); prefer it for any read.

**Browser recipe that works:**

1. `rora-frontend/.env.recon` with **empty** `VITE_BACKEND_URL`,
   `VITE_API_BASE_URL`, `VITE_API_URL`, `VITE_DEV_BACKEND_URL` (it already
   exists; `.env.local` points at prod and would win otherwise).
2. `npx vite build --mode recon --outDir dist-recon`
3. Serve `dist-recon` from a **same-origin** node proxy on `127.0.0.1:5199` that
   forwards `/rora|/verses|/api|/uploads` to `127.0.0.1:5000`, rewrites
   Origin/Referer and strips `Secure`/`Domain` from `Set-Cookie`. Prod CORS
   refuses localhost. (A working copy of this proxy was written to the previous
   session's scratchpad; it is ~40 lines and trivial to rewrite.)
4. **Log in at `/rora/main/login`**, not `/auth/login`. Body
   `{ identifier, password }`, needs the `XSRF-TOKEN` cookie plus an
   `x-csrf-token` header from `GET /rora/main/csrf`. Credentials are
   `AUTH_ACCOUNT_USERNAME` / `AUTH_ACCOUNT_PASSWORD` in `backend-logic/.env` —
   **parse the file**, do not `grep | cut`, the password contains a
   shell-special character.
5. Authenticate with Playwright's `request` context, then
   `context.addCookies(cookies.map(c => ({ name, value, url })))` — spreading the
   stored cookie carries a `domain` that conflicts with `url`.

**Wait on CONTENT, never on a clock.** The poll takes 1.5–8s depending on the
window, and a fixed `waitForTimeout` catches the LOADING frame on most attempts:

```js
await page.waitForFunction(
  () => document.querySelectorAll(".main-orbit-card").length > 0
     && !!document.querySelector('[data-role="verse-membership-widget"]'),
  null, { timeout: 60000, polling: 500 },
);
```

**To see the OWNER variant**, click `.main-overflow-btn` then
`.main-overflow-row[data-role-key='owner']` — the default selection is a founder
Verse where the viewer is a member, so the owner half never renders on load.

**To see the unavailable state**, no live Verse produces it; stub
`payload.available = false`.

---

## 9 · Verified state you are inheriting

Proven live before handoff:

- 39 payloads build for the live account in **~1.5s** (cockpit ~0.8s + payloads
  ~0.65–0.8s) in a healthy window.
- Member view renders: facts `Members 30 · Posts 2.9K`, identity + `33 Posts /
  3 Boards / 3 Followers / 3 Following`, details `Your role Member · Visibility
  Public · You joined Mar 1, 2026`, controls `Enter · Mute · Unpin · Go dormant`.
- Owner view renders: `ROOM NETWORK / Another Lay` with an Owner chip, facts
  `Members 1 · Channels 7 · Rooms 3`, identity + substats, `RUNNING THIS VERSE`
  with all seven owner rows, controls `Enter · Mute · Make default · Pin to
  Overview · Invite people`.
- The legacy panel strip and legacy viewer are confirmed **absent** from the DOM.
- `npm run test:overview-membership` → 46/46.
- `npm run test:overview-poll` → 11/11.

Not verified: the tablet modal, the phone port (out of scope by decision), the
`attention` rows with real content (impossible — the tables are empty), and the
`available: false` state.

---

## 10 · One-paragraph summary if you read nothing else

The widget's **data is done and tested**; it consumes a v2 membership payload
that already carries Verse info, subaccount info, and role-gated sensitive info —
filtered server-side, so you must never branch on `role` to decide *what* to
render, only how. What is unfinished is the **composition**: a third of the panel
is empty space, three semantically different blocks look identical, the hero is a
large void for the 31 of 36 Verses with no image, the owner-only block gives no
signal that it is private, and its four measured zeros read as a broken panel
rather than a quiet one. Design against §3's contract, respect §5's four rules,
and check §7 before giving any field a prominent slot — several of them are
structurally always null.
