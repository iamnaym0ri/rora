# Rora Main live username search — implementation report

Date: 2026-08-24

## Outcome

The user-mode search in Rora Main now performs authenticated, case-insensitive partial username matching while the user types. Desktop results render in a dropdown attached to the top search field and narrow immediately against the current input. The existing profile-open and friend-request actions remain intact.

## Fixed

- Replaced the top bar's exact `/pullUser` submission with `GET /rora/main/users/search?q=...&limit=12`.
- Added a 160 ms live-search debounce and request generation guard so an older response cannot overwrite newer input.
- Filters the currently displayed rows immediately as each character is entered, then reconciles them with the server response.
- Matches usernames case-insensitively by substring, accepting an optional leading `@`.
- Ranks exact matches first, prefix matches second, and other substring matches third.
- Changed the Messages top-search placeholder from `Search friends` to `Search users` because the lookup is no longer friend-only.
- Added the desktop dropdown with username, display name, avatar, profile navigation, private-profile handling, and friend-request state.
- Preserved the existing tablet overlay and phone bottom sheet while giving both the same live result data.

## Security and privacy verification

- The new route requires an authenticated session and is rate-limited to 120 requests per minute per user.
- Query length, characters, and result count are bounded server-side.
- SQL `ILIKE` wildcard characters are escaped before the lookup.
- Only public search projection fields are selected: ID, username, display name, profile picture, and privacy metadata. Email, auth, and credential fields are never selected.
- Bidirectional blocks are applied fail-closed: if block visibility cannot be verified, the endpoint returns no users.
- Private and friends-only profile access remains gated; friendship and pending friend-request rows are resolved in batches.

## Preserved contracts

- The existing exact `/pullUser` endpoint remains unchanged for its other callers.
- Existing profile navigation and friend-request submission behavior is unchanged.
- The Messages DM contact filter was not changed because the clarified request concerned the top Rora Main search field.

## Database

No migration is required. The implementation reads the existing `rora`, `user_profiles`, `rora_main_settings`, `friends`, `notifications`, and `user_blocks` tables.

## Verification

- `node --check` passed for the new contract and all modified backend modules.
- `node backend-logic/tests/liveUsernameSearchContract.mjs` passed.
- Focused ESLint passed for `src/main/MainShell.jsx`.
- Playwright live-search interaction passed: broad input returned two matches, then additional characters narrowed the dropdown to one.
- `npx vite build` completed successfully. The existing large-chunk advisory remains non-blocking.

## Status

- Fixed: live partial username lookup, progressive narrowing, desktop dropdown, privacy/block handling.
- Partially fixed: none.
- Deferred: none.
- Audit mismatch: the former `Search friends` label and exact-match-only implementation did not match the intended all-user search contract; both are now aligned.
