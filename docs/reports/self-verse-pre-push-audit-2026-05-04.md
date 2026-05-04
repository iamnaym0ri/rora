# Self-Verse Pre-Push Audit - 2026-05-04

## Fixed
- Invite accept now keeps the instance-native identity coordinate authoritative:
  - `/verses/join/:token` no longer writes an active membership before the self-verse identity layer links `subaccount_id`.
  - Existing active memberships with missing `subaccount_id` are repaired idempotently through `subAccCreation(...)` without incrementing invite usage.
  - The response now fails honestly if an active self-verse membership cannot resolve to a subaccount.
- Inbox invite accept mirrors the same repair/fail-closed behavior before resolving the inbox event.
- Invite accept responses now include `verse.manifest` alongside `defaultSurface`, so `InviteAcceptPage.jsx` can honor `member.onboardingPosture.policy.defaultLanding` instead of silently falling back to `/feed` or `defaultSurface`.

## Partially Fixed
- The join paths still do invite use-count reservation before identity creation. That preserves the max-use race guard, but if identity creation fails after reservation, the invite use count may be consumed. A durable SQL/RPC transaction would be the stronger long-term fix.

## Deferred
- No broad refactor of the mixed `verseService.js` monolith.
- No cleanup of legacy predefined-only helpers or the remaining non-audited `fetchSubAccountUser(...)` call sites that are already marked for later self-verse phases.
- No new database migration was added for this audit; the change was handler-level only.

## Audit Mismatches
- The broader worktree was already dirty with many unrelated backend/frontend/admin changes and tracked deletions outside this audit. This pass only changed the invite accept identity/manifest contract.
- `docs/reports/` already had many tracked deletions in the worktree before this report was created.

## Verification
- `node --check backend-logic/verseArch/verseService.js`: passed.
- `node --check backend-logic/roraArch/services/inboxService.js`: passed.
- `npm run check:syntax` in `backend-logic`: passed.
- `npm test` in `backend-logic`: passed, 9 checks.
- `npm run test:privilege:routes` in `backend-logic`: passed, 100 tests.
- `npm run build` in `rora-frontend`: passed. Vite emitted the existing large chunk warning.
