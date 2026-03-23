# Support Modal Submit Gating Fix Report

Date: 2026-03-22

## Summary

The desktop and in-section support modal forms were being perceived as broken because their primary submit buttons stayed disabled until every required field was satisfied. In practice, that made both `Report a bug` and `Send feedback` look dead while the user was still filling the form, especially for the feedback modal where the button depended on the star rating control rather than the typed text.

This fix removes the hard disabled-state gating from the modal submit buttons and replaces it with inline requirement cues while preserving the existing submit-time validation and backend contracts.

## Fixed

### 1. Bug report modal submit button no longer stays hard-disabled while the user is filling the form

File:
- `rora-frontend/src/main/support/SupportPanels.jsx`

Changes:
- The `Submit report` button now disables only while a request is actively submitting.
- Inline guidance now tells the user which required pieces are still missing:
  - verse selection when in verse mode
  - affected section
  - description

Result:
- The bug report modal is no longer stuck in a disabled-looking state during data entry.
- Native required fields and the existing submit handler still block incomplete submissions.

### 2. Feedback modal submit button no longer depends on the rating field for clickability

File:
- `rora-frontend/src/main/support/SupportPanels.jsx`

Changes:
- The `Send feedback` button now disables only while submitting.
- Inline guidance now tells the user which required pieces are still missing:
  - verse selection when in verse mode
  - feedback note
  - rating

Result:
- The feedback modal no longer appears broken when the user types text before selecting a rating.
- The existing submit handler still enforces rating and note requirements before posting.

### 3. No backend contract changes were needed for support submission

Checked files:
- `rora-frontend/src/main/support/MainSupportContext.jsx`
- `backend-logic/moderationArch/moderationController.js`
- `backend-logic/roraArch/schemas/bugReportSchema.js`
- `backend-logic/roraArch/schemas/feedbackSchema.js`

Result:
- The current support modal payloads for `/rora/main/moderation/bug-report` and `/rora/main/moderation/feedback` already align with the backend validators and services.

## Partially Fixed

### 1. The support modal still relies on submit-time validation for final completeness

This change intentionally keeps the current validation flow:
- native required form fields
- existing toast-based submit handler checks

That means the forms are now interactive earlier, but they still refuse incomplete submissions at submit time.

## Deferred

### 1. No authenticated live browser submission was executed

I attempted live browser inspection against the local frontend, but the app opened at the login screen and the dev environment is currently hitting backend auth/CORS issues for unauthenticated local browser automation. I therefore did not perform a real signed-in submit for either support modal in this pass.

### 2. No changes were made to the separate Settings support forms

The issue reported here was in the shared support modal used by the support rail and quick-action buttons. The settings support page already uses submit-time gating only and was left unchanged.

## Audit Mismatch

### 1. The user-visible issue was frontend UX gating, not a moderation backend mismatch

The support modal backend wiring is already valid. The perceived failure came from the frontend making the buttons non-clickable until all fields were complete, which made the flow look broken before submission was even attempted.

## Verification

Commands run:

```powershell
npx eslint src/main/support/SupportPanels.jsx
```

Observed results:
- `SupportPanels.jsx` lint: pass

Additional verification:
- Confirmed current modal payload shapes in `MainSupportContext.jsx` remain aligned with:
  - `backend-logic/roraArch/schemas/bugReportSchema.js`
  - `backend-logic/roraArch/schemas/feedbackSchema.js`
