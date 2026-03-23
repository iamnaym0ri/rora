# Aesthetic Verse DM Follow Gate Removal Report

Date: 2026-03-22

## Summary

The Aesthetic Verse DM system was enforcing `privacy.allowDMs = followers` as a hard follow requirement at the backend level. That blocked:
- creating a new DM thread
- continuing to send messages in an existing DM thread
- adding members to a DM group

The requested change was to remove that follow requirement for the Aesthetic Verse specifically, without removing a user's ability to disable DMs entirely.

## Fixed

### 1. Aesthetic Verse `followers` DM privacy no longer requires an actual follow relationship

File:
- `backend-logic/verseArch/verseService.js`

Changes:
- Updated the internal `canDmTarget(...)` helper to accept `verseType`.
- For `verseType === "aesthetics"`, `allowDMs: "followers"` now behaves like an allowed DM state instead of requiring `isFollowing`.
- `allowDMs: "everyone"` remains allowed.
- `allowDMs: "no_one"` remains blocked.

Result:
- In the Aesthetic Verse, users no longer have to follow someone in order to DM them when that user's DM privacy is set to `followers`.

### 2. All Aesthetic Verse DM entry points now use the same relaxed rule

File:
- `backend-logic/verseArch/verseService.js`

Updated call sites:
- DM thread creation
- DM message send
- DM group member add

Result:
- The follow gate is removed consistently instead of only for thread creation.

## Partially Fixed

### 1. DM privacy still respects full opt-out

This change does not override `allowDMs: "no_one"`. Users who have turned DMs off remain protected.

## Deferred

### 1. No live authenticated DM smoke test was run

I verified the backend change statically and with a syntax check, but I did not run a live signed-in Aesthetic Verse DM flow in this pass.

## Audit Mismatch

### 1. The restriction was backend-side, not in the Aesthetic Verse UI

The frontend Aesthetic Verse profile actions already expose the DM action. The actual follow requirement was enforced in the backend verse DM service.

## Verification

Commands run:

```powershell
node --check backend-logic/verseArch/verseService.js
Select-String -Path backend-logic\verseArch\verseService.js -Pattern 'canDmTarget\('
```

Observed results:
- `verseService.js` syntax check: pass
- Confirmed all `canDmTarget(...)` call sites now pass `verseType`
