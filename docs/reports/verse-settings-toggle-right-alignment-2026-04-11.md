# Verse Settings Toggle Right Alignment

Date: 2026-04-11

## Request

Move the verse settings toggles to the far right so they align with the main settings control layout.

## Fixed

### Verse system toggles now use the same right-aligned control wrapper as main settings

The verse settings system rows were rendering `SettingsToggle` directly inside the row grid, while main settings wraps its controls in `main-settings-row-control`. That wrapper provides the right-aligned control placement.

The verse settings rows now use the same wrapper, which makes the toggles sit flush on the far right in desktop layout and keeps the control pattern consistent with main settings.

File:

- `rora-frontend/src/main/verseSettings/components/VerseSystemSection.jsx`

## Partially Fixed

None.

## Deferred

None. This was a narrow layout-only adjustment.

## Audit Mismatch

None.

## Verification

Frontend production build completed successfully:

```bash
cd /home/iamnaym0ri/projects/rora/rora-frontend
npm run build
```

Result:

- Build passed
- Existing large chunk warnings remain pre-existing bundle warnings and were not introduced by this change
