Implement the last remaining moderation-portal gap: a dedicated operator note entry UI/UX that matches the existing admin portal patterns and works for the newly unified moderation flow.

## Context

The previous moderation/control-plane pass is complete except for one remaining item:
- backend note support exists
- but the admin portal still lacks a dedicated freeform operator note entry UI for moderation actions

This pass should finish that job cleanly.

Do NOT rework unrelated moderation architecture.
Do NOT reopen solved backend flow unless required for the note UX.
Make this a surgical portal/UX completion pass.

## Goal

Add a proper operator note entry UI/UX in the privileged admin portal so moderators/admins/root can attach notes/reasons/comments when taking moderation actions.

This must work for the unified moderation flow, including:
- seed assets
- normal verse posts
- Rora Main / existing moderation-supported entities

## Requirements

### 1. Dedicated note entry UI
Add a proper note input area in the moderation action flow, not a hidden dev-only field and not a hacky alert/prompt.

It should match the portal’s current style and feel native to the existing admin UI.

Place it in the moderation detail / action panel where it makes sense for operators taking actions like:
- clear / approve / restore
- quarantine / review
- remove / block
- overturn prior decision

### 2. Matching portal UX
The note UI must feel consistent with the admin portal.

Requirements:
- styled consistently with existing portal controls
- usable in both light/dark if applicable
- no ugly modal if the current design uses inline action panels
- clear label like:
  - "Operator note"
  - "Reason / note"
  - "Moderation note"
- optional helper text if useful
- character-safe / reasonable max length
- preserve whitespace sensibly
- support empty note if operator does not add one

### 3. Hook into existing backend note support
The report said backend note support already exists.

So this UI should:
- submit the note along with the moderation action
- display it correctly in payload/state if backend already returns it
- not require a backend redesign unless you find a concrete missing wire

If some small payload plumbing is still missing in the portal client, wire it.

### 4. Works across subject types
Make sure the same note-entry experience works for:
- `seed_asset`
- normal posts
- other currently supported moderation subject types in the portal

Do not build a seed-only special case unless absolutely necessary.

### 5. Overturn-friendly UX
When a moderator/admin/root overturns an automated or prior moderation outcome, the note UI should be especially usable.

Examples:
- "Auto-flag false positive, restored"
- "Allowed after manual review"
- "Kept blocked, explicit content confirmed"

This does not need canned templates unless already easy, but the UI should clearly support the use case.

### 6. Show existing/latest note where appropriate
If the portal detail already receives moderation history or latest note, surface it in a sane way.

At minimum:
- do not discard existing note data
- do not hide the last note if it already exists in current detail payloads

If history UI is too much for this pass, at least show the latest note or current note state clearly.

### 7. Maintain privilege boundaries
Do not weaken role/rank behavior.
Only users already allowed to take moderation actions should be able to submit notes with those actions.

### 8. Keep it small and clean
This is a finishing pass, not a redesign.

Implement the smallest clean UX that:
- looks native
- actually works
- covers the unified moderation flow

## Deliverables

Implement:
- portal note-entry UI
- action payload wiring
- display of note state where appropriate
- any tiny backend/client glue if needed

Then provide:
- files changed
- concise summary of UX behavior
- confirmation that the UI works for seed assets and other moderation subject types

## Acceptance criteria

This is done if:
1. moderator/admin/root can enter a freeform note during moderation actions
2. the note is submitted with the action
3. seed assets support this the same as other moderation subjects
4. the UI looks native to the admin portal
5. no unrelated moderation logic is broken

Execute now.