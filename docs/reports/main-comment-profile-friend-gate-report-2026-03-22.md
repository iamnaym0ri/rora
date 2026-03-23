# Main Comment Profile Friend Gate Report

Date: 2026-03-22

## Fixed

- `rora-frontend/src/main/sections/ProfileSection.jsx`
  - Threaded comment author navigation is no longer using the old `profileVisibility !== "private"` rule.
  - Comment author names and avatars now open profiles only when the actor is the signed-in user or already in the viewer's real `/rora/main/friends` graph.
  - The viewer friend-id cache is refreshed after accepting a friend request and after unfriending so the gate updates without requiring a hard reload.

- `rora-frontend/src/main/sections/FeedSection.jsx`
  - Joined-verse feed comments now have explicit author-name and avatar navigation logic.
  - That navigation is friend-gated against the current `friends-corner` data, with self-navigation still allowed.
  - Non-friend comment authors and avatars now render as non-interactive elements and do nothing on click.

- `rora-frontend/src/main/main.css`
  - Added styling for the new clickable feed comment author button so the new gated link matches the existing comment head typography.

## Partially Fixed

- The friend gate was implemented for comment author navigation only.
- Main post header author navigation and other non-comment profile entry points were intentionally left unchanged.

## Deferred

- No backend contract changes were made.
- No avatar-hitbox expansion was added in this pass; the friend-gated comment navigation is on the existing author-name affordance.
- The avatar and name affordances use the existing comment-head layout; no broader main author/header navigation changes were made.

## Audit Mismatch

- Before this pass, Rora Main did not match the requested rule:
  - `ProfileSection` comment actors were effectively public/private gated.
  - `FeedSection` comments had no friend-aware profile-open logic at all.

## Verification

- `npx eslint src/main/sections/FeedSection.jsx src/main/sections/ProfileSection.jsx` from `rora-frontend`: pass.
- Static diff review confirms the changes are limited to:
  - `rora-frontend/src/main/sections/FeedSection.jsx`
  - `rora-frontend/src/main/sections/ProfileSection.jsx`
  - `rora-frontend/src/main/main.css`
