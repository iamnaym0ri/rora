# Mobile Profile Friend Check + Overview Naming - 2026-05-27

## Scope

- Updated the Main mobile profile friend indicator.
- Investigated and patched the overview subaccount naming path that made multiple self-verse subaccounts read as the generic Aesthetics label.

## Fixed

- Replaced the visible `Friends!` profile chip with a thin green `CheckCheck` icon beside the display name for non-self friend profiles.
- Kept the existing message action available for friend profiles.
- Added compact styling for the new friend check marker in `rora-frontend/src/main/main.css`.
- Added overview helpers that prefer `instanceName` before the generic verse metadata label.
- Applied that instance-first label to overview selected titles, phone switcher rows, desktop orbit labels, deactivated rows, slot edit options, deactivate confirmation copy, and cockpit slot renderers.
- Updated the overview enter prompt to prefer `instanceName` before `verseName`.

## Partially Fixed

- Production row verification for duplicate active `aesthetics` subaccounts could not be completed because the live Supabase request timed out from this environment.

## Deferred

- No database cleanup was performed.
- No backend contract shape was changed; the frontend now consumes the already-present `instanceName` field.

## Audit Mismatch Items

- The backend cockpit payload already includes `instanceName`, but overview UI labels were mostly reading `verseName`, which is metadata-derived and generic for all rows sharing the same template key. That mismatch is the likely source of many overview entries appearing as `Aesthetic Verse`.

## Verification

- Ran `npm run build` in `rora-frontend`.
- Result: passed. Vite emitted the existing large chunk size warning, but the production build completed successfully.
