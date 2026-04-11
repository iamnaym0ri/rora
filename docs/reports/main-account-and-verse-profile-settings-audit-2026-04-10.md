# Main Account And Verse Profile Settings Audit

Date: 2026-04-10

## Fixed

- Main account display name saves now sync to the canonical `rora.name` field instead of only living inside `rora_main_settings`.
- Main settings saves now pin `account.username` and `account.email` to the canonical session/user values so the settings document cannot drift away from the real account identity.
- Main username changes now resync the settings snapshot after the canonical username update, so settings reads stay aligned with `rora.username`.
- Main email confirmation now resyncs the settings snapshot after the canonical email update, so settings reads stay aligned with `rora.email`.
- Main settings page now refreshes the auth snapshot plus settings payload after:
  - username changes
  - email changes
  - display name saves through the account settings section
- Verse settings now expose a subaccount username field in the profile editor.
- Verse subaccount username changes now enforce the same 7-day cooldown policy as Main.
- Verse subaccount username changes now validate against the existing username policy used by Main.
- Verse subaccount username changes now reject duplicates within the same verse type.
- Verse settings save/reset responses now return the updated subaccount row, and the frontend patches `userSubAccount` immediately so verse profile-facing UI can refresh from saved data instead of stale context.

## Partially Fixed

- Verse profile editor inputs still use inherited fallback values for preview/rendering, but only stored overrides are written into verse settings.
- This means the live verse UI now updates correctly after saves, but the editor remains override-oriented rather than showing every inherited value as a persisted field.

## Deferred

- No dedicated verse username cooldown status endpoint or countdown UI was added in this pass.
- No new migration file was created because this work stayed within application-layer logic and reused existing storage fields.
- No broader inheritance rewrite was done for all verse blocks beyond the save/update path touched here.

## Audit Mismatch Notes

- Main display name was previously saved to `rora_main_settings.account.name`, but most Main surfaces render from the canonical session user / `rora` row. That mismatch is what caused “no errors, but no visible change”.
- Main username and email change endpoints already worked at the canonical row level, but the settings document and settings-page state could remain stale afterward.
- Verse settings already supported display name, bio, banner, and pfp writes, but the active verse UI was not guaranteed to redraw immediately because the block only refetched settings and did not patch the active subaccount snapshot.
- Verse settings had no real subaccount username editing path before this pass, and there was no verse-side username cooldown enforcement.

## Files Changed

- `backend-logic/roraArch/models/identityModel.js`
- `backend-logic/roraArch/services/settingsService.js`
- `backend-logic/roraArch/services/identityService.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/main/settings/components/SettingsUsernameInput.jsx`
- `rora-frontend/src/main/settings/components/SettingsEmailInput.jsx`
- `rora-frontend/src/main/settings/SettingsPage.jsx`
- `rora-frontend/src/blocks/features/settingsBlock.jsx`

## Verification

- Passed: `cd backend-logic && npm run check:syntax`
- Passed: `cd rora-frontend && npm run build`

## Notes

- I did not run a live browser account-edit walkthrough in this pass.
- The main-account identity fixes are backed by canonical row syncing plus session/settings refresh, so the next useful manual check is:
  - change Main display name
  - change Main username
  - change Main email
  - change verse username/display name/pfp/banner
  - confirm the visible profile blocks update immediately after each save
