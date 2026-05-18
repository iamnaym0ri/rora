# Channel Hub Instance Re-Entry Bug Report

Date: 2026-05-17

## Summary

Investigated a local-only Channel Hub symptom where leaving a created verse and re-entering from Main appeared to reset the verse to a default state.

The direct verse-shell exit path does not mutate `compiled_payload` or the manifest. The failure path was instance identity loss after returning to Main: several Main/Overview entry points navigated by recipe/template key (`/verse/<verseType>`) instead of the created verse slug plus `verseId`. For self-verses sharing the same Channel Hub recipe key, that can resolve to the wrong/default verse instance and look like the manifest reverted.

## Fixed

- Overview cockpit payload now includes instance fields from `verse_memberships` and `verses`: `verseId`, `slug`, `templateKey`, `isPredefined`, `defaultSurface`, and `archetype`.
- Overview "enter verse" prompts now preserve the selected subaccount's concrete instance and navigate to the created verse slug with `state.verseId`.
- MainShell and My Verses entry paths now pass `verseId` in route state when entering a self-verse by slug.
- Recommendation/subaccount panel payloads now expose instance fields and build self-verse quick switch paths from slug/default surface instead of only `verseType`.
- Verse settings leave flow now passes `verseId` when available.
- Backend leave cleanup now removes instance-scoped settings lists by `verseId` and avoids deleting legacy template-key settings/overrides when the leave request is instance-aware.

## Verification

- `npm --prefix backend-logic run check:syntax` passed.
- `node --check backend-logic/roraArch/contracts/subaccountCockpit.js` passed.
- `npm --prefix rora-frontend run build` passed.
- Targeted ESLint passed for `OverviewSection.jsx`, `MainShell.jsx`, and changed verse settings files.

## Remaining Notes

- Full frontend ESLint still fails on unrelated pre-existing issues, including unused variables in `VersesSection.jsx` and other files. These were not introduced by this fix.
- I did not find evidence that the verse-shell leave action itself writes to `verses.compiled_payload`.
