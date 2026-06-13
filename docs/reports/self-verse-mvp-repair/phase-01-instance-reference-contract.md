# Phase 1 — Canonical Instance Reference Contract

This note is the durable contract for the canonical instance reference layer
created in Phase 1. Later phases (2–7) consume this; they must not invent their
own shape for "which exact Verse instance is this?".

## Template vs Archetype vs Recipe vs Instance

These are four distinct layers. Collapsing any two of them is the root cause of
the self-verse "everything is `aesthetic_club`" bug.

| Layer | What it is | Field(s) | Example |
|---|---|---|---|
| **template** | Compiler lineage key. The only template the self-verse compiler accepts. | `templateKey` | `aesthetic_club` |
| **archetype** | Product posture chosen at build time. | `archetype` | `chat_community`, `hybrid_club`, `media_social`, `boards_collections`, `editorial_journal`, `gallery_showcase` |
| **recipe** | Structured overlay on an archetype. | `recipeKey`, `recipeInstanceId` | `channel_hub` (only live recipe today); `living_room` etc. later |
| **instance** | The actual created Verse. | `verseId`, `slug`, `viewer.subaccountId`, `viewer.membershipId` | verse `151` / slug `chatc` |

A self-verse is `template = aesthetic_club` **and** an `archetype` **and**
optionally a `recipe` **and** always a unique `instance`. The instance is the
identity; the template is not.

## Canonical Reference Shape

Backend (`backend-logic/verseArch/shared/verseInstanceRef.js`):

```js
{
  verseId,            // primary internal coordinate for self-verses
  slug,               // preferred public route coordinate for self-verses
  templateKey,        // e.g. "aesthetic_club" (self) / "aesthetics" (predefined)
  legacyVerseKey,     // the key legacy/template-keyed paths route by
  archetype,
  recipeKey,
  recipeInstanceId,
  defaultSurface,
  isPredefined,
  ownerUserId,
  viewer: { userId, subaccountId, membershipId, role, membershipStatus } | null,
  source,             // provenance tag (see REF_SOURCES)
  warnings            // structured [{ code, message, severity, ... }]
}
```

Frontend (`rora-frontend/src/main/utils/verseInstanceRef.js`) is identical plus
a built `route` field (`{ pathname, state, surface, safe, isPredefined,
warnings }`).

## Why `templateKey` and `legacyVerseKey` are separate

`templateKey` is the compiler lineage key. `legacyVerseKey` is "the string a
legacy, template-keyed path would route or bucket by." They are kept as two
explicit fields even though their values often coincide:

- **Predefined** verse: `templateKey === legacyVerseKey` (e.g. both `aesthetics`)
  and the legacy key is safe — there is exactly one such instance.
- **Self-verse**: `templateKey === legacyVerseKey === "aesthetic_club"`, but the
  legacy key is the *dangerous collapse value*. Fourteen live self-verses share
  it. Any code that treats `legacyVerseKey` as identity merges them.

Keeping them as distinct, named fields makes the danger explicit at every call
site: you can read `legacyVerseKey` for backward-compatible behavior while
knowing it is never sufficient identity for a self-verse.

## Why self-verses require `verseId`

`verseId` is the only globally-unique coordinate for a self-verse instance.
`templateKey` is shared by all self-verses; `slug` is public/route-facing and can
be absent in some payloads. The builders therefore emit a `MISSING_VERSE_ID`
**error**-severity warning for any self-verse without a `verseId`, and
`assertSelfVerseHasInstanceIdentity` fails (or throws in strict mode) on it. The
identity backbone Phase 0B repaired (`verse_memberships.subaccount_id` →
`verse_sub_accounts` keyed on `(user_id, verse_id)`) is what makes `verseId`
trustworthy.

## Why self-verse URLs prefer `slug`

The app's public verse route is `/verse/:slug`. For self-verses the route builder
emits `/verse/:slug` (plus the manifest `defaultSurface` when declared) and
preserves `state.verseId` so the runtime can resolve the exact instance even if
two verses ever shared a slug. `slug` is the human/public coordinate; `verseId`
rides in route state as the authoritative instance pointer.

## Why `/verse/aesthetic_club` is unsafe for self-verses

`aesthetic_club` is the **template key**, shared by every self-verse. Routing a
self-verse to `/verse/aesthetic_club` (or using the template key as any path
segment) collapses all of them to one destination — exactly the civilization of
bugs Phase 1 exists to prevent. The route builders therefore:

- never emit the template key as a path segment for a self-verse;
- refuse (return `safe:false`, `pathname:null`, with an `UNSAFE_SELF_VERSE_ROUTE`
  error) when the only available identity would be the template key;
- treat a `slug` that equals the template key as a collapse and refuse it too.

## How predefined verses remain legacy-compatible

Predefined verses keep their legacy `/verse/:key` behavior. For them
`legacyVerseKey` (= `templateKey` = slug-ish key, e.g. `aesthetics`) is a valid,
safe route coordinate; `buildVerseRouteTarget` / `buildVerseInstanceRoute` emit
`/verse/aesthetics` and mark it `safe:true`. No self-verse identity assertion is
applied to predefined refs. This preserves every existing predefined path.

## Recipe identity precedence

`normalizeRecipeIdentity` resolves the recipe from the safest source first and
records conflicts (it never throws):

1. `recipeInstance.recipe_key` (the durable `verse_recipe_instances` row)
2. `compiled_payload.manifest.recipe.key`
3. `builder_config.recipe`
4. `null`

When sources disagree (e.g. an instance says `channel_hub` but builder config
says something else), the higher-precedence source wins and a
`RECIPE_SOURCE_CONFLICT` warning is attached.

## Membership/subaccount safety

`buildVerseInstanceRefFromMembership` / `…FromSubaccount` cross-check the two rows
and never silently accept a mismatch. They detect:

- `membership.verse_id !== subaccount.verse_id` → `MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH`
- `membership.user_id !== subaccount.user_id` → `MEMBERSHIP_SUBACCOUNT_USER_MISMATCH`
- `membership.subaccount_id !== subaccount.id` → `MEMBERSHIP_SUBACCOUNT_ID_MISMATCH`

All are `error`-severity. In warning mode they are returned in `warnings`; in
strict mode the membership builder throws `MEMBERSHIP_SUBACCOUNT_MISMATCH`. This
is the same invariant the Phase 0/0B probe enforces at the data layer — now
available as a pure check at any call site.

## Warning codes

| Code | Severity | Meaning |
|---|---|---|
| `MISSING_VERSE_ID` | error | self-verse ref has no `verseId` |
| `MISSING_SLUG` | warn | self-verse ref has no `slug` |
| `SELF_VERSE_TEMPLATE_KEY_NOT_IDENTITY` | info | reminder that `aesthetic_club` is not identity |
| `RECIPE_SOURCE_CONFLICT` | warn | recipe sources disagree (higher precedence won) |
| `UNKNOWN_DEFAULT_SURFACE` | info/warn | no surface declared, or declared surface is not known |
| `MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH` | error | membership/subaccount point to different verses |
| `MEMBERSHIP_SUBACCOUNT_USER_MISMATCH` | error | membership/subaccount point to different users |
| `MEMBERSHIP_SUBACCOUNT_ID_MISMATCH` | error | membership.subaccount_id ≠ subaccount.id |
| `UNSAFE_SELF_VERSE_ROUTE` | error | route would collapse or lacks a usable slug |

## `source` provenance tags (`REF_SOURCES`)

`verse_row`, `membership_row`, `subaccount_row`, `slug`, `verse_id`,
`nav_target`, `share_payload`, `joined_list`, `saved_content`, `inbox_payload`,
`activity_payload`, `owner_control_payload`, `unknown`.

## What future phases should consume next

- **Phase 2 (Channel Hub proving loop)**: use `buildVerseInstanceRefFromMembership`
  to assert the create → invite → join → subaccount chain keeps a single instance
  identity end-to-end, and `buildVerseRouteTarget` for re-entry.
- **Phase 3 (Main instance-native repair)**: replace ad-hoc row shaping in
  `useJoinedVerseList`, MainShell `openVerseFromMain`, saved/share/inbox routing,
  and the hub/recommendation enrichers with `normalizeVerseInstanceRef` /
  `buildVerseInstanceRoute`. This is where the deferred DB resolvers
  (`resolveVerseInstanceById/BySlug/ForMembership`) should be added — as a thin,
  separately-tested layer that fetches rows and hands them to these pure builders.
- **Phases 4–6 (events, Look Into, analytics/support)**: carry `verseId` / `slug`
  / `recipeKey` / `defaultSurface` from the canonical ref into event payloads,
  thread addressing, and telemetry, instead of `versetype`.
