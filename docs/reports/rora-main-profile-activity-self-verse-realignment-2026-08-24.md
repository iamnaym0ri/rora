# Rora Main profile activity self-Verse realignment

Date: 2026-08-24

## Outcome

The two outer Rora Main profile activity windows now consume the canonical
self-Verse system instead of treating `verse_sub_accounts.versetype` or the
predefined Aesthetic Verse registry as the complete Verse model.

The middle Connector Activity window and its connector logic were deliberately
left unchanged.

## Fixed

### Verse Activity

- Activity is keyed by canonical Verse instance identity (`verseId`, `slug`,
  recipe, default surface), so multiple self-Verses built from the same template
  remain separate.
- A successful self-Verse runtime entry records the canonical instance after
  access checks. This covers direct links, profile previews, feed links,
  Messages deep links, and future clients through one entry boundary.
- The summary validates activity against current active memberships and owned
  active Verses. It no longer accepts a self-Verse merely because its template
  resembles a predefined Verse.
- A viewer only receives activity for a Verse they are allowed to know about:
  predefined, public, published to their relationship, owned by them, or joined
  by them.
- Presence and recent Verse events now combine into explicit session states:
  active, away, recent, hidden, and offline.
- The card reports the exact Verse, recipe, native landing surface, and relative
  last-active time. Timeline rows deep-link back to the exact instance.
- Historical self-Verse activity rows without instance identity are not
  attributed to a guessed Verse. They remain historical data but are excluded
  from instance-visible output when their identity cannot be proven.

### Friends Activity

- Friend entry and join events carry exact self-Verse identity and native route
  metadata.
- Publishing a newly created self-Verse emits `friend_created_verse`; the card
  labels it as a new Verse and opens its profile preview.
- The read path rechecks every actor's current Verse Activity privacy, block
  relationship, friendship relationship, Verse access, Verse publication, and
  current Verse status. Fan-out-time permission alone is not trusted.
- Actor presence is included as useful metadata: online now, away, do not
  disturb, hidden, offline, or last-active time.
- The query is restricted to Verse-system event types. Old Main post/tweet
  fan-out rows are preserved in the database but can no longer reappear in this
  Verse-native profile window or crowd Verse events out of the result limit.

### Independent privacy controls

Rora Main settings schema version 2 adds two independent audience rules:

- `privacy.verseActivityVisibility`
- `privacy.verseActivityAllowedUserIds`
- `privacy.friendsActivityVisibility`
- `privacy.friendsActivityAllowedUserIds`

Each window supports Everyone, Friends, Specific people, and Only me. Specific
people are selected with live username matching in Settings. The backend
validates that selected users exist, are not the owner, and are not blocked.
All privacy reads fail closed.

Privacy is double-gated for Friends Activity: the profile owner decides who may
see the window, while every friend represented inside it independently decides
who may see their Verse activity. A profile owner cannot republish a friend's
private activity to a broader audience.

The public profile endpoint, authenticated profile endpoint, and lightweight
activity refresh endpoint all apply the same effective privacy rules. If a
window is denied, its payload is omitted and the frontend does not render the
card.

### Refresh behavior

- The owner's profile keeps the existing Supabase realtime insert subscription.
- All allowed profile viewers refresh the privacy-checked activity endpoint
  every 30 seconds, giving non-owner views near-realtime state without exposing
  raw realtime rows through broader subscriptions.
- Manual Friends Activity refresh remains available.

## Live database change

Per repository policy for a small Supabase change, the production database was
updated directly rather than adding a migration file. The
`friend_activity_events_event_type_check` constraint now accepts
`friend_created_verse` in addition to the existing legacy values.

The settings fields require no database migration because
`rora_main_settings.settings` is the existing JSON settings document.

## Verification

- `npm run check:syntax` in `backend-logic`: passed.
- `node tests/profileActivityPrivacy.contract.mjs`: passed.
- `node tests/profileActivityInstanceGrouping.contract.mjs`: passed.
- Targeted ESLint for the changed profile/settings frontend files: passed.
- `npx vite build` in `rora-frontend`: passed (existing chunk-size warnings
  only).
- `git diff --check`: passed.
- Live PostgreSQL constraint inspection: passed and includes
  `friend_created_verse`.
- Live constraint smoke proof used a transaction, inserted the new event type,
  then rolled back and confirmed no proof row remained.

## Partially verified / deferred

- A Supabase REST integration probe timed out from this environment. The
  service correctly failed closed and returned no activity; direct PostgreSQL
  connectivity and the live constraint were independently verified.
- Historical ambiguous self-Verse events were not backfilled because their
  exact Verse instance cannot be inferred safely.
- Connector Activity analysis and changes are deferred by request.

