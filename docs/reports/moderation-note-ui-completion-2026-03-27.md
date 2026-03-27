# Moderation Note UI Completion

Date: 2026-03-27

## Scope

This pass completed the last open moderation-portal gap from `docs/parkingLot.md`: a native operator note entry UI for privileged moderation actions in the admin portal.

The goal was to finish the portal UX only, not redesign the moderation backend. Existing backend note support was reused as-is.

## Fixed

### 1. Single-item moderation note entry is now native to the portal action flow

The shared moderation action component now renders an inline `Operator note` textarea inside the existing confirmation panel for moderation actions. This gives moderators, admins, and root a consistent way to add freeform notes during:

- clear
- restore
- quarantine
- remove
- soft-hide where supported

The control uses the existing inline action-panel pattern instead of a modal or prompt. Notes are optional, whitespace-preserving, and capped at a reasonable length.

Files:

- `rora-admin-portal/src/components/ModerationActionBar.jsx`

### 2. Action payload wiring now submits notes with moderation actions

The shared action bar now sends the note together with the moderation action payload instead of dropping it at the client boundary. This uses the already-existing backend note fields and does not require route redesign.

Files:

- `rora-admin-portal/src/components/ModerationActionBar.jsx`
- `rora-admin-portal/src/screens/ContentDetailScreen.jsx`
- `rora-admin-portal/src/screens/QueueScreen.jsx`

### 3. Batch moderation now supports operator notes

The queue batch action confirmation UI now includes the same note entry affordance so moderators can add context when running bulk clear, quarantine, remove, or other supported actions. That note is submitted with the batch moderation request and becomes part of the audit trail already supported by the backend.

Files:

- `rora-admin-portal/src/screens/QueueScreen.jsx`

### 4. The same UX works across moderation subject types, including seed assets

The single-item note entry lives in the shared moderation action bar, so the same moderation note flow applies to:

- `seed_asset`
- normal verse posts
- existing portal-supported moderation subject types

No seed-only note UI was introduced. This keeps the unified moderation control plane consistent.

Files:

- `rora-admin-portal/src/components/ModerationActionBar.jsx`

### 5. Existing/latest moderation notes are now surfaced in detail views

The content detail view now extracts the latest available moderation note from the existing moderation history payload and shows it in a dedicated `Latest moderation note` section when present.

The audit trail cards also render note text when present, so operators can see moderation context without inspecting raw JSON.

Files:

- `rora-admin-portal/src/screens/ContentDetailScreen.jsx`
- `rora-admin-portal/src/index.css`

### 6. The new note UI is overturn-friendly

The note field is available on restore/clear flows and is described in a way that supports real moderation overturn usage such as:

- false positive overrides
- manual-review approvals
- confirmed blocks or removals

This addresses the last operational gap from the unified moderation pass, where backend note storage existed but the portal had no clean way to supply that note during human review.

Files:

- `rora-admin-portal/src/components/ModerationActionBar.jsx`

## Partially Fixed

### 1. Notes are surfaced on the detail screen, not on the main queue table rows

The latest moderation note is now visible in subject detail and audit history, which satisfies the current pass requirement to avoid hiding existing note data.

However, the queue table itself does not add a dedicated latest-note column or inline preview. That was intentionally left out to keep this pass surgical and avoid widening the table UX.

## Deferred

### 1. No canned note templates or quick-fill moderation note presets

The new UI supports freeform note entry only. It does not add note templates such as:

- `Auto-flag false positive, restored`
- `Allowed after manual review`
- `Confirmed explicit content`

That could be added later if operators want faster, more standardized moderation notes.

### 2. No separate note-history management UI

The portal now shows the latest note and note-bearing audit items, but it does not add note-specific filtering, note search, or a standalone moderation-notes history tool.

## Audit Mismatch

### 1. No backend audit mismatch found for this gap

The backend action routes already accepted note data and existing moderation history already exposed enough note-bearing state to surface it in the detail UI.

This pass therefore required portal wiring and display work, not an audit schema change.

## Files Changed

- `rora-admin-portal/src/components/ModerationActionBar.jsx`
- `rora-admin-portal/src/screens/QueueScreen.jsx`
- `rora-admin-portal/src/screens/ContentDetailScreen.jsx`
- `rora-admin-portal/src/index.css`

## UX Behavior Summary

- Operators now get an inline `Operator note` field during moderation confirmation.
- The note is optional and supports empty submission.
- Notes are submitted with both single-item and batch moderation actions.
- The UX is shared across moderation subject types, including seed assets.
- Existing/latest moderation notes now show up in the detail experience instead of remaining hidden in backend payloads.

## Verification

Verified with:

- `npm --prefix rora-admin-portal run build`

Result:

- Vite production build completed successfully and emitted updated portal assets to `backend-logic/priv-portal-dist/`.
