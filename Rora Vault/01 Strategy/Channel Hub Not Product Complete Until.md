---
source: editorial
type: strategy
status: active
related:
  - [[Action Sheets]]
  - [[Suggested Objects]]
  - [[Setup Checklist]]
  - [[Activity Overview]]
  - [[Support State Visibility]]
---

# Channel Hub Not Product Complete Until

This note tracks the explicit gap list. Channel Hub v2 is not product complete until everything below is addressed.

## Missing or Incomplete

- invite sheet UI
- channel create/edit sheets
- chatroom/room create/edit sheets
- suggested-channel accept reducer wiring
- setup-task server wiring
- channel-read UI
- unread/read markers
- channel archive/delete
- real support-state plumbing
- native tablet tabs
- pinned/rules strip
- slow-mode UI
- live-backend integration tests
- migration file drift because v2 DDL was applied live but not kept in repo migrations
- clearer room operating model
- owner/steward/member control clarity
- design personalization
- profile/subaccount model for this recipe

## Primitive Dependencies for Closing Gaps

Most of these gaps are not individual features. They are primitive failures.

- Invite sheets, channel create/edit sheets, chatroom create/edit sheets → [[Action Sheets]]
- Suggested-channel accept → [[Suggested Objects]] + [[Action Sheets]]
- Setup-task server wiring → [[Setup Checklist]]
- Channel-read/unread markers → [[Activity Overview]]
- Support-state plumbing → [[Support State Visibility]]
- Owner/steward/member clarity → [[Permission Model]] + [[Room Stewardship]] + [[Channel Hub Operating Model]]
- Design personalization → [[Verse Design Profile]]
- Profile/subaccount model → [[Profile Schema]]
- Room operating model → [[Channel Hub Operating Model]]

## Connection Map

### Parent
- [[Channel Hub v2 Current State]]

### Blocked By
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Activity Overview]]
- [[Support State Visibility]]
- [[Permission Model]]
- [[Room Stewardship]]
- [[Verse Design Profile]]
- [[Profile Schema]]

### Risks Increased If Ignored
- [[Risk UX Lags Behind Architecture]]
- [[Risk Recipes Become One Offs]]
