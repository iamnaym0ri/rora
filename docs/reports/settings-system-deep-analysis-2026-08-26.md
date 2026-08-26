# Rora settings system — deep analysis

**Date:** 2026-08-26
**Scope:** every user-facing setting in Rora Main and in Verse settings, traced from control → transport → validation → storage → **enforcement consumer**
**Method:** static trace of all four settings surfaces + **live production measurement** against `DATABASE_URL` (40 accounts, 39 settings rows, 64 Verses)
**State:** ANALYSIS ONLY — no code changed

> This report is the input to a platform-wide settings repair. Section 3 is the
> ranked defect list, section 6 is what is missing, section 7 is what should be
> deleted. Sections 1–2 are the map you need for any of it to be safe.

---

## 0. Verdict

The settings system is **structurally sound but substantially disconnected from
the platform it now configures.** It was written for a platform of predefined
verses (`aesthetics`, `anime`, `tech`, `car`) and a Main post/tweet surface.
Both are gone. Neither the schema nor the UI has been realigned since.

The headline numbers, all measured rather than estimated:

| Measure | Value |
|---|---|
| Declared Main settings fields | 23 (21 rendered, 2 hidden) |
| Main fields with **no consumer anywhere** | 3 (one of them **rendered and user-set**) |
| Main fields **silently non-functional for self-verses** | 3 |
| Main fields with a **split-brain store** (write here, read there) | 1 (`profileVisibility`) |
| Verse-root fields with no consumer | 6 of 15 |
| Settings surface for a self-verse | **2 toggles** (vs ~25 for legacy `aesthetics`) |
| Live rows still at `settings_version: 1` while code is at 2 | **39 of 39** |
| Live rows carrying **any** v2 privacy key | **0 of 39** |
| Live profiles carrying `privacy_settings.profileVisibility` | **0 of 40** |
| Self-verse subaccounts collapsed into ONE Settings dropdown option | **70** (users 28 and 50 hold 37 and 30) |
| Automated tests covering Main or Verse-root settings | **0** |

The single most consequential fact: **a user's Profile Visibility choice is
written to a store that almost nothing reads.** One real account (user 210) has
set `private`, and six of the eight code paths that gate profile exposure never
see it.

---

## 1. The four settings surfaces

There is no single "settings system". There are four, with different stores,
different validators, and different vocabularies.

| # | Surface | Route / entry | Store | Validator |
|---|---|---|---|---|
| 1 | **Main Settings** | `/settings` | `rora_main_settings.settings` | `contracts/mainSettingsSchema.js` |
| 2 | **Verse Settings (root)** | `/verse-settings` | same row, keys `verseSystem` / `verseOverrides` | `contracts/verseRootSettingsSchema.js` |
| 3 | **In-Verse settings** | `verseSettings` block inside a Verse | `verse_user_settings` (predefined) **or** `verse_sub_accounts.acc_settings.verse_settings` (self-verse) | **none** |
| 4 | **Profile privacy (legacy)** | *no UI at all* | `user_profiles.privacy_settings` | `contracts/profilePrivacy.js` |

Surface 4 has no control anywhere in the product yet gates profile rendering,
sharing, friend activity, and identity search. It is written exactly once, at
registration (`contracts/newAccountDefaults.js:36`), and never again.

### 1.1 The write paths into `rora_main_settings`

Three writers touch one document, and only one of them validates:

| Writer | Path | Validated? |
|---|---|---|
| Settings page | `PATCH /rora/main/settings` → `settingsService.updateSettings` | **yes** (`validatePatch`) |
| Verse Hub gear/drawer | `verseHubService.updateUserSettings` (`services/verseHubService.js:116`) | **no — writes straight to the model** |
| Recommendation engine | `recommendationService` writes `intelligenceState` | **no** |

This is why keys exist live that the Settings API would reject (§3.2).

---

## 2. Per-setting end-to-end audit

Legend: **OK** = control → store → a real enforcement consumer.
**DEAD** = stored, never read. **BROKEN** = read, but the read cannot see what the control writes.

### 2.1 Main Settings — `settingsRegistry.js` (23 fields)

| Section | Field | Rendered | Verdict | Enforcement site |
|---|---|---|---|---|
| account | `username` | yes | **OK** | own endpoint `POST /account/change-username` + 7-day cooldown |
| account | `email` | yes | **OK** | own 2-step endpoints `change-email` → `confirm-email` |
| account | `name` | yes | **OK** | `settingsService.js:369` → `identityModel.updateDisplayName` |
| privacy | `profileVisibility` | yes | **BROKEN** | see §3.1 |
| privacy | `friendRequestPolicy` | yes | **OK** | `socialService.js:18` (`none` / `friends_of_friends` both implemented) |
| privacy | `showOnlineStatus` | yes | **OK** | `presenceContract.js:207,232` |
| privacy | `verseActivityVisibility` | yes | **OK (code) — 0 rows live** | `activityPrivacy.js:72` |
| privacy | `verseActivityAllowedUserIds` | conditional | **OK (code) — 0 rows live** | `activityPrivacy.js:72` + allowlist invariants `settingsService.js:213` |
| privacy | `friendsActivityVisibility` | yes | **OK (code) — 0 rows live** | `activityPrivacy.js:81` |
| privacy | `friendsActivityAllowedUserIds` | conditional | **OK (code) — 0 rows live** | as above |
| notifications | `friendRequests` | yes | **OK, mislabelled** | `inboxService.gateEvent` — also gates **verse invites** |
| notifications | `mentions` | yes | **OK, mislabelled** | also gates 4 **retired** post/tweet event types |
| notifications | `verseActivity` | yes | **OK, overloaded** | gates **8** distinct self-verse events |
| notifications | `directMessages` | yes | **OK, mislabelled** | also gates `content_shared` |
| social | `prioritizeFriendsInFeed` | yes | **OK** | `feedService.js:139` |
| social | `includeFriendVerseActivityInOverview` | **hidden** | **DEAD** | no consumer |
| platform | `dashboardDensity` | **yes** | **DEAD** | no consumer — user 28 has set `compact` |
| platform | `quickSwitchPinnedVerses` | yes | **BROKEN for self-verses** | §3.2 |
| verses | `defaultVerse` | yes | **BROKEN for self-verses** | §3.2 |
| verses | `autoSyncSubaccounts` | **hidden** | **DEAD** | no consumer |
| verses | `favouriteVerses` | yes | **BROKEN for self-verses** | §3.2 |
| intelligence | `recommendVerses` | yes | **OK** | `recommendationService.js:329` |
| intelligence | `explainRecommendations` | yes | **OK** | `recommendationService.js:332` |

`dashboardDensity` is rendered despite being marked `comingSoon`, because
`shouldRenderField` exempts anything flagged `uiPreference`
(`settingsRegistry.js:329-333`). It is the only control on the page that a user
can change, see saved, and get nothing from.

### 2.2 Keys that exist in the store but in no registry

| Key | Written by | Read by | In `mainSettingsSchema`? | In UI? |
|---|---|---|---|---|
| `legal.*` (4 fields) | `legalConsentService` | itself | **yes** | **no** — Legal section only renders links |
| `intelligenceState` | `recommendationService.js:207` | itself | **no** | no |
| `verses.defaultVerseId` | `verseHubService.js:406` | `mainController.js:812` | **no** | no |
| `verses.favouriteVerseIds` | `verseHubService.js:556` | `mainController.js:815` | **no** | no |
| `platform.quickSwitchPinnedVerseIds` | `verseHubService.js:488` | `mainController.js:814` | **no** | no |

The three `*Id` keys are the **live** authority for self-verse default/pin/
favourite. They are unreachable from Settings and would be rejected by
`validatePatch` as `Unknown key`.

### 2.3 Verse Settings (root) — 15 fields

| Group | Field | UI | Verdict | Consumer |
|---|---|---|---|---|
| data | `allowPersonalization` | yes | **OK** | `verseEventService.js:185` |
| data | `allowTasteLearning` | yes | **OK** | `recommendationService.js:336` |
| data | `allowCooccurrenceLearning` | yes | **OK** | `recommendationService.js:337` |
| privacy | `defaultProfileVisibility` | **no UI** | **DEAD** | none |
| privacy | `defaultAllowDMs` | yes | **DEAD** | none |
| privacy | `defaultShowInDirectory` | yes | **DEAD** | none |
| recommendations | `enabled` | yes | **OK** | `recommendationService.js:329` |
| recommendations | `explain` | yes | **OK** | `:332` |
| recommendations | `useTaste` | yes | **OK** | `:336` |
| recommendations | `useSimilarity` | yes | **OK** | `:337` |
| recommendations | `useFriendSignals` | yes | **OK** | `:338` |
| recommendations | `useMomentum` | yes | **OK** | `:339` |
| overrides | `privacy.allowDMs` | yes | **DEAD** | none |
| overrides | `notifications.directMessages` | yes | **DEAD** | none |
| overrides | `discovery.saveSearchHistory` | yes | **DEAD** | none |

The **entire "Privacy Defaults" group and the entire "Overrides" section are
inert** — 6 of 15 fields. "Defaults applied when you join new verses" is a
promise the join flow never reads.

`defaultProfileVisibility` exists only in the backend schema
(`verseRootSettingsSchema.js:22`); the frontend registry never declares it, so
it is invisible in both directions.

### 2.4 In-Verse settings

| Verse type | Fields | Wiring |
|---|---|---|
| `aesthetics` (predefined) | ~25 across 7 sections | **all wired** — theme/accent (`Verse.jsx:504-505`), feed lane/sort/autoplay/sensitive (`feedBlock.jsx`), discovery rows (`exploreBlock.jsx`), all 6 tracker fields (`aestheticTrackerCard.jsx:256-262`), all 4 notification toggles (`verseService.shouldNotify`), `allowDMs`/`allowFollows`/`accountPrivate`/`profileVisibility` (`verseService.js:7019,7069,9112,8816`) |
| `self_verse` (**all 47 active Verses**) | **2** — `ui.reduceMotion`, `ui.compactMode` | generic fallback only |

This is the largest single gap in the product. The compiler mounts a
`verseSettings` feature with `verseType: 'self_verse'`
(`templateCompiler/compiler.cjs:2764`), and both ends fall through to their
generic branch:
- frontend `defaultSectionsFor()` — `blocks/features/settingsBlock.jsx:411`
- backend `getVerseSettingsDefaults()` — `verseArch/verseService.js:5564`

The field list is additionally maintained **three times by hand** — desktop
(`settingsBlock.jsx`), phone (`verses/aestheticPhone/AestheticPhoneSettings.jsx`),
backend (`verseModel.DEFAULTS_BY_VERSE_TYPE`) — with no contract test binding them.

---

## 3. Defects, ranked

### 3.1 — CRITICAL: `profileVisibility` is written to a store six enforcement paths never read

**Measured live:**
```
profileVisibility key in user_profiles.privacy_settings : 0 of 40 profiles
profileVisibility key in rora_main_settings.privacy     : 39 of 39 rows
  of which non-'public'                                 : 1  (user 210 = 'private')
```

The Settings control writes `rora_main_settings.settings.privacy.profileVisibility`.

Only **two** readers use that store:
- `contracts/profileVisibility.js:23` (`canViewUserProfile`)
- `models/identityModel.js:138-141` — the one correct precedence chain

**Six** readers use `user_profiles.privacy_settings.profileVisibility`, where the
key does not exist on any profile, so each falls back to its own hardcoded default:

| Site | Fallback |
|---|---|
| `roraArch/mainController.js:1321` | **`"private"`** |
| `roraArch/services/friendActivityService.js:108` | `"public"` |
| `roraArch/services/mainContentService.js:54` | `"public"` |
| `roraArch/services/identityService.js:719` | `"public"` |
| `shareArch/shareService.js:365` | `"public"` |
| `shareArch/shareService.js:395` | `"public"` |
| `contracts/profilePrivacy.js` (`buildAggregatedProfile`) | `"public"` |

So the same user is simultaneously "private" to one surface and "public" to six,
and user 210's explicit `private` choice is honoured by neither share links,
identity search, friend activity, nor the aggregated profile.

The comment at `contracts/newAccountDefaults.js:25` asserts visibility is
"already covered by `DEFAULT_PRIVACY`". **It is not** — `DEFAULT_PRIVACY`
(`contracts/profilePrivacy.js:24-38`) has no `profileVisibility` key. That
incorrect comment is why the seed was never added.

### 3.2 — CRITICAL: Default / Pinned / Favourite Verse are inert for every self-verse

`services/feedInstancePlan.js:101-112` is explicit: a self-verse resolves these
flags **only** from the `*Id` lists; a predefined verse only from the key lists.

The Settings page writes **only key lists**. Therefore:
- Setting a Default Verse in Settings can never mark a self-verse.
- Pinning/favouriting from Settings can never mark a self-verse.
- `recommendationService.js:318` also boosts on the key list, so favouriting a
  self-verse never influences recommendations.

It is worse than inert — it is a **lying mirror**. When a user pins a self-verse
from the Verse Hub, `verseHubService.js:479` adds the *archetype key* to
`quickSwitchPinnedVerses` alongside the instance id. Settings then renders that
archetype as a chip. Editing those chips rewrites only the key list, leaving
`quickSwitchPinnedVerseIds` untouched — the display changes, the actual pin does not.

**Measured live:** the dropdown source (`useMainSettings.buildVerseOptions`)
dedupes by `versetype`, and every self-verse shares one:

```
versetype        subaccounts  users
aesthetic_club   70           5      ← users 28 (37) and 50 (30)
aesthetics       30           30
```

A user with 37 Verses sees **one** option, labelled "Aesthetic Club". The
per-Verse `name` returned by `/verses/joined-list` is discarded because
`buildVerseOptions` looks for `row.title`, which that endpoint does not return.

### 3.3 — HIGH: the v2 privacy contract has never been written by anyone

**Measured live:**
```
settings_version = 1   : 39 of 39 rows   (code MAIN_SETTINGS_VERSION = 2)
verseActivityVisibility present     : 0 of 39
friendsActivityVisibility present   : 0 of 39
verseActivityAllowedUserIds present : 0 of 39
```

Two compounding causes:

1. **The migration never persists.** `settingsService.getSettings:253-258` calls
   `migrateSettings(stored)` and merges the result into the *response*, but never
   writes it back. Every read re-migrates in memory; the row stays at v1 forever.
2. **No backfill ran** when the version was bumped 1→2.

Consequence: the four activity-audience controls, the `SettingsUserAllowlist`
widget, and the whole `activityPrivacy.js` resolution layer are live code that
has never had a stored value to resolve. They work — they have simply never been
exercised. Any repair must treat them as **unproven in production**, not proven.

The legacy store is partial in the same way. Of the 13 `DEFAULT_PRIVACY` keys:

```
present in 40 of 40 profiles : 9 keys
present in  1 of 40 profiles : verse_activity_visibility, connector_activity_visibility
present in  0 of 40 profiles : verse_activity_allowed_user_ids,
                               friends_activity_allowed_user_ids
```

`ensureProfileDefaults` (`identityModel.js:221`) only fills **null columns**, never
missing **JSON keys**, so keys added to `DEFAULT_PRIVACY` after those rows existed
never landed.

### 3.4 — HIGH: nine enforced privacy rules have no control anywhere

`buildAggregatedProfile` (`contracts/profilePrivacy.js:219-320`) gates real
profile content on 13 keys. Four are reachable (the activity pair, overlaid at
read time by `profileActivityPrivacyService.withEffectiveActivityPrivacy`).
**Nine are permanently frozen at their signup defaults:**

`saved_content_visibility` (friends), `connector_activity_visibility` (self),
`friend_list_visibility` (friends), `online_status_visibility` (friends),
`joined_verse_count_visibility` (public), `subaccount_count_visibility` (public),
`content_count_visibility` (public), `banner_visibility` (public),
`background_visibility` (public).

No frontend file references any of these keys. Confirmed by exhaustive grep over
`rora-frontend/src`: zero hits.

Note also the **duplicate concept**: `online_status_visibility` (here, frozen)
and `showOnlineStatus` (Main Settings, working) both gate presence, through
different code paths.

### 3.5 — HIGH: the self-verse settings surface is two toggles

See §2.4. 47 active Verses across 5 archetypes — Channel Hub, Reader, Showcase,
Collection Atlas, Discovery Loop — share a settings screen offering *Reduce
motion* and *Compact mode*.

### 3.6 — MEDIUM: in-verse settings accept arbitrary unvalidated JSON

`PATCH /verses/settings` validates only the envelope:
`schemas/patchVerseSettingsSchema.js` declares `patch: z.record(z.string(), z.unknown())`.
`verseService.patchVerseSettings:14474` then `deepMerge`s that straight into stored
settings. There is no key allowlist, no type check, no size bound. Any
authenticated client can write arbitrary structure into
`acc_settings.verse_settings` — the same JSONB column the runtime reads.

This is the only one of the four surfaces with no schema authority.

### 3.7 — MEDIUM: notification categories no longer describe what they gate

`contracts/inboxEventVocabulary.js` is a genuinely good authority — one file,
contract-tested, 19 event types. But it maps them onto the **four Main
notification toggles unchanged since the post/tweet era**:

| Toggle | Actually silences |
|---|---|
| Friend Requests | friend requests **+ Verse invites** (`verse_invite_received`) |
| Mentions | mentions **+ 4 retired post/tweet event types** |
| Direct Messages | DMs **+ `content_shared`** |
| Verse Activity | **8 events**: post liked/commented/replied, invite accepted, member joined, **join requested**, join declined |

A Verse owner cannot separate "someone liked my post" from "someone is asking to
join my Verse" — both live under one switch. A user who mutes friend requests
silently stops receiving Verse invitations.

### 3.8 — MEDIUM: dead model functions on the ambiguous Mode-1 lookup

`verseModel.getVerseSettingsForUserVerse:2162` and
`setVerseSettingsForUserVerse:2168` call `fetchSubAccountUser(userId, verseType)`
with **no `verseId`** — Mode 1, which by design returns `null` when a user holds
more than one subaccount of that versetype (`verseModel.js:394-402`). For users
28 and 50 the read would return `{}` and the **write would silently no-op**
(`if (!subAcc?.id) return null`).

These three functions currently have **no callers** — the live route uses
`verseService.patchVerseSettings`, which is instance-correct. They are a loaded
gun, not a live wound. Delete them rather than fix them.

### 3.9 — LOW: accumulated transport cruft

- `updateSettingsSchema` is `z.object({}).passthrough()` — the route validator
  asserts only "not empty".
- `settingsService.normalizeRequestPayload` accepts **three** payload shapes.
- `useMainSettings.sendSectionPatch` implements a **four-way retry ladder**
  (PATCH legacy → PATCH object → POST legacy → POST object) against 404/405/400.

None of this is exercised by a test; all of it is compatibility scaffolding for
clients that no longer exist.

### 3.10 — LOW: Blocked Users lives on the wrong page

The API is `/rora/main/settings/blocks` and blocking is account-scoped, but the
only UI is in **Verse** Settings (`VerseSettingsPage.jsx:551`).

### 3.11 — LOW: Leave-Verse busy state keys on archetype

`useJoinedVerseList.leaveVerse:220` sets `leavingKey` to the *versetype*. For
user 28, leaving one Verse puts all 37 rows into the busy state simultaneously.
The network call itself correctly passes `verseId`.

### 3.12 — LOW: zero test coverage

`backend-logic/tests/` contains `inboxEventVocabulary.contract.mjs`,
`profileActivityPrivacy.contract.mjs`, `inboxSelfVerseEvents.pgproof.mjs`,
`systemSettingsRealtime.test.mjs` (a different, operator-facing surface).

**No test asserts that a Main settings field has a consumer**, which is exactly
how three fields reached production with none. A registry↔schema↔consumer
contract test is the highest-leverage single addition in this report.

---

## 4. Live production measurements

All figures from `DATABASE_URL`, 2026-08-26.

```
accounts .............................. 40
rora_main_settings rows ............... 39   (1 account has no row)
user_profiles rows .................... 40   (all carry privacy_settings JSON)
verses ................................ 64   (47 active, 12 discarded, 1 archived)

settings_version distribution ......... '1' × 39          ← code expects 2

top-level keys stored:
  legal, settings_version, social, platform, verses,
  account, intelligence, notifications, privacy ...  39 rows each
  intelligenceState .............................. 12 rows   (undeclared)
  verseSystem .....................................  1 row
  verse_root_version ..............................  1 row
  verseOverrides ..................................  0 rows

instance-native verse keys:
  verses.defaultVerseId ...........................  1 row
  verses.favouriteVerseIds ........................  0 rows
  platform.quickSwitchPinnedVerseIds ..............  0 rows
  (key-based equivalents: 1 row each — user 28, all predefined verses)

notification opt-outs (any of 4 disabled) ........  0 rows
legal.acceptedTermsVersion set ................... 39 rows

verse_user_settings by verse_type:
  aesthetics 19 | aesthetic_club 3 | tech 1 | anime 1
  (the 3 aesthetic_club rows are strays — self-verses persist to
   verse_sub_accounts.acc_settings, not this table)
```

**Reading of the adoption numbers.** Near-zero adoption of every newer control is
not evidence that users do not want them. `settings_version` stuck at 1 across
all 39 rows means **no user has completed a save through the Settings page since
the v2 bump.** Whether that is because the page is hard to reach, because saving
fails, or simply because the product is pre-launch, is not answerable from the
database alone — **it is the first thing the repair should establish**, because
if saving is broken, every other fix in this report is invisible.

---

## 5. What works well (do not disturb)

- **`contracts/inboxEventVocabulary.js`** — one authority, contract-tested,
  derived by model + service + DB CHECK + frontend. The pattern the rest of the
  settings system should copy. Its *categories* need widening (§3.7); its
  *structure* is right.
- **`contracts/activityPrivacy.js`** — correct main-wins/legacy-fallback
  resolution with fail-closed error handling. Untested in production only
  because nothing has ever written to it.
- **Verse invariant validation** (`settingsService.js:142-208`) — default/pin/
  favourite are properly checked against joined verses, with a distinct
  `verse_not_joined` error code and a 503 (not 400) when the check itself fails.
- **Activity allowlist invariants** (`settingsService.js:210-247`) — rejects self,
  non-existent accounts, and blocked accounts.
- **Fail-closed defaults throughout** — `isNotificationEnabled`, `isPresenceHidden`,
  `canViewUserProfile`, `checkFriendRequestPolicy` all deny on read failure.
- **Account identity flows** — username cooldown and 2-step email verification are
  correctly on their own endpoints, not folded into the settings patch.
- **Verse lifecycle** (`useOwnedVerseLifecycle`) — instance-correct, server-authoritative,
  reloads rather than optimistically moving rows.
- **In-verse `aesthetics` settings** — every one of ~25 fields has a real consumer.

---

## 6. Missing settings, by system

### 6.1 Self-verse system — the largest gap
47 active Verses, 5 archetypes, and **no per-Verse configuration** beyond two
UI toggles. Missing, at minimum:

- **Mute this Verse** — per-Verse notification scoping. Today a member of 37
  Verses gets every event from all 37 under one global toggle.
- **Per-Verse notification granularity** — separate join requests / membership /
  post engagement (§3.7).
- **Default landing surface per Verse** — the manifest declares `defaultSurface`;
  the member cannot override it.
- **Instance-level default / pin / favourite** — the storage exists
  (`*Id` lists) and the Verse Hub writes it; Settings cannot (§3.2).
- **Per-Verse identity** — a member's display name/avatar per Verse is a
  subaccount concept with no settings surface outside the Channel Hub profile host.
- **Owner-side controls** — join policy, visibility, invite policy. These may
  legitimately belong to the Command Panel rather than Settings; **the repair must
  first decide that boundary** (§8, decision D1) rather than build both.

### 6.2 Notifications / inbox
- **Delivery channels** — there is no email or push preference at all. Everything
  is in-app only.
- **Quiet hours / digest / batching.**
- **Per-Verse and per-thread mute.**
- The four categories need to become a matrix over the 19-type vocabulary.

### 6.3 Rora Main messaging
- **No "who can message me" setting.** `messagingService` gates on blocks alone
  (`messagingService.js:241,512`). The `aesthetics` verse has a working
  `privacy.allowDMs` enum; Rora Main — the surface people actually message on —
  has nothing.
- No message requests / filtered inbox, no read-receipt or typing-indicator control.

### 6.4 Profile privacy
- The nine frozen rules of §3.4 need controls, or the rules should be removed.
- Add `profileVisibility` to `DEFAULT_PRIVACY` **or** finish the migration to the
  settings store — but §3.1 must be resolved one way, not both.

### 6.5 Account & security
None of the following exist: change password, session list / revoke other
sessions (the Session section is a single Log Out button), 2FA, login history,
account deactivation, account deletion, data export. For a platform holding
profile, message, and Verse data, **deletion and export are the notable
compliance-shaped absences.**

### 6.6 Appearance & accessibility (Main)
The only appearance control in Rora Main is `dashboardDensity`, which is dead.
No theme, no reduce-motion, no font scale, no language/locale, no timezone —
despite `ui.reduceMotion` / `ui.compactMode` existing and working *inside* verses.

### 6.7 Content & moderation
- Blocked Users is on the wrong page (§3.10).
- No muted words/keywords, no content-sensitivity filter for the Main feed
  (the `aesthetics` verse has `feed.showSensitive`; Main does not), no
  report-history view, no per-Verse block scope.

---

## 7. Obsolete — candidates for removal

| Item | Why |
|---|---|
| `platform.dashboardDensity` | never implemented; rendered and user-set (delete or implement) |
| `verses.autoSyncSubaccounts` | never implemented; concept superseded by instance-native subaccounts |
| `social.includeFriendVerseActivityInOverview` | never implemented; superseded by the Overview realignment |
| `verseSystem.privacy.*` (3 fields) | "defaults on join" that no join path reads |
| `verseOverrides` (3 fields, whole section) | no enforcement, 0 live rows |
| `verseModel.getVerseSettingsForUserVerse` / `set…` / `reset…` | no callers; unsafe Mode-1 lookup (§3.8) |
| Retired event types still mapped to `mentions` | `post_liked`, `tweet_liked`, `post_commented`, `tweet_replied` |
| Three-shape payload negotiation + four-way client retry ladder | compatibility with clients that no longer exist |
| Aesthetics-specific in-verse schema (feed lanes, tracker) hardcoded in 3 files | applies to 1 predefined verse; should be declaration-driven like everything else |
| `settingsRegistry.STORED_ONLY_POLICY` | a policy constant with one value and one call site |

---

## 8. Recommended repair program

Ordered so each phase de-risks the next. **Phase 0 is mandatory** — several
findings depend on a fact only a live save can establish.

### Phase 0 — Establish ground truth (no code changes)
1. Perform one real settings save as a real user and confirm `settings_version`
   moves 1 → 2. **If it does not, that is the top-priority bug and it precedes
   everything else in this report.**
2. Confirm §3.1 outside-in: set Profile Visibility to `private`, then fetch that
   profile as a stranger, as a share link, and via identity search. Expect three
   inconsistent answers.

### Phase 1 — Close the privacy split (CRITICAL)
- Pick **one** store for `profileVisibility`. Recommended: the settings store,
  since that is where the control already writes and where 39 of 39 rows already
  carry the key.
- Repoint all six legacy readers, or introduce a `resolveProfileVisibility()`
  contract mirroring `activityPrivacy.js` and route every reader through it.
- Reconcile the `"private"` vs `"public"` fallback divergence
  (`mainController.js:1321` vs the rest) — fail-closed is the safer default.
- Correct the false comment at `newAccountDefaults.js:25`.
- Add a contract test asserting every profile-exposure path consults one resolver.

### Phase 2 — Make the migration real
- Persist in `getSettings` when `migrateSettings` changes the document, **or**
  ship a one-shot backfill script (39 rows).
- Backfill missing `DEFAULT_PRIVACY` keys into the 40 profile rows — note
  `ensureProfileDefaults` cannot do this; it only fills null **columns**.
- Only then can the v2 activity controls be considered exercised.

### Phase 3 — Instance-native verse settings
- Add `defaultVerseId` / `favouriteVerseIds` / `quickSwitchPinnedVerseIds` to
  `mainSettingsSchema` so the settings API stops rejecting them.
- Rebuild the three verse controls on `{verseId, name}` rather than `versetype`,
  sourcing labels from `/verses/joined-list`'s `name`.
- Make the Verse Hub and Settings write **the same shape** — today the Hub writes
  both key and id lists, which is what makes the mirror lie.

### Phase 4 — Give self-verses a settings surface
- Replace `DEFAULTS_BY_VERSE_TYPE` + the three hand-maintained field lists with
  one **declaration**, per archetype, consumed by backend defaults, desktop UI,
  and phone UI alike — the `inboxEventVocabulary.js` pattern.
- Add a real schema to `PATCH /verses/settings` (§3.6).
- Decide **D1: the Command Panel / Verse Settings boundary** before building.
  Suggested split: *Command Panel = owner-configures-the-Verse; Verse Settings =
  member-configures-their-experience-of-it.*

### Phase 5 — Notification matrix
- Widen the four categories to cover the 19-type vocabulary; separate Verse
  invites from friend requests and join requests from post engagement.
- Add per-Verse mute.
- Keep `inboxEventVocabulary.js` as the single authority — extend `setting`, do
  not fork the map.

### Phase 6 — Fill the gaps and delete the dead
- §6.3 (Main DM policy), §6.5 (account security/deletion/export), §6.6 (appearance).
- Move Blocked Users to Main Settings.
- Remove everything in §7.

### Phase 7 — Lock it down
- **Contract test: every registry field ↔ schema key ↔ named consumer.** A field
  with no consumer must be declared `unimplemented` explicitly and fail CI
  otherwise. This is what would have caught all three dead fields.
- Contract test: frontend registry ↔ backend schema parity (would have caught
  `legal` and `defaultProfileVisibility`).
- Contract test: `INBOX_EVENT_TYPES[*].setting` ∈ declared notification keys.

---

## 9. Open decisions for the operator

| # | Decision | Why it blocks work |
|---|---|---|
| **D1** | Command Panel vs Verse Settings boundary | Phase 4 will build the wrong surface without it |
| **D2** | `profileVisibility` — settings store or profile store? | Phase 1 cannot start without it |
| **D3** | The nine frozen privacy rules — expose as controls, or delete the rules? | Determines whether §6.4 is a build or a deletion |
| **D4** | `dashboardDensity` — implement or delete? | It is live and user-set today |
| **D5** | Do the `aesthetics`/`anime`/`tech`/`car` predefined verses have a future? | 30 users on `aesthetics`; its ~25-field schema is the only rich in-verse settings surface and the only thing blocking a clean declaration-driven rewrite |

---

## 10. File index

**Main settings**
`rora-frontend/src/main/settings/settingsRegistry.js` · `SettingsPage.jsx` · `hooks/useMainSettings.js`
`backend-logic/roraArch/contracts/mainSettingsSchema.js` · `services/settingsService.js` · `models/settingsModel.js` · `schemas/updateSettingsSchema.js`

**Verse root settings**
`rora-frontend/src/main/verseSettings/verseSettingsRegistry.js` · `VerseSettingsPage.jsx` · `hooks/useVerseRootSettings.js` · `hooks/useJoinedVerseList.js` · `hooks/useOwnedVerseLifecycle.js` · `hooks/useBlocks.js`
`backend-logic/roraArch/contracts/verseRootSettingsSchema.js` · `services/verseRootSettingsService.js`

**In-verse settings**
`rora-frontend/src/blocks/features/settingsBlock.jsx` · `src/verses/aestheticPhone/AestheticPhoneSettings.jsx`
`backend-logic/verseArch/verseService.js:14369-14850` · `verseModel.js:1978-2183` · `schemas/patchVerseSettingsSchema.js` · `templateCompiler/compiler.cjs:2758`

**Privacy / enforcement contracts**
`contracts/profileVisibility.js` · `contracts/profilePrivacy.js` · `contracts/activityPrivacy.js` · `contracts/presenceContract.js` · `contracts/newAccountDefaults.js` · `contracts/inboxEventVocabulary.js`
`services/profileActivityPrivacyService.js` · `services/inboxService.js` · `services/socialService.js` · `services/feedService.js` · `services/recommendationService.js` · `services/verseHubService.js` · `services/feedInstancePlan.js`

**Routes**
`backend-logic/roraArch/mainController.js:740-742` (settings), `:774-775` (verse root), `:752-754` (blocks), `:450-453` (account identity)
`backend-logic/verseArch/verseController.js:453-516` (in-verse settings)
`rora-frontend/src/main.jsx:50-51` (`/settings`, `/verse-settings`)
